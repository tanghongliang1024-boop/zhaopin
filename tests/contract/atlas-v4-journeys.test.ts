import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer, type Server} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterAll,beforeAll,expect,it} from 'vitest';
// @ts-expect-error Disposable real PostgreSQL / PostgREST and local synthetic JWT issuer.
import {startApi,syntheticIdentity,tokenFor} from '../../scripts/test/api-server.mjs';
// @ts-expect-error Real SQLite implements D1's statement/transaction API.
import {openJourneyD1} from '../../scripts/test/journey-v4-backend-sqlite.mjs';
import {assessRequirements,type Facts,type Requirement} from '../../src/modules/graduation';
import {queryAtlasJobs,resolveCareer} from '../../src/modules/career-atlas-v4';
import type {LearningTask,Phase} from '../../src/modules/career-atlas-v4';
import type {Command,Domain,Envelope,Workspace} from '../../src/modules/journey-store-v4';
import {handleJourneyRequest} from '../../src/modules/journey-store-v4/handler';

// Left column transcribed independently from PRD appendix A. Right columns are
// synthetic students' actual majors and education, not job admission requirements.
const matrix=`软件开发|软件工程|bachelor
软件测试|软件技术|college
数据分析师|统计学|bachelor
AI 应用开发工程师|人工智能|bachelor
AI 模型评测工程师|计算机科学与技术|bachelor
机器学习算法工程师|数学与应用数学|master
AI 推理部署工程师|计算机科学与技术|bachelor
AI 产品经理|信息管理与信息系统|bachelor
AI 数据标注员|人工智能技术应用|college
电气自动化|电气自动化技术|college
嵌入式软件工程师|电子信息工程|bachelor
制造工艺工程师|机械设计制造及其自动化|bachelor
制造质量工程师|工业工程|bachelor
设备维修技术员|机电一体化技术|college
工业机器人系统运维员|工业机器人技术|college
数控机床操作工|数控技术|college
装配钳工|机械制造及自动化|college
焊工|智能焊接技术|college
汽车维修技术员|汽车检测与维修技术|college
铁路车辆检修工|铁道车辆技术|college
制冷空调系统安装维修工|制冷与空调技术|college
采购专员／采购工程师|采购与供应管理|college
物流调度员|现代物流管理|college
电商运营专员|电子商务|college
外贸业务员|国际经济与贸易|bachelor
会计|会计学|bachelor
护士|护理|college
养老护理员|智慧健康养老服务与管理|college
食品检验员|食品检验检测技术|college
视觉设计师|视觉传达设计|bachelor
数据工程师|数据科学与大数据技术|bachelor
软件实施顾问|软件技术|college
电子硬件工程师|电子信息工程|bachelor
机械设计工程师|机械设计制造及其自动化|bachelor
电力系统运维员|电力系统自动化技术|college
环境监测技术员|环境监测技术|college
工程造价员|工程造价|college
生产计划员|工业工程|bachelor
技术销售工程师|市场营销|bachelor
审计助理|审计学|bachelor
人力资源专员|人力资源管理|bachelor
康复治疗师|康复治疗学|bachelor
中小学教师|汉语言文学|master
幼儿园教师|学前教育|college
社会工作者|社会工作|bachelor
工业设计师|工业设计|bachelor
视频编导|广播电视编导|bachelor
农业技术推广员|农学|bachelor
食品研发工程师|食品科学与工程|bachelor
轨道交通站务员|城市轨道交通运营管理|college
酒店前厅接待|酒店管理与数字化运营|college
具身智能机器人应用技术员|机器人工程|bachelor
工业视觉系统运维员|工业机器人技术|college
增材制造设备操作员|增材制造技术|college
无损检测员|理化测试与质检技术|college
数据中心运维技术员|云计算技术应用|college
储能电站运维管理员|储能材料技术|college
充电桩运维技术员|新能源汽车技术|college
智能网联汽车测试员|智能网联汽车技术|college
智能楼宇管理员|建筑智能化工程技术|college
水工设施运行维护工|水利水电工程技术|college
法务助理|法律事务|college
内容编辑|编辑出版学|bachelor
文博讲解员|文物与博物馆学|bachelor
市场调查员|市场营销|bachelor
银行客户服务人员|金融服务与管理|college
翻译|翻译|bachelor
临床医师|临床医学|bachelor
医学检验技师|医学检验技术|bachelor
药师|药学|bachelor
社会体育指导员|社会体育指导与管理|bachelor
化工总控工|应用化工技术|college
纺织品检验员|纺织品检验与贸易|college
药物制剂工|药物制剂技术|college
动物疫病防治员|动物防疫与检疫|college
旅游计调员|旅游管理|college
科研助理|生物科学|bachelor
工程测量员|工程测量技术|college
舞台灯光师|舞台艺术设计与制作|college
文物修复师|文物修复与保护|college`;
function caseOf(line:string,index:number){
  const [name,major,education]=line.split('|') as [string,string,string];
  const phases:Phase[]=['foundation','project','internship','job'];
  return {name,major,education,phase:phases[index%4]!,owner:'00000000-0000-4000-8001-'+String(index+1).padStart(12,'0')};
}
const cases=matrix.split('\n').map(caseOf);
const term='2026秋';
const pgPort=55971,restPort=55972;
let api:Awaited<ReturnType<typeof startApi>>,db:ReturnType<typeof openJourneyD1>,server:Server,temp:string,endpoint:string;
beforeAll(async()=>{
  temp=await mkdtemp(join(tmpdir(),'gaojiu-atlas-journeys-'));
  db=openJourneyD1(join(temp,'admissions.sqlite'));
  api=await startApi({pgPort,apiPort:restPort});
  const key=randomBytes(32).toString('hex');
  await api.db.client.query('insert into journey_private_v4.bridge_secret(secret_hex) values($1)',[key]);
  await api.db.client.query("insert into auth.users(id,email) select id,id::text||'@example.test' from unnest($1::uuid[]) as id",[cases.map(c=>c.owner)]);
  server=createServer(async(req,res)=>{
    try {
      const chunks:Buffer[]=[];for await(const part of req)chunks.push(Buffer.from(part));
      const raw=new Request(endpoint,{method:'POST',headers:{authorization:req.headers.authorization??'',origin:endpoint.split('/api/')[0]!},body:Buffer.concat(chunks)});
      const reply=await handleJourneyRequest(raw,{DB:db,SUPABASE_URL:api.url,SUPABASE_PUBLISHABLE_KEY:'local-only',JOURNEY_BRIDGE_KEY:key},async(input,init)=>{
        const url=new URL(String(input));
        if(url.origin!==api.url)throw Error('Fixture only accepts requests to its disposable PostgREST');
        if(url.pathname==='/auth/v1/user'){
          const session=syntheticIdentity(new Headers(init?.headers).get('authorization')??'');
          return session?Response.json(session):new Response(null,{status:401});
        }
        url.pathname=url.pathname.replace('/rest/v1','');return fetch(url,init);
      });
      res.writeHead(reply.status,{'content-type':'application/json'});res.end(await reply.text());
    }catch{res.writeHead(500);res.end('fixture error');}
  });
  await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const address=server.address();if(!address||typeof address==='string')throw Error('Expected local HTTP port');
  endpoint='http://127.0.0.1:'+address.port+'/api/journey/v4';
});
afterAll(async()=>{
  if(server?.listening)await new Promise<void>((r,j)=>server.close(e=>e?j(e):r()));
  if(api)await api.stop();
  db?.close();
  if(temp)await rm(temp,{recursive:true,force:true});
});

