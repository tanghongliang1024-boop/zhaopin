import {describe, expect, it, vi} from 'vitest';
import {jobsScreen} from '../../src/modules/journey-ui-v4/web/jobs';
import type {FormContext} from '../../src/modules/journey-ui-v4/web/controller';
import type {Entry, JobOption, Workspace} from '../../src/modules/journey-ui-v4/contracts';
import {applyCommand, type PrivateState} from '../../src/modules/journey-store-v4/rules';

const now = '2026-12-15T04:00:00.000Z';
const careerId = 'software-testing';
const target = {careerId, directionId:'qa'};
const sourceUrl = 'https://example.test/notice';
const job: JobOption = {
  id:'software', batch:'autumn', version:'2', careerId, title:'合成测试岗', company:'合成单位',
  location:'长沙', sourceUrl, salary:'9000元/月', shift:'白班', major:'软件工程', certificate:'',
  status:'报名期内', quotes:['设计测试计划', '交付测试报告'],
  inputs:[{key:'experienceMonths', label:'相关经验', value:6}],
  checks:()=>[{label:'相关经验', status:'待核实', detail:'请核实经验月数', priority:'hard', when:'application'}]
};
const profile: Entry = {id:'profile', version:2, data:{
  ...target, term:'秋', major:'合成专业', cohort:2027, education:'vocational-bachelor',
  evidenceRefs:[{id:'report',version:1},{id:'other',version:1},{id:'missing',version:3}]
}};
const material = {id:'report',version:1,title:'合成报告',contribution:'复现并定位问题'};
const grant: Entry = {id:'grant',version:1,data:{
  ...target, profileId:'profile',profileVersion:2,evidence:[material],evidenceRefs:[{id:'report',version:1}]
}};
const application: Entry = {id:'a',version:2,data:{
  title:'本人登记的外部岗位', origin:'external', stage:'已投递', careerId
}};
function form(values: Record<string,string>){
  const f = new FormData();
  for(const [k,v] of Object.entries(values)) f.set(k,v);
  return f;
}
function setup(items: JobOption[] = [job]) {
  const records: Workspace['records'] = {};
  const write = vi.fn<FormContext['write']>().mockResolvedValue(true);
  const confirm = vi.fn<FormContext['confirm']>().mockReturnValue(true);
  const jobs = vi.fn<FormContext['svc']['jobs']>(()=>({items,coverage:'partial',reason:'只列出已核对的岗位'}));
  const say = vi.fn<FormContext['say']>();
  const blocked = () => {throw Error('Unexpected external dependency');};
  let n = 0;
  const c:FormContext = {
    page:'jobs', owner:'synthetic', features:{recommendations:false,transfer:true,notifications:false,schoolReports:false},
    policy:{admissions:null,study:null,career:null},
    view:{careerId,cohort:2027,region:'',otherRegion:'',skillTerm:'',majorText:'',majorLevel:'college',majorCode:''},
    work:{career:{revision:0,records,consents:{},roles:[],opportunities:[],notifications:[]}},
    svc:{
      id:()=> 'new-'+ (++n),now:()=>new Date(now),jobs,admissions:blocked,policy:blocked,features:blocked,
      atlas:{version:'synthetic',cities:[],careers:[],majors:[],sources:[],exploreMajor:blocked,
        regions:[{code:'430100',name:'长沙',province:'湖南'}]},
      account:{ready:blocked,user:blocked,subscribe:blocked,login:blocked,rpc:blocked}
    },
    askLogin:()=> '合成登录提示',login:blocked,read:blocked,active:blocked,currentTicket:blocked,request:blocked,
    write,confirm,say,render:vi.fn()
  };
  const screen = jobsScreen();
  const click = async (action:string,id='')=>screen.click!(c,action,id);
  const change = (k:string,v:string)=>screen.change!(c,k,v);
  const submit = async (action:string,data:Record<string,string>)=>screen.submit!(c,action,form(data));
  const choose = (j=job)=>click('choose-job',JSON.stringify([j.id,j.batch,j.version]));
  const render = ()=>screen.render(c);
  return {c,records,write,confirm,jobs,say,click,change,submit,choose,render,screen};
}

