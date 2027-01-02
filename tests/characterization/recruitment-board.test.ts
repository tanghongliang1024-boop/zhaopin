import {describe,expect,it,vi} from 'vitest';
import {board,child,developer,fixture,notices,parent,tester} from './recruitment-fixture';

describe('招聘列表与公告',()=>{
  it('实习入口、跨字段多关键词、无结果和重置',()=>{
    const {titles,field,get}=board(undefined,'#positions?search=实习');
    expect(titles()).toEqual([tester.title]);
    field('#search','  java  南昌  软件工程  ','input');
    expect(titles()).toEqual([developer.title]);
    field('#search','Java 长沙','input');
    expect(titles()).toEqual([]);
    expect(get('#empty').hidden).toBe(false);
    get('[data-reset]').click();
    expect(titles()).toEqual([developer.title,tester.title]);
  });

  it.each([
    ['province=湖南',[tester.title]],['province=湖北',[developer.title]],
    ['place=江西',[developer.title]],['province=湖北&place=湖南',[]],
    ['company='+parent,[developer.title,tester.title]],['company='+child,[developer.title]],
    ['edition=20261130-workbook',[developer.title]],
    ['province=湖南&company='+child,[tester.title]],
  ] as const)('按链接筛选 %s，集团代发按实际子公司落地',(query,expected)=>{
    expect(board(undefined,'#positions?'+query).titles()).toEqual(expected);
  });

  it('企业性质、行业、招聘类型联筛，按视图恢复并允许清空',()=>{
    const {get,field,titles,route}=board();
    get('[data-field=own][value=地方国企]').click();
    expect(titles()).toEqual([developer.title]);
    field('#industry','能源');
    expect(titles()).toEqual([]);
    field('#industry','通信');
    get('[data-field=kind][value=实习招聘]').click();
    expect(titles()).toEqual([]);
    route('#companies');
    expect(titles().sort()).toEqual([parent,child].sort());
    route('#positions');
    expect(titles()).toEqual([]);
    get('#reset').click();
    expect(titles()).toHaveLength(2);
    get('#expandFilters').click();
    expect(get('#expandFilters').getAttribute('aria-expanded')).toBe('true');
    get('#expandFilters').click();
    expect(get('#expandFilters').getAttribute('aria-expanded')).toBe('false');
  });

  it('企业目录随下属岗位的类型、期限筛选；没有岗位时仍可以查公告',()=>{
    const {titles,get,route,refresh}=board(undefined,'#companies');
    get('[data-field=kind][value=实习招聘]').click();
    expect(titles()).not.toContain(child);
    get('#reset').click();
    get('[data-field=kind][value=校园招聘]').click();
    expect(titles()).toContain(child);
    refresh('2026-12-22T00:00:00+08:00');
    expect(titles()).not.toContain(child);
    route('#board');
    expect(titles()).toContain('集团校招公告');
    expect(get('#cards').textContent).toContain('0 个可查看岗位');
  });

  it('职业归类、待归类和详情跳转采用同一职业；无效分类回退',()=>{
    const f=fixture();
    const company='内蒙古航天红峡化工有限公司';
    // The public board identity has been reviewed as 软件开发. A different batch is unreviewed.
    const role={company,unit:company,title:'软件开发',batch:'国聘 · 校园招聘',code:'215714948901240941',
      source:'https://www.iguopin.com/job/detail?id=215714948901240941',kind:'校园招聘',deadline:'2027-06-30'};
    Object.assign(f.w,{RECRUITMENT:[{...notices[0],company}],POSITIONS:[role,{...role,batch:'合成其他批次',source:'https://example.test/other'}]});
    f.load('job-snapshot-client','eligibility','deadlines','tracker','compare','guidance','app');
    f.field('#careerFilter','software-development');
    expect(f.get('#resultCount').textContent).toBe('1');
    expect(f.w.location.hash).toContain('career=software-development');
    f.get('.articlebtn').click();
    expect(f.get('#detail a[href*="graduate.html"]').getAttribute('href')).toBe('./graduate.html?career=software-development');
    f.route('#positions?career=unclassified');
    expect(f.get('#resultCount').textContent).toBe('1');
    f.get('.articlebtn').click();
    expect(f.get('#detail .facts').textContent).toContain('合成其他批次');
    f.route('#positions?career=unlisted');
    expect(f.get('#resultCount').textContent).toBe('2');
  });

  it('每页 8 条，翻页后筛选回到首页',()=>{
    const {get,titles,field}=board(Array.from({length:10},(_,i)=>({...developer,title:'岗位'+i,legacyBookmarkKey:'id'+i})));
    expect(titles()).toHaveLength(8);
    get('[data-page="2"]').click();
    expect(titles()).toEqual(['岗位8','岗位9']);
    field('#search','岗位1','input');
    expect(titles()).toEqual(['岗位1']);
    expect(get('#pager').childElementCount).toBe(0);
  });

  it.each([
    ['priority',[developer.title,tester.title,'接口开发','日期不详']],
    ['new',['日期不详',developer.title,tester.title,'接口开发']],
    ['old',['接口开发',tester.title,developer.title,'日期不详']],
    ['deadline',[tester.title,'接口开发',developer.title,'日期不详']],
    ['company',['接口开发',tester.title,'日期不详',developer.title]],
  ] as const)('列表排序 %s',(mode,expected)=>{
    const {titles,field}=board([
      {...tester,title:'接口开发',published:'2026-12-08',deadline:'2026-12-17',legacyBookmarkKey:'api'},
      {...developer,title:'日期不详',published:'2026-12-13',deadline:'',legacyBookmarkKey:'unknown'},
      developer,tester,
    ]);
    field('#sort',mode==='priority'?'old':'priority');
    field('#sort',mode);
    expect(titles()).toEqual(expected);
  });

  it('企业数按企业去重，过期岗位不计入在招统计，点击地区时清除冲突条件',()=>{
    const {field,get,titles,doc,refresh,w}=board([developer,tester,
      {...tester,title:'测试助理',legacyBookmarkKey:'assistant'},
      {...tester,title:'已过期',deadline:'2026-12-14',legacyBookmarkKey:'past'},
    ]);
    const metrics=()=>[...doc.querySelectorAll('#metrics b')].map(n=>n.textContent);
    expect(metrics()).toEqual(['2','3','0','0']);
    expect(get('#regionLinks a').textContent).toBe('全国2家');
    field('#companyFilter',child);
    field('#placeFilter','湖南');
    expect(titles()).toEqual([]);
    get('#regionLinks a:nth-child(3)').click();
    expect(decodeURIComponent(w.location.hash)).toBe('#positions?province=湖北');
    expect(titles()).toEqual([developer.title]);
    field('#companyFilter',child);
    field('#editionFilter','20261130-national');
    expect(get<HTMLSelectElement>('#companyFilter').value).toBe('');
    get('#reset').click();
    refresh('2026-12-22T12:00:00+08:00');
    expect(metrics()).toEqual(['2','0','0','0']);
    expect(get('#regionLinks a').textContent).toBe('全国0家');
  });

  it('毕业届别区分明确不符和未说明，未知条件须由本人选择是否保留',()=>{
    const {get,titles,field}=board([developer,tester,{...developer,batch:'2026届校招',title:'研发岗',legacyBookmarkKey:'prior'}]);
    field('[name=year]','2027');
    get('.eligibility-apply').click();
    expect(titles()).toEqual([developer.title,tester.title]);
    get('[name=includeUnknown]').click();get('.eligibility-apply').click();
    expect(titles()).toEqual([developer.title]);
  });

  it('同一批次有往届补充条件时保留待核实标识，不得判定为已匹配',()=>{
    const {get,titles,field}=board([{...developer,batch:'2026届校招',title:'往届岗位',legacyBookmarkKey:'prior'}]);
    field('[name=year]','2027');
    get('.eligibility-apply').click();
    expect(titles()).toEqual(['往届岗位']);
    expect(get('.fitline').textContent).toContain('待核实');
    get('[name=includeUnknown]').click();get('.eligibility-apply').click();
    expect(titles()).toEqual([]);
  });

  it('取消收藏只移除对应岗位，九项清单可全部完成再单项撤销',()=>{
    const {get,titles,route,doc}=board();
    get('[data-save]').click();
    doc.querySelectorAll<HTMLElement>('[data-save]')[1]!.click();
    route('#saved');
    expect(titles()).toEqual([developer.title,tester.title]);
    get('[data-save]').click();
    expect(titles()).toEqual([tester.title]);
    get('[data-save]').click();
    expect(titles()).toEqual([]);
    route('#guide');
    expect(doc.querySelectorAll('[data-check]')).toHaveLength(9);
    for(let row=0;row<3;row++)for(let col=0;col<3;col++)get('[data-check="'+row+'-'+col+'"]').click();
    expect(get('#guideView .count').textContent).toBe('9 / 9');
    get('[data-check="2-0"]').click();
    route('#positions');route('#guide');
    expect(get('#guideView .count').textContent).toBe('8 / 9');
    expect(get<HTMLInputElement>('[data-check="2-0"]').checked).toBe(false);
    expect(doc.querySelectorAll('[data-check]:checked')).toHaveLength(8);
  });

  it.each([['education','本科'],['major','软件工程'],['city','南昌']])('偏好排序 %s 未设提示、确定优先于未知、可清空',(key,value)=>{
    const {field,get,titles,doc}=board([{...tester,location:'地点待定',published:'2026-12-14'},developer]);
    field('#sort','fit-'+key);
    expect(get('#sortHint').textContent).toContain('设置');
    expect(titles()[0]).toBe(tester.title);
    get('[data-edit-prefs='+key+']').click();
    expect(get<HTMLDetailsElement>('#eligibilityBox').open).toBe(true);
    expect(doc.activeElement).toBe(get('#eligibilityPanel [name='+key+']'));
    field('#eligibilityPanel [name='+key+']',value!);
    get('.eligibility-apply').click();
    expect(titles()).toEqual([developer.title,tester.title]);
    expect(get('.fitline').textContent).toContain('匹配');
    get('[name=includeUnknown]').click();
    get('.eligibility-apply').click();
    expect(titles()).toEqual([developer.title]);
    get('[data-clear-eligibility]').click();
    expect(titles()[0]).toBe(tester.title);
  });

  it('从专业浏览暂时绕过个人条件，回到岗位页后恢复个人筛选',async()=>{
    const {field,get,titles,route,w}=board();
    field('[name=city]','长沙');
    get('.eligibility-apply').click();
    expect(titles()).toEqual([tester.title]);
    route('#positions?major=软件工程');
    expect(get('#majorExploreHint').hidden).toBe(false);
    expect(titles()).toEqual([developer.title]);
    const returned=new Promise<void>(resolve=>w.addEventListener('hashchange',()=>resolve(),{once:true}));
    get('[data-end-major-explore]').click();
    expect(w.location.hash).toBe('#positions');
    await returned;
    expect(get('#majorExploreHint').hidden).toBe(true);
    expect(titles()).toEqual([tester.title]);
  });

  it('报名时间分组包含今天和第七天，排除第八天、待核验、未开始和已关闭',()=>{
    const rows=[developer,tester,...[
      {title:'第八天',deadline:'2026-12-22'}, {title:'滚动',deadline:'',timingNote:'招满即止'},
      {title:'未知',deadline:''}, {title:'待核验',sourceStatus:'pending'},
      {title:'未来',opens:'2026-12-16'}, {title:'下架',closed:true},
    ].map(data=>({...developer,...data,legacyBookmarkKey:data.title}))];
    const {titles,get,field,refresh}=board(rows);
    expect(titles()).toHaveLength(5);
    get('[data-period=today]').click();
    expect(titles()).toEqual([tester.title]);
    get('[data-period=week]').click();
    expect(titles().sort()).toEqual([developer.title,tester.title].sort());
    field('#deadlineFilter','unknown');
    expect(titles()).toEqual(['滚动','未知']);
    field('#deadlineFilter','rolling');
    expect(titles()).toEqual(['滚动']);
    get('[data-period=future]').click();
    expect(titles()).toHaveLength(3);
    refresh('2026-12-16T00:00:00+08:00');
    expect(titles().sort()).toEqual([developer.title,'第八天','未来'].sort());
  });
});

