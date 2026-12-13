import {studyMatch,type StagePreference} from '../application/stage-matching';
import {readStagePreference,stageResult} from './stage-result';
import {changedFields} from '../../journey-match-v4';
import {entries,latest,value,type Entry,type Fields} from '../contracts';
import {careerOptions,educationOptions,phaseNames,regionOptions} from './explore';
import {btn,check,esc,facts,field,grid,item,link,note,panel,save,select,str,strings} from './html';
import type {Screen} from './controller';

const statuses:[string,string][]=[['todo','待办'],['doing','进行中'],['done','已完成'],['deferred','延期'],['archived','已归档']];
const dateLabel=(input:string)=>input?input.replace('T',' '):'未知';
const show=(v:unknown)=>Array.isArray(v)?v.join('、'):typeof v==='object'&&v?JSON.stringify(v):String(v??'未填');
export function studyScreen():Screen{
  let preference:StagePreference={mode:'stage'};
  let historyBefore='',historyAfter='',editCareer='',phase='',term='',historyResult='',alt='',eventFilter='',eventCity='',transferOpened=false;
  return {
    clear(){preference={mode:'stage'};historyBefore='';historyAfter='';editCareer='';phase='';term='';historyResult='';alt='';eventFilter='';eventCity='';transferOpened=false;},
    render(c){
      if(!c.owner)return panel('学期成长',c.askLogin()+note('公开职业目录可查看各阶段的行动、交付物及依据。'));
      const w=c.work.career,atlas=c.svc.atlas,profiles=entries(w,'profile'),p=profiles[0];
      const selected=editCareer||value(p,'careerId')||c.view.careerId;
      const career=atlas.careers.find(x=>x.id===selected);
      const stage=phase||value(p,'phase')||'foundation',activeTerm=term||value(p,'term');
      const profile=panel('在校档案','<p><a href="./index.html#growth/history">回看原成长档案与历史任务</a></p><form data-form="study-profile">'+grid(select('study-career','学期职业目标',careerOptions(atlas),selected)+select('directionId','目标方向',[['','未分方向'],...(career?.directions??[]).map(d=>[d.id,d.name] as [string,string])],value(p,'directionId'))+
        select('region','未来就业城市',[['','暂未确定'],...regionOptions(atlas)],value(p,'region')||c.view.region)+field('major','本人实际专业',value(p,'major'))+select('education','在读学历',[['','未填写'],...educationOptions,['master','硕士'],['doctor','博士']],value(p,'education'))+field('school','就读院校',value(p,'school'))+field('term','学期名称',activeTerm,'text',true)+select('phase','学业阶段',Object.entries(phaseNames).filter(([k])=>k!=='job-search'),stage)+field('graduationMonth','预计毕业月份',value(p,'graduationMonth'),'month')+field('reason','本次目标或偏好变更原因',''))+save('保存学期目标')+'</form>');
      const transfer=panel('高考资料带入',note('可空白建档。需要带入时先选择本人已确认的高考版本、一个职业及具体字段。')+
        (c.features.transfer?btn('查看本人高考版本','load-transfer'):note('带入新资料暂时停用。已存在的授权仍可撤回。'))+(c.features.transfer&&transferOpened&&c.work.admissions?'<form data-form="transfer">'+select('decision','来源决策版本',entries(c.work.admissions,'decision').filter(r=>!r.hidden).map(r=>[r.id+'@'+r.version,'版本 '+r.version+' · '+value(r,'major')]))+
        select('careerId','带入对应的职业',careerOptions(atlas),selected)+'<fieldset><legend>允许在校模块读取的字段</legend>'+[['major','专业'],['region','意向城市'],['careerIds','目标职业'],['subjects','选科'],['school','院校']].map(([v,l])=>check('fields',l!,v!)).join('')+'</fieldset>'+save('同意带入所选字段')+'</form>':'')+
        (w?.consents?.transfer?btn('撤回高考资料带入','revoke-transfer'):'')+
        latest(w,'transfer').map(r=>item('已授权的来源资料',facts([['来源版本',r.data.sourceVersion],['对应职业',r.data.careerId],...Object.entries(typeof r.data.fields==='object'&&r.data.fields?r.data.fields:{}).map(([k,v])=>[({major:'专业',region:'意向城市',careerIds:'职业',subjects:'选科',school:'院校'} as Record<string,string>)[k]??k,show(v)] as [string,string])]))).join(''));
      const plans=latest(w,'plan');
      const tasks=panel('学期任务',!p?note('先保存学期目标，再确认目录中适用的任务。'):
        '<h3>本阶段建议</h3>'+note('任务完成会保留记录。独立执业、资格证及单位授权须另行核对。')+
        (career?.tasks.filter(t=>t.phase===stage).slice(0,5).map(t=>item(t.action,note('交付物　'+t.deliverable)+link(career.sourceUrl,'查看任务依据')+' '+
          (plans.some(r=>value(r,'taskId')===t.id&&value(r,'term')===activeTerm&&value(r,'directionId')===value(p,'directionId'))?note('本学期已确认'):btn('确认加入本学期','confirm-task',t.id)))).join('')||note('该方向暂无已核对的阶段任务。'))+
        '<h3>历次已确认任务</h3>'+plans.map(r=>'<form data-form="study-task"><input type="hidden" name="id" value="'+esc(r.id)+'"><h4>'+esc(value(r,'title'))+'</h4>'+note(value(r,'term')+' · '+(atlas.careers.find(x=>x.id===value(r,'careerId'))?.name??value(r,'careerId')))+grid(select('status','任务状态',statuses,value(r,'status'))+field('dueDate','任务截止日期',value(r,'dueDate'),'date')+field('note','任务备注',value(r,'note')))+save('保存任务进度')+btn('移除任务','remove-plan',r.id)+'</form>').join(''));
      const sameTarget=(r:Entry)=>!!p&&value(r,'careerId')===value(p,'careerId')&&value(r,'directionId')===value(p,'directionId')&&value(r,'term')===value(p,'term');
      const targetPlans=plans.filter(sameTarget),completed=targetPlans.filter(r=>value(r,'status')==='done');
      const materials=latest(w,'evidence').filter(sameTarget);
      const evidence=panel('我的成果','<form data-form="study-evidence">'+grid(select('taskId','成果关联的本学期任务',[['','独立成果'],...targetPlans.map(r=>[value(r,'taskId'),value(r,'title')] as [string,string])])+field('title','成果标题','','text',true)+select('type','成果类别',[['course','课程'],['project','项目'],['practice','带教实训'],['internship','实习'],['independent','本人独立工作'],['certificate','证书'],['competition','竞赛'],['language','语言'],['gpa','绩点及量制']])+field('contribution','本人承担的部分','','text',true)+field('verificationMethod','验证方法或待核实事项','','text',true)+field('url','可核对的材料链接','','url')+field('occurredOn','取得或实践日期','','date'))+save('保存本人填报的成果')+'</form>'+latest(w,'evidence').map(r=>item(value(r,'title'),facts([['本人承担',value(r,'contribution')],['自述验证方法',value(r,'verificationMethod')||value(r,'verification')],['提交时职业',atlas.careers.find(x=>x.id===value(r,'careerId'))?.name]])+link(value(r,'url'),'查看本人材料')+' '+btn('删除成果','remove-evidence',r.id))).join(''));
      const review=panel('阶段复评',completed.length&&materials.length?'<form data-form="assessment">'+grid(select('planId','要复评的已完成任务',completed.map(r=>[r.id,value(r,'title')]))+select('evidenceId','本人所选成果',materials.map(r=>[r.id,value(r,'title')])))+save('提交任务与成果复评')+'</form>':note('完成本学期任务并保存与任务关联的材料后，可以主动复评。'))+latest(w,'assessment').map(r=>item('本次复评',facts([['任务版本',r.data.planVersion],['成果版本',r.data.evidenceVersion],['画像版本',r.data.profileVersion],['材料状态',r.data.state==='submitted'?'已提交复评':'待核实'],['执业与独立作业资格','仍须独立核验']]))).join('');
      const alternative=atlas.careers.find(x=>x.id===alt);
      const changes=panel('换方向与版本比较',select('alternative','备选职业',[['','选择比较方向'],...careerOptions(atlas)],alt)+(career&&alternative?
        '<div class="cards">'+[career,alternative].map(x=>item(x.name,facts([['要求',x.requirement],['成果与实践',x.evidence],['资格',x.qualification]])+link(x.sourceUrl,'方向依据'))).join('')+'</div>'+note('请对照已有成果。补修学分、时间、费用及辅修政策需要就读学校的正式依据，未核实时保留未知。'):'')+
        '<form data-form="history-compare">'+grid(['before','after'].map((k,i)=>select(k,i?'后一个版本':'前一个版本',profiles.map(r=>[r.id+'@'+r.version,'版本 '+r.version+' · '+value(r,'term')+' · '+value(r,'major')]),i?historyAfter:historyBefore)).join(''))+save('对照两版画像')+'</form>'+historyResult);
      const events=(w?.opportunities??[]).filter(r=>(!eventFilter||value(r,'careerId')===eventFilter)&&(!eventCity||value(r,'region')===eventCity));
      const now=c.svc.now().getTime(),endTime=(r:Entry)=>Date.parse(value(r,'endAt')||value(r,'startAt'));
      const history=events.filter(r=>endTime(r)<now);
      const eventCard=(r:Entry)=>item(value(r,'title'),facts([['举办方',value(r,'organizer')||'见来源'],['举办地点',value(r,'venue')||'待核实'],['面向届别',r.data.cohort],['适用学期',r.data.term],['类别',value(r,'kind')],['工作地或活动地',atlas.cities.find(x=>x.code===value(r,'region'))?.name??'待核实'],['开始',dateLabel(value(r,'startAt'))],['截止',dateLabel(value(r,'endAt'))],['状态',value(r,'status')]])+link(value(r,'sourceUrl'),'活动原文')+
          (c.features.notifications&&!['cancelled','withdrawn'].includes(value(r,'status'))&&endTime(r)>=now?'<form data-form="subscribe"><input type="hidden" name="eventId" value="'+esc(r.id)+'">'+select('leadHours','提前提醒',[['24','提前一天'],['2','提前两小时'],['0','开始时']])+save('订阅站内提醒')+'</form>':note(c.features.notifications?'活动已结束、取消或日期待核实。':'新增站内提醒暂时停用。'))+btn('导出日历','calendar',r.id));
      const opportunities=panel('机会与提醒',grid(select('event-career','机会职业',[['','全部职业'],...careerOptions(atlas)],eventFilter)+select('event-city','机会城市',[['','全部地区'],...regionOptions(atlas)],eventCity))+
        (events.filter(r=>!(endTime(r)<now)).map(eventCard).join('')||note('在当前条件下，暂未收录进行中或即将开始的本地活动。'))+
        (history.length?'<section aria-label="历史活动"><h3>历史活动</h3>'+history.map(eventCard).join('')+'</section>':'')+
        '<h3>我的提醒</h3>'+latest(w,'subscription').map(r=>item(value((w?.opportunities??[]).find(e=>e.id===value(r,'eventId')),'title')||'已订阅活动',note('提前 '+value(r,'leadHours')+' 小时')+btn('取消订阅','remove-subscription',r.id))).join('')+
        (w?.notifications??[]).map(r=>item(value(r,'title')||'到期提醒',note(value(r,'message')||value(r,'startAt')||'查看活动原文核对时间。'))).join(''));
      const today=new Date(c.svc.now().getTime()+8*3600000).toISOString().slice(0,10);
      let diagnosis='';
      if(c.features.recommendations&&p){
        if(selected!==value(p,'careerId'))diagnosis=note('保存新目标后可查看对应的准备度。');
        else {
          const direction=career?.directions.find(d=>d.id===value(p,'directionId'))?.name||value(p,'directionId')||'未分方向';
          const context=['已保存目标：'+(career?.name??selected),direction,phaseNames[value(p,'phase')]??'阶段待核实',value(p,'term')||'学期待核实','画像版本 '+p.version].join(' · ');
          diagnosis=stageResult('study',studyMatch(atlas,w,p,today,c.policy,preference),preference,context);
        }
      }
      return profile+diagnosis+transfer+tasks+evidence+review+changes+opportunities;
    },
    change(c,k,v){if(k==='study-career')editCareer=v;else if(k==='alternative')alt=v;else if(k==='event-career')eventFilter=v;else if(k==='event-city')eventCity=v;else return;c.render();},
    async click(c,k,id){
      const p=entries(c.work.career,'profile')[0];
      if(k==='load-transfer'&&c.features.transfer){transferOpened=await c.read('admissions');c.render();}
      if(k==='revoke-transfer'&&c.confirm('撤回后在校模块会清除这次带入的资料。是否撤回？')){if(await c.write('career',{type:'consent.set',data:{purpose:'transfer',enabled:false}})){transferOpened=false;delete c.work.admissions;c.render();}}
      if(k==='confirm-task'){
        const career=c.svc.atlas.careers.find(x=>x.id===value(p,'careerId')),t=career?.tasks.find(x=>x.id===id);
        if(!p||!t||t.phase!==value(p,'phase'))throw Error('请先保存当前学期目标并重新核对任务。');
        await c.write('career',{type:'plan.save',id:c.svc.id(),data:{careerId:career!.id,directionId:value(p,'directionId'),term:value(p,'term'),taskId:id,title:t.action,phase:t.phase,status:'todo',deliverable:t.deliverable}});
      }
      if(['remove-plan','remove-evidence','remove-subscription'].includes(k)&&c.confirm('确认移除所选记录？'))await c.write('career',{type:k.slice(7)+'.remove',id});
      if(k==='calendar'){const row=c.work.career?.opportunities.find(x=>x.id===id);if(!row)throw Error('活动版本已变化。');downloadCalendar(row);}
    },
    async submit(c,k,f){
      if(k==='stage-weights'&&c.features.recommendations){preference=readStagePreference(f);c.render();return;}
      const w=c.work.career,p=entries(w,'profile')[0];
      if(k==='study-profile'){
        editCareer=str(f,'study-career');phase=str(f,'phase');term=str(f,'term');
        const data:Fields={careerId:editCareer,careerIds:[editCareer],term,phase,stage:'university',...(str(f,'graduationMonth')?{cohort:Number(str(f,'graduationMonth').slice(0,4))}:{})};
        for(const key of ['directionId','region','major','education','school','graduationMonth','reason'])data[key]=str(f,key);
        await c.write('career',{type:'profile.save',id:p?.id??c.svc.id(),data});
      }else if(k==='study-task'){
        const id=str(f,'id'),r=latest(w,'plan').find(x=>x.id===id);if(!r)throw Error('任务已变化，请重新读取。');
        await c.write('career',{type:'plan.save',id,data:{...r.data,status:str(f,'status'),note:str(f,'note'),dueDate:str(f,'dueDate')}});
      }else if(k==='study-evidence'){
        if(!p)throw Error('请先保存当前职业目标及学期。');
        const data:Fields={careerId:value(p,'careerId'),directionId:value(p,'directionId'),term:value(p,'term')};
        for(const key of ['title','type','contribution','verificationMethod','url','occurredOn','taskId'])data[key]=str(f,key);data.verification='self';
        await c.write('career',{type:'evidence.save',id:c.svc.id(),data});
      }else if(k==='assessment'){
        const plan=latest(w,'plan').find(r=>r.id===str(f,'planId')),e=latest(w,'evidence').find(r=>r.id===str(f,'evidenceId'));
        if(!p||!plan||!e||value(plan,'status')!=='done'||value(plan,'taskId')!==value(e,'taskId'))throw Error('材料须与此项已完成的任务关联。');
        await c.write('career',{type:'assessment.save',id:c.svc.id(),data:{planId:plan.id,evidenceId:e.id,profileId:p.id}});
      }else if(k==='transfer'&&c.features.transfer){
        const key=str(f,'decision'),fields=strings(f,'fields');if(!fields.length||!key)throw Error('请指定来源版本并至少选择一个字段。');
        const [decisionId,version]=key.split('@');const who=c.owner;if(!w?.consents.transfer&&!await c.write('career',{type:'consent.set',data:{purpose:'transfer',enabled:true}}))return;if(!c.active(who))return;await c.write('career',{type:'transfer.apply',data:{decisionId:decisionId!,version:Number(version),careerId:str(f,'careerId'),fields}});
      }else if(k==='subscribe'&&c.features.notifications){
        const id=str(f,'eventId'),event=w?.opportunities.find(r=>r.id===id);if(!event)throw Error('活动已变化，请刷新。');
        const sub=latest(w,'subscription').find(r=>value(r,'eventId')===id);
        await c.write('career',{type:'subscription.save',id:sub?.id??c.svc.id(),data:{eventId:id,version:event.version,leadHours:Number(str(f,'leadHours'))}});
      }else if(k==='history-compare'){
        const r=entries(w,'profile'),find=(s:string)=>r.find(x=>x.id+'@'+x.version===s);
        const a=find(str(f,'before')),b=find(str(f,'after'));if(!a||!b||a===b)throw Error('请选择两个不同版本。');
        historyBefore=str(f,'before');historyAfter=str(f,'after');
        const labels:Record<string,string>={evidenceRefs:'当时的职业成果',taskRefs:'当时的学期任务',careerId:'职业',directionId:'方向',region:'城市',term:'学期',phase:'阶段',major:'专业',education:'学历',school:'院校',reason:'修改理由'};
        const diff=changedFields(a.data,b.data).filter(x=>x.key in labels);
        function display(key:string,v:unknown){if((key==='evidenceRefs'||key==='taskRefs')&&Array.isArray(v))return v.map(ref=>{const row=entries(w,key==='taskRefs'?'plan':'evidence').find(e=>e.id===ref.id&&e.version===ref.version);return row?value(row,'title')+'（版本 '+row.version+'）':'原引用已撤回';}).join('、')||'暂无';if(key==='careerId')return c.svc.atlas.careers.find(x=>x.id===v)?.name??show(v);if(key==='region')return (c.svc.atlas.regions??c.svc.atlas.cities).find(x=>x.code===v)?.name??show(v);return show(v);}
        historyResult=item('版本 '+a.version+' → '+b.version,diff.length?facts(diff.map(({key,before,after})=>[labels[key]!,display(key,before)+' → '+display(key,after)])):note('所比较字段相同。'));c.render();
      }
    },
  };
}
function downloadCalendar(row:Entry){
  const start=new Date(value(row,'startAt')),end=new Date(value(row,'endAt')||value(row,'startAt'));
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||['cancelled','withdrawn'].includes(value(row,'status')))throw Error('本活动没有可导出的有效时间。');
  const stamp=(v:Date)=>v.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const clean=(v:string)=>v.replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,'\\$&');
  const body=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Gaojiu//Journey//ZH','BEGIN:VEVENT','UID:'+clean(row.id)+'@gaojiu','DTSTAMP:'+stamp(start),'DTSTART:'+stamp(start),'DTEND:'+stamp(end),'SUMMARY:'+clean(value(row,'title')),'URL:'+clean(value(row,'sourceUrl')),'END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const url=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='学期活动.ics';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