describe('G1 | job selection and risk warnings',()=>{
  it('uses the same city, career, cohort and instant in both search orders, paginates and resets on change',async()=>{
    const items = Array.from({length:49},(_,i)=>({...job,id:'j'+i,title:'第'+(i+1)+'个岗位'}));
    const {change,render,click,jobs} = setup(items);
    change('job-career','electrical-automation');
    change('job-city','430100');
    change('job-year','2028');
    const first = render();
    expect(first.indexOf('name="job-career"')).toBeLessThan(first.indexOf('name="job-city"'));
    expect(first).toContain('第48个岗位');
    expect(first).not.toContain('第49个岗位');
    expect(jobs).toHaveBeenLastCalledWith('electrical-automation','430100',2028,now);
    await click('jobs-next');
    expect(render()).toContain('第49个岗位');
    expect(render()).not.toContain('第48个岗位');
    await click('jobs-prev');
    expect(render()).toContain('第48个岗位');
    await click('jobs-next');
    change('job-order','city');
    const second = render();
    expect(second.indexOf('name="job-city"')).toBeLessThan(second.indexOf('name="job-career"'));
    expect(second).toContain('第 1 / 2 页');
    const titles = (html:string)=>Array.from(html.matchAll(/<h3>(第\d+个岗位)<\/h3>/g),m=>m[1]);
    expect(titles(second)).toHaveLength(48);
    expect(titles(second)).toEqual(titles(first));
    expect(jobs).toHaveBeenLastCalledWith('electrical-automation','430100',2028,now);
  });

  it('keeps the preview public, hides private records and refuses an obsolete revision key',async()=>{
    const {c,choose,records,click,write,render} = setup();
    c.owner='';
    records.application=[application];
    await choose({...job,version:'1'});
    expect(render()).not.toContain('aria-label="所选岗位"');
    await choose();
    await click('job-warning');
    const html = render();
    expect(html).toContain('合成登录提示');
    expect(html).toContain('相关经验 · 待核实');
    expect(html).not.toContain('本人登记的外部岗位');
    expect(html).not.toContain('data-form="job-apply"');
    expect(write).not.toHaveBeenCalled();
  });

  it('rejects invalid experience months and custom weights without writing any private record',async()=>{
    const {choose,submit,c,render,write} = setup();
    c.features.recommendations=true;
    await choose();
    await expect(submit('requirements',{'fact-experienceMonths':'-1'})).rejects.toThrow('非负数');
    await expect(submit('stage-weights',{mode:'custom',P:'10',C:'10',S:'10',R:'10'})).rejects.toThrow('合计 100%');
    await submit('stage-weights',{mode:'custom',P:'80',C:'10',S:'5',R:'5'});
    expect(render()).toContain('岗位 · 80%');
    expect(render()).toContain('本批报名条件待核实');
    expect(write).not.toHaveBeenCalled();
  });

  it.each([[true,'yes',true],[false,'yes',false],[true,'',false]] as const)(
    'records a replacement only after saving the new application and confirming the change (saved=%s, checked=%s)',
    async(saved,checked,recorded)=>{
      const other = {...job,id:'other',title:'另一岗位'};
      const {choose,click,submit,write} = setup([job,other]);
      await choose();
      await click('job-warning');
      expect(write).toHaveBeenCalledWith('career',{type:'warning.seen',id:'new-1',
        data:expect.objectContaining({objectId:'software',context:'career',category:'job-requirements'})});
      await choose(other);
      write.mockResolvedValueOnce(saved);
      await submit('job-apply',{stage:'已投递','risk-change':checked});
      expect(write).toHaveBeenNthCalledWith(2,'career',expect.objectContaining({type:'application.save',
        data:expect.objectContaining({jobId:'other'})}));
      expect(write).toHaveBeenCalledTimes(recorded?3:2);
      if(recorded) expect(write).toHaveBeenLastCalledWith('career',{type:'choice.change',id:'new-3',
        data:{objectId:'software',context:'career',warningId:'new-1',replacementId:'other'}});
    });
});

