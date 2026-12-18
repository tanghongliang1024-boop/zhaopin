import {setImmediate as afterMicrotasks} from 'node:timers/promises';
import {describe,expect,it,vi} from 'vitest';
import {board,developer,fixture,tester} from './recruitment-fixture';
import {deferred} from './legacy-harness';

function tools(){
  const f=fixture();
  f.load('tool-profile','tool-guide');
  const panel=f.get('#careerToolPanel');
  const api={search:vi.fn(),open:vi.fn(),navigate:vi.fn()};
  return {...f,panel,api};
}

describe('求职工具入口与职业测评',()=>{
  it('智能选岗打开条件区，测评结果跳至关键词搜索，关闭后不残留旧面板',()=>{
    const {get,load,button,titles,store}=board();
    load('tool-profile','tool-guide','tool-papers','career-tools');
    get('[data-career-tool=smart]').click();
    expect(get<HTMLDetailsElement>('#eligibilityBox').open).toBe(true);
    store.set('gaojiu:assessment:1',JSON.stringify({step:6,answers:['technical','technical','technical','analysis','service','operations']}));
    get('[data-career-tool=assessment]').click();
    button('查找“工程”岗位').click();
    expect(titles()).toEqual([developer.title]);
    expect(get('#careerToolPanel').childElementCount).toBe(0);
    get('[data-career-tool=guide]').click();
    expect(get('#ct-guide-stage')).toBeDefined();
    get('[data-close-tool]').click();
    expect(get<HTMLDialogElement>('#careerToolsDialog').open).toBe(false);
  });
  it('六题按实际选择计分，断点续答、同分并列、返回修改及重新测评',()=>{
    const {get,panel,api,w,button}=tools();
    const start=()=>w.CareerTools.assessment(panel,api);
    start();
    expect(button('下一题').disabled).toBe(true);
    const answers=['technical','operations','technical','analysis','analysis','service'];
    for(const [index,key] of answers.entries()){
      if(index===2){start();expect(panel.textContent).toContain('第 3 题');}
      get('#careerToolPanel input[value='+key+']').click();
      button(index===5?'查看测评结果':'下一题').click();
    }
    expect([...panel.querySelectorAll('h4')].map(x=>x.textContent)).toEqual(['工程技术 · 选中 2/3 次','数据分析 · 选中 2/3 次']);
    button('查找“数据”岗位').click();
    expect(api.search).toHaveBeenCalledWith('数据');
    button('返回修改答案').click();button('上一题').click();
    get('input[value=service]').click();button('下一题').click();button('查看测评结果').click();
    expect(panel.textContent).toContain('客户服务');
    expect(panel.textContent).not.toContain('数据分析');
    button('重新测评').click();start();
    expect(button('下一题').disabled).toBe(true);
    expect(panel.textContent).toContain('第 1 题');
  });

  it.each([['choose','smart'],['apply','resume'],['written','papers'],['interview','tracking']] as const)(
    '就业指导 %s 清单单独保存并跳到 %s',(stage,target)=>{
      const {w,get,panel,api,field}=tools();
      const render=()=>w.CareerTools.guide(panel,api);
      render();field('#ct-guide-stage',stage);
      get('[data-tasks] input').click();
      render();
      expect(get('[data-progress]').textContent).toContain('1 / 3');
      get('[data-action]').click();
      expect(target==='tracking'?api.navigate:api.open).toHaveBeenCalledWith(target);
      get('#careerToolPanel [data-list]').click();
      expect(api.navigate).toHaveBeenCalledWith('guide');
      field('#ct-guide-stage',stage==='choose'?'written':'choose');
      expect(get('[data-progress]').textContent).toContain('0 / 3');
    });
});

