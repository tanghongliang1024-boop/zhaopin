import {downloadChoiceComparison} from './comparison-csv';
import {latest,value,type Fields,type Entry} from '../contracts';
import {careerOptions,regionOptions} from './explore';
import {btn,esc,facts,field,grid,item,link,note,panel,save,select,str} from './html';
import type {Screen} from './controller';
function wantedEvent(rows:readonly Entry[],id:string){const event=rows.find(row=>row.id===id);if(!event)throw Error('未在已读活动中找到这个标识，请刷新活动目录。');return event;}
const purposes=[['operations','运营统计'],['school','学校汇总'],['calibration','推荐规则校准']] as const;
const labels:Record<string,string>={admittedToStudy:'录取后进入学业模块',activePreferenceChange:'在校主动更新偏好',sameOccupation:'高三目标与实际求职属同类',changedAfterWarning:'预警后修改志愿或岗位',reportedEmployment:'上报最终职业和城市'};
export function managementScreen():Screen{
  let report='',ticket=0,lastQuery:{audience:string;scope:string;period:string}|null=null;
  return {
    clear(){report='';lastQuery=null;ticket++;},
    render(c){
      if(!c.owner)return panel(c.page==='staff'?'学校与运营':'我的授权与反馈',c.askLogin());
      const w=c.work.career;
      if(c.page==='personal')return panel('资料用途与授权',note('个人规划、参加运营统计、向学校汇总及校准规则可分别选择。')+purposes.map(([key,label])=>item(label,note(w?.consents[key]?'已同意':'尚未同意')+btn(w?.consents[key]?'退出'+label:'同意'+label,'consent',key))).join(''))+
        panel('反馈与纠错','<form data-form="correct">'+grid(field('objectId','资料或活动标识','','text',true)+field('sourceUrl','相关原文 URL','','url')+field('reason','描述问题','','text',true))+save('提交纠错')+'</form>'+latest(w,'correction').map(r=>item('纠错回执 '+r.id,note(value(r,'status')||'已收到')+note(value(r,'reason')))).join(''))+
        panel('数据管理',note('清空高考域会移除本人志愿决策和历史。清空求职域会移除本人的在校与求职记录。注销后清理两个域及其派生资料。')+
        btn('清空高考域','clear-admissions')+' '+btn('清空求职域','clear-career')+' '+btn('注销个人账号','erase-account'));
      const roles=w?.roles??[];
      const reports=roles.filter(x=>x.role==='operator'||c.features.schoolReports&&['counselor','schoolAdmin'].includes(x.role));
      const canEdit=roles.some(x=>x.role==='editor'),canReview=roles.some(x=>x.role==='reviewer'),canPublish=roles.some(x=>x.role==='publisher');
      if(!roles.length)return panel('学校与运营',note('当前账号没有可用的学校或运营权限。'));
      const reporting=reports.length?panel('授权汇总','<form data-form="report">'+grid(select('scope','获准报表范围',reports.map(x=>[JSON.stringify([x.role==='operator'?'operations':'school',x.scope]),(x.role==='operator'?'运营':'学校')+' · '+x.scope]))+field('period','统计月份',c.svc.now().toISOString().slice(0,7),'month',true))+save('读取授权汇总')+'</form>'+report+(report&&lastQuery?btn('导出当前授权汇总 CSV','report-export'):'')):'';
      const ops=canEdit?panel('维护公开机会','<form data-form="event-edit">'+grid(field('title','活动或考试标题','','text',true)+field('organizer','发布单位或举办方')+field('venue','活动地点或线上平台')+field('cohort','面向届别','','number')+field('term','适用学期')+field('id','已有活动标识（改期或取消时填写）')+select('careerId','活动面向职业',careerOptions(c.svc.atlas))+select('region','活动地区',regionOptions(c.svc.atlas))+select('kind','机会类型',[['internship','实习'],['talk','宣讲'],['training','实训'],['exam','证书考试'],['renewal','证书到期']])+field('startAt','当地开始时间','','datetime-local',true)+field('endAt','当地截止时间','','datetime-local')+field('sourceUrl','发布方原文','','url',true)+select('status','发布状态',[['published','已发布'],['rescheduled','已改期'],['cancelled','已取消']]))+save('保存活动修订')+'</form>'+note('时间以操作设备的本地时区解释，保存时转换为带时区的时间。')):'';
      const releases=latest(w,'calibration').map(r=>item(value(r,'title'),facts([['版本',r.data.ruleVersion],['届别',r.data.cohort],['状态',r.state??'待复核'],['修改依据',r.data.reason],['对照基线',r.data.baseline],['验证数据',r.data.holdout],['评估',r.data.validation]])+link(value(r,'sourceUrl'),'依据')+' '+
        (canReview?btn('复核候选规则','release-review',r.id):'')+' '+(canPublish?btn('发布此版本','release-publish',r.id)+' '+btn('回退此版本','release-rollback',r.id):''))).join('');
      return (!c.features.schoolReports&&roles.some(r=>r.role==='counselor'||r.role==='schoolAdmin')?panel('学校报表',note('学校汇总当前暂停。')):'')+reporting+ops+(canEdit||canReview||canPublish?panel('候选规则与审核',releases+(canEdit?'<form data-form="calibration">'+grid(field('title','候选规则标题','','text',true)+field('ruleVersion','新规则版本','','text',true)+field('reason','修改依据','','text',true)+field('sourceUrl','规则依据链接','','url',true)+field('baseline','对照基线与结果','','text',true)+field('holdout','独立验证数据与届次','','text',true)+field('validation','验证结果及评估限制','','text',true)+field('cohort','适用届别','','number',true)+select('phase','调整预设的阶段',[['admissions','高考志愿'],['study','在校'],['career','毕业求职']])+['P','C','S','R'].map(k=>field(k,'候选 '+k+' 权重',25,'number',true)).join(''))+save('提交规则供复核')+'</form>':'')):'');
    },
    async click(c,k,id){
      if(k==='report-export'&&lastQuery){const q=lastQuery,who=c.owner,t=c.currentTicket();const r=await c.request({op:'report',...q}) as ReportData;if(!c.active(who)||c.currentTicket()!==t||q!==lastQuery)return;downloadChoiceComparison(reportRows(r),'高就-授权汇总.csv');return;}
      if(k==='consent'&&purposes.some(([p])=>p===id))await c.write('career',{type:'consent.set',data:{purpose:id,enabled:!c.work.career?.consents[id]}});
      if(k==='clear-admissions'||k==='clear-career'||k==='erase-account'){
        if(!c.confirm(k==='erase-account'?'确认注销并清理本人两个域的个人资料？操作完成后无法恢复。':'确认清空所选域的本人资料及历史？操作完成后无法恢复。'))return;
        const domain=k==='clear-admissions'?'admissions':'career';if(!c.work[domain]&&!await c.read(domain))return;
        await c.write(domain,{type:k==='erase-account'?'account.erase':'domain.clear',data:{confirm:true}});
      }
      if(['release-review','release-publish','release-rollback'].includes(k)&&c.confirm('确认执行此次规则操作？'))await c.write('career',{type:'calibration.'+k.slice(8),id,data:{releaseId:id}});
    },
    async submit(c,k,f){
      if(k==='report'){
        const [audience,scope]=JSON.parse(str(f,'scope')) as [string,string],who=c.owner,generation=++ticket,epoch=c.currentTicket();
        if(audience==='school'&&!c.features.schoolReports)throw Error('学校报表已暂停。');
        report='';c.render();const r=await c.request({op:'report',audience,scope,period:str(f,'period')}) as ReportData;
        if(!c.active(who)||generation!==ticket||epoch!==c.currentTicket()||c.page!=='staff')return;
        if(!Array.isArray(r?.groups))throw Error('报表格式异常，未显示数据。');
        lastQuery={audience,scope,period:str(f,'period')};report=note('统计期间　'+r.period)+r.groups.map(g=>item(labels[g.metric]??g.metric,g.status==='ready'&&typeof g.numerator==='number'&&typeof g.denominator==='number'?facts([['分子',g.numerator],['分母',g.denominator],['未知数',g.unknown??'未提供']]):note(({observing:'观察中',empty:'暂无可计算数据',suppressed:'人数未达到披露条件'} as Record<string,string>)[g.status]??'暂不可用'))).join('');
        if(r.flows){const flow=r.flows;const rows=flow.status==='ready'?(flow.rows??[]):[];report+=panel('专业、职业与实际工作城市流向',facts([['届别',flow.cohort??'未知'],['授权范围',flow.scope]])+(flow.status==='ready'?facts([['计入人数',flow.total],['未知数',flow.unknown]])+rows.map(x=>item(c.svc.atlas.majors.find(m=>m.level+'|'+m.code===x.major)?.name??x.major,facts([['职业',c.svc.atlas.careers.find(j=>j.id===x.career)?.name??x.career],['实际工作城市',(c.svc.atlas.regions??c.svc.atlas.cities).find(a=>a.code===x.region)?.name??x.region],['人数',x.count]]))).join(''):note(({suppressed:'人数未达到披露条件',empty:'暂无可计算数据',observing:'观察中'} as Record<string,string>)[flow.status]??'暂不可用')));}
        c.render();
      }
      const fields=(keys:string[]):Fields=>Object.fromEntries(keys.map(key=>[key,str(f,key)]).filter(x=>x[1]));
      if(k==='correct')await c.write('career',{type:'correction.save',id:c.svc.id(),data:fields(['objectId','sourceUrl','reason'])});
      if(k==='event-edit'){
        const data=fields(['title','careerId','region','startAt','endAt','sourceUrl','status','kind','organizer','venue','term']);if(str(f,'cohort'))data.cohort=Number(str(f,'cohort'));for(const key of ['startAt','endAt'])if(data[key])data[key]=new Date(String(data[key])).toISOString();
        const existing=str(f,'id');if(existing){const event=wantedEvent(c.work.career?.opportunities??[],existing);data.version=event.version;}
        await c.write('career',{type:'opportunity.save',id:existing||c.svc.id(),data});
      }
      if(k==='calibration'){const weights=Object.fromEntries(['P','C','S','R'].map(key=>[key,Number(str(f,key))]));if(Object.values(weights).some(v=>!Number.isFinite(v)||v<0)||Object.values(weights).reduce((s,v)=>s+v,0)!==100)throw Error('权重须非负，且四项合计 100%。');await c.write('career',{type:'calibration.propose',id:c.svc.id(),data:{...fields(['title','reason','sourceUrl','ruleVersion','baseline','holdout','validation','phase']),weights,cohort:Number(str(f,'cohort'))}});}
    }
  };
}

interface ReportData {
  period:string;
  groups:{metric:string;status:string;numerator?:number;denominator?:number;unknown?:number}[];
  flows?:{cohort:number|null;scope:string;status:string;total?:number;unknown?:number;rows?:{major:string;career:string;region:string;count:number}[]};
}
function reportRows(r:ReportData):unknown[][]{
  if(!Array.isArray(r?.groups))throw Error('汇总暂时不可用，无法导出。');
  const rows:unknown[][]=[['期间','指标','状态','分子','分母','未知']];
  for(const g of r.groups)rows.push([r.period,labels[g.metric]??g.metric,g.status,...(g.status==='ready'?[g.numerator,g.denominator,g.unknown]:['','',''])]);
  if(r.flows){const f=r.flows;rows.push(['届别','范围','披露状态','总数','未知'],[f.cohort,f.scope,f.status,f.status==='ready'?f.total:'',f.status==='ready'?f.unknown:'']);
    if(f.status==='ready'){rows.push(['专业代码','职业','实际工作城市','人数']);for(const x of f.rows??[])rows.push([x.major,x.career,x.region,x.count]);}}
  return rows;
}