async function request(owner:string,body:Envelope){
  return fetch(endpoint,{method:'POST',headers:{authorization:'Bearer '+tokenFor(owner),'content-type':'application/json'},body:JSON.stringify(body)});
}
async function accepted(owner:string,body:Envelope):Promise<Workspace>{
  const response=await request(owner,body);
  const result=await response.json();
  expect(response.status,JSON.stringify(result)).toBe(200);
  return result;
}
function change(domain:Domain,revision:number,command:Command):Envelope {
  return {op:'mutate',domain,expectedRevision:revision,commandId:randomUUID(),command};
}
function taskFields(careerId:string,directionId:string,task:LearningTask){
  return {careerId,directionId,term,taskId:task.id,phase:task.phase,title:task.action,deliverable:task.deliverable};
}
it('covers each independently enumerated PRD occupation exactly once',()=>{
  expect(cases).toHaveLength(80);
  expect(new Set(cases.map(c=>resolveCareer(c.name)?.id)).size).toBe(80);
  expect(cases.every(c=>resolveCareer(c.name))).toBe(true);
});

it.each(cases)('$name · separated admissions decision, study plan, evidence and reassessment',async({name,major,education,phase,owner})=>{
  const career=resolveCareer(name)!;
  const task=career.tasks.find(t=>t.phase===phase)!;
  const directionId=career.directions[0]?.id??'';
  const ids={decision:randomUUID(),profile:randomUUID(),plan:randomUUID(),evidence:randomUUID(),assessment:randomUUID()};
  const ad=await accepted(owner,change('admissions',0,{type:'decision.save',id:ids.decision,data:{careerIds:[career.id],primaryCareer:career.id,major,education}}));
  expect(ad.records.decision?.[0]?.data.primaryCareer).toBe(career.id);
  let careerData=await accepted(owner,{op:'read',domain:'career'});
  expect(careerData.records).toEqual({});
  const save=async(command:Command)=>{careerData=await accepted(owner,change('career',careerData.revision,command));};
  await save({type:'profile.save',id:ids.profile,data:{careerId:career.id,careerIds:[career.id],directionId,region:'430100',term,phase,major,education}});
  const plan=taskFields(career.id,directionId,task);
  await save({type:'plan.save',id:ids.plan,data:{...plan,status:'todo'}});
  await save({type:'plan.save',id:ids.plan,data:{...plan,status:'done'}});
  expect(careerData.records.assessment??[]).toHaveLength(0);
  await save({type:'evidence.save',id:ids.evidence,data:{careerId:career.id,directionId,term,taskId:task.id,title:task.deliverable,contribution:task.action,type:phase==='internship'?'practice':'project',verification:'self',verificationMethod:'合成练习记录，待核实'}});
  expect(careerData.records.assessment??[]).toHaveLength(0);
  await save({type:'assessment.save',id:ids.assessment,data:{planId:ids.plan,evidenceId:ids.evidence,profileId:ids.profile}});
  const persisted=await accepted(owner,{op:'read',domain:'career'});
  expect(persisted.records.assessment?.[0]).toMatchObject({id:ids.assessment,version:1,data:{
    planId:ids.plan,evidenceId:ids.evidence,planVersion:2,evidenceVersion:1,profileVersion:1,
    careerId:career.id,directionId,term,taskId:task.id,state:'submitted',qualification:'unknown'
  }});
  expect(persisted.records.evidence?.[0]?.data.verification).toBe('self');
  expect(persisted.records.decision).toBeUndefined();
  const own=await accepted(owner,{op:'read',domain:'admissions'});
  expect(own.records.decision?.map(r=>r.id)).toEqual([ids.decision]);
});

