import {readFileSync,readdirSync} from 'node:fs';
import {expect,it} from 'vitest';

const root='dist/admissions-db/';
type Row={province:string;schoolName:string;year:number;majorName:string;level:string;type:string;planCount:number;
  sourceLocator:string;category:string;sourceId:string;subjectRequirements?:string;duration?:string;educationLevel?:string;text?:string;universityPrintedCode?:string};
const plans:Row[]=readdirSync(root).filter(n=>/^province-(33-plan-202[56]|37-plan-2025)-/.test(n))
  .flatMap(f=>(JSON.parse(readFileSync(root+f,'utf8')) as {records:Row[]}).records);
it('广州大学浙江地理信息科学专业的条件须保留原图4.8和800度',()=>{
  const rows=plans.filter(x=>x.schoolName==='广州大学'&&x.province==='浙江'&&x.year===2026&&x.majorName==='地理信息科学');
  expect(rows).toHaveLength(1);
  expect(rows[0]?.text).toContain('不招色盲，任何一眼矫正到4.8镜片度数大于800度的不宜就读');
});
it.each([[2025,18,'生态环境工程技术','220801'],[2026,32,'人工智能工程技术','310209']] as const)(
  '景德镇艺术职业大学 %i 浙江本科表按科类区分，不能把合计57人拆给普通类',(year,n,name,code)=>{
    const rows=plans.filter(x=>x.schoolName==='景德镇艺术职业大学'&&x.province==='浙江'&&x.year===year&&x.educationLevel==='本科');
    expect(rows).toHaveLength(9);
    expect(rows.reduce((a,r)=>a+r.planCount,0)).toBe(n);
    for(const row of rows)expect(row.category).toBe('综合改革');
    expect(rows.filter(x=>x.majorName===name)).toMatchObject([{universityPrintedCode:code,planCount:2}]);
  });
it('图片科类逐行对应且不能将同表所有专业的科类作为某个专业的值',()=>{
  const cells=plans.filter(r=>r.schoolName==='宜春职业技术学院'&&r.province==='浙江'&&r.year===2025&&r.sourceId.startsWith('followc-'));
  expect(cells).toHaveLength(4);
  expect(cells.filter(r=>r.majorName==='临床医学')).toMatchObject([{category:'物理'}]);
  expect(cells.filter(r=>r.category==='综合改革')).toHaveLength(3);
});

it('沈阳工学院表尾浙江列保留智能控制技术2人，不能在换页或空白批次处丢行',()=>{
  const last=plans.filter(r=>r.year===2026&&r.province==='浙江'&&r.schoolName==='沈阳工学院'&&r.majorName==='智能控制技术');
  expect(last).toMatchObject([{planCount:2,province:'浙江',educationLevel:'专科',duration:'三年',tuition:'15000'}]);
});
it('河南工业大学浙江列仅取普通及合作专业，不拿设计类8人倒填',()=>{
  for(const [year,count]of [[2025,44],[2026,50]] as const){
    const rows=plans.filter(r=>r.year===year&&r.province==='浙江'&&r.schoolName==='河南工业大学');
    expect(rows).toHaveLength(count);
    expect(rows.reduce((a,r)=>a+r.planCount,0)).toBe(102);
  }
});

it('医学专业表的浙江和山东列均保留四年与五年学制',()=>{
  const rows=plans.filter(r=>r.sourceId.startsWith('followb-')&&
    ['沈阳医学院','南京中医药大学','安徽中医药大学'].includes(r.schoolName));
  expect(rows).toHaveLength(48);
  expect(rows.filter(r=>/^[四4]年?$/.test(r.duration??''))).toHaveLength(28);
  expect(rows.filter(r=>/^[五5]年?$/.test(r.duration??''))).toHaveLength(20);
});

