import {readFileSync} from 'node:fs';
import {JSDOM, VirtualConsole} from 'jsdom';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {mountPublic, type PublicActions} from '../../src/modules/graduate-ui/web/public';
import {mountPrivate, type Services} from '../../src/modules/graduate-ui/web/private';
import {coverageReport} from '../../src/modules/graduate-ui/web/coverage-report';
import {atlasJobs} from '../../src/modules/career-atlas-v4';

const page = readFileSync(new URL('../../graduate.html',import.meta.url),'utf8');
const now = ()=>new Date('2026-12-07T04:00:00Z');
const jobId = 'cmie-cs-automation-2027';
const batch = '中机国际2027届校园招聘';
const careerId = 'electrical-automation';
const automation = atlasJobs.find(j=>j.id===jobId && j.batch===batch)!;
const recorded = {id:'app1',jobId,batch,attempt:1,stage:'待投递'};
const empty = {revision:4,applications:[],growthLink:null,statsConsent:false,firstIntent:null,outcome:null};
const cleanup: (()=>void)[]=[];
afterEach(()=>{
  for(const close of cleanup.splice(0).reverse()) close();
  vi.unstubAllGlobals();
});

function dom(query=''){
  const errors:Error[]=[];
  const console = new VirtualConsole();
  console.on('jsdomError',err=>errors.push(err));
  const {window} = new JSDOM(page,{url:'https://example.test/graduate.html'+query,virtualConsole:console,pretendToBeVisual:true});
  const doc=window.document;
  vi.stubGlobal('FormData',window.FormData);
  cleanup.push(()=>{window.close();expect(errors).toEqual([]);});
  function el<T extends HTMLElement=HTMLElement>(selector:string){
    const node=doc.querySelector<T>(selector);
    if(!node)throw Error('Missing control: '+selector);
    return node;
  }
  const fire=(selector:string,name:string)=>el(selector).dispatchEvent(new window.Event(name,{bubbles:true,cancelable:true}));
  function set(selector:string,value:string,event='change'){
    const field=el<HTMLInputElement|HTMLSelectElement>(selector);
    field.value=value;
    expect(field.value).toBe(value);
    fire(selector,event);
  }
  const click=(selector:string)=>el(selector).click();
  return {doc,window,el,set,click,fire};
}
function browse(query=''){
  const ui=dom(query);
  const actions:PublicActions={
    view:vi.fn(),add:vi.fn(),locateGrowth:vi.fn(),confirmTask:vi.fn(),
    taskRequirement:key=>key==='electrical-automation:electrical-drawing:foundation'
      ? {careerId,requirementId:'electrical-drawing'} : undefined
  };
  const panel=mountPublic(ui.doc,actions,now);
  cleanup.push(panel.dispose);
  const ids=()=>Array.from(ui.doc.querySelectorAll<HTMLElement>('[data-job-id]'),n=>n.dataset.jobId);
  return {...ui,actions,panel,ids};
}

