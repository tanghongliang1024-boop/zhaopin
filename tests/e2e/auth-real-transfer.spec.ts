import {expect,type Page,type Route} from '@playwright/test';
import {test} from './fixtures/offline-board';
import {confirmAccount,password} from './fixtures/confirm-local-account';

const owner='a03-independent@example.test',other='a03-different@example.test';
const career='electrical-automation',decisionId='two-device-decision';
const read=(page:Page,domain='career')=>page.evaluate(d=>(window as any).GaojiuAccount.journeyV4({op:'read',domain:d}),domain);
const mutate=(page:Page,expectedRevision:number,type:string,data:object,id?:string,domain='career',commandId=crypto.randomUUID())=>
  page.evaluate(async input=>{
    try{return await (window as any).GaojiuAccount.journeyV4(input);}
    catch(error){return {error:(error as any).code};}
  },{op:'mutate',domain,expectedRevision,commandId,command:{type,data,id}});
async function login(page:Page,email:string){
  await page.goto('/journey.html#study');
  await page.evaluate(async({email,password})=>{
    const api=(window as any).GaojiuAccount;await api.ready();if(api.user())await api.signOut();
    await api.signIn(email,password);
  },{email,password});
  await expect.poll(()=>page.evaluate(()=>(window as any).GaojiuAccount.user()?.email)).toBe(email);
}
test('A03: independent sessions repeat exactly one grant, then revoke and switch owners',async({browser,request,page})=>{
  test.setTimeout(90000);
  const secondary=await browser.newContext({baseURL:'http://127.0.0.1:8882'});
  await secondary.route(/^https?:\/\//,r=>new URL(r.request().url()).hostname==='127.0.0.1'?r.continue():r.abort());
  try{
    await confirmAccount(request,page,other);
    await page.evaluate(()=>(window as any).GaojiuAccount.signOut());
    await confirmAccount(request,page,owner);
    const second=await secondary.newPage();await login(second,owner);
    const source={careerIds:[career,'school-teacher'],major:'电气自动化技术',region:'430100',rank:17000};
    const original=await mutate(page,0,'decision.save',source,decisionId,'admissions');
    const revised=await mutate(page,original.revision,'decision.save',{...source,major:'本人新选择',careerIds:['school-teacher']},decisionId,'admissions');
    expect(revised.records.decision.map((v:any)=>v.version)).toEqual([2,1]);
    await mutate(page,revised.revision,'admission.confirm',{school:'隔离测试学院',major:source.major,education:'college',entryMonth:'2026-09',graduationMonth:'2030-06'},'enrolled','admissions');
    const profile=await mutate(page,0,'profile.save',{careerId:career,major:'本人独立填写',term:'2027春'},'my-profile');
    const grant={decisionId,version:1,careerId:career,fields:['major','region']};
    expect((await mutate(second,profile.revision,'transfer.apply',grant)).error).toBe('forbidden');
    const granted=await mutate(page,profile.revision,'consent.set',{purpose:'transfer',enabled:true});
    expect((await mutate(second,granted.revision,'transfer.apply',{...grant,version:2})).error).toBe('validation');
    // Hold both actual HTTP requests at the browser boundary until neither device can
    // obtain the other's response before it has submitted its own original revision.
    let arrivals=0,release!:()=>void;
    const ready=new Promise<void>(resolve=>{release=resolve;});
    const gate=async(route:Route)=>{
      if(route.request().method()==='POST'&&route.request().postDataJSON()?.command?.type==='transfer.apply'){
        if(++arrivals===2)release();
        await ready;
      }
      await route.continue();
    };
    for(const device of [page,second])await device.route('**/api/journey/v4',gate);
    const commands=[crypto.randomUUID(),crypto.randomUUID()] as const;
    const race=await Promise.all([mutate(page,granted.revision,'transfer.apply',grant,undefined,'career',commands[0]),
      mutate(second,granted.revision,'transfer.apply',grant,undefined,'career',commands[1])]);
    for(const device of [page,second])await device.unroute('**/api/journey/v4',gate);
    expect(arrivals).toBe(2);
    expect(race.filter(r=>r.error==='conflict')).toHaveLength(1);
    const winner=race[0].error?1:0,command=commands[winner],copied=race[winner];
    expect(copied.records.transfer).toHaveLength(1);
    expect(copied.records.transfer[0].data).toEqual({decisionId,sourceVersion:1,careerId:career,fields:{major:source.major,region:'430100'}});
    const duplicate=await mutate(second,copied.revision,'transfer.apply',{...grant,fields:['region','major']});
    expect(duplicate.records.transfer).toEqual(copied.records.transfer);
    expect(duplicate.records.profile).toHaveLength(1);
    const reduced=await mutate(page,duplicate.revision,'transfer.apply',{...grant,fields:['major']});
    expect(reduced.records.transfer).toHaveLength(1);
    expect(reduced.records.transfer[0].data.fields).toEqual({major:source.major});
    expect(reduced.records.transfer[0].id).not.toBe(copied.records.transfer[0].id);
    expect((await mutate(second,duplicate.revision,'transfer.apply',grant)).error).toBe('conflict');
    expect((await mutate(page,reduced.revision,'transfer.apply',{...grant,version:2,careerId:'school-teacher'})).records.transfer[0].data.fields.major).toBe('本人新选择');
    const latest=await read(second);
    const revoked=await mutate(second,latest.revision,'consent.set',{purpose:'transfer',enabled:false});
    expect(revoked.records.transfer??[]).toEqual([]);
    const replay=await mutate(page,granted.revision,'transfer.apply',grant,undefined,'career',command);
    expect(replay.consents.transfer).toBe(false);expect(replay.records.transfer??[]).toEqual([]);
    await login(second,owner);
    expect((await read(second)).records.transfer??[]).toEqual([]);
    expect((await read(second)).records.profile[0].data.major).toBe('本人独立填写');
    expect((await read(second,'admissions')).records.decision[1].data.rank).toBe(17000);
    await login(second,other);
    for(const domain of ['career','admissions']){
      const w=await read(second,domain);for(const key of ['transfer','profile','admission','decision'])expect(w.records[key]??[]).toEqual([]);
    }
    await expect(second.locator('body')).not.toContainText('本人独立填写');
  }finally{await secondary.close();}
});

test('A06: signed-in student compares unlike pay periods and accepts one offer without recording employment',async({page,request})=>{
  await confirmAccount(request,page,'a06-offers@example.test');
  await page.goto('/journey.html#jobs');
  const offers=page.getByRole('region',{name:'录用比较'});
  const examples=[
    {title:'长沙跟岗助理',region:'430100',salary:'9800元',period:'month',shift:'轮班'},
    {title:'株洲运维助理',region:'430200',salary:'120000元',period:'year',shift:''}
  ];
  for(const candidate of examples){
    await offers.getByLabel('录用岗位名称').fill(candidate.title);
    await offers.getByLabel('录用工作地').selectOption(candidate.region);
    await offers.getByLabel('录用薪资原文').fill(candidate.salary);
    await offers.getByLabel('薪资周期').selectOption(candidate.period);
    await offers.getByLabel('班次条款').fill(candidate.shift);
    await offers.getByRole('button',{name:'保存录用意向'}).click();
    await expect(offers.getByRole('heading',{name:candidate.title})).toBeVisible();
  }
  const first=offers.getByRole('article').filter({hasText:'长沙跟岗助理'});
  const second=offers.getByRole('article').filter({hasText:'株洲运维助理'});
  await expect(first).toContainText('9800元 · 月薪');await expect(first).toContainText('轮班');
  await expect(second).toContainText('120000元 · 年包');await expect(second).toContainText('班次未明确');
  expect((await read(page)).records.outcome??[]).toEqual([]);
  await second.getByLabel('录用决定').selectOption('accepted');
  await second.getByRole('button',{name:'更新本人决定'}).click();
  await expect.poll(async()=>(await read(page)).records.offer.map((r:{data:{title:string;status:string}})=>[r.data.title,r.data.status]))
    .toEqual([['株洲运维助理','accepted'],['长沙跟岗助理','pending']]);
  await page.reload();
  await expect(second.getByLabel('录用决定')).toHaveValue('accepted');
  await expect(first.getByLabel('录用决定')).toHaveValue('pending');
  expect((await read(page)).records.outcome??[]).toEqual([]);
});