describe('G2 | applications and the student-selected primary job',()=>{
  it('records the exact selected batch, revision, terms and city, but does not duplicate this batch',async()=>{
    const {records,change,choose,submit,write,say} = setup();
    records.application=[{id:'previous',version:1,data:{jobId:job.id,origin:'internal',batch:'spring'}}];
    change('job-city','430100');
    await choose();
    await submit('job-apply',{stage:'待投递',reason:' 专业对口 ',verified:'yes'});
    expect(write).toHaveBeenCalledWith('career',{type:'application.save',id:'new-1',data:{
      stage:'待投递',reason:'专业对口',careerId,directionId:'',jobId:'software',batch:'autumn',version:'2',
      title:'合成测试岗',sourceUrl,origin:'internal',region:'430100',
      terms:{quotes:['设计测试计划','交付测试报告'],location:'长沙',company:'合成单位',salary:'9000元/月',shift:'白班'}
    }});
    records.application.unshift({id:'current',version:1,data:{origin:'internal',jobId:job.id,batch:job.batch,version:'1'}});
    await submit('job-apply',{stage:'已投递'});
    expect(write).toHaveBeenCalledTimes(1);
    expect(say).toHaveBeenCalledWith(expect.stringContaining('已有本批次'));
  });

  it('records a separate self-reported external application without accepting fabricated verification or profile fields',async()=>{
    const {submit,write} = setup();
    await submit('external-apply',{title:' 质控岗 ',careerId,stage:'已投递',sourceUrl,batch:'',region:'430100',
      profileId:'private',verified:'true',origin:'internal'});
    expect(write.mock.calls).toEqual([['career',{type:'application.save',id:'new-1',
      data:{title:'质控岗',careerId,stage:'已投递',sourceUrl,region:'430100',origin:'external'}}]]);
  });

  it('updates only the stage of the latest version, leaving historical and grant snapshots to the service',async()=>{
    const {records,submit,write} = setup();
    records.application=[{...application,data:{...application.data,applicationSnapshot:{version:'v1'},
      provenance:'student-confirmed-preview',growthSource:{privateText:'不可复制'},profileId:'profile',profileVersion:2}},
      {id:'a',version:1,data:{title:'旧版'}}];
    await submit('update-application',{id:'a',stage:'面试',title:'不应改名'});
    expect(write.mock.calls).toEqual([['career',{type:'application.save',id:'a',data:{
      title:'本人登记的外部岗位',origin:'external',stage:'面试',careerId
    }}]]);
  });

  it.each(['offer-status','update-application'])('rejects a stale %s form instead of creating a record',async action=>{
    const {submit,write} = setup();
    await expect(submit(action,{id:'missing',stage:'笔试',status:'accepted'})).rejects.toThrow('记录已更新');
    expect(write).not.toHaveBeenCalled();
  });

  it('offers only submitted applications as primary, displays the confirmed snapshot and allows removal',async()=>{
    const {records,render,submit,write,say} = setup();
    records.application=[application,{id:'p',version:2,data:{stage:'待投递',title:'尚未提交'}},
      {id:'p',version:1,data:{stage:'已投递',title:'历史提交'}}];
    const choices = render().split('data-form="primary"')[1]!.split('</form>')[0]!;
    expect(choices).toContain('本人登记的外部岗位');
    expect(choices).not.toContain('尚未提交');
    expect(choices).not.toContain('历史提交');
    await submit('primary',{applicationId:''});
    expect(say).toHaveBeenCalledWith('当前暂未指定主求职岗位。');
    expect(write).not.toHaveBeenCalled();
    await submit('primary',{applicationId:'a'});
    records.primary=[{id:'main',version:1,data:{applicationId:'a',title:'确认时岗位',applicationVersion:2,
      careerId,jobVersion:'notice-v2',batch:'autumn'},createdAt:now}];
    const summary = render().split('aria-label="本人确认的主求职岗位"')[1]!.split('</section>')[0]!;
    for (const fact of ['确认时岗位','notice-v2','autumn',now,'<dt>申请记录版本</dt><dd>2</dd>']) expect(summary).toContain(fact);
    await submit('primary',{applicationId:''});
    expect(write.mock.calls).toEqual([
      ['career',{type:'primary.save',id:'new-1',data:{applicationId:'a'}}],
      ['career',{type:'primary.remove',id:'main',data:{}}]
    ]);
  });
});

