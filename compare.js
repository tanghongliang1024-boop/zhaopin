(() => {
  'use strict';
  const storageKey='xiangqi:compare:1', max=3;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const snapshotFields=['title','company','unit','location','major','education','deadline','deadlineAt','deadlineTime','time','opens','closed','timingNote','sourceStatus','kind'];
  let rolesById=new Map(), ids=new WeakMap(), selected=[], bar, dialog, onChange=()=>{}, onOpenJob=null;
  let listenersReady=false;

  // Guopin publishes a persistent numeric job ID. Many older bulletin URLs host
  // multiple positions, so a bulletin URL alone cannot identify one of them.
  function fingerprint(role){
    const source=role.source||role.url||'';
    const gp=/^https?:\/\/(?:www\.)?iguopin\.com\/job\/detail\/?\?[^#]*?\bid=(\d+)(?:[&#]|$)/i.exec(source);
    if(gp)return 'gp-'+gp[1];
    const key=role.bookmarkKey||JSON.stringify([role.company,role.unit,role.title,role.batch,role.code||'',role.location||'',role.major||'']);
    let a=0x811c9dc5,b=0x9747b28c;
    for(let i=0;i<key.length;i++){
      const code=key.charCodeAt(i);
      a=Math.imul(a^code,0x01000193);
      b=Math.imul(b^code,0x5bd1e995);
      b^=b>>>13;
    }
    return 'p-'+(a>>>0).toString(36)+'-'+(b>>>0).toString(36);
  }
  function stableSuffix(identity){
    let bytes='';
    for(const byte of new TextEncoder().encode(identity))bytes+=String.fromCharCode(byte);
    return btoa(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  }
  function indexRoles(roles){
    rolesById=new Map();ids=new WeakMap();
    const conflicts=new Map();
    for(const role of roles){
      const key=fingerprint(role);
      if(rolesById.has(key)&&!key.startsWith('gp-')){
        if(!conflicts.has(key))conflicts.set(key,[rolesById.get(key)]);
        conflicts.get(key).push(role);
      }else rolesById.set(key,role);
      ids.set(role,key);
    }
    for(const [base,rows] of conflicts){
      // Keep a colliding short link unresolved instead of opening the wrong job.
      rolesById.delete(base);
      for(const role of rows){
        const full=base+'-'+stableSuffix(JSON.stringify([role.bookmarkKey,role.source||role.url]));
        ids.set(role,full);rolesById.set(full,role);
      }
    }
  }
  function id(role){return role&&ids.get(role)||'';}
  function resolve(key){return rolesById.get(key)||null;}
  function link(role){
    const key=id(role);
    if(!key)return '';
    const url=new URL(location.href);
    url.search='';url.hash='job?id='+encodeURIComponent(key);
    return url.href;
  }
  function snapshot(role,key){
    const row={id:key};
    for(const field of snapshotFields)if(role[field]!=null)row[field]=role[field];
    return row;
  }
  function loadSelection(){
    try{
      const rows=JSON.parse(window.GaojiuChoices.getItem(storageKey)||'[]'),seen=new Set();
      if(!Array.isArray(rows))return [];
      return rows.filter(r=>{
        if(!r||typeof r.id!=='string'||typeof r.title!=='string'||!r.title||seen.has(r.id))return false;
        seen.add(r.id);return true;
      }).slice(0,max).map(r=>snapshot(resolve(r.id)||r,r.id));
    }catch{return [];}
  }
  function has(role){return selected.some(r=>r.id===id(role));}
  function persist(){
    try{window.GaojiuChoices.setItem(storageKey,JSON.stringify(selected));return true;}catch{return false;}
  }
  function remove(key){
    if(!selected.some(r=>r.id===key))return false;
    selected=selected.filter(r=>r.id!==key);
    const stored=persist();refresh();onChange();
    return stored;
  }
  function toggle(role){
    const key=id(role);
    if(!key)return {ok:false,message:'此岗位当前未收录，无法加入对比。'};
    if(has(role)){
      const stored=remove(key);
      return {ok:true,selected:false,message:stored?'已移出岗位对比。':'已在本次浏览中移出对比。'};
    }
    if(selected.length>=max)return {ok:false,message:'最多可比较 3 个岗位，请先移除一个。'};
    selected.push(snapshot(role,key));
    const stored=persist();refresh();onChange();
    return {ok:true,selected:true,message:stored?'已加入岗位对比。':'已加入本次浏览的岗位对比。'};
  }
  function buttons(role,{share:allowShare=false}={}){
    const key=id(role);if(!key)return '';
    const active=has(role);
    return '<button type="button" class="modalbtn compare-toggle" data-compare-toggle="'+esc(key)+'" aria-pressed="'+active+'">'+(active?'移出对比':'加入对比')+'</button>'+
      (allowShare?'<button type="button" class="modalbtn compare-share" data-compare-share="'+esc(key)+'">分享岗位</button>':'');
  }
  function deadline(role){
    const info=window.Deadlines?.info(role);
    if(!info)return [role.deadline,role.deadlineTime||role.time].filter(Boolean).join(' ')||'截止时间待确认';
    return (['closed','pending','upcoming'].includes(info.state)?info.label+' · ':'')+info.display;
  }
  function paintDialog(){
    if(!dialog)return;
    const rows=selected.map(s=>({saved:s,live:resolve(s.id),role:resolve(s.id)||s}));
    const fields=[
      ['用人单位',r=>r.unit||r.company],['招聘企业',r=>r.company],['岗位工作地',r=>r.location],['专业要求',r=>r.major],['学历要求',r=>r.education],['报名截止',deadline]
    ];
    const heads=rows.map(({saved,live,role})=>'<th scope="col"><strong>'+esc(role.title)+'</strong>'+(!live?'<small>已离开当前招聘库，显示上次保存的信息</small>':'')+'</th>').join('');
    const facts=fields.map(([label,get])=>'<tr><th scope="row">'+label+'</th>'+rows.map(({role})=>'<td>'+esc(get(role)||'原文未注明')+'</td>').join('')+'</tr>').join('');
    const actions='<tr><th scope="row">操作</th>'+rows.map(({saved,live})=>'<td>'+(live?'<button type="button" class="textbtn" data-compare-job="'+esc(saved.id)+'">岗位详情</button>':'')+'<button type="button" class="textbtn" data-compare-remove="'+esc(saved.id)+'" aria-label="移除'+esc(saved.title)+'">移除</button></td>').join('')+'</tr>';
    dialog.setAttribute('aria-labelledby','compareTitle');
    dialog.innerHTML='<div class="compare-head"><h2 id="compareTitle">岗位对比</h2><button type="button" class="close" data-compare-close aria-label="关闭岗位对比">×</button></div>'+
      (rows.length<2?'<p>请选择至少两个岗位进行对比。</p>':'')+
      (rows.length?'<div class="compare-scroll" tabindex="0" aria-label="岗位对比表，可横向滚动"><table class="compare-table"><thead><tr><th scope="col">对比项</th>'+heads+'</tr></thead><tbody>'+facts+actions+'</tbody></table></div>':'');
  }
  function refresh(){
    if(!bar)return;
    bar.hidden=!selected.length;
    bar.innerHTML=selected.length?'<div class="compare-selected"><b>已选 '+selected.length+' / '+max+' 个岗位</b><ul>'+selected.map(r=>'<li><span>'+esc(r.title)+'</span> <button type="button" data-compare-remove="'+esc(r.id)+'" aria-label="移除'+esc(r.title)+'">×</button></li>').join('')+'</ul></div><button type="button" class="compare-launch" data-compare-open '+(selected.length<2?'disabled':'')+'>开始对比</button>':'';
    if(dialog?.open)paintDialog();
  }
  function feedback(message,anchor){
    // A modal dialog makes its siblings inert, including page-level live regions.
    const scope=anchor?.closest('dialog[open]')||document.body;
    let notice=scope.querySelector(':scope > .compare-feedback');
    if(!notice){
      notice=document.createElement('p');notice.className='compare-feedback';notice.setAttribute('role','status');scope.append(notice);
    }
    clearTimeout(notice.hideTimer);notice.hidden=false;notice.textContent=message;
    notice.hideTimer=setTimeout(()=>{notice.hidden=true;},4000);
  }
  async function share(role,anchor){
    const url=link(role);if(!url)return false;
    const title=(role.unit||role.company)+' · '+role.title;
    if(typeof navigator.share==='function'){
      try{await navigator.share({title,url});return true;}catch(error){if(error.name==='AbortError')return false;}
    }
    try{await navigator.clipboard.writeText(url);feedback('岗位链接已复制。',anchor);return true;}catch{}
    const scope=anchor?.closest('dialog[open]')||document.body;
    let box=scope.querySelector(':scope > .compare-copy');
    if(!box){
      box=document.createElement('div');box.className='compare-copy';
      box.innerHTML='<label>复制岗位链接 <input type="text" readonly></label><button type="button" class="textbtn" data-compare-copy-close>关闭</button>';
      scope.append(box);
    }
    const field=box.querySelector('input');field.value=url;box.hidden=false;field.focus();field.select();
    return true;
  }
  function click(event){
    const button=event.target.closest?.('button');if(!button)return;
    if(button.hasAttribute('data-compare-toggle')){
      const role=resolve(button.dataset.compareToggle);
      const scope=button.closest('dialog[open]');const outcome=toggle(role);
      // Parent list rendering may have replaced the original trigger.
      const origin=(scope||document).querySelector('[data-compare-toggle="'+CSS.escape(button.dataset.compareToggle)+'"]');
      if(origin){origin.setAttribute('aria-pressed',String(has(role)));origin.textContent=has(role)?'移出对比':'加入对比';origin.focus({preventScroll:true});}
      feedback(outcome.message,scope||origin);
    }else if(button.hasAttribute('data-compare-open')&&selected.length>=2){
      paintDialog();if(dialog&&!dialog.open)dialog.showModal();
    }else if(button.hasAttribute('data-compare-close')){
      dialog?.close();bar?.querySelector('[data-compare-open]')?.focus();
    }else if(button.hasAttribute('data-compare-remove')){
      const wasDialog=dialog?.open;
      remove(button.dataset.compareRemove);
      (wasDialog?dialog?.querySelector('[data-compare-close]'):bar?.querySelector('button'))?.focus({preventScroll:true});
    }else if(button.hasAttribute('data-compare-share')){
      share(resolve(button.dataset.compareShare),button);
    }else if(button.hasAttribute('data-compare-copy-close')){
      const scope=button.closest('dialog[open]')||document.body;
      button.closest('.compare-copy').remove();
      scope.querySelector('[data-compare-share]')?.focus();
    }else if(button.hasAttribute('data-compare-job')){
      const role=resolve(button.dataset.compareJob);
      if(role){dialog?.close();if(onOpenJob)onOpenJob(role);else location.hash='job?id='+encodeURIComponent(id(role));}
    }
  }
  function init({roles=[],onChange:callback=()=>{},onOpenJob:open=null}={}){
    indexRoles(roles);onChange=callback;onOpenJob=open;selected=loadSelection();
    bar=document.getElementById('compareBar');dialog=document.getElementById('compareDialog');refresh();
    if(!listenersReady){
      document.addEventListener('click',click);
      document.addEventListener('close',event=>{
        if(event.target.tagName!=='DIALOG')return;
        for(const extra of event.target.querySelectorAll(':scope > .compare-copy, :scope > .compare-feedback'))extra.remove();
      },true);
      document.addEventListener('gaojiu:choices-changed',({detail})=>{
        if(detail?.keys&&!detail.ownerChanged&&!detail.keys.includes(storageKey))return;
        selected=loadSelection();refresh();onChange();
      });
      listenersReady=true;
    }
  }
  window.JobCompare=Object.freeze({init,id,resolve,link,has,toggle,share,buttons,refresh});
})();
