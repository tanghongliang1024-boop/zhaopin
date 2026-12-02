import { describe, expect, it } from 'vitest';
import { getSchoolProfile, renderSchoolProfile, type SchoolRegistry, type SchoolProfileSchool, type DesignationKey } from '../../../src/modules/admissions';

// Small synthetic registry: codes and memberships are explicit independent expectations.
// Actual national-list completeness is verified in the separate production-data suite.
const school: SchoolProfileSchool = {name:'甲大学',code:'4100000001',province:'湖南',city:'长沙市',level:'本科',supervisor:'教育部',ownership:'未标注'};
const registry: SchoolRegistry = {
  verifiedAt:'2026-12-02',
  sources:[
    {id:'985',title:'985工程历史名单',url:'https://www.moe.gov.cn/list985',year:2006},
    {id:'211',title:'211工程历史名单',url:'https://www.moe.gov.cn/list211',year:2005},
    {id:'dfc',title:'第二轮双一流建设高校名单',url:'https://www.moe.gov.cn/list-dfc',year:2022}
  ],
  lists:{
    project985:{complete:true,sourceIds:['985'],schoolCodes:['4100000001']},
    project211:{complete:true,sourceIds:['211'],schoolCodes:['4100000001','4100000002']},
    doubleFirstClass:{complete:true,sourceIds:['dfc'],schoolCodes:['4100000001','4100000002','4100000003']}
  }
};
const statuses=(code: string | null, input: SchoolRegistry | null=registry)=>getSchoolProfile({...school,code},input).designations.map(x=>x.status);
const entry=(input:SchoolRegistry,key:DesignationKey)=>getSchoolProfile(school,input).designations.find(x=>x.key===key);

describe('verified school designations',()=>{
  it.each([
    ['4100000001',['yes','yes','yes']],
    ['4100000002',['no','yes','yes']],
    ['4100000003',['no','no','yes']],
    ['4100000004',['no','no','no']]
  ])('keeps the three independent memberships separate for %s',(code,expected)=>expect(statuses(code)).toEqual(expected));
  it('does not inherit designations from an identical name with a different code',()=>{
    const p=getSchoolProfile({...school,code:'4100000004'},registry);
    expect(p.designations.map(x=>x.status)).toEqual(['no','no','no']);
    expect(p.priorityStatus).toBe('unknown');
  });
  it('does not transfer parent-school labels to an independent college',()=>{
    expect(getSchoolProfile({...school,name:'甲大学独立学院',code:'4100000004'},registry).confirmedTypes).toEqual([]);
  });
  it.each([null,'','10001','not-a-code'])('keeps an absent/invalid catalogue code unknown: %s',code=>expect(statuses(code)).toEqual(['unknown','unknown','unknown']));
  it('keeps missing registry unknown',()=>expect(statuses(school.code??null,null)).toEqual(['unknown','unknown','unknown']));
  it('does not infer 211 from a 985 entry when the 211 source is missing',()=>{
    const p=getSchoolProfile(school,{...registry,lists:{project985:registry.lists.project985!}});
    expect(p.designations.map(x=>x.status)).toEqual(['yes','unknown','unknown']);
  });
  it('treats an unlisted school in an incomplete list as unknown, not excluded',()=>{
    const partial={...registry,lists:{...registry.lists,project985:{...registry.lists.project985!,complete:false}}};
    expect(getSchoolProfile({...school,code:'4100000004'},partial).designations[0]?.status).toBe('unknown');
    expect(entry(partial,'project985')?.status).toBe('yes');
  });
  it.each([
    {sources:[]},
    {sources:registry.sources.map(s=>({...s,url:'javascript:alert(1)'}))},
    {lists:{project985:{...registry.lists.project985!,sourceIds:['missing']}}}
  ])('requires traceable source evidence before affirming or excluding',override=>{
    expect(entry({...registry,...override},'project985')?.status).toBe('unknown');
    expect(getSchoolProfile({...school,code:'4100000004'},{...registry,...override}).designations[0]?.status).toBe('unknown');
  });
  it('retains source years and historical-versus-current-project explanations',()=>{
    const p=getSchoolProfile(school,registry);
    expect(p.designations[0]?.scope).toContain('历史建设项目');
    expect(p.designations[1]?.scope).toContain('历史建设项目');
    expect(p.designations[2]?.scope).toContain('2022');
    expect(p.designations[2]?.sources[0]?.title).toBe('第二轮双一流建设高校名单');
    expect(p.verifiedAt).toBe('2026-12-02');
  });
  it('does not equate non-membership in national lists with not being a key university',()=>{
    const p=getSchoolProfile({...school,code:'4100000004'},registry);
    expect(p.priorityStatus).toBe('unknown');expect(p.provincialStatus).toBe('unknown');
    expect(renderSchoolProfile({...school,code:'4100000004'},registry)).not.toContain('非重点');
  });
  it('shows only source-backed provincial labels without inferring national labels',()=>{
    const regional:SchoolRegistry={...registry,sources:[...registry.sources,{id:'province',title:'省教育厅建设名单',url:'https://jyt.hunan.gov.cn/example',year:2025}],provincial:{'4100000004':{labels:['省属重点建设高校'],sourceIds:['province']}}};
    const p=getSchoolProfile({...school,code:'4100000004'},regional);
    expect(p.provincialStatus).toBe('yes');expect(p.priorityStatus).toBe('yes');
    expect(p.confirmedTypes).toEqual(['省属重点建设高校']);
    expect(p.designations.map(x=>x.status)).toEqual(['no','no','no']);
    expect(p.sources.some(x=>x.id==='province')).toBe(true);
  });
  it('ignores provincial labels that lack a source',()=>{
    const p=getSchoolProfile({...school,code:'4100000004'},{...registry,provincial:{'4100000004':{labels:['省属重点'],sourceIds:['missing']}}});
    expect(p.provincialStatus).toBe('unknown');expect(p.confirmedTypes).toEqual([]);
  });
});