describe('V3 R01–R05 | public job workspace',()=>{
  it('restores the named FDE direction, searches without case sensitivity, and clears the direction on a career switch',()=>{
    const {set,ids,el}=browse('?career=ai-forward-deployed-engineer&cohort=2027');
    expect(el<HTMLSelectElement>('#v3-career').value).toBe('ai-application');
    expect(el<HTMLSelectElement>('#v3-direction').value).toBe('ai-forward-deployed-engineer');
    expect(el('#v3-results a').getAttribute('href')).toBe('./index.html#positions?career=ai-application');
    set('#v3-condition',' fDe ','input');
    expect(ids()).toContain('ztccloud-2027-fde');
    set('#v3-career','electrical-automation');
    expect(el('#v3-direction-label').hidden).toBe(true);
    expect(el<HTMLSelectElement>('#v3-direction').value).toBe('');
    expect(ids()).not.toContain('ztccloud-2027-fde');
  });

  it('keeps only actual workplaces and open graduate roles, independently of filter order and the cohort in a link',()=>{
    const {ids,el,set,click,doc}=browse('?career=electrical-automation&region=430100&cohort=2030');
    expect(el<HTMLSelectElement>('#v3-cohort').value).toBe('2030');
    set('#v3-kind','graduate');
    click('#v3-open');
    expect(ids()).not.toContain(jobId);
    set('#v3-cohort','2027');
    const before=ids();
    expect(before).toContain(jobId);
    expect(el('[data-job-id="cmie-cs-automation-2027"] a').getAttribute('href'))
      .toBe('https://jiuye.uestc.edu.cn/career/recruitment/online/fy7cliakkh6p');
    set('#v3-career','');
    set('#v3-province','湖北');
    expect(doc.querySelector('#v3-region option[value="430100"]')).toBeNull();
    expect(el<HTMLSelectElement>('#v3-region').value).toBe('');
    set('#v3-province','');
    set('#v3-region','430100');
    set('#v3-career',careerId);
    expect(ids()).toEqual(before);
    set('#v3-kind','experienced');
    expect(ids()).not.toContain(jobId);
  });

  it('paginates without losing the first page, distinguishes incomplete coverage and leaves the first click intact on blur',()=>{
    const {ids,click,set,el,fire}=browse();
    const first=ids();
    expect(first).toHaveLength(18);
    click('[data-more]');
    expect(ids()).toHaveLength(36);
    expect(ids().slice(0,18)).toEqual(first);
    set('#v3-condition','不存在的合成岗位xyz','input');
    expect(ids()).toEqual([]);
    expect(el('#v3-results').textContent).toContain('盘点未完成');
    expect(el('#v3-results').textContent).not.toContain('已核验可投 0 条');
    set('#v3-condition','中机国际','input');
    const button=el('[data-job-id="cmie-cs-automation-2027"] [data-action="detail"]');
    fire('#v3-condition','change');
    expect(button.isConnected).toBe(true);
    button.click();
    expect(el('#v3-detail').textContent).toContain('自动化工程师（长沙）');
  });

  it('compares two jobs from one notice, removes just one and routes add to the other job and batch',()=>{
    const {el,click,set,actions,panel,doc}=browse();
    set('#v3-condition','杭州众控','input');
    click('[data-job-id="zime-10411-1"] [data-action="pick"]');
    click('[data-job-id="zime-10411-2"] [data-action="pick"]');
    expect(doc.querySelectorAll('#v3-compare th[scope=col]')).toHaveLength(2);
    const table=el('#v3-compare').textContent;
    for(const text of ['班次','届别','工作地','薪资口径','低压电工作业证优先','杭州、海宁（嘉兴）']) expect(table).toContain(text);
    click('#v3-compare [data-action="pick"]');
    expect(doc.querySelectorAll('#v3-compare th[scope=col]')).toHaveLength(1);
    expect(el('#v3-compare').textContent).not.toContain('洁净暖通实施工程师助理');
    expect(actions.add).not.toHaveBeenCalled();
    click('#v3-compare [data-action="add"]');
    expect(actions.add).toHaveBeenCalledWith(expect.objectContaining({id:'zime-10411-2',batch:'杭州众控2027届招聘'}));
    panel.clearPrivate(true);
    expect(doc.querySelector('#v3-compare table')).toBeNull();
    panel.dispose();
    click('[data-job-id="zime-10411-1"] [data-action="detail"]');
    expect(actions.view).not.toHaveBeenCalled();
  });

  it('requires both matching growth evidence and an explicit gap before offering a task, and wipes private facts on exit',()=>{
    const {el,set,click,actions,panel,doc,fire}=browse();
    set('#v3-condition','洁净暖通','input');
    click('[data-job-id="zime-10411-1"] [data-action="detail"]');
    expect(actions.view).toHaveBeenCalledWith(expect.objectContaining({id:'zime-10411-1'}));
    expect(el('#v3-detail').textContent).toContain('招聘人数5');
    click('[data-growth]');
    expect(actions.locateGrowth).toHaveBeenCalledOnce();
    const selection={careerId,facts:{},evidence:['合成作品'],tasks:[{key:'task-1',label:'识图练习',requirementId:'electrical-drawing'}]};
    panel.setEvidence(selection);
    expect(doc.querySelector('[data-task]')).toBeNull();
    set('[data-fact="electrical-drawing"]','false');
    fire('[data-facts]','submit');
    expect(el('#v3-detail').textContent).toContain('有明确缺口');
    expect(actions.confirmTask).not.toHaveBeenCalled();
    click('[data-task="task-1"]');
    expect(actions.confirmTask).toHaveBeenCalledWith('task-1');
    panel.setEvidence({...selection,careerId:'software-testing'});
    expect(doc.querySelector('[data-task]')).toBeNull();
    expect(el('#v3-detail').textContent).not.toContain('合成作品');
    panel.clearPrivate(false);
    expect(el<HTMLSelectElement>('[data-fact="electrical-drawing"]').value).toBe('');
    panel.clearPrivate(true);
    expect(el('#v3-detail').hidden).toBe(true);
  });
});