describe('历年试卷与岗位备考',()=>{
  it('按地区、年份、类型和关键词过滤，跨页跳转、恢复与无结果',()=>{
    const {w,get,field,load,panel}=tools();
    w.GaojiuExamPapers=Array.from({length:12},(_,i)=>({
      year:i===10?2024:2025,region:i===11?'湖北':'湖南',type:i===9?'回忆卷':'公开题本',
      title:'测试单位第'+i+'卷',company:'测试单位',source:'合成来源',url:'https://example.test/paper/'+i,
    }));
    load('tool-papers');
    const render=()=>w.CareerTools.papers(panel);
    render();
    expect(get('[data-papers]').childElementCount).toBe(10);
    get('[data-next]').click();
    expect(get('[data-papers]').childElementCount).toBe(2);
    get('[data-prev]').click();
    expect(get<HTMLButtonElement>('[data-prev]').disabled).toBe(true);
    field('[data-jump]','1');
    expect(get('[data-page]').textContent).toBe('2 / 2');
    field('[aria-label=试卷地区]','湖南');
    expect(get('[data-count]').textContent).toContain('11 套');
    field('[aria-label=资料年份]','2025');
    expect(get('[data-count]').textContent).toContain('10 套');
    field('[aria-label=试卷类型]','回忆卷');
    expect(get('[data-papers] a').getAttribute('href')).toBe('https://example.test/paper/9');
    field('[data-search]','第9','input');render();
    expect(get('[data-papers]').childElementCount).toBe(1);
    field('[data-search]','第8','input');
    expect(get('[data-count]').textContent).toContain('没有找到');
  });

  it('原创练习核对、恢复已答题、计算总分和清空重练',()=>{
    const {get,load,w,panel,button}=tools();load('tool-papers');
    const render=()=>w.CareerTools.papers(panel);
    render();get('[data-mode=practice]').click();
    // 720/600 - 1 = 20%. 第二题故意选错。240/4 - 48 = 12。
    for(const [index,value] of ['1','0','0'].entries()){
      get('[name=answer][value="'+value+'"]').click();button('核对答案').click();
      if(index===0)render();
      expect(get('[data-feedback]').textContent).toContain(index===1?'小李尚未获准独立盘点':'答对了');
      expect(get<HTMLFieldSetElement>('[data-practice] fieldset').disabled).toBe(true);
      if(index<2)button('下一题','[data-practice]').click();
    }
    expect(get('[data-feedback]').textContent).toContain('2 / 3 题');
    button('重新练习').click();
    expect(panel.querySelector('[name=answer]:checked')).toBeNull();
    expect(get('[data-practice]').textContent).toContain('第 1 / 3 题');
  });

  it('岗位公告材料出处、考核环节和面试练习，切题时隐藏上题提示',()=>{
    const {get,button,doc}=board([{...developer,materials:['合成报名表'],materialsSource:'https://example.test/files'}]);
    get('.articlebtn').click();
    expect(get('#roleGuidance').textContent).toContain('合成报名表');
    expect(get('#roleGuidance').textContent).toContain('招聘流程包括现场笔试');
    expect(get('#roleGuidance a[href$="/files"]').textContent).toContain('材料要求');
    const question=get('.tutor-practice p').textContent;
    button('查看作答思路').click();
    expect(get('.tutor-practice p:last-child').hidden).toBe(false);
    button('换一道练习').click();
    expect(get('.tutor-practice p').textContent).not.toBe(question);
    expect(get('.tutor-practice p:last-child').hidden).toBe(true);
    expect(doc.querySelectorAll('#roleGuidance a')).toHaveLength(2);
  });

  it('投递卡片打开该岗位笔试安排，查看历年试卷后返回同一场考试',()=>{
    const {w,load,get,button,field,route,store}=board([
      {...developer,assessments:['笔试科目为程序设计'],assessmentsSource:'https://example.test/rules'},tester,
    ]);
    w.GaojiuExamPapers=[{year:2025,region:'湖南',type:'公开题本',title:'程序设计示例卷',
      company:'测试单位',source:'合成来源',url:'https://example.test/archive'}];
    w.GaojiuExamGuides=[{title:'上届考核安排',cohort:'2026届',sourceUrls:[developer.source],
      url:'https://example.test/guide',writtenExam:true}];
    load('exam-prep','tool-papers','career-tools');
    get('.articlebtn').click();button('加入待投递').click();button('编辑进度').click();
    field('[name=stage]','笔试');
    field('[name=writtenAt]','2026-12-18T09:30');
    button('保存进度').click();
    route('#tracking');
    get('#cards [data-exam-prep]').click();
    expect(get('#examPrepTitle').textContent).toBe('准备笔试');
    expect(get('#examPrepDialog .ep-overview').textContent).toContain(developer.title);
    expect(get('#examPrepDialog .ep-time').textContent).toContain('2026-12-18 09:30');
    expect(get('#examPrepDialog').textContent).toContain('笔试科目为程序设计');
    expect(get('#examPrepDialog').textContent).toContain('对应其他届别');
    expect(get('#examPrepDialog a[href$="/rules"]').textContent).toBe('查看考核安排来源');
    store.set('gaojiu:papers:1',JSON.stringify({mode:'practice',query:'其他岗位'}));
    button('查看全部历年试卷').click();
    expect(get<HTMLDialogElement>('#examPrepDialog').open).toBe(false);
    expect(get('[data-archive]').hidden).toBe(false);
    expect(get('[data-practice]').hidden).toBe(true);
    expect(get('[data-papers] a').getAttribute('href')).toBe('https://example.test/archive');
    button('返回岗位备考').click();
    expect(get<HTMLDialogElement>('#examPrepDialog').open).toBe(true);
    expect(get('.ep-overview h3').textContent).toBe(developer.title);
    expect(get('.ep-time').textContent).toContain('2026-12-18 09:30');
  });

  it('无笔试公告、备考勾选和返回原岗位，存储失败时回滚选择',()=>{
    const {w,load,get,button,choices,store}=board([tester]);
    w.GaojiuExamGuides=[{title:'例示公告',sourceUrls:[tester.source],url:'https://example.test/guide',writtenExam:false}];
    load('exam-prep','tool-papers','career-tools');
    get('.articlebtn').click();button('准备笔试').click();
    expect(get('#examPrepTitle').textContent).toBe('准备材料与面试');
    get('[data-prep-task=practice]').click();
    expect(JSON.parse(store.get('xiangqi:application:1:qa')!)).toMatchObject({stage:'待投递',prepDone:{practice:true}});
    vi.spyOn(choices,'setItem').mockImplementationOnce(()=>{throw Error('storage disabled');});
    get('[data-prep-task=review]').click();
    expect(get<HTMLInputElement>('[data-prep-task=review]').checked).toBe(false);
    expect(get('#examPrepDialog').textContent).toContain('准备进度保存失败');
    button('练 3 道通用能力题').click();
    expect(get('[data-practice]').hidden).toBe(false);
    button('返回岗位备考').click();
    expect(get('#examPrepDialog').textContent).toContain(tester.title);
    expect(get('#examPrepDialog').textContent).toContain('1 / 3');
  });
});