describe('G1/G2 | optional growth transfer and resume excerpts',()=>{
  it.each(['yes',''])('requests only expressly selected evidence from the exact career, direction and version (%s)',async include=>{
    const {records,choose,change,submit,write} = setup();
    records.profile=[profile];
    records.evidence=[
      {id:'report',version:2,data:target},{id:'report',version:1,data:target},
      {id:'other',version:1,data:{...target,directionId:'other'}},
      {id:'missing',version:3,data:{...target,careerId:'electrical-automation'}}
    ];
    await choose();
    change('job-profile','profile@2');
    await submit('growth-use',{include});
    expect(write.mock.calls).toEqual([['career',{type:'growth.use',data:{...target,profileId:'profile',profileVersion:2,
      evidenceRefs:include?[{id:'report',version:1}]:[]}}]]);
  });

  it('does not transfer an unrelated job grant and rejects a preview without chosen material',async()=>{
    const {records,choose,change,submit,render,write} = setup();
    records.profile=[profile];
    records.jobGrowth=[{...grant,data:{...grant.data,profileVersion:1}}];
    await choose();
    change('job-profile','profile@2');
    expect(render()).not.toContain('合成报告');
    await expect(submit('resume-preview',{quote:'99',evidence:'report'})).rejects.toThrow('请先勾选');
    await submit('job-apply',{stage:'已投递'});
    expect(write.mock.calls[0]![1].data).not.toHaveProperty('profileId');
    expect(write.mock.calls[0]![1].data).not.toHaveProperty('profileVersion');
  });

  it('builds an editable excerpt from only selected quotes and authorized work and removes it on revocation',async()=>{
    const {records,choose,change,submit,render,write,click,confirm} = setup();
    records.profile=[profile];
    records.jobGrowth=[grant];
    await choose();
    change('job-profile','profile@2');
    expect(render()).toContain('合成报告');
    await submit('resume-preview',{quote:'1',evidence:'report'});
    const excerpt = render().split('<textarea name="resume-text">')[1]!.split('</textarea>')[0];
    expect(excerpt).toEqual('岗位原文　交付测试报告\n本人成果　合成报告　复现并定位问题\n岗位来源　'+sourceUrl);
    expect(write).not.toHaveBeenCalled();
    await submit('job-apply',{stage:'已投递'});
    expect(write).toHaveBeenCalledWith('career',expect.objectContaining({type:'application.save',
      data:expect.objectContaining({profileId:'profile',profileVersion:2,directionId:'qa'})}));
    confirm.mockReturnValueOnce(false);
    await click('revoke-growth');
    expect(render()).toContain('name="resume-text"');
    await click('revoke-growth');
    expect(write.mock.calls).toHaveLength(2);
    expect(write).toHaveBeenLastCalledWith('career',{type:'growth.revoke',data:{}});
    expect(render()).not.toContain('name="resume-text"');
    expect(render()).not.toContain('合成报告');
  });

  it('drops a late growth response after a different job was selected',async()=>{
    const other = {...job,id:'next',title:'第二个岗位'};
    const {records,choose,change,submit,render,write} = setup([job,other]);
    records.profile=[profile];
    await choose();
    change('job-profile','profile@2');
    let resolve!: (saved:boolean)=>void;
    write.mockReturnValueOnce(new Promise<boolean>(done=>{resolve=done;}));
    const pending = submit('growth-use',{include:'yes'});
    expect(write).toHaveBeenCalledOnce();
    await choose(other);
    records.jobGrowth=[grant];
    resolve(true);
    await pending;
    expect(render()).toContain('aria-label="所选岗位"');
    expect(render()).not.toContain('合成专业');
    expect(render()).not.toContain('合成报告');
  });

  it('uses returned growth facts only for the active selection and clears local state on an owner reset',async()=>{
    const {records,choose,change,submit,render,write,screen,c} = setup();
    records.profile=[profile];
    await choose();
    change('job-profile','profile@2');
    expect(render()).not.toContain('合成专业');
    write.mockImplementationOnce(async()=>{records.jobGrowth=[grant];return true;});
    await submit('growth-use',{include:'yes'});
    expect(render()).toContain('value="合成专业"');
    expect(render()).toContain('value="vocational-bachelor" selected');
    await submit('resume-preview',{evidence:'report'});
    expect(render()).toContain('复现并定位问题');
    c.owner='another';
    c.work={};
    screen.clear();
    expect(render()).not.toContain('aria-label="所选岗位"');
    await choose();
    expect(render()).not.toContain('合成专业');
    expect(render()).not.toContain('复现并定位问题');
  });
});

