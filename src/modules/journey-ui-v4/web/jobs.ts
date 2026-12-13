import {careerMatch,type StagePreference} from '../application/stage-matching';
import {ruleVersion} from '../../journey-match-v4';
import {readStagePreference,stageResult} from './stage-result';
import type {Facts} from '../../graduation';
import {evidenceAtVersion,authorizedMaterials,matchingGrant} from '../application/private-snapshot';
import {factsFromProfile,readFacts,requirementPreview} from './eligibility';
import {entries,latest,value,type Atlas,type Entry,type Fields} from '../contracts';
import {primaryJobSummary} from './primary-job';
import {careerOptions,regionOptions} from './explore';
import {btn,check,esc,facts,field,grid,item,link,note,panel,save,select,str,strings} from './html';
import type {JobOption,Screen} from './controller';
function directory(basis:unknown){
  if(!basis||typeof basis!=='object'||!('professionalDirectory' in basis))return '';
  const record=basis as Record<string,unknown>;
  return facts([['招考批次',record.batch],['岗位代码',record.jobCode],['发布机关',record.publisher],
    ['公告日期',record.publishedAt],['适用专业目录',record.professionalDirectory]])+
    link(typeof record.directoryUrl==='string'?record.directoryUrl:undefined,'核对该批专业目录');
}
function originalNotice(snapshot:Fields[string]|undefined,fallback:string){
  if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))return link(fallback,'当时公告来源');
  const terms=snapshot.terms;
  const major=terms&&typeof terms==='object'&&!Array.isArray(terms)?terms.major:null;
  return link(typeof snapshot.sourceUrl==='string'?snapshot.sourceUrl:undefined,'当时公告来源')+
    (typeof major==='string'?facts([['申请时专业要求',major]]):'')+
    (snapshot.provenance==='published-job-revision'?directory(snapshot.recruitmentBasis):note('本人确认的预览，尚未核验公告版本。'));
}
const excerpts=(j:JobOption)=>j.keywords??j.quotes.map(quote=>({term:quote,quote,source:j.sourceUrl}));
const stages=['待投递','已投递','笔试','面试','已获录用','已结束'];
const stageOptions=stages.map(v=>[v,v] as [string,string]);
const decisions:[string,string][]=[['pending','待决定'],['accepted','已接受'],['declined','已谢绝']];
function offerTerms(row:Entry,atlas:Atlas){
  const term=(key:string)=>value(row,key).trim()||'未明确';
  const code=value(row,'region');
  const city=(atlas.regions??atlas.cities).find(c=>c.code===code)?.name;
  const period=value(row,'salaryPeriod');
  const basis=period==='month'?'月薪':period==='year'?'年包':'口径未明确';
  return facts([
    ['单位',term('employer')],['工作地',city||(code?code+'（待核实）':'未明确')],
    ['薪资及口径',term('salary')+' · '+basis],['福利',term('benefits')],
    ['班次',term('shift')],['有效期',term('expiresAt')],
    ['我的决定',decisions.find(d=>d[0]===row.data.status)?.[1]]
  ]);
}
export function jobsScreen():Screen{
  let preference:StagePreference={mode:'stage'};
  let career='',region='',order='career',cohort=0,selected:JobOption|undefined,resume='',profileKey='';
  let answers:Facts={},pageNumber=1,warningId='',warningJob='',warningText='',activeGrant='';
  const key=(j:JobOption)=>JSON.stringify([j.id,j.batch,j.version]);
  return {
    clear(){preference={mode:'stage'};answers={};activeGrant='';pageNumber=1;warningId='';warningJob='';warningText='';career='';region='';cohort=0;selected=undefined;order='career';resume='';profileKey='';},
    render(c){
      const at=c.svc.now(),catalog=c.svc.atlas,w=c.work.career;
      const year=cohort||at.getFullYear()+(at.getMonth()>=6?1:0);
      const result=c.svc.jobs(career||c.view.careerId,region,year,at.toISOString());
      const pages=Math.max(1,Math.ceil(result.items.length/48));pageNumber=Math.min(pageNumber,pages);
      const occupation=select('job-career','求职职业',careerOptions(catalog),career||c.view.careerId),city=select('job-city','求职城市',[['','全国'],...regionOptions(catalog)],region);
      const browse=panel('查找岗位',select('job-order','检索顺序',[['career','先职业，再城市'],['city','先城市，再职业']],order)+grid((order==='career'?occupation+city:city+occupation)+field('job-year','毕业届别',year,'number'))+
        note(result.reason||result.coverage)+'<div class="cards">'+result.items.slice((pageNumber-1)*48,pageNumber*48).map(j=>item(j.title,facts([['单位',j.company],['公告工作地',j.location],['批次',j.batch],['报名状态',j.status]])+link(j.sourceUrl,'查看招聘原文')+' '+btn('核对岗位及条款','choose-job',key(j)))).join('')+'</div>'+(pages>1?'<div class="actions">'+(pageNumber>1?btn('上一页岗位','jobs-prev'):'')+note('第 '+pageNumber+' / '+pages+' 页')+(pageNumber<pages?btn('下一页岗位','jobs-next'):'')+'</div>':'')+
        '<a href="./graduate.html">查看毕业选岗的完整列表、个人条件逐项核对与既有投递记录</a>');
      const profiles=entries(w,'profile'),chosenProfile=profiles.find(p=>p.id+'@'+p.version===profileKey&&value(p,'careerId')===selected?.careerId);
      const currentGrant=latest(w,'jobGrowth')[0],grant=c.features.transfer?matchingGrant(currentGrant,chosenProfile):undefined,grantKey=grant?grant.id+'@'+grant.version:'';
      if(activeGrant&&activeGrant!==grantKey){answers={};resume='';}activeGrant=grantKey;
      const materials=authorizedMaterials(grant);
      const job=selected?panel('所选岗位',item(selected.title,facts([['工作地',selected.location],['公告批次',selected.batch],['公告条款版本',selected.version],['专业要求',selected.major],['证书',selected.certificate],['班次',selected.shift],['薪资信息',selected.salary],['竞争口径','如缺少同一批次申请人数和名额，保留待核实']])+(selected.timingEvidence?note(selected.timingEvidence):'')+link(selected.sourceUrl,'当前公告原文')+directory(selected.recruitmentBasis))+
        (c.owner&&c.features.transfer?select('job-profile','本人选择带入的职业档案版本',[['','手工核对，不带入'],...profiles.filter(p=>value(p,'careerId')===selected?.careerId).map(p=>[p.id+'@'+p.version,'版本 '+p.version+' · '+value(p,'term')] as [string,string])],profileKey):'')+
        (c.owner&&chosenProfile&&c.features.transfer&&!grant?'<form data-form="growth-use">'+note('按此职业和版本带入本人填写的学历、专业、届别，成果可单独选择。改用其他职业或版本时，以前申请里的授权材料将同时移除。')+check('include','允许带入该版本关联的成果标题和本人分工')+save('使用所选成长版本')+'</form>':'')+
        (currentGrant?note('求职已授权的成长版本　'+value(currentGrant,'profileVersion'))+btn('撤回成长授权','revoke-growth'):'')+
        requirementPreview(selected,answers)+(c.features.recommendations?stageResult('career',careerMatch(catalog,selected,region,answers,c.policy,preference),preference):'')+btn('查看岗位风险提醒','job-warning')+(warningJob===selected.id?note(warningText):'')+'<form data-form="resume-preview"><fieldset><legend>选择要使用的公告关键词</legend>'+(excerpts(selected).length?excerpts(selected).map((x,i)=>'<div>'+check('quote',x.term,String(i))+note(x.quote)+link(x.source,'关键词原文')+'</div>').join(''):note('暂无可引用的公告原句，请查看当前公告原文。'))+'</fieldset>'+
        (materials.length?'<fieldset><legend>选择本人确认的成果</legend>'+materials.map(m=>check('evidence',value(m,'title'),m.id)).join('')+'</fieldset>':'')+
        (materials.length||excerpts(selected).length?save('生成可编辑的简历摘录'):'')+'</form>'+(resume?'<label class="field">简历摘录，可自行复制或编辑<textarea name="resume-text">'+esc(resume)+'</textarea></label><a href="./index.html#resume">打开我的简历</a>':'')+
        (c.owner?'<form data-form="job-apply">'+field('reason','我的选岗理由')+(warningId?check('risk-change','本次申请替换了刚查看风险提示的岗位'):'')+select('stage','当前申请状态',stageOptions)+save('确认记录这次申请')+'</form>':c.askLogin())):'';
      if(!c.owner)return browse+job+panel('我的求职记录',c.askLogin());
      const applications=latest(w,'application'),options:[string,string][]=[['','站外机会或未关联'],...applications.map(r=>[r.id,value(r,'title')+' · '+value(r,'stage')] as [string,string])];
      const primary=latest(w,'primary')[0];
      const submittedOptions=applications.filter(r=>stages.slice(1).includes(value(r,'stage'))).map(r=>[r.id,value(r,'title')+' · '+value(r,'stage')] as [string,string]);
      const external=panel('站外申请','<form data-form="external-apply">'+grid(field('title','本人实际申请的岗位','','text',true)+select('careerId','站外申请职业',careerOptions(catalog),career||c.view.careerId)+select('region','申请时意向城市',[['','未知'],...regionOptions(catalog)])+field('sourceUrl','站外公告链接','','url')+field('batch','公告批次（若已知）')+select('stage','站外申请进度',stageOptions,'已投递'))+save('确认本人站外申请')+'</form>');
      const tracking=panel('申请进度与主求职岗位',applications.map(r=>item(value(r,'title'),facts([['申请时公告',value(r,'version')||'历史条款未留存'],['申请意向地',value(r,'region')],['确认理由',value(r,'reason')],['本人采用的成长版本',r.data.profileVersion??'未带入']])+originalNotice(r.data.applicationSnapshot,value(r,'sourceUrl'))+
        '<form data-form="update-application"><input type="hidden" name="id" value="'+esc(r.id)+'">'+select('stage','调整此申请进度',stageOptions,value(r,'stage'))+save('保存申请进度')+'</form>')).join('')+
        '<form data-form="primary">'+select('applicationId','本人指定的主求职岗位',[['','暂不指定'],...submittedOptions],value(primary,'applicationId'))+save('保存主求职岗位')+'</form>');
      const offers=latest(w,'offer');
      const offer=panel('录用比较','<div class="cards">'+offers.map(r=>item(value(r,'title'),offerTerms(r,catalog)+'<form data-form="offer-status"><input type="hidden" name="id" value="'+esc(r.id)+'">'+select('status','录用决定',decisions,value(r,'status'))+save('更新本人决定')+'</form>'+btn('移除录用意向','remove-offer',r.id))).join('')+'</div><form data-form="offer">'+
        grid(field('title','录用岗位名称','','text',true)+field('employer','录用单位（仅本人可见）')+select('applicationId','关联申请',options)+select('region','录用工作地',[['','未明确'],...regionOptions(catalog)])+field('salary','录用薪资原文')+select('salaryPeriod','薪资周期',[['','未明确'],['month','月薪'],['year','年包']])+field('benefits','福利条款')+field('shift','班次条款')+field('expiresAt','接受录用的截止日期','','date'))+save('保存录用意向')+'</form>');
      const o=latest(w,'outcome')[0];
      const outcome=panel('毕业去向','<form data-form="outcome">'+grid(select('status','本人当前去向',[['seeking','继续求职'],['employed','已入职'],['other','其他去向']],value(o,'status')||'seeking')+select('careerId','实际职业',[['','未知'],...careerOptions(catalog)],value(o,'careerId'))+select('region','最终实际工作城市',[['','未知'],...regionOptions(catalog)],value(o,'region'))+field('cohort','本人确认的毕业年份',value(o,'cohort'),'number')+field('month','入职月份',value(o,'month'),'month')+select('origin','机会来源',[['external','站外机会'],['internal','站内申请']],value(o,'origin'))+select('applicationId','去向关联申请',options,value(o,'applicationId')))+save('本人确认去向')+'</form>'+(o?btn('撤回本人去向','withdraw-outcome',o.id):''));
      return browse+job+external+tracking+primaryJobSummary(primary,catalog.careers)+offer+outcome;
    },
    change(c,k,v){if(k==='job-order')order=v;else if(k==='job-career')career=v;else if(k==='job-city')region=v;else if(k==='job-year')cohort=Number(v);else if(k==='job-profile'){profileKey=v;answers={};resume='';c.render();return;}else return;selected=undefined;pageNumber=1;answers={};profileKey='';resume='';c.render();},
    async click(c,k,id){
      if(k==='job-warning'&&selected){warningId='';warningJob=selected.id;const unresolved=selected.checks?.(answers).filter(x=>/待核实|缺口|待补/.test(x.status))??[];warningText=unresolved.length?unresolved.map(x=>x.label+' · '+x.status).join('；'):'请核对截止状态、持证时点和现场职责。';c.render();if(c.owner&&c.work.career){const id=c.svc.id();if(await c.write('career',{type:'warning.seen',id,data:{objectId:warningJob,context:'career',category:'job-requirements',ruleVersion:'v4.0-2026-12'}})){warningId=id;c.render();}}return;}
      if(k==='jobs-prev'||k==='jobs-next'){pageNumber=Math.max(1,pageNumber+(k==='jobs-next'?1:-1));c.render();return;}
      if(k==='choose-job'){const now=c.svc.now();selected=c.svc.jobs(career||c.view.careerId,region,cohort||now.getFullYear()+(now.getMonth()>=6?1:0),now.toISOString()).items.find(j=>key(j)===id);answers={};profileKey='';resume='';c.render();}
      if(k==='revoke-growth'&&c.confirm('撤回求职模块中的成长版本与关联成果，保留本人独立申请。是否继续？')){if(await c.write('career',{type:'growth.revoke',data:{}})){answers={};resume='';profileKey='';c.render();}return;}
      if(k==='remove-offer'&&c.confirm('确认移除这份录用意向？'))await c.write('career',{type:'offer.remove',id});
      if(k==='withdraw-outcome'&&c.confirm('确认撤回就业去向及其统计贡献？'))await c.write('career',{type:'outcome.withdraw',id});
    },
    async submit(c,k,f){
      if(k==='stage-weights'&&c.features.recommendations){preference=readStagePreference(f);c.render();return;}
      const w=c.work.career,from=(keys:string[]):Fields=>Object.fromEntries(keys.map(q=>[q,str(f,q)]).filter(x=>x[1]));
      if(k==='growth-use'&&c.features.transfer&&selected){
        const job=selected,profile=entries(w,'profile').find(e=>e.id+'@'+e.version===profileKey&&value(e,'careerId')===job.careerId);
        if(!profile)throw Error('请重新选择档案版本。');
        const refs=str(f,'include')?evidenceAtVersion(w,profile).map(e=>({id:e.id,version:e.version})):[];
        const saved=await c.write('career',{type:'growth.use',data:{profileId:profile.id,profileVersion:profile.version,careerId:job.careerId,directionId:value(profile,'directionId'),evidenceRefs:refs}});
        if(saved&&selected===job&&profileKey===profile.id+'@'+profile.version&&c.features.transfer&&matchingGrant(latest(c.work.career,'jobGrowth')[0],profile)){
          answers=factsFromProfile(profile);c.render();
        }
        return;
      }
      if(k==='job-apply'&&selected){
        const maybe=entries(w,'profile').find(e=>e.id+'@'+e.version===profileKey&&value(e,'careerId')===selected!.careerId);
        const p=c.features.transfer&&matchingGrant(latest(w,'jobGrowth')[0],maybe)?maybe:undefined;
        const old=latest(w,'application').find(r=>r.data.jobId===selected!.id&&r.data.batch===selected!.batch&&r.data.origin==='internal');
        if(old){c.say('已有本批次的申请记录，可在申请进度中继续更新。');return;}
        const scoreInfo=c.features.recommendations?{scoreVersion:c.policy.career?.ruleVersion??ruleVersion}:{};
        const didSave=await c.write('career',{type:'application.save',id:c.svc.id(),data:{...from(['stage','reason']),...scoreInfo,careerId:selected.careerId,directionId:value(p,'directionId'),jobId:selected.id,batch:selected.batch,version:selected.version,title:selected.title,sourceUrl:selected.sourceUrl,origin:'internal',region,terms:{quotes:selected.quotes,location:selected.location,company:selected.company,salary:selected.salary,shift:selected.shift},...(p?{profileId:p.id,profileVersion:p.version}:{})}});
        if(didSave&&warningId&&str(f,'risk-change')&&warningJob!==selected.id)await c.write('career',{type:'choice.change',id:c.svc.id(),data:{objectId:warningJob,context:'career',warningId,replacementId:selected.id}});
      }
      if(k==='external-apply')await c.write('career',{type:'application.save',id:c.svc.id(),data:{...from(['title','careerId','region','sourceUrl','batch','stage']),origin:'external'}});
      if(k==='update-application'||k==='offer-status'){const group=k==='offer-status'?'offer':'application',id=str(f,'id'),r=latest(w,group).find(x=>x.id===id);if(!r)throw Error('记录已更新，请刷新。');const {applicationSnapshot:_frozen,provenance:_source,growthSource:_growth,profileId:_profile,profileVersion:_profileVersion,...editable}=r.data;await c.write('career',{type:group+'.save',id,data:{...editable,...from([group==='offer'?'status':'stage'])}});}
      if(k==='primary'){const chosen=str(f,'applicationId'),previous=latest(w,'primary')[0];if(chosen){await c.write('career',{type:'primary.save',id:previous?.id??c.svc.id(),data:{applicationId:chosen}});}else if(previous){await c.write('career',{type:'primary.remove',id:previous.id,data:{}});}else{c.say('当前暂未指定主求职岗位。');}}
      if(k==='offer')await c.write('career',{type:'offer.save',id:c.svc.id(),data:{...from(['title','employer','applicationId','region','salary','salaryPeriod','benefits','shift','expiresAt']),status:'pending',origin:str(f,'applicationId')?'internal':'external'}});
      if(k==='outcome'){
        const data:Fields=str(f,'status')==='employed'?from(['status','careerId','region','month','origin','applicationId']):{status:str(f,'status')};
        // A job search filter does not establish this student's graduation cohort.
        if(str(f,'cohort'))data.cohort=Number(str(f,'cohort'));
        await c.write('career',{type:'outcome.save',id:latest(w,'outcome')[0]?.id??c.svc.id(),data});
      }
      if(k==='requirements'&&selected){answers=readFacts(selected,f);c.render();}
      if(k==='resume-preview'&&selected){
        const choices=excerpts(selected);
        const quotes=strings(f,'quote').map(n=>choices[Number(n)]?.term).filter(Boolean);
        const p=entries(w,'profile').find(e=>e.id+'@'+e.version===profileKey&&value(e,'careerId')===selected!.careerId);const materials=authorizedMaterials(c.features.transfer?matchingGrant(latest(w,'jobGrowth')[0],p):undefined).filter(e=>strings(f,'evidence').includes(e.id));
        if(!quotes.length&&!materials.length)throw Error('请先勾选要使用的公告原句或本人成果。');
        resume=[...quotes.map(q=>'岗位原文　'+q),...materials.map(m=>'本人成果　'+value(m,'title')+'　'+value(m,'contribution')),'岗位来源　'+selected.sourceUrl].join('\n');c.render();
      }
    }
  };
}