// 逐行独立转录校表，锁定省份列、计划人数和学制，避免学制对调后总量仍通过。
it.each([
  ["沈阳医学院","浙江",2025,[["临床医学",3,5],["麻醉学",2,5],["医学影像学",2,5],["精神医学",1,5],["口腔医学",3,5],["医学检验技术",1,4],["康复治疗学",1,4],["药学",1,4],["中药学",1,4],["护理学",1,4],["医学信息工程",1,4],["食品质量与安全",1,4]]],
  ["沈阳医学院","山东",2025,[["临床医学",5,5],["麻醉学",2,5],["医学影像学",2,5],["精神医学",1,5],["口腔医学",2,5],["医学检验技术",1,4],["康复治疗学",1,4],["药学",1,4],["护理学",2,4],["助产学",1,4]]],
  ["沈阳医学院","浙江",2026,[["临床医学",6,5],["麻醉学",2,5],["医学影像学",1,5],["口腔医学",3,5],["医学信息工程",1,4],["药学",2,4],["中药学",1,4],["康复治疗学",1,4],["老年医学与健康",1,4],["护理学",3,4]]],
  ["南京中医药大学","浙江",2026,[["中医学",4,5],["针灸推拿学",6,5],["中西医临床医学",6,5],["临床药学",5,5],["中药学",10,4],["护理学",8,4],["药学（中外合作办学）",4,4],["医学信息工程（中外合作办学）",4,4]]],
  ["安徽中医药大学","浙江",2026,[["中医学",4,5],["中医骨伤科学",2,5],["药学",1,4],["中药学",2,4],["药物经济与管理",1,4],["数据科学与大数据技术",3,4],["国际经济与贸易",2,4],["护理学",5,4]]],
 ] as const)('%s %s %i 逐专业核对人数和学制',(school,province,year,expected)=>{
  const selected=plans.filter(r=>r.schoolName===school&&r.province===province&&r.year===year&&r.sourceId.startsWith('followb-'));
  expect(selected).toHaveLength(expected.length);
  for(const [name,count,duration]of expected){
    const row=selected.filter(r=>r.majorName===name);
    expect(row).toHaveLength(1);
    expect(row[0]?.planCount).toBe(count);
    expect(duration===4 ? ['四年','4年'] : ['五年','5年']).toContain(row[0]?.duration);
  }
});

const manifest=JSON.parse(readFileSync(root+'manifest.json','utf8')) as {sources:{id:string;notes?:string}[]};
it.each([
  ['followb-19-115aa44','银川科技学院','山东',2025,[['物理类分区',8],['历史类分区',5]]],
  ['followb-24-1589429','西安建筑科技大学华清学院','山东',2025,[['物理类分区',9],['历史类分区',3]]],
  ['followb-33-afb6e24','南昌应用技术师范学院','浙江',2026,[['本科综合改革',9],['高职专科综合改革',7]]],
  ['followb-42-9fc20e4','首都经济贸易大学','山东',2025,[['综合改革普通',7],['综合改革中外合作',1]]],
  ['followb-44-a3f8212','成都文理学院','浙江',2026,[['5133普通本科',3],['5133普通专科',6]]],
  ['followb-45-9ca9c64','武汉纺织大学外经贸学院','山东',2025,[['未标专的普通行',7],['标专的行',3]]]
] as const)('同一原件的说明须覆盖不同分栏 %s %s',(id,school,province,year,parts)=>{
  const sources=manifest.sources.filter(s=>s.id===id);
  expect(sources).toHaveLength(1);
  const records=plans.filter(r=>r.sourceId===id);
  expect(records).toHaveLength(parts[0][1]+parts[1][1]);
  for(const [part,count] of parts){
    const selected=records.filter(r=>r.schoolName===school && r.province===province && r.year===year &&
      r.sourceLocator.split('｜')[1]?.includes(part));
    expect(selected).toHaveLength(count);
    expect(sources[0]?.notes).toContain(part);
  }
});