describe('G2/G3 | offers and destinations',()=>{
  it.each([['a','internal'],['','external']])('records an offer for "%s" as pending, independent of joining',async(applicationId,origin)=>{
    const {submit,write,records} = setup();
    records.application=[application];
    const terms = {title:'测试岗',employer:'合成企业',region:'430100',salary:'9000元',salaryPeriod:'month',
      benefits:'通勤车',shift:'白班',expiresAt:'2026-12-31'};
    await submit('offer',{...terms,applicationId,status:'accepted'});
    expect(write.mock.calls).toEqual([['career',{type:'offer.save',id:'new-1',data:{
      ...terms,origin,status:'pending',...(applicationId?{applicationId}:{})
    }}]]);
  });

  it.each(['accepted','declined'])('changes only the offer decision to %s and leaves employment unconfirmed',async status=>{
    const {records,submit,write} = setup();
    records.offer=[{id:'o',version:1,data:{status:'pending',title:'合成录用',salaryPeriod:'year'}}];
    await submit('offer-status',{id:'o',status,title:'伪造'});
    expect(write.mock.calls).toEqual([['career',{type:'offer.save',id:'o',data:{status,title:'合成录用',salaryPeriod:'year'}}]]);
  });

  it('records the actual destination, not the search filters, and reuses the saved outcome id on correction',async()=>{
    const {change,submit,write,records} = setup();
    change('job-year','2029');
    change('job-city','420100');
    records.application=[application];
    records.outcome=[{id:'prior',version:1,data:{status:'seeking'}}];
    const employment = {status:'employed',careerId,region:'430100',month:'2027-06',origin:'internal',applicationId:'a'};
    await submit('outcome',{...employment,cohort:'2027'});
    expect(write.mock.calls).toEqual([['career',{type:'outcome.save',id:'prior',data:{...employment,cohort:2027}}]]);
  });

  it.each(['seeking','other'])('discards stale destination details when changing to %s and does not infer cohort',async status=>{
    const {change,submit,write} = setup();
    change('job-year','2028');
    await submit('outcome',{status,careerId,region:'430100',month:'2027-06',origin:'external',applicationId:'a'});
    expect(write.mock.calls).toEqual([['career',{type:'outcome.save',id:'new-1',data:{status}}]]);
  });

  it.each([['withdraw-outcome','outcome.withdraw'],['remove-offer','offer.remove']])(
    'waits for confirmation before %s and targets just the selected record',async(action,type)=>{
      const {confirm,click,write} = setup();
      confirm.mockReturnValueOnce(false);
      await click(action,'record');
      expect(write).not.toHaveBeenCalled();
      await click(action,'record');
      expect(write.mock.calls).toEqual([['career',{type,id:'record'}]]);
    });
});