describe('详情、个人状态和投递',()=>{
  it('从招聘公告查看关联岗位和附件，再返回原公告',()=>{
    const {get,field}=board(undefined,'#board');
    field('#search','集团校招','input');
    get('.articlebtn').click();
    expect(get('.related .count').textContent).toBe('2');
    get('.related [data-detail]').click();
    expect(get('#dialogTitle').textContent).toBe(developer.title);
    expect(get('#detail .source-link').getAttribute('href')).toBe(developer.source);
    expect(get('#detail a[href$="/table"]').textContent).toBe('原始岗位表');
    expect(get('.facts').textContent).toContain(child);
    get('#backDetail').click();
    expect(get('#dialogTitle').textContent).toBe('集团校招公告');
  });

  it('打开报名链接需本人确认投递；截止后隐藏报名和日历并保留收藏',()=>{
    const {get,store,refresh,route,titles,button}=board([developer]);
    get('.articlebtn').click();
    get('#detail [data-save]').click();
    const apply=get<HTMLAnchorElement>('#detail [data-apply]');
    expect(apply.hidden).toBe(false);
    expect(apply.href).toBe(developer.applyUrl);
    expect(apply.href).not.toBe(developer.source);
    apply.click();
    expect(get('#submissionPrompt').hidden).toBe(false);
    expect(store.has('xiangqi:application:1:dev')).toBe(false);
    button('标记已投递').click();
    expect(JSON.parse(store.get('xiangqi:application:1:dev')!).stage).toBe('已投递');
    expect(get('#submissionPrompt').hidden).toBe(true);
    expect(get('#trackCount').textContent).toBe('1');
    expect(get('[data-calendar]').hidden).toBe(false);
    refresh('2026-12-21T17:00:00+08:00');
    expect(titles()).toEqual([]);
    expect(get('[data-apply]').hidden).toBe(true);
    expect(get('[data-calendar]').hidden).toBe(true);
    route('#saved');
    expect(titles()).toEqual([developer.title]);
    get('#cards [data-save]').click();
    expect(titles()).toEqual([]);
  });

  it('生成日历文件并展示下载结果',()=>{
    const {w,get}=board([developer]);
    const create=vi.fn(()=>'blob:https://fixture.invalid/1');
    w.URL.createObjectURL=create;
    const click=vi.spyOn(w.HTMLAnchorElement.prototype,'click').mockImplementation(()=>{});
    get('.articlebtn').click();
    get('[data-calendar]').click();
    expect(create).toHaveBeenCalledWith(expect.objectContaining({type:'text/calendar;charset=utf-8'}));
    expect(click.mock.instances[0]).toMatchObject({download:developer.title+'-报名截止.ics'});
    expect(get('#calendarStatus').hidden).toBe(false);
  });

  it('公告和岗位分开收藏，切换账号清空原账号的收藏与清单',()=>{
    const {get,store,route,changed,titles}=board([developer]);
    get('[data-save]').click();
    route('#board?company='+parent);
    get('[data-save]').click();
    route('#saved');
    expect(titles().sort()).toEqual([developer.title,'集团校招公告'].sort());
    route('#guide');
    get('[data-check="0-1"]').click();
    route('#positions');route('#guide');
    expect(get('#guideView .count').textContent).toBe('1 / 9');
    store.clear();changed([],true);
    expect(get('#guideView .count').textContent).toBe('0 / 9');
    route('#saved');
    expect(titles()).toEqual([]);
  });

  it('投递进度、日程、备注和按阶段筛选，支持移除及撤销',()=>{
    const {get,button,field,route,titles,store}=board([developer]);
    get('.articlebtn').click();
    button('加入待投递').click();
    button('标记已投递').click();
    for(const stage of ['笔试','面试','已获录用','已结束','面试']){
      button('编辑进度').click();
      field('[name=stage]',stage);
      field('[name=writtenAt]','2026-12-17T13:30');
      field('[name=interviewAt]','2026-12-20T09:00');
      field('[name=note]','<合成备注>');
      button('保存进度').click();
      expect(JSON.parse(store.get('xiangqi:application:1:dev')!).stage).toBe(stage);
    }
    route('#tracking');
    expect(get('.progressline').textContent).toMatch(/面试.*2026-12-20 09:00/);
    field('#trackerStage','笔试');
    expect(titles()).toEqual([]);
    field('#trackerStage','面试');
    get('.articlebtn').click();
    button('编辑进度').click();
    button('移除记录').click();
    expect(titles()).toEqual([]);
    button('撤销移除').click();
    expect(titles()).toEqual([developer.title]);
    expect(get('#trackerPanel').textContent).toContain('<合成备注>');
  });

  it('编辑时保留外部更新的阶段，已删除记录不会被迟到的保存复活',()=>{
    const {get,button,field,store,changed}=board([developer]);
    const key='xiangqi:application:1:dev';
    get('.articlebtn').click();button('加入待投递').click();button('编辑进度').click();
    field('[name=note]','已核对');
    store.set(key,JSON.stringify({...JSON.parse(store.get(key)!),stage:'笔试'}));
    changed([key]);button('保存进度').click();
    expect(JSON.parse(store.get(key)!)).toMatchObject({stage:'笔试',note:'已核对'});
    button('编辑进度').click();field('[name=note]','另一条备注');
    store.delete(key);changed([key]);button('保存进度').click();
    expect(get('.tracker-status').textContent).toContain('已在另一标签页移除');
    expect(store.has(key)).toBe(false);
  });

  it('离开招聘库的对比项使用历史快照，不允许误开其他岗位的详情',()=>{
    const {get,store,changed,doc}=board([developer]);
    get('[data-compare-toggle]').click();
    const key='xiangqi:compare:1';
    const saved=JSON.parse(store.get(key)!);
    store.set(key,JSON.stringify([{id:'old-role',title:'原岗位',location:'武汉',education:'硕士'},...saved]));
    changed([key]);
    get('[data-compare-open]').click();
    const header=get('#compareDialog thead th:nth-child(2)');
    expect(header.textContent).toContain('原岗位');
    expect(header.textContent).toContain('已离开当前招聘库');
    expect(get('#compareDialog tbody tr:nth-child(3) td').textContent).toBe('武汉');
    expect(get('#compareDialog tbody tr:nth-child(5) td').textContent).toBe('硕士');
    const removed=get('#compareDialog tbody tr:last-child td');
    expect(removed.querySelector('[data-compare-job]')).toBeNull();
    expect(doc.querySelectorAll('#compareDialog [data-compare-job]')).toHaveLength(1);
    removed.querySelector<HTMLButtonElement>('[data-compare-remove]')!.click();
    expect(JSON.parse(store.get(key)!)).toEqual(saved);
    get('#compareDialog [data-compare-job]').click();
    expect(get('#dialogTitle').textContent).toBe(developer.title);
  });

  it('双岗比较、移出、打开详情、分享与失效链接',async()=>{
    const {get,w,route,doc}=board();
    get('[data-compare-toggle]').click();
    expect(get<HTMLButtonElement>('[data-compare-open]').disabled).toBe(true);
    doc.querySelectorAll<HTMLButtonElement>('[data-compare-toggle]')[1]!.click();
    get('[data-compare-open]').click();
    expect(get('#compareDialog').textContent).toContain(developer.title);
    expect(get('#compareDialog').textContent).toContain(tester.title);
    const rows=[...doc.querySelectorAll<HTMLTableRowElement>('#compareDialog tr')];
    expect(rows.slice(0,7).map(row=>[...row.cells].map(cell=>cell.textContent))).toEqual([
      ['对比项',developer.title,tester.title],
      ['用人单位',developer.unit,tester.unit],
      ['招聘企业',child,parent],
      ['岗位工作地','江西·南昌','湖南·长沙'],
      ['专业要求','软件工程','原文未注明'],
      ['学历要求','本科及以上','原文未注明'],
      ['报名截止','2026年12月21日 17:00（北京时间）','2026年12月15日 18:00（北京时间）'],
    ]);
    get('[data-compare-job]').click();
    const copy=vi.fn(async(_value:string)=>{});
    Object.assign(w.navigator,{clipboard:{writeText:copy}});
    get('[data-compare-share]').click();
    await Promise.resolve();
    expect(copy).toHaveBeenCalledOnce();
    const url=new URL(copy.mock.calls[0]![0]);
    expect(url.origin).toBe('https://fixture.invalid');
    expect(url.hash).toMatch(/^#job\?id=/);
    get('#closeDialog').click();route(url.hash);
    expect(get('#dialogTitle').textContent).toBe(developer.title);
    get('#compareBar [data-compare-remove]').click();
    expect(get('#compareBar').textContent).toContain('1 / 3');
    route('#job?id=missing');
    expect(get('#unavailableJob').hidden).toBe(false);
    expect(get<HTMLDialogElement>('#detail').open).toBe(false);
  });
});