const graduate='00000000-0000-4000-8000-000000000001';
const technician='00000000-0000-4000-8000-000000000002';

async function careerSession(owner:string){
  let state=await accepted(owner,{op:'read',domain:'career'});
  return {
    save:async(command:Command)=>{state=await accepted(owner,change('career',state.revision,command));return state;},
    reject:async(command:Command)=>{const result=await request(owner,change('career',state.revision,command));expect(result.status).toBe(400);return state;},
  };
}

it('compares supervised vocational practice and experienced independent work without granting a license or employer authorization',async()=>{
  const career=resolveCareer('电气自动化')!, directionId=career.directions[0]!.id;
  const traineeship=career.tasks.find(t=>t.phase==='internship')!,job=career.tasks.find(t=>t.phase==='job')!;
  const items=[{owner:graduate,task:traineeship,type:'practice',contribution:'在带教下整理合成工单'},
    {owner:technician,task:job,type:'independent',contribution:'本人处理合成检修交接并列明授权范围'}];
  // The PRD's two synthetic 2030 postings distinguish an onboarding license from
  // a hard condition at application. An employer's separate authorization stays unknown.
  const rule=(id:string,when:Requirement['when']):Requirement=>({id,when,priority:'hard',mode:'all',quote:'合成岗位公告：'+id,conditions:[{key:id,operator:'equals',value:true}]});
  for(const {owner,task,type,contribution} of items){
    const session=await careerSession(owner);
    const profileId=randomUUID(),planId=randomUUID(),evidenceId=randomUUID();
    await session.save({type:'profile.save',id:profileId,data:{careerId:career.id,directionId,term,education:'college',major:'电气自动化技术'}});
    await session.save({type:'plan.save',id:planId,data:{...taskFields(career.id,directionId,task),status:'done'}});
    await session.save({type:'evidence.save',id:evidenceId,data:{careerId:career.id,directionId,term,taskId:task.id,type,title:task.deliverable,verification:'self',contribution}});
    const saved=await session.save({type:'assessment.save',data:{planId,evidenceId,profileId}});
    expect(saved.records.assessment?.[0]?.data.qualification).toBe('unknown');
    expect(saved.records.evidence?.[0]?.data.type).toBe(type);
    const facts:Facts={license:{value:owner===technician,source:'self'}};
    const incoming=assessRequirements([rule('license','onboarding')],facts);
    const duty=assessRequirements([rule('license','application'),rule('employerAuthorization','application')],facts);
    expect(incoming.items[0]?.label).toBe(owner===graduate?'入职前待补':'有材料支持');
    expect(duty.items.map(r=>r.label)).toEqual([owner===graduate?'明确缺口':'有材料支持','待核实']);
    expect(duty.summary).toBe(owner===graduate?'有明确缺口':'需要核实');
  }
});

