'use strict';
const assert=require('node:assert/strict');

// A saved group spans six rows. On rows below the first one the four
// group cells are not repeated, so locate fees relative to the three years.
module.exports=async function checkColumns(page,table,shot){
  const region=page.getByRole('region',{name:'左右滑动查看各年专业数据'}).first();
  assert.equal(await region.getAttribute('tabindex'),'0');
  const groups=table.locator('tbody'),first=groups.nth(0).locator('tr').first(),law=groups.nth(1).locator('tr').first();
  const fee=row=>row.locator('td:nth-last-child(4)');
  const amount=fee(first);
  assert.equal(await amount.innerText(),'80000（前3年，第4年按新西兰奥克兰大学当年相关专业收费）');
  assert.equal(await fee(law).innerText(),'5850');
  assert.equal(await fee(groups.nth(1).locator('tr').nth(1)).innerText(),'4500');
  assert.equal(await fee(groups.nth(0).locator('tr').nth(1)).innerText(),'—');
  const dimensions=await table.evaluate(grid=>{
    const clipped=[],invisible=[],values=[];
    for(const cell of grid.querySelectorAll('th,td')){
      const box=cell.getBoundingClientRect();
      const it=document.createTreeWalker(cell,NodeFilter.SHOW_TEXT);
      for(let node=it.nextNode();node;node=it.nextNode()){
        const range=new Range();range.selectNodeContents(node);
        const parent=node.parentElement;
        const visible=parent.checkVisibility({checkOpacity:true,checkVisibilityCSS:true});
        const context=parent.classList.contains('vs-year-major');
        const rects=Array.from(range.getClientRects());
        if(!context&&node.data.trim()&&(!visible||!rects.some(r=>r.height>0&&r.width>0)))invisible.push(node.data);
        for(const r of rects){
          if(r.left<box.left-1||r.right>box.right+1||r.top<box.top-1||r.bottom>box.bottom+1)clipped.push(node.data);
        }
        for(const m of node.data.matchAll(/\d{4,}/g)){
          range.setStart(node,m.index);range.setEnd(node,m.index+m[0].length);
          const rects=Array.from(range.getClientRects());
          values.push({number:m[0],lineCount:new Set(rects.map(r=>Math.round(r.top))).size,
            width:rects.reduce((n,r)=>n+r.width,0),context,visible});
        }
      }
    }
    const price=grid.tBodies[0].rows[0].querySelector('td:nth-last-child(4)');
    const txt=new Range();txt.selectNodeContents(price);
    return {clipped,invisible,values,lines:new Set(Array.from(txt.getClientRects(),r=>Math.round(r.top))).size,
      priceWidth:price.getBoundingClientRect().width,scroll:grid.parentElement.scrollWidth-grid.parentElement.clientWidth};
  });
  const captions=dimensions.values.filter(v=>v.context),normal=dimensions.values.filter(v=>!v.context);
  const years=['2026','2025','2024'];
  assert.deepEqual(captions.map(v=>v.number),[...years,...years,...years],'三个专业各应有三年横滑提示');
  for(const value of [...years,'80000','5850','4500','2614','1958']){
    assert.ok(normal.some(v=>v.number===value&&v.width>0),'应实际排版 '+value);
  }
  const brokenNumbers=values=>values.filter(v=>v.lineCount!==1||v.width<=0||!v.visible);
  assert.deepEqual(brokenNumbers(normal),[],'学费、年份和位次数字不可隐藏或拆行');
  if(dimensions.scroll)assert.deepEqual(brokenNumbers(captions),[],'横滑时年份不得隐藏或拆行');
  else assert.deepEqual(captions.filter(v=>v.lineCount||v.width||v.visible),[],'宽屏沿用表头，行内不能重复年份');
  assert.deepEqual(dimensions.invisible,[],'非空表头及字段必须可读');
  assert.deepEqual(dimensions.clipped,[],'金额、说明和完整分年数据必须留在各自单元格内');
  assert.ok(dimensions.lines>=2&&dimensions.lines<=5,'分段费用说明应横排并自然换行 '+dimensions.lines);
  const broken=await table.evaluate(grid=>{
    const trouble=[];
    for(const cell of grid.querySelectorAll('th,.vs-score-value')){
      const text=cell.firstChild,word=text.data;
      const pair=/^(招生代码|专业代码|招生人数)$/.test(word);
      const end=pair?word:word.match(/\d+[名分]$/)?.[0];
      if(!end)continue;
      const range=new Range();
      const runs=[];
      for(let i=word.length-end.length;i<word.length;i++){
        range.setStart(text,i);range.setEnd(text,i+1);
        const rect=range.getBoundingClientRect(),prev=runs.at(-1);
        if(prev&&Math.abs(prev.y-rect.y)<3)prev.value+=word[i];
        else runs.push({value:word[i],y:rect.y});
      }
      if(runs.length>1&&(!pair||runs.some(r=>r.value.length!==2)))trouble.push(runs.map(r=>r.value));
    }
    return trouble;
  });
  const hint=page.getByText('左右滑动表格，查看学费和各年专业数据。',{exact:true});
  assert.equal(await hint.isVisible(),dimensions.scroll>0,'有横向内容时应显示滑动提示');
  assert.deepEqual(broken,[],'表头应按词折行，位次和分差要保留单位');
  assert.equal(await hint.count(),1);
  assert.equal(await hint.evaluate(el=>el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})),
    dimensions.scroll>0,'横滑提示必须实际可见');
  const {width}=page.viewportSize();
  const available=await region.evaluate(el=>el.clientWidth);
  assert.equal(dimensions.scroll,Math.max(0,1130-available),'表格以实际可用宽度判断横滑');
  if(width>=1280)assert.equal(dimensions.scroll,0,'桌面端完整显示 13 列');
  if(width<=375)assert.ok(dimensions.scroll>0,'窄屏应仅在表内横向浏览');
  // Bring the row to the middle vertically. Check horizontal scrolling through real wheel input.
  const center=async cell=>cell.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'}));
  const readable=async cell=>assert.equal(await cell.evaluate(el=>{
    const box=el.getBoundingClientRect(),area=el.closest('[role=region]').getBoundingClientRect();
    if(box.left<Math.max(0,area.left)-1||box.right>Math.min(innerWidth,area.right)+1||box.top<0||box.bottom>innerHeight)return false;
    return [box.top+3,box.bottom-3].every(y=>el.contains(document.elementFromPoint((box.left+box.right)/2,y)));
  }),true,'目标格必须在屏幕和滚动区内，上下均无遮挡');
  await center(amount);await readable(amount);await shot('08a-fee');
  const recent=law.locator('td:nth-last-child(2)'),oldest=law.locator('td:last-child');
  for(const [cell,pair,rank,equal,gap] of [[recent,'647/2614',16262,653,53],[oldest,'653/1958',16918,658,58]]){
    const value=(await cell.innerText()).replace(/\s/g,'');
    assert.ok(value.includes(pair+'比我位次靠前'+rank+'名等效分'+equal+'分等效分差高'+gap+'分'),value);
  }
  await center(fee(law));
  const edge=async right=>{
    const {x,y,width,height}=await region.boundingBox();
    const top=Math.max(y,90),bottom=Math.min(y+height,page.viewportSize().height-80);
    assert.ok(top<bottom);
    const point=[x+width/2,(top+bottom)/2];
    await region.evaluate((el,[x,y])=>{
      if(!el.contains(document.elementFromPoint(x,y)))throw Error('滚轮起点未落在表格');
      delete el.dataset.wheel;
      el.addEventListener('wheel',ev=>{if(ev.isTrusted)el.dataset.wheel=String(Math.sign(ev.deltaX))},{once:true,passive:true});
    },point);
    await page.mouse.move(...point);
    await page.mouse.wheel((right?1:-1)*(dimensions.scroll+20),0);
    await page.waitForFunction(right=>{
      const scroller=document.querySelector('.vs-main [role=region]');
      if(scroller.dataset.wheel!==(right?'1':'-1'))return false;
      return right?scroller.scrollWidth-scroller.clientWidth-scroller.scrollLeft<=1:scroller.scrollLeft<=1;
    },right);
    assert.equal(await page.evaluate(()=>scrollX),0);
  };
  if(dimensions.scroll)await edge(true);
  await readable(recent);await readable(oldest);await shot('08b-years');
  if(dimensions.scroll)await edge(false);
  const school=first.locator('td').nth(2);
  await center(school);await readable(school);
  if(dimensions.scroll){
    // Unlike wheel input, this checks that a swipe starting on the grid pans the
    // table. Do not use a locator action to scroll the hidden cell into view.
    const session=await page.context().newCDPSession(page);
    const [x,y]=await region.evaluate(el=>{
      const b=el.getBoundingClientRect(),top=Math.max(90,b.top),bottom=Math.min(innerHeight-80,b.bottom);
      const x=Math.floor(b.right-30),y=Math.floor((top+bottom)/2);
      if(top>=bottom||el.scrollLeft>1||!el.contains(document.elementFromPoint(x,y)))throw Error('滑动必须从表格内可见的左端开始');
      el.addEventListener('touchstart',ev=>{if(ev.isTrusted)el.dataset.swipe='yes'},{once:true,passive:true});
      el.addEventListener('scrollend',()=>{el.dataset.panEnded='yes'},{once:true});
      return [x,y];
    });
    const touch=(type,dx)=>session.send('Input.dispatchTouchEvent',{
      type,touchPoints:type==='touchEnd'?[]:[{x:x-dx,y}]
    });
    try{
      await touch('touchStart',0);
      for(const dx of [36,72,108,144])await touch('touchMove',dx);
      await touch('touchEnd',144);
      await page.waitForFunction(()=>{
        const el=document.querySelector('.vs-main [role=region]');
        return el.scrollLeft>32&&el.dataset.panEnded==='yes';
      });
      assert.equal(await region.getAttribute('data-swipe'),'yes','表内应收到可信触屏滑动');
      assert.equal(await page.evaluate(()=>scrollX),0);
    }finally{await session.detach()}
  }
  await center(first.locator('td').nth(4));await readable(first.locator('td').nth(4));
  for(const [row,name] of [[first,'药学(中外合作办学)'],[law,'法学'],[groups.nth(1).locator('tr').nth(1),'大数据管理与应用']]){
    for(const [i,year] of [2026,2025,2024].entries()){
      const cell=row.locator('td:nth-last-child('+(3-i)+')');
      const note=cell.getByText(year+' · '+name,{exact:true});
      assert.equal(await note.count(),1);
      assert.equal(await note.isVisible(),dimensions.scroll>0,'横滑后仍能判断年份与专业 '+year+' '+name);
      if(dimensions.scroll){
        assert.ok(await note.evaluate(el=>{
          const box=el.getBoundingClientRect(),parent=el.closest('td').getBoundingClientRect();
          return box.width>0&&box.height>0&&box.left>=parent.left&&box.right<=parent.right&&box.top>=parent.top&&box.bottom<=parent.bottom;
        }));
      }
    }
  }
  const empty=groups.nth(0).locator('tr').nth(1);
  assert.deepEqual((await empty.locator('td:nth-last-child(-n+3)').allTextContents()),['—','—','—']);
  if(dimensions.scroll){
    await center(fee(law));await edge(true);
    for(const cell of [recent,oldest]){
      await readable(cell);
      await readable(cell.getByText(/202[45] · 法学/));
    }
    await shot('08c-context');
  }
};
