import { describe, expect, it, vi } from 'vitest';
import { loadLegacy } from '../characterization/legacy-harness';

const now = Date.parse('2026-12-15T09:00:00+08:00');
const role = {
  isPosition: true, bookmarkKey: 'role-a', company: '合成甲公司', title: '软件开发',
  source: 'https://fixture.invalid/notice-a'
};
const appKey = 'xiangqi:application:1:role-a';
const compareKey = 'xiangqi:compare:1';

function session(rows: Record<string, string> = {}) {
  const store = new Map(Object.entries(rows));
  const choices = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { store.set(key, value); }),
    keys: () => store.keys()
  };
  const document = Object.assign(new EventTarget(), { getElementById: () => null });
  const window = Object.assign(new EventTarget(), { GaojiuChoices: choices });
  const globals = { window, document, Date: class extends Date { static override now() { return now; } } };
  const tracker = loadLegacy('tracker.js', globals).Tracker;
  const share = vi.fn(async (_data: ShareData) => {});
  const writeText = vi.fn();
  const compare = loadLegacy('compare.js', {
    ...globals, location: {href: 'https://fixture.invalid/site/?private=1#tracking'},
    navigator: { share, clipboard: { writeText } }, btoa,
  }).JobCompare;
  return { tracker, compare, store, choices, document, share, writeText };
}