describe('简历优化与账号存档',()=>{
  it('校验最短正文，分析缺失关键词、规范化全角词、修改与复制降级',async()=>{
    const {w,panel,field,get,button}=tools();
    w.CareerTools.resume(panel);
    field('#ct-resume-text','太短','input');button('分析简历').click();
    expect(get('#ct-resume-text').getAttribute('aria-invalid')).toBe('true');
    field('#ct-resume-keywords','Java，Linux、Java','input');
    field('#ct-resume-text','大学期间的实践项目用ＪＡＶＡ完成了3项测试。','input');
    button('分析简历').click();
    expect(get('.ct-result p').textContent).toBe('正文已提到的岗位关键词：Java');
    expect(get('.ct-result ul').textContent).toContain('还未提到“Linux”');
    field('#ct-resume-text','参与过一个合成实践项目的工作','input');
    expect(panel.querySelector('.ct-result')).toBeNull();
    button('重新分析').click();
    expect(get('.ct-result').textContent).toMatch(/教育背景.*可以更具体.*成果/);
    button('复制当前正文').click();
    expect(get('form.ct-form [role=status]').textContent).toContain('已选中正文');
    const writeText=vi.fn().mockResolvedValue(undefined);
    Object.assign(w.navigator,{clipboard:{writeText}});
    button('复制当前正文').click();await afterMicrotasks();
    expect(writeText).toHaveBeenCalledWith('参与过一个合成实践项目的工作');
    expect(get('form.ct-form [role=status]').textContent).toContain('已复制');
  });

  function cloud(){
    const f=tools();
    const ready=deferred<void>();
    let user:string|null='actor-a';
    let notify:()=>void;
    const unsubscribe=vi.fn();
    const account={ready:()=>ready.promise,user:()=>user?{id:user,email:user+'@example.test'}:null,
      subscribe:(fn:()=>void)=>{notify=fn;return unsubscribe;},readResume:vi.fn(),saveResume:vi.fn(),signInUI:vi.fn()};
    f.w.GaojiuAccount=account;
    f.load('resume-cloud');
    f.w.CareerTools.resume(f.panel);
    return {...f,account,unsubscribe,ready,switchTo:(id:string|null)=>{user=id;notify();}};
  }
  const draft={revision:7,body:'示例账号的项目记录',keywords:'工程'};

  // Node and the page own separate Promise constructors. After releasing each
  // gate, finish the cross-realm microtask queue before checking the editor.
  it('载入覆盖需确认，保存指定版本，迟到的成功响应不会覆盖后续编辑',async()=>{
    const {account,ready,field,get,button,panel}=cloud();
    account.readResume.mockResolvedValue(draft);
    ready.resolve();await afterMicrotasks();
    field('#ct-resume-text','本机草稿','input');
    button('载入云端版本').click();button('取消替换').click();
    expect(get<HTMLTextAreaElement>('#ct-resume-text').value).toBe('本机草稿');
    button('载入云端版本').click();button('确认载入并替换草稿').click();
    expect(get<HTMLTextAreaElement>('#ct-resume-text').value).toBe(draft.body);
    const save=deferred<typeof draft>();
    account.saveResume.mockReturnValue(save.promise);
    field('#ct-resume-text','提交的修改','input');
    button('保存到我的账号').click();
    expect(account.saveResume).toHaveBeenCalledWith({body:'提交的修改',keywords:'工程'},7);
    field('#ct-resume-text','更晚的编辑','input');
    save.resolve({...draft,revision:8,body:'提交的修改'});await afterMicrotasks();
    expect(panel.textContent).toContain('还有刚刚修改的内容');
    expect(get<HTMLTextAreaElement>('#ct-resume-text').value).toBe('更晚的编辑');
  });

  it('首次覆盖必须确认，冲突后重新读取并保留草稿',async()=>{
    const {account,ready,field,get,button,panel}=cloud();
    const newer=deferred<typeof draft>();
    account.readResume.mockResolvedValueOnce(draft).mockReturnValueOnce(newer.promise);
    account.saveResume.mockRejectedValueOnce({code:'conflict'});
    ready.resolve();await afterMicrotasks();
    field('#ct-resume-text','未保存的编辑','input');
    button('保存到我的账号').click();
    expect(account.saveResume).not.toHaveBeenCalled();
    button('确认用草稿覆盖存档').click();await afterMicrotasks();
    expect(account.readResume).toHaveBeenCalledTimes(2);
    newer.resolve({...draft,revision:8,body:'另一设备的编辑'});await afterMicrotasks();
    expect(panel.textContent).toContain('云端版本已更新');
    expect(get<HTMLTextAreaElement>('#ct-resume-text').value).toBe('未保存的编辑');
    expect(get('#careerToolPanel pre').textContent).toContain('另一设备的编辑');
  });

  it('账号切换时忽略上一账号迟到的存档，退出后清除，卸载时取消订阅',async()=>{
    const {account,ready,switchTo,panel,button,field,get,unsubscribe}=cloud();
    const old=deferred<typeof draft>();
    account.readResume.mockReturnValueOnce(old.promise).mockResolvedValueOnce({...draft,body:'乙的正文'});
    ready.resolve();await ready.promise;
    expect(account.readResume).toHaveBeenCalledOnce();
    switchTo('actor-b');await afterMicrotasks();
    expect(panel.textContent).toContain('乙的正文');
    old.resolve(draft);await afterMicrotasks();
    expect(panel.textContent).not.toContain(draft.body);
    expect(panel.textContent).toContain('乙的正文');
    field('#ct-resume-text','私有草稿','input');switchTo(null);
    expect(get<HTMLTextAreaElement>('#ct-resume-text').value).toBe('');
    button('登录或注册').click();expect(account.signInUI).toHaveBeenCalledOnce();
    panel.replaceChildren();await Promise.resolve();
    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
