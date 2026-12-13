import {expect,type APIRequestContext} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {localVerificationLink,password} from './confirm-local-account';
import type {storyService} from './journey-story-service.mjs';
import {calibrationLabels,evaluateCalibration,registerCalibration} from '../../../src/modules/journey-store-v4/calibration';

type Service=Awaited<ReturnType<typeof storyService>>;
// Additional actors use the same real signup, SMTP verification and worker as the browser student.
export async function localActor(request:APIRequestContext,service:Service,name:string,role?:string){
  const email='cohort-'+name+'@example.test';
  const signup=await request.post(service.origin+'/auth/v1/signup',{data:{email,password}});
  expect(signup.status()).toBe(200);
  const verify=await request.get(await localVerificationLink(request,email),{maxRedirects:0});
  const token=new URLSearchParams(new URL(verify.headers().location!).hash.slice(1)).get('access_token');
  if(!token)throw Error('Isolated GoTrue verification did not return a session');
  const headers={Authorization:'Bearer '+token};
  const response=await request.get(service.origin+'/auth/v1/user',{headers});
  expect(response.status()).toBe(200);
  const user=await response.json();
  expect(user.email).toBe(email);
  const owner:string=user.id;
  if(role)await service.db.query("insert into journey_private_v4.roles(owner,role,scope) values($1,$2,'all')",[owner,role]);
  async function call(data:object,status=200){
    const result=await request.post(service.url,{headers,data});
    expect(result.status(),name+' '+JSON.stringify(Object.keys(data))).toBe(status);
    return result.json();
  }
  async function write(type:string,data:object,id:string=randomUUID(),status=200){
    const current=await call({op:'read',domain:'career'});
    return call({op:'mutate',domain:'career',expectedRevision:current.revision,commandId:randomUUID(),command:{type,data,id}},status);
  }
  return {owner,call,write};
}

export async function prepareCalibration(request:APIRequestContext,service:Service,student:string,career:string){
  const trainer=await localActor(request,service,'train-'+career);
  const editor=await localActor(request,service,'editor-'+career,'editor');
  const reviewer=await localActor(request,service,'reviewer-'+career,'reviewer');
  const publisher=await localActor(request,service,'publisher-'+career,'publisher');
  await trainer.write('consent.set',{purpose:'calibration',enabled:true});
  const ruleId=randomUUID();
  const plan={ruleId,minCases:1,toleratedLoss:0,groups:['pilot'],trainCohort:2029,holdoutCohort:2030,
    forecasts:[trainer.owner,student].map((owner,index)=>({owner,cohort:2029+index,group:'pilot',career,baseline:0.4,candidate:0.8}))};
  const proposal={title:'职业要求更新 '+career,sourceUrl:'https://employer.example.test/protocol-'+career,phase:'career',ruleVersion:'next-'+career,cohort:2031,
    weights:{P:40,C:30,S:20,R:10},...calibrationLabels(plan)};
  await editor.write('calibration.propose',proposal,ruleId);
  await registerCalibration(service.db,plan);
  await trainer.write('outcome.save',{cohort:2029,status:'employed',careerId:career,region:'430100',origin:'external'});
  expect(await evaluateCalibration(service.db,plan)).toEqual({train:1,holdout:0,passed:false});
  return async()=>{
    expect(await evaluateCalibration(service.db,plan)).toEqual({train:1,holdout:1,passed:true});
    await reviewer.write('calibration.review',{},ruleId);
    await publisher.write('calibration.publish',{},ruleId);
    const state=async()=>(await service.db.query('select state from journey_private_v4.rules where id=$1',[ruleId])).rows[0].state;
    expect(await state()).toBe('published');
    return async()=>{await publisher.write('calibration.rollback',{},ruleId);expect(await state()).toBe('rolled-back');};
  };
}

export async function verifyOperations(request:APIRequestContext,service:Service){
  const operator=await localActor(request,service,'operator','operator');
  const period='2030-10';
  await service.db.query("insert into journey_private_v4.calendars values($1,'all',$2)",[period,{cohort:2030,academicStart:'2026-01-01',graduationDay:'2030-06-30',term:'2027年春季',termStart:'2027-02-01',termEnd:'2027-07-01'}]);
  const report=()=>operator.call({op:'report',audience:'operations',period});
  service.clock.at=Date.parse('2030-07-01T00:00:00+08:00');
  expect((await report()).flows.status).toBe('observing');
  const controls=[];
  // Nine consenting controls per path plus each of the two browser students reach ten.
  for(const teacher of [false,true]){
    const careerId=teacher?'school-teacher':'electrical-automation';
    const major=teacher?'汉语言文学':'电气自动化技术',education=teacher?'bachelor':'college';
    for(let index=0;index<10;index++){
      const actor=await localActor(request,service,careerId+'-'+index);
      if(index<9){await actor.write('consent.set',{purpose:'operations',enabled:true});controls.push(actor);}
      await actor.write('profile.save',{careerId,cohort:2030,major,education,term:'2027年春季'});
      await actor.write('outcome.save',{careerId,cohort:2030,region:teacher?'430100':'430200',origin:'external',status:'employed'});
    }
  }
  service.clock.at=Date.parse('2030-11-02T00:00:00+08:00');
  const result=await report();
  expect(result.flows).toMatchObject({cohort:2030,status:'ready',total:20,unknown:0});
  expect(result.flows.rows).toHaveLength(2);
  expect(result.flows.rows).toEqual(expect.arrayContaining([
    expect.objectContaining({career:'electrical-automation',region:'430200',count:10}),
    expect.objectContaining({career:'school-teacher',region:'430100',count:10})]));
  expect(result.groups).toContainEqual({metric:'reportedEmployment',status:'ready',denominator:20,numerator:20,unknown:0});
  const withdrawn=controls[0]!;
  await withdrawn.write('consent.set',{purpose:'operations',enabled:false});
  expect((await report()).flows).toEqual({scope:'all',cohort:2030,status:'suppressed'});
  service.clock.at=null;
}