describe('投递记录与备考任务', () => {
  it('只识别合法阶段，校验闰日与时间，各岗位记录互不串用', () => {
    const {tracker} = session({
      [appKey]: JSON.stringify({stage:'面试', writtenAt:'2026-02-29T12:00', interviewAt:'2028-02-29T09:30',
        prepDone: {practice:'true', review:true}, note:'甲'.repeat(1201)}),
      [appKey+'-bad']: '{',
      [appKey+'-stage']: JSON.stringify({stage:'只读过公告'}),
      other: JSON.stringify({stage:'已投递'})
    });
    expect(tracker.count()).toBe(1);
    expect(tracker.get(role)).toMatchObject({
      stage:'面试', writtenAt:'', interviewAt:'2028-02-29T09:30', note:'甲'.repeat(1200),
      prepDone: {'read-notice':false, practice:false, review:true}
    });
    expect(tracker.has({...role, bookmarkKey:'role-b'})).toBe(false);
    expect(tracker.get({...role, isPosition:false})).toBeNull();
  });

  it('首次备考只生成待投递，后续勾选保留另一标签更新的进度和备注', () => {
    const {tracker,store} = session();
    const onChange = vi.fn();
    tracker.init({onChange});
    expect(tracker.setPrep(role, 'practice', true)).toBe(true);
    const saved = JSON.parse(store.get(appKey)!);
    expect(saved).toMatchObject({stage:'待投递', updatedAt:now, prepDone:{practice:true}});
    store.set(appKey, JSON.stringify({...saved, stage:'笔试', note:'需带证件'}));
    expect(tracker.setPrep(role, 'review', true)).toBe(true);
    expect(tracker.get(role)).toMatchObject({stage:'笔试', note:'需带证件', prepDone:{practice:true, review:true}});
    expect(tracker.setPrep(role, 'practice', false)).toBe(true);
    expect(JSON.parse(store.get(appKey)!)).toMatchObject({stage:'笔试', note:'需带证件', prepDone:{practice:false, review:true}});
    expect(onChange).toHaveBeenCalledTimes(3);
  });

  it('拒绝公告、未知任务、非布尔值，写入失败时不伪造进度', () => {
    const {tracker,choices} = session();
    const onChange = vi.fn();
    tracker.init({onChange});
    expect(tracker.setPrep({...role,isPosition:false}, 'practice', true)).toBe(false);
    expect(tracker.setPrep(role, 'unknown', true)).toBe(false);
    expect(tracker.setPrep(role, 'practice', 'false')).toBe(false);
    expect(choices.setItem).not.toHaveBeenCalled();
    choices.setItem.mockImplementationOnce(() => { throw new Error('quota'); });
    expect(tracker.setPrep(role, 'read-notice', true)).toBe(false);
    expect(tracker.has(role)).toBe(false);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('下架时能找回安全快照，重新收录后消除重复，切换所有者清理缓存', () => {
    const {tracker,store,document} = session();
    tracker.init();
    expect(tracker.setPrep({...role, source:'javascript:void(0)', assessments:['笔试',false]}, 'read-notice', true)).toBe(true);
    expect(tracker.missing([])).toEqual([expect.objectContaining({
      title:'软件开发', company:'合成甲公司', archived:true, source:'', url:'', bookmarkKey:'role-a', assessments:['笔试']
    })]);
    expect(tracker.missing([role])).toEqual([]);
    store.clear();
    document.dispatchEvent(new CustomEvent('gaojiu:choices-changed',{detail:{ownerChanged:true,keys:[]}}));
    expect(tracker.count()).toBe(0);
    expect(tracker.missing([])).toEqual([]);
  });
});

describe('岗位对比和分享', () => {
  it('同一公告的不同岗位可分别分享，顺序变化不影响解析，链接排除当前查询参数', async () => {
    const {compare,share} = session();
    const second = {...role, title:'软件测试', bookmarkKey:'role-b'};
    compare.init({roles:[role, second]});
    const firstLink = compare.link(role);
    const secondLink = compare.link(second);
    expect(firstLink).not.toEqual(secondLink);
    const id = new URL(firstLink).hash.slice('#job?id='.length);
    expect(firstLink).toMatch(/^https:\/\/fixture\.invalid\/site\/#job\?id=p-/);
    compare.init({roles:[second,role]});
    expect(compare.resolve(id)).toBe(role);
    expect(compare.link(second)).toBe(secondLink);
    expect(await compare.share(role)).toBe(true);
    expect(share).toHaveBeenCalledWith({title:'合成甲公司 · 软件开发',url:firstLink});
  });

  it('国聘数字标识保留完整精度，用户取消系统分享后不再复制', async () => {
    const {compare,share,writeText} = session();
    const gp = {...role, source:'https://www.iguopin.com/job/detail?from=feed&id=123456789012345678&view=mini'};
    compare.init({roles:[gp]});
    expect(compare.link(gp)).toBe('https://fixture.invalid/site/#job?id=gp-123456789012345678');
    expect(compare.resolve('gp-123456789012345678')).toBe(gp);
    share.mockRejectedValueOnce(new DOMException('cancel', 'AbortError'));
    expect(await compare.share(gp)).toBe(false);
    expect(writeText).not.toHaveBeenCalled();
  });

  it('短键碰撞时旧链接失效，两个新链接分别指向正确来源', () => {
    const {compare} = session();
    const another = {...role,source:'https://fixture.invalid/notice-b'};
    compare.init({roles:[role]});
    const short = compare.id(role);
    compare.init({roles:[role,another]});
    expect(compare.resolve(short)).toBeNull();
    const a = compare.id(role), b = compare.id(another);
    expect(a).not.toBe(b);
    compare.init({roles:[another,role]});
    expect(compare.resolve(a)).toBe(role);
    expect(compare.resolve(b)).toBe(another);
  });

  it('最多保留三项，重开保留选择，移出后可以再选；未收录岗位不可选', () => {
    const {compare,store} = session();
    const roles = ['甲','乙','丙','丁'].map(title => ({...role,title,bookmarkKey:title}));
    compare.init({roles});
    for(const r of roles.slice(0,3)) expect(compare.toggle(r)).toMatchObject({ok:true,selected:true});
    expect(compare.toggle(roles[3])).toMatchObject({ok:false});
    expect(compare.toggle(role)).toMatchObject({ok:false});
    expect(JSON.parse(store.get(compareKey)!).map((r:{title:string})=>r.title)).toEqual(['甲','乙','丙']);
    compare.init({roles});
    expect(compare.has(roles[0])).toBe(true);
    expect(compare.toggle(roles[0])).toMatchObject({ok:true,selected:false});
    expect(compare.toggle(roles[3])).toMatchObject({ok:true,selected:true});
    expect(JSON.parse(store.get(compareKey)!).map((r:{title:string})=>r.title)).toEqual(['乙','丙','丁']);
  });
});

const source = 'https://fixture.invalid/official';
const grid = {company:'国家电网有限公司', unit:'国网湖南省电力有限公司 · 技术部', title:'电气工程师', workProvinces:['湖南'], source};
function exam(papers: object[], guides: object[] = []) {
  const window = {GaojiuExamPapers:papers,GaojiuExamGuides:guides};
  return loadLegacy('exam-prep.js',{window}).ExamPrep;
}

describe('笔试资料匹配', () => {
  it('同单位同方向优先，再看同集团同方向和通卷；跨方向单列，排除其他集团和危险来源', () => {
    const local = {company:'国网湖南省电力有限公司',title:'电工试题',year:'2023',url:source};
    const recent = {...local, year:'2025'};
    const sister = {...local,company:'国网江西省电力有限公司',year:'2026'};
    const general = {...local,title:'基础试卷'};
    const other = {...local,title:'财务试题'};
    const {recommendations,otherPapers,direction} = exam([
      other,general,sister,local,recent,{...local,company:'南方电网有限公司'},
      {...local,url:'javascript:alert(1)'},{...local,url:'https://a:b@fixture.invalid/private'}
    ]).match(grid);
    expect(direction.id).toBe('electrical');
    expect(recommendations.map((r:{paper:object})=>r.paper)).toEqual([recent,local,sister,general]);
    expect(otherPapers).toEqual([expect.objectContaining({paper:other,sameDirection:false})]);
  });

  it('岗位方向冲突时待确认，不凭专业覆盖标题；无方向标题时可用专业', () => {
    const api = exam([]);
    expect(api.match({...grid,title:'电气及软件',major:'财务'}).direction.id).toBe('unknown');
    expect(api.match({...grid,title:'培训生',major:'软件工程'}).direction.id).toBe('software');
    expect(api.match({...grid,title:'数据管理',major:'财务'}).direction.id).toBe('software');
  });

  it('指南校验地区、岗位方向和来源，指定公告时不以相同集团替代来源', () => {
    const region = {url:source,scope:'group',companyAliases:['国家电网'],region:'湖南',jobFamilies:['electrical']};
    const exact = {url:source,sourceUrls:[source]};
    const {guides} = exam([], [
      region,{...region, region:'江西'}, {...region,jobFamilies:['finance']}, {...region, url:'file:///bad'},
      exact, {...region,sourceUrls:['https://fixture.invalid/different']}, {...region,companyAliases:['南方电网']}
    ]).match(grid);
    expect(guides).toEqual([region,exact]);
  });
});