it.each([
  ['银川科技学院','山东',['应用心理学','会计学','汉语言文学','小学教育','网络与新媒体'],8,8,7],
  ['西安建筑科技大学华清学院','山东',['汉语言文学','英语','经济学'],9,20,6],
  ['安徽信息工程学院','浙江',['市场营销','财务管理','供应链管理'],3,15,14],
  ['安徽信息工程学院','山东',['市场营销','财务管理','供应链管理'],3,15,15]
] as const)('%s %s 2025 校表分区须保留，不能直接填为省选科要求',(school,province,history,physicsRows,physicsCount,historyCount)=>{
  const rows=plans.filter(r=>r.schoolName===school&&r.province===province&&r.year===2025);
  expect(rows).toHaveLength(history.length+physicsRows);
  expect(rows.filter(r=>r.category.includes('历史类')).map(r=>r.majorName).sort()).toEqual([...history].sort());
  for(const [name,count]of [['物理类',physicsCount],['历史类',historyCount]] as const){
    const selected=rows.filter(r=>r.category==='校表'+name+'分区（省级选科待核）');
    expect(selected.reduce((a,b)=>a+b.planCount,0)).toBe(count);
    for(const row of selected){
      expect(row.subjectRequirements).toBeUndefined();
      expect(manifest.sources.find(s=>s.id===row.sourceId)?.notes).toContain(name+'分区');
    }
  }
});

it.each([
  ['南京中医药大学','浙江',2026,'综合改革',8],
  ['安徽中医药大学','浙江',2026,'综合改革',8],
  ['山西医科大学','浙江',2026,'校表物理类分区（省级选科待核）',5],
  ['西安建筑科技大学华清学院','浙江',2025,'校表物理类分区（省级选科待核）',7]
] as const)('%s %s %i 校表的综合改革或科类文字应如实反映',(school,province,year,label,n)=>{
  const rows=plans.filter(r=>r.schoolName===school&&r.province===province&&r.year===year);
  expect(rows).toHaveLength(n);
  for(const r of rows)expect(r.category).toBe(label);
});

it('没有可靠科类时保留待核，不能断言原表没有分栏',()=>{
  const rows=plans.filter(r=>r.sourceId.startsWith('follow')||r.sourceId.startsWith('jdv51-')||r.sourceId==='zjpub50-gs25j');
  expect(rows).toHaveLength(1133);
  expect(rows.filter(r=>!r.category.trim()||r.category==='原表未分科类').map(r=>r.sourceId).slice(0,3)).toEqual([]);
});

it('晋中信息学院山东普通表四种科类分栏分别体现，不能转写为必选条件',()=>{
  const rows=plans.filter(r=>r.schoolName==='晋中信息学院'&&r.province==='山东'&&r.year===2025);
  expect(rows).toHaveLength(10);
  for(const [category,names]of [
    ['理工/物理类/综合改革',['计算机科学与技术','网络工程','机械设计制造及其自动化','电气工程及其自动化']],
    ['物理类/综合改革',['金融科技']],['历史类/综合改革',['国际经济与贸易']],
    ['文史/历史类/综合改革',['互联网金融','审计学','财务管理','英语']]
  ] as const){
    expect(rows.filter(r=>r.category==='校表'+category+'（省级选科待核）').map(r=>r.majorName).sort()).toEqual([...names].sort());
  }
  // 选考科目另列，不可由物理类或历史类分区推断。
  for(const r of rows){
    const science=['计算机科学与技术','网络工程','机械设计制造及其自动化','电气工程及其自动化'];
    const required=science.includes(r.majorName)?'物理、化学':r.majorName==='金融科技'?'物理':'不提科目要求';
    expect(r.subjectRequirements).toBe(required);
  }
});

it('沈阳医学院科类二按表下注明的综合改革列核对，护理专业合并格不拆分',()=>{
  const rows=plans.filter(r=>r.schoolName==='沈阳医学院'&&r.sourceId.startsWith('followb-'));
  expect(rows).toHaveLength(32);
  for(const r of rows)expect(r.category).toBe('综合改革');
  const merged=rows.filter(r=>r.year===2026&&r.majorName==='护理学');
  expect(merged).toMatchObject([{province:'浙江',planCount:3}]);
  expect(merged[0]?.text).toContain('必选物理生物及必选历史生物');
  expect(merged[0]?.subjectRequirements).toBeUndefined();
});