describe('brief profile from supplied catalogue facts',()=>{
  it('includes location, level, supervisor and explicitly unknown ownership',()=>{
    const p=getSchoolProfile(school,registry);
    expect(p.summary).toContain('甲大学');expect(p.summary).toContain('长沙市');expect(p.summary).toContain('本科');
    expect(p.facts).toContainEqual({label:'主管部门',value:'教育部'});
    expect(p.facts.find(x=>x.label==='办学性质')?.value).toContain('待核实');
    expect(p.summary).not.toContain('公办');expect(p.summary).not.toContain('历史悠久');
  });
  it('preserves an explicitly supplied private status and does not default a missing level to undergraduate',()=>{
    const p=getSchoolProfile({name:'乙学院',ownership:'民办'},registry);
    expect(p.facts).toContainEqual({label:'办学性质',value:'民办'});
    expect(p.facts.find(x=>x.label==='办学层次')?.value).toContain('待核实');
    expect(p.summary).not.toContain('本科');
  });
  it('does not mutate or retain mutable output references to caller data',()=>{
    const input=structuredClone(registry);const before=JSON.stringify(input);
    const p=getSchoolProfile(school,input);
    expect(JSON.stringify(input)).toBe(before);
    input.sources[0]!.title='changed outside';
    expect(p.sources.find(x=>x.id==='985')?.title).toBe('985工程历史名单');
    expect(getSchoolProfile({...school,code:'4100000003'},registry).confirmedTypes).toEqual(['双一流建设高校']);
  });
});

describe('safe accessible profile markup',()=>{
  it('renders all three explicit yes/no/unknown rows and source/date metadata',()=>{
    const html=renderSchoolProfile({...school,code:'4100000003'},registry);
    expect(html).toContain('data-school-profile');expect(html).toContain('院校概况');
    expect(html).toContain('data-designation="project985" data-status="no"');
    expect(html).toContain('data-designation="project211" data-status="no"');
    expect(html).toContain('data-designation="doubleFirstClass" data-status="yes"');
    expect(html).toContain('未列入该名单');expect(html).toContain('重点建设类型');
    expect(html).toContain('省属重点');expect(html).toContain('待核实');
    expect(html).toContain('2026-12-02');expect(html).toContain('https://www.moe.gov.cn/list-dfc');
    expect(html).toContain('rel="noopener noreferrer"');
  });
  it('escapes names, ownership, provincial labels and source titles without active HTML injection',()=>{
    const attack={...registry,sources:registry.sources.map(s=>({...s,title:'<img src=x onerror=alert(1)>'})),provincial:{'4100000001':{labels:['<script>alert(1)</script>'],sourceIds:['985']}}};
    const html=renderSchoolProfile({...school,name:'<img src=x onerror=alert(1)>',ownership:'<svg/onload=alert(1)>'},attack);
    expect(html).not.toMatch(/<(?:script|img|svg)[ >\/]/i);
    expect(html).toContain('&lt;img');expect(html).toContain('&lt;svg');expect(html).toContain('&lt;script');
  });
  it('rejects unsafe source protocols and renders unknown status instead',()=>{
    const html=renderSchoolProfile(school,{...registry,sources:registry.sources.map(s=>({...s,url:'data:text/html,<script>alert(1)</script>'}))});
    expect(html).not.toContain('href="data:');expect(html).not.toContain('href="javascript:');
    expect(html.match(/data-status="unknown"/g)).toHaveLength(3);
  });
});