function workspace(initial: Record<string,unknown>={},owner:string|null='alpha'){
  const ui=dom();
  const rpc=vi.fn<Services['rpc']>().mockResolvedValue({...empty,...initial});
  const signInUI=vi.fn(),unsubscribe=vi.fn();
  let session!:Parameters<Services['account']['subscribe']>[0];
  const user=()=>owner?{id:owner}:null;
  const ready=Promise.resolve();
  const choices=vi.fn<Services['choices']>().mockResolvedValue([{careerId,revision:3,label:'合成目标 3'},{careerId,revision:4,label:'合成目标 4'}]);
  const evidence=vi.fn<Services['evidence']>().mockResolvedValue({facts:{},evidence:['选定版本作品'],tasks:[]});
  const confirmTask=vi.fn<Services['confirmTask']>().mockResolvedValue(undefined);
  let n=0;
  const svc:Services={
    account:{user,signInUI,ready:()=>ready,subscribe(fn){session=fn;return unsubscribe;}},
    now,id:()=> 'command-'+ ++n,rpc,choices,evidence,confirmTask,
    legacy:()=>[{key:'old',title:'旧岗位',company:'合成单位',stage:'笔试',
      candidates:[{jobId,batch},{jobId,batch:'另一批'}]}]
  };
  const display=vi.fn(),clear=vi.fn(),compare=vi.fn(),show=vi.fn();
  const panel=mountPrivate(ui.doc,svc,display,clear,compare,show);
  cleanup.push(panel.dispose);
  function switchOwner(next:string|null){owner=next;session(user());}
  const lastCall=async()=>{await rpc.mock.results.at(-1)!.value;};
  const loaded=async()=>{await ready;await lastCall();expect(ui.el('#v3-outcome')).toBeDefined();};
  return {...ui,rpc,panel,loaded,lastCall,ready,signInUI,unsubscribe,display,clear,compare,show,switchOwner,choices,evidence,confirmTask};
}