describe('G2/G3 | authoritative in-memory command rules',()=>{
  function initial():PrivateState {
    return {records:{},consents:{operations:false,school:false,calibration:false,transfer:false},roles:[],opportunities:[]};
  }
  it('locks the original application snapshot, freezes primary confirmation, then clears it upon reverting to planned',()=>{
    const state=initial();
    const save = (stage:string)=>applyCommand('career',{type:'application.save',id:'a',
      data:{...application.data,stage}},state,'unused',undefined,now);
    const primary = ()=>applyCommand('career',{type:'primary.save',data:{applicationId:'a'}},state,'main',undefined,now);
    state.records=save('待投递').records;
    expect(primary).toThrow('Confirm the latest submitted application first');
    state.records=save('已投递').records;
    state.records=primary().records;
    for(const stage of ['笔试','面试','已获录用','已结束']) state.records=save(stage).records;
    expect(state.records.primary).toEqual([{id:'main',version:1,createdAt:now,data:expect.objectContaining({
      applicationId:'a',applicationVersion:2,careerId,title:'本人登记的外部岗位'
    })}]);
    expect(state.records.application![0]!.version).toBe(6);
    expect(state.records.application![0]!.data.applicationSnapshot).toMatchObject({origin:'external',provenance:'student-confirmed-preview'});
    expect(save('待投递').records.primary).toEqual([]);
  });

  it('rejects inconsistent or nonexistent application links, and withdrawal leaves applications intact',()=>{
    const state=initial();
    state.records.application=[application];
    const outcome=(origin:string,applicationId:string)=>applyCommand('career',{type:'outcome.save',
      data:{origin,applicationId,status:'employed',careerId,region:'430100'}},state,'out',undefined,now);
    expect(()=>outcome('external','a')).toThrow('Unknown or inconsistent application');
    expect(()=>outcome('internal','other')).toThrow('Unknown or inconsistent application');
    state.records=outcome('internal','a').records;
    const {records}=applyCommand('career',{type:'outcome.withdraw',id:'out'},state,'unused',undefined,now);
    expect(records.outcome).toEqual([]);
    expect(records.application).toEqual([application]);
  });

  it('rejects cross-version evidence and removes only the authorized copies from applications on revocation',()=>{
    const state=initial();
    state.records.profile=[profile];
    state.records.evidence=[1,2].map(version=>({id:material.id,version,
      data:{...target,title:material.title,contribution:material.contribution,note:'私人补充'}}));
    const use = (version:number)=>applyCommand('career',{type:'growth.use',data:{
      ...target,profileId:'profile',profileVersion:2,evidenceRefs:[{id:'report',version}]
    }},state,'grant',undefined,now);
    expect(()=>use(2)).toThrow('Evidence does not belong to this profile version');
    state.records=use(1).records;
    expect(state.records.jobGrowth![0]!.data.evidence).toEqual([material]);
    const apply = (profileVersion:number)=>applyCommand('career',{type:'application.save',id:'a',
      data:{...application.data,...target,profileId:'profile',profileVersion}},state,'unused',undefined,now);
    expect(()=>apply(1)).toThrow('A matching growth profile grant is required');
    state.records=apply(2).records;
    expect(state.records.application![0]!.data.growthSource).toMatchObject({grantId:'grant',evidence:[material]});
    const {records}=applyCommand('career',{type:'growth.revoke'},state,'unused',undefined,now);
    expect(records.jobGrowth).toBeUndefined();
    expect(records.evidence).toEqual(state.records.evidence);
    const saved = records.application![0]!.data;
    expect(saved).toMatchObject({stage:'已投递',title:'本人登记的外部岗位'});
    for(const key of ['profileId','profileVersion','growthSource']) expect(saved).not.toHaveProperty(key);
  });
});