it('keeps a non-aligned student’s missing teacher qualification and rejects evidence from another person, direction, term or task',async()=>{
  const session=await careerSession(graduate);
  const career=resolveCareer('中小学教师')!, directionId=career.directions[0]!.id;
  const task=career.tasks.find(t=>t.phase==='project')!;
  const profileId=randomUUID(),planId=randomUUID(),evidenceId=randomUUID();
  const target={careerId:career.id,directionId,term};
  const plan=taskFields(career.id,directionId,task);
  await session.save({type:'profile.save',id:profileId,data:{...target,major:'机械设计制造及其自动化',education:'bachelor'}});
  await session.save({type:'plan.save',id:planId,data:{...plan,status:'todo'}});
  const proof={...target,taskId:task.id,type:'project',title:'试讲教案',contribution:'学生本人拟定练习',verification:'self'};
  await session.save({type:'evidence.save',id:evidenceId,data:proof});
  const reassess={type:'assessment.save',data:{planId,evidenceId,profileId}};
  await session.reject(reassess);
  await session.save({type:'plan.save',id:planId,data:{...plan,status:'done'}});
  for(const alternate of [{term:'2025秋'},{directionId:career.directions[1]!.id},{careerId:'software-testing'},{taskId:'another-task'}]){
    const alternateId=randomUUID();
    await session.save({type:'evidence.save',id:alternateId,data:{...proof,...alternate}});
    await session.reject({type:'assessment.save',data:{planId,evidenceId:alternateId,profileId}});
  }
  await (await careerSession(technician)).reject(reassess);
  await session.reject({type:'assessment.save',data:{...reassess.data,qualification:'licensed'}});
  await session.reject({type:'evidence.save',data:{...proof,verification:'verified'}});
  const result=await session.save(reassess);
  expect(result.records.assessment?.[0]?.data.qualification).toBe('unknown');
  const batch=queryAtlasJobs({careerId:career.id,regionCode:'430100',cohort:2026,at:'2026-12-03T12:00:00+08:00'}).items.find(r=>r.job.id==='cs-yali-chinese-62024')!;
  expect(batch.status).toBe('closed');
  const checks=assessRequirements(batch.job.requirements,{'teacher-certificate':{value:'无',source:'self'},'subject-62024':{value:false,source:'self'}});
  expect(checks.items.filter(r=>['subject','teacher-certificate'].includes(r.requirement.id)).map(r=>r.label)).toEqual(['明确缺口','明确缺口']);
});


it('A04 freezes the authoritative public batch and directory when a student later applies under a different edition',async()=>{
  const session=await careerSession(graduate);
  const id=randomUUID(),second=randomUUID();
  const old={title:'中学语文',careerId:'school-teacher',stage:'已投递',origin:'internal',
    jobId:'cs-yali-chinese-62024',batch:'2026年长沙市教育局所属事业单位公开招聘／高校毕业研究生',version:'2026-12-03.1',
    terms:{professionalDirectory:'伪造目录'},sourceUrl:'https://example.org/forgery'};
  const saved=await session.save({type:'application.save',id,data:old});
  const snapshot=saved.records.application!.find(r=>r.id===id)!.data.applicationSnapshot;
  expect(snapshot).toMatchObject({provenance:'published-job-revision',batch:old.batch,version:old.version,
    sourceUrl:'https://rsj.changsha.gov.cn/rszc/rsrc_131369/gkzk_131379/sydwzk_131381/202510/t20251016_12024268.html',
    recruitmentBasis:{jobCode:'62024',professionalDirectory:'该批公告附件5《学科专业目录汇编》',publishedAt:'2025-10-16',
      directoryUrl:'https://rsj.changsha.gov.cn/rszc/rsrc_131369/gkzk_131379/sydwzk_131381/202510/P020251016582919149494.pdf'},
    terms:{major:'毕业专业、教师资格学科或职称学科须与岗位相符，按该批附件核对。'}});
  const next={...old,batch:'2027 合成第二批',version:'v2',terms:{professionalDirectory:'合成新版附件二',major:'新批要求'}};
  await session.reject({type:'application.save',id,data:next});
  await session.save({type:'application.save',id:second,data:next});
  await session.save({type:'application.save',id,data:{...old,stage:'面试',terms:next.terms}});
  const result=await accepted(graduate,{op:'read',domain:'career'});
  expect(result.records.application!.find(r=>r.id===id)!.data.applicationSnapshot).toEqual(snapshot);
  const later=result.records.application!.find(r=>r.id===second)!.data.applicationSnapshot;
  expect(later).toMatchObject({batch:next.batch,version:'v2',terms:next.terms,provenance:'student-confirmed-preview'});
  expect(later).not.toHaveProperty('recruitmentBasis');
});