describe('V3 R06–R10 | private actions with isolated RPC and account ports',()=>{
  it('requires a second confirmation after guest login and disposes account and DOM handlers',async()=>{
    const {panel,ready,signInUI,switchOwner,lastCall,show,rpc,unsubscribe,click}=workspace({},null);
    await ready;
    panel.add(automation);
    expect(signInUI).toHaveBeenCalledOnce();
    expect(rpc).not.toHaveBeenCalled();
    switchOwner('alpha');
    await lastCall();
    expect(show).toHaveBeenCalledWith(automation);
    expect(rpc.mock.calls).toEqual([['read_job_workspace_v3',{}]]);
    panel.add(automation);
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',{
      p_expected_revision:4,p_command_id:'command-1',p_command:{type:'application.add',jobId,batch}
    });
    panel.dispose();
    expect(unsubscribe).toHaveBeenCalledOnce();
    click('[data-consent]');
    expect(rpc).toHaveBeenCalledTimes(2);
  });

  it('opens the matching comparison and confirms current terms only for an explicitly submitted application',async()=>{
    const {loaded,set,click,fire,compare,rpc,el,lastCall}=workspace({applications:[recorded]});
    await loaded();
    click('[data-compare-app]');
    expect(compare).toHaveBeenCalledWith(expect.objectContaining({id:jobId,batch}));
    expect(el('[data-app]').textContent).toContain('申请时条款未留存');
    set('[name=stage]','已投递');
    set('[name=reason]',' 合成理由 ');
    set('[name=intent]','430100');
    click('[name=current]');
    fire('form[data-change]','submit');
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{
      type:'application.update',id:'app1',stage:'已投递',reason:'合成理由',interviewAt:'',intent:'430100',
      confirmCurrent:true,version:'2026-12-03.1'
    }}));
    await lastCall();
    click('[data-again]');
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{
      type:'application.add',jobId,batch,again:true
    }}));
  });

  it.each([['面试',true],['已投递',false]] as const)(
    'does not confirm current terms for stage %s and checkbox %s',async(stage,checked)=>{
      const {loaded,set,click,fire,rpc,lastCall}=workspace({applications:[recorded]});
      await loaded();
      set('[name=stage]',stage);
      if(checked)click('[name=current]');
      fire('form[data-change]','submit');
      expect(rpc).toHaveBeenCalledTimes(2);
      const [endpoint,args]=rpc.mock.calls[1]!;
      expect(endpoint).toBe('mutate_job_workspace_v3');
      expect(args.p_command).toMatchObject({type:'application.update',id:'app1',stage});
      expect(args.p_command).not.toHaveProperty('confirmCurrent');
      expect(args.p_command).not.toHaveProperty('version');
      await lastCall();
    });

  it('keeps historical terms separate and links only the selected legacy batch',async()=>{
    const snapshot={applicationTermsRetained:true,growthRevoked:true,terms:{location:'历史地点',version:'历史版本'}};
    const {loaded,click,el,set,doc,rpc}=workspace({applications:[{...recorded,snapshot}]});
    await loaded();
    expect(el('[data-app]').textContent).toContain('历史地点');
    expect(el('[data-app]').textContent).toContain('历史版本');
    expect(el('[data-app]').textContent).toContain('关联材料已撤回');
    expect(doc.querySelector('[name=current]')).toBeNull();
    click('[data-link-old]');
    expect(rpc).toHaveBeenCalledTimes(1);
    set('[data-old-select]','1');
    click('[data-link-old]');
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{
      type:'legacy.link',legacyKey:'old',jobId,batch:'另一批'
    }}));
  });

  it('saves the initial intent once and keeps the confirmed value read-only after synchronization',async()=>{
    const {loaded,set,fire,el,rpc,lastCall}=workspace();
    await loaded();
    rpc.mockResolvedValueOnce({...empty,revision:5,firstIntent:'430100'});
    set('[data-intent] [name=region]','430100');
    fire('[data-intent]','submit');
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({
      p_command:{type:'intent.save',region:'430100'}
    }));
    expect(el<HTMLSelectElement>('[data-intent] select').disabled).toBe(true);
    expect(el<HTMLSelectElement>('[data-intent] select').value).toBe('430100');
  });

  it('saves an external destination and requires a second click before withdrawal',async()=>{
    const {loaded,set,fire,el,rpc,click,lastCall}=workspace();
    await loaded();
    fire('#v3-outcome','submit');
    expect(el('#v3-message').textContent).toContain('请选择去向状态');
    expect(rpc).toHaveBeenCalledTimes(1);
    const outcome={status:'employed',workRegion:'440100',month:'2027-07',source:'external',employer:'合成单位'};
    rpc.mockResolvedValueOnce({...empty,outcome,revision:5});
    for(const [name,value] of Object.entries(outcome)) set('#v3-outcome [name='+name+']',value);
    expect(el('[data-employed]').hidden).toBe(false);
    fire('#v3-outcome','submit');
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{type:'outcome.save',...outcome}}));
    click('[data-withdraw]');
    click('[data-cancel-withdraw]');
    expect(rpc).toHaveBeenCalledTimes(2);
    click('[data-withdraw]');
    click('[data-confirm-withdraw]');
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_expected_revision:5,p_command:{type:'outcome.withdraw'}}));
  });

  it('drops hidden employer data when a previously employed student reports seeking work',async()=>{
    const {loaded,el,set,fire,rpc}=workspace({outcome:{status:'employed',workRegion:'430100',employer:'不应继续提交'}});
    await loaded();
    set('#v3-outcome [name=status]','seeking');
    expect(el('[data-employed]').hidden).toBe(true);
    fire('#v3-outcome','submit');
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{type:'outcome.save',status:'seeking'}}));
  });

  it('reuses exactly the same operation and revision on retry after a lost network response',async()=>{
    const {loaded,click,rpc,panel,el}=workspace();
    await loaded();
    rpc.mockRejectedValueOnce(Error('offline'));
    panel.add(automation);
    await expect(rpc.mock.results.at(-1)!.value).rejects.toThrow('offline');
    expect(el('#v3-message').textContent).toContain('未同步');
    panel.add(automation);
    expect(rpc).toHaveBeenCalledTimes(2);
    click('[data-retry]');
    expect(rpc).toHaveBeenCalledTimes(3);
    expect(rpc.mock.calls[2]).toEqual(rpc.mock.calls[1]);
  });

  it('blocks stale writes on a conflict until a fresh read succeeds',async()=>{
    const {loaded,click,rpc,panel,el,lastCall,doc}=workspace();
    await loaded();
    rpc.mockRejectedValueOnce({code:'conflict'});
    panel.add(automation);
    await expect(rpc.mock.results.at(-1)!.value).rejects.toMatchObject({code:'conflict'});
    expect(el('#v3-message').textContent).toContain('云端已有更新');
    expect(doc.querySelector('[data-retry]')).toBeNull();
    panel.add(automation);
    expect(rpc).toHaveBeenCalledTimes(2);
    rpc.mockResolvedValueOnce({...empty,revision:6});
    click('[data-reload]');
    await lastCall();
    panel.add(automation);
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_expected_revision:6}));
  });

  it('ignores a previous owner’s pending workspace after switching accounts',async()=>{
    const {rpc,ready,lastCall,switchOwner,el,clear}=workspace();
    let resolve!:(value:unknown)=>void;
    const pending=new Promise<unknown>(done=>{resolve=done;});
    rpc.mockReturnValueOnce(pending);
    await ready;
    expect(rpc).toHaveBeenCalledTimes(1);
    switchOwner('beta');
    await lastCall();
    expect(clear).toHaveBeenLastCalledWith(true);
    resolve({...empty,applications:[{...recorded,reason:'前一账户的内容'}]});
    await pending;
    expect(el('#v3-applications').textContent).toContain('加入第一条');
    expect(el('#v3-applications').textContent).not.toContain('前一账户的内容');
  });

  it('uses only the selected evidence version for task confirmation and forgets it on revocation',async()=>{
    const {loaded,click,set,choices,evidence,display,confirmTask,rpc,panel}=workspace();
    await loaded();
    click('[data-choices]');
    await choices.mock.results[0]!.value;
    set('#v3-choice','1');
    const displayed=new Promise<void>(resolve=>display.mockImplementation(value=>{if(value) resolve();}));
    rpc.mockResolvedValueOnce({...empty,growthLink:{careerId,revision:4}});
    click('[data-apply]');
    await rpc.mock.results.at(-1)!.value;
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({
      p_command:{type:'consent.growth',careerId,revision:4}
    }));
    await displayed;
    expect(evidence).toHaveBeenCalledWith(4,careerId);
    expect(display).toHaveBeenLastCalledWith({careerId,facts:{},evidence:['选定版本作品'],tasks:[]});
    await panel.confirmTask('task');
    expect(confirmTask).toHaveBeenCalledWith(4,careerId,'task','command-2');
    click('[data-revoke]');
    expect(display).toHaveBeenLastCalledWith(null);
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({
      p_command:{type:'consent.growth',enabled:false}
    }));
    await panel.confirmTask('task');
    expect(confirmTask).toHaveBeenCalledOnce();
  });

  it('keeps the second choice when the first set of materials arrives last for the same owner and career',async()=>{
    const {loaded,click,set,choices,evidence,display,rpc,panel,confirmTask}=workspace();
    await loaded();
    click('[data-choices]');
    await choices.mock.results[0]!.value;
    let release!:()=>void;
    const first=new Promise<Awaited<ReturnType<Services['evidence']>>>(resolve=>{
      release=()=>resolve({facts:{},evidence:['旧版本资料'],tasks:[]});
    });
    const started=new Promise<void>(resolve=>evidence.mockImplementationOnce(()=>{resolve();return first;}));
    set('#v3-choice','0');
    rpc.mockResolvedValueOnce({...empty,growthLink:{careerId,revision:3}});
    click('[data-apply]');
    await started;
    expect(evidence).toHaveBeenCalledWith(3,careerId);
    set('#v3-choice','1');
    rpc.mockResolvedValueOnce({...empty,growthLink:{careerId,revision:4}});
    const displayed=new Promise<void>(resolve=>display.mockImplementation(value=>{if(value) resolve();}));
    click('[data-apply]');
    await displayed;
    release();
    await first;
    expect(display.mock.calls.filter(([value])=>value)).toEqual([[{careerId,facts:{},evidence:['选定版本作品'],tasks:[]}]]);
    await panel.confirmTask('task');
    expect(confirmTask).toHaveBeenCalledWith(4,careerId,'task','command-3');
  });

  it('records a view only after explicit consent and stops on withdrawal',async()=>{
    const {loaded,panel,click,rpc,lastCall}=workspace();
    await loaded();
    panel.view(automation);
    expect(rpc).toHaveBeenCalledTimes(1);
    rpc.mockResolvedValueOnce({...empty,statsConsent:true,revision:5});
    click('[data-consent]');
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{type:'consent.stats',enabled:true}}));
    rpc.mockResolvedValueOnce({...empty,statsConsent:true,revision:6});
    panel.view(automation);
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{type:'job.view',jobId,batch}}));
    click('[data-consent]');
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('mutate_job_workspace_v3',expect.objectContaining({p_command:{type:'consent.stats',enabled:false}}));
    panel.view(automation);
    expect(rpc).toHaveBeenCalledTimes(4);
  });

  it('masks small groups, distinguishes a missing denominator and clears the report on blur',async()=>{
    const {loaded,fire,rpc,window,el,doc,lastCall}=workspace();
    await loaded();
    rpc.mockResolvedValueOnce({month:'2026-12-01',state:'observing',groups:[
      {metric:'viewToAdd',dimension:'region',group:'430100',status:'suppressed',numerator:2,denominator:4},
      {metric:'externalOutcome',group:'全国',status:'empty'}
    ],correctionRate:{status:'ok',numerator:0,denominator:0}});
    fire('[data-metrics]','submit');
    await lastCall();
    expect(rpc).toHaveBeenLastCalledWith('read_job_metrics_v3',{p_month:'2026-12-01'});
    const report=el('[data-private-report]').textContent;
    expect(report).toContain('选岗后加入待投递 · 长沙 · 样本不足');
    expect(report).toContain('岗位纠错率 · 暂无可计算数据');
    expect(report).toContain('独立站外回填 · 全国 · 暂无可计算数据');
    expect(report).not.toContain('2 / 4');
    window.dispatchEvent(new window.Event('blur'));
    expect(doc.querySelector('[data-private-report]')).toBeNull();
  });
});

it('V3 R10 distinguishes the 80 × 42 published coverage matrix from individually eligible national postings',()=>{
  const fragment=JSDOM.fragment(coverageReport(now().toISOString()));
  expect(fragment.textContent).toContain('湘鄂赣 42 个优先地区，共 3,360 个职业与地区组合');
  expect(fragment.textContent).toContain('数据截至 2026-12-06');
  expect(fragment.textContent).toContain('样本内零条仍表示市场覆盖未知');
  const careers=fragment.querySelectorAll('[data-career-coverage] tbody tr');
  const regions=fragment.querySelectorAll('[data-region-coverage] tbody tr');
  expect(careers).toHaveLength(80);
  expect(regions).toHaveLength(42);
  expect(Array.from(careers).find(row=>row.querySelector('th')?.textContent==='电气自动化')?.querySelector('td')?.textContent).toMatch(/^\d+\/42$/);
  expect(Array.from(regions).find(row=>row.querySelector('th')?.textContent==='武汉')?.querySelector('td')?.textContent).toMatch(/^\d+\/80$/);
});
