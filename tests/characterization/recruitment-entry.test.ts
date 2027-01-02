import {setImmediate as afterMicrotasks} from 'node:timers/promises';
import {describe,expect,it,vi} from 'vitest';
import {board,developer,fixture,notices,tester} from './recruitment-fixture';
import {deferred} from './legacy-harness';

function portal(hash:string, identity?:'careers'|'admissions'){
  const f=board(undefined,hash);
  Object.assign(f.choices,{status:()=>({loaded:true,owner:null,phase:'local'}),describe:()=> '本机'});
  if(identity)f.store.set('gaojiu:portal:1',JSON.stringify({identity}));
  // Flush each focus callback explicitly, without advancing actual timers.
  const frames:FrameRequestCallback[]=[];
  f.w.requestAnimationFrame=callback=>frames.push(callback);
  f.load('identity','site-shell');
  return {...f,frame:()=>frames.splice(0).forEach(callback=>callback(0))};
}

describe('招聘就业入口和求职档案',()=>{
  it('首页收录数按企业去重，选择招聘就业后进入岗位页并提供桌面及手机导航',()=>{
    const {get,w,doc,store}=portal('#home');
    w.RECRUITMENT.push({...notices[0]});
    w.POSITIONS.push({...tester,deadline:'2026-01-01'});
    doc.dispatchEvent(new w.Event('gaojiu:recruitment-ready'));
    expect(get('[data-entry-count=companies]').textContent).toBe('2');
    // Home counts catalogue rows, including archived roles. The board counts open roles separately.
    expect(get('[data-entry-count=positions]').textContent).toBe('3');
    get('[data-choose-identity=careers]').click();
    expect(JSON.parse(store.get('gaojiu:portal:1')!).identity).toBe('careers');
    expect(w.location.hash).toBe('#positions');
    expect(get('#careersApp').hidden).toBe(false);
    expect(get('#portalApp').hidden).toBe(true);
    for(const nav of ['.gj-global-nav','.gj-bottom-nav']){
      expect(get(nav+' a[href="#positions?find=1"]').textContent).toBe('找岗位');
      expect(get(nav+' a[href="#tracking"]').textContent).toBe('我的投递');
    }
  });

  it('求职档案显示当前选岗信息，可直接进入简历、试卷、偏好及聚焦搜索',()=>{
    const {get,load,doc,frame,store,changed,route}=portal('#home','careers');
    load('tool-profile','tool-guide','tool-papers','career-tools');
    route('#my');
    const key='xiangqi:eligibility:1';
    store.set(key,JSON.stringify({year:'2027',education:'本科',major:'软件工程',city:'长沙'}));
    changed([key]);
    expect(get('#myApp').textContent).toContain('2027届 · 本科 · 软件工程 · 意向工作地 长沙');
    expect(get('#myApp a[href="#saved"]').textContent).toContain('收藏');
    expect(get('#myApp a[href="#tracking"]').textContent).toContain('考试安排');
    get('[data-shell-action=resume]').click();
    expect(get('#careerToolPanel [data-tool=resume] textarea').id).toBe('ct-resume-text');
    get('[data-close-tool]').click();
    get('[data-shell-action=papers]').click();
    expect(get('#careerToolPanel [data-tool=papers] [data-papers]').childElementCount).toBe(0);
    get('[data-close-tool]').click();
    route(get<HTMLAnchorElement>('#myApp a[href*="preferences"]').hash);frame();
    expect(get<HTMLDetailsElement>('#eligibilityBox').open).toBe(true);
    expect(doc.activeElement).toBe(get('[name=year]'));
    route('#positions?find=1');frame();
    expect(doc.activeElement).toBe(get('#search'));
  });

  it('跨身份看招聘不替换默认身份，返回首页仍进入原模块',()=>{
    const {get,store,route,w}=portal('#positions','admissions');
    expect(get('.gj-identity-context').textContent).toContain('默认身份仍为高考志愿');
    expect(get('#careersApp').hidden).toBe(false);
    route('#home');
    expect(w.location.hash).toBe('#admissions');
    expect(get('#careersApp').hidden).toBe(true);
    expect(JSON.parse(store.get('gaojiu:portal:1')!).identity).toBe('admissions');
  });

  it('等待岗位快照后只挂一次入口脚本，条件表单就绪才启用智能选岗',async()=>{
    const {w,load,get,doc}=fixture();
    const ready=deferred<void>();
    Object.assign(w,{JOB_UPDATES_READY:ready.promise,POSITIONS:[developer],RECRUITMENT:structuredClone(notices)});
    const tag=get<HTMLScriptElement>('script[data-app]');
    Object.defineProperty(doc,'currentScript',{configurable:true,value:tag});
    load('start','tool-profile','tool-guide','tool-papers','career-tools');
    const smart=get<HTMLButtonElement>('[data-career-tool=smart]');
    expect(smart.disabled).toBe(true);
    const apps=()=>[...doc.scripts].filter(s=>s.getAttribute('src')===tag.dataset.app);
    expect(apps()).toHaveLength(0);
    ready.resolve();await afterMicrotasks();
    expect(apps()).toHaveLength(1);
    expect(new URL(apps()[0]!.src).pathname).toBe('/app.js');
    // The fixture disables network loading, so run the shipped entry locally.
    load('job-snapshot-client','eligibility','deadlines','tracker','compare','guidance','app');
    await afterMicrotasks();
    expect(smart.disabled).toBe(false);
    expect(get('.articlebtn').textContent).toBe(developer.title);
  });
});

describe('招聘公告和分享备用入口',()=>{
  it('公告按尚未开始和已截止筛选，切回岗位页不显示已失效岗位',()=>{
    const {w,load,field,get,route,doc}=fixture('#board');
    Object.assign(w,{POSITIONS:[{...developer,closed:true}],RECRUITMENT:[
      {...notices[0],opens:'2026-12-20',title:'下周开始'},
      {...notices[1],sourceIsDirectory:false,deadline:'2026-12-14',title:'上周发布'},
    ]});
    load('job-snapshot-client','eligibility','deadlines','tracker','compare','guidance','app');
    field('#deadlineFilter','upcoming');
    expect(get('.articlebtn').textContent).toBe('下周开始');
    expect(get('#resultCount').textContent).toBe('1');
    field('#deadlineFilter','past');
    expect(get('.articlebtn').textContent).toBe('上周发布');
    expect(get('#resultCount').textContent).toBe('1');
    route('#positions');
    expect(doc.querySelectorAll('#cards .articlebtn')).toHaveLength(0);
  });

  it('系统分享和自动复制都失败时保留可手动复制的链接，关闭后焦点返回分享按钮',async()=>{
    const {get,w,doc}=board([developer]);
    const share=vi.fn().mockRejectedValue(Error('unsupported'));
    const writeText=vi.fn().mockRejectedValue(Error('denied'));
    Object.assign(w.navigator,{share,clipboard:{writeText}});
    get('.articlebtn').click();
    const button=get('[data-compare-share]');
    button.click();await afterMicrotasks();
    const field=get<HTMLInputElement>('#detail .compare-copy input');
    expect(field.readOnly).toBe(true);
    expect(field.value).toMatch(/^https:\/\/fixture\.invalid\/#job\?id=.+$/);
    expect(share).toHaveBeenCalledWith(expect.objectContaining({url:field.value}));
    expect(writeText).toHaveBeenCalledWith(field.value);
    expect(field.selectionEnd).toBe(field.value.length);
    get('[data-compare-copy-close]').click();
    expect(doc.querySelector('.compare-copy')).toBeNull();
    expect(doc.activeElement).toBe(button);
  });
});
