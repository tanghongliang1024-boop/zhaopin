import test from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../src/modules/admissions/domain/simulation.ts';
const profile={province:'湖南',year:'2026',subjects:['物理','化学','生物'],track:'新高考选科',score:'600',rank:''};
const base={province:'湖南',year:2026,category:'物理类'};
const rank={...base,type:'rank',batch:'普通高考',score:600,count:493,cumulative:18876};
const plan={...base,type:'plan',level:'major',schoolName:'甲大学',majorName:'数学',batch:'本科批（普通）',admissionType:'普通类',subjectRequirements:'物理+化学',planCount:8,groupCode:'107'};
const line={...base,type:'admission',level:'group',schoolName:'甲大学',batch:'本科批',round:'第一次投档',groupCode:'107',minScore:598};
const run=(p={},rows=[rank,plan,line])=>sim.recommend({...profile,...p},rows);
test('同分首末位次均能反查，冲突不分档',()=>{
 assert.deepEqual(run().range,[18384,18876]);
 for(const value of ['18384','18876'])assert.equal(run({score:'',rank:value}).score,600);
 for(const value of ['18383','18877'])assert.equal(run({score:'',rank:value}).score,null);
 assert.equal(run({rank:'18877'}).items[0].band,'待核');
 for(const patch of [{year:2025},{category:'历史类'},{province:'江西'},{isRange:true},{count:0}])
   assert.equal(run({},[{...rank,...patch}]).range,null);
 assert.equal(run({},[rank,rank]).range,null);
});
test('不混用省年科类批次，未知和不满足不进入推荐',()=>{
 for(const patch of [{year:2025},{category:'历史类'},{province:'江西'},{batch:'本科提前批'},{admissionType:'专项'},{level:'group'},{planCount:null},{subjectRequirements:'不限或其他'},{subjectRequirements:'物理+政治'},{subjectRequirements:''}])
   assert.equal(run({},[{...plan,...patch}]).items.length,0,JSON.stringify(patch));
 for(const patch of [{track:'理科'},{year:'2027'},{subjects:['物理','历史']}])assert.equal(run(patch).items.length,0);
 assert.equal(run({},[{...plan,subjectRequirements:'物理,化学(2门科目考生均须选考方可报考)'}]).items.length,1);
});
test('模拟分差边界，缺失或歧义不分档',()=>{
 for(const [score,band] of [[620,'冲'],[601,'冲'],[600,'稳'],[591,'稳'],[590,'保'],[621,'高风险']])
   assert.equal(run({},[plan,{...line,minScore:score}]).items[0].band,band);
 for(const patch of [{groupCode:'108'},{schoolName:'乙校'},{batch:'提前批'},{round:'第二次投档'},{category:'历史类'},{minScore:null},{year:2025}])
   assert.equal(run({},[plan,{...line,...patch}]).items[0].band,'待核');
 assert.equal(run({},[plan,line,line]).items[0].band,'待核');
 assert.equal(run({score:''}).items[0].band,'待核');
});
test('湖北省级组号按原表院校代码核对，不按尾号猜测',()=>{
 const hb={province:'湖北',batch:'本科普通批'};
 const item={...plan,...hb,groupCode:'09'};
 const threshold={...line,...hb,schoolCode:'A141',groupCode:'A14109',round:'平行志愿'};
 assert.equal(run(hb,[item,threshold]).items[0].band,'稳');
 assert.equal(run(hb,[item,{...threshold,groupCode:'B22209'}]).items[0].band,'待核');
});
test('名次表未收录、总人数异常或合并分数段不能反推',()=>{
 for(const patch of [{isRange:true},{scoreLabel:'600及以上'},{count:20000},{cumulative:null}]){
   const x=run({score:'',rank:'18876'},[{...rank,...patch},plan,line]);
   assert.equal(x.score,null);
   assert.equal(x.items[0].band,'待核');
 }
});
test('院校模式按同年同校同批次组归并，分校、不同组及未列组号保留边界',()=>{
 const rows=[plan,{...plan,majorName:'物理学'},{...plan,schoolName:'乙大学'},
   {...plan,groupCode:'108'},{...plan,batch:'本科普通批'},
   {...plan,groupCode:''},{...plan,groupCode:''},line,rank];
 const result=run({},rows);
 const groups=sim.schoolGroups(result.items);
 assert.equal(groups.length,6);
 assert.deepEqual(groups[0].map(x=>x.plan.majorName),['数学','物理学']);
 assert.equal(sim.schoolGroups(run({},[plan,{...plan,year:2025},line]).items).length,1);
});
test('组线同分末位严格限定年份、省份和科类，不拿分数段代替',()=>{
 const point={...rank,score:598,cumulative:19500};
 assert.equal(run({},[plan,line,point,rank]).items[0].lineRank,19500);
 for(const patch of [{year:2025},{province:'湖北'},{category:'历史类'},{isRange:true},{count:0}])
   assert.equal(run({},[plan,line,{...point,...patch}]).items[0].lineRank,null);
 assert.equal(run({},[plan,line,point,point]).items[0].lineRank,null);
});
test('定制按冲稳保取最接近组线的不同学校，缺档不补造',()=>{
 const fixture=[['甲',604],['甲',600],['乙',598],['丙',583],['丁',589],['戊',630]].flatMap(([schoolName,minScore],i)=>{
   const groupCode=String(101+i);
   return [{...plan,schoolName,groupCode},{...line,schoolName,groupCode,minScore}];
 });
 const picks=rows=>sim.shortlist(run({},rows).items).map(i=>[i.band,i.plan.schoolName,i.delta]);
 assert.deepEqual(picks(fixture),[['冲','甲',-4],['稳','乙',2],['保','丁',11]]);
 assert.deepEqual(picks(fixture.slice(0,4)),[['冲','甲',-4]]);
 assert.deepEqual(picks([plan]),[]);
});

test('物化必选不能遗漏任一科，专项不混入，合作办学保持分类',()=>{
 const xt={...plan,subjectRequirements:'物化必选'};
 assert.equal(run({},[xt]).items.length,1);
 assert.equal(run({subjects:['物理','生物','地理']},[xt]).items.length,0);
 const coop={...plan,admissionType:'中外合作办学',majorName:'药学(中外合作办学)'};
 assert.equal(run({},[coop]).items[0].kind,'中外合作办学');
 assert.equal(run({},[{...coop,admissionType:'普通类'}]).items[0].kind,'中外合作办学');
 assert.equal(run({},[{...coop,admissionType:'国家专项计划'}]).items.length,0);
});
test('同分末位比较尊重手填位次，跨年不取值',()=>{
 const point={...rank,score:598,cumulative:20000};
 assert.equal(run({},[rank,point,plan,line]).items[0].rankDelta,1124);
 assert.equal(run({rank:'18500'},[rank,point,plan,line]).items[0].rankDelta,1500);
 assert.equal(run({},[rank,{...point,year:2025},plan,line]).items[0].rankDelta,null);
 assert.equal(run({rank:'1'},[rank,point,plan,line]).items[0].rankDelta,null);
});

test('历史专业记录排除跨校、同年、跨省、专项、组级与科类混用',()=>{
 const prev={...line,year:2025,level:'major',majorName:'数学',admissionType:'普通类',groupCode:''};
 const others=[{year:2026},{province:'湖北'},{level:'group'},{schoolName:'乙大学'},{category:'历史类'},{admissionType:'国家专项计划'},{majorName:'数学类'}];
 assert.deepEqual(sim.majorHistory([prev,...others.map(o=>({...prev,...o}))],plan,2025),[prev]);
 assert.deepEqual(sim.majorHistory([{...prev,year:2026}],plan,2026),[]);
});
test('投档线仅供检索，同年省科类独立，不能推成推荐专业',()=>{
 const refs=[line,{...line,category:'历史类'},{...line,year:2025},{...line,province:'广东'}];
 assert.deepEqual(sim.filingReferences(refs,'湖南','2026','物理类','甲'),[line]);
 assert.equal(run({},refs).items.length,0);
});

test('湖南普通本科缺批次须有唯一普通本科首投组佐证',()=>{
  const source={...plan,batch:undefined,educationLevel:'普通本科',admissionType:'普通',groupCode:'111',schoolName:'首都师范大学'};
  const proof={...line,schoolName:source.schoolName,groupCode:'111',groupName:'第111组',minScore:606};
  const find=(patch={},lines=[proof],profilePatch={})=>run(profilePatch,[rank,{...source,...patch},...lines]).items;
  assert.equal(find().length,1);
  assert.equal(find()[0].plan.batch,'本科批');
  assert.equal(find()[0].band,'冲');
  assert.equal(source.batch,undefined);
  for(const patch of [{batch:'提前批'},{educationLevel:undefined},{admissionType:'国家专项'},{groupCode:undefined}])
    assert.equal(find(patch).length,0);
  for(const patch of [{year:2025},{province:'湖北'},{category:'历史类'},{groupCode:'112'},{schoolName:'乙大学'},{groupName:'第111组(国家专项)'},{batch:'提前批'},{round:'征集志愿'},{minScore:undefined}])
    assert.equal(find({},[{...proof,...patch}]).length,0);
  assert.equal(find({},[proof,proof]).length,0);
  assert.equal(find({},[],{}).length,0);
  assert.equal(find({},[proof],{subjects:['物理','地理','生物']}).length,0);
});

test('湖南2026首师大官网第17表与省首投表2123、2124行交叉核对',async()=>{
  const {readdirSync,readFileSync}=await import('node:fs');
  const db=new URL('../admissions-db/',import.meta.url);
  const rows=readdirSync(db).filter(f=>/^province-43-(plan|admission|rank)-2026-.*\.json$/.test(f))
    .flatMap(f=>JSON.parse(readFileSync(new URL(f,db),'utf8')).records);
  const groups=sim.schoolGroups(run({},rows).items.filter(x=>x.plan.schoolName==='首都师范大学'));
  assert.deepEqual(groups.map(g=>[g[0].plan.groupCode,g[0].line.minScore,g[0].lineRank,g[0].band,
    g.map(x=>[x.plan.majorName,x.plan.planCount]).sort()]),[
    ['111',606,16047,'冲',[['数学与应用数学(教育部拔尖计划实验班)',2],['数学类(数理实验班)',4]].sort()],
    ['112',608,15151,'冲',[['人工智能(拔尖创新班)',1],['人工智能',3],['电子信息工程',2],['计算机科学与技术',2],['大数据管理与应用',1]].sort()]
  ]);
});

async function hunanRows(year) {
  const {readdirSync,readFileSync}=await import('node:fs');
  const db=new URL('../admissions-db/',import.meta.url);
  const {files}=JSON.parse(readFileSync(new URL('manifest.json',db))).provinces.find(x=>x.province==='湖南');
  return files.filter(f=>f.year===year).flatMap(f=>JSON.parse(readFileSync(new URL(f.file,db))).records);
}
test('湖南华工216组仅物化可见，校内组6不得冒充省组',async()=>{
  const rows=await hunanRows(2026);
  const select=p=>run(p,rows).items.filter(x=>x.plan.schoolName==='华南理工大学'&&x.plan.groupCode==='216');
  assert.deepEqual(select({}).map(x=>[x.plan.majorName,x.plan.planCount,x.line.minScore,x.lineRank,x.band,x.kind]),
    [['工业设计（中外合作办学）',5,606,16047,'冲','中外合作办学']]);
  assert.deepEqual(select({subjects:['物理','地理','生物']}),[]);
  const plans=rows.filter(r=>r.type==='plan'&&r.schoolName==='华南理工大学');
  assert.equal(plans.length,49);
  assert.equal(plans.reduce((n,x)=>n+x.planCount,0),215);
  assert.equal(run({},rows).items.some(x=>x.plan.schoolName==='华南理工大学'&&/^(3|V)/.test(x.plan.groupCode)),false);
});
test('中南普通本科35条按湖南组号补证，区分两个土木项目',async()=>{
  const rows=await hunanRows(2026);
  const plans=rows.filter(x=>x.sourceId==='csu-plan'&&x.category==='物理类');
  assert.equal(plans.length,35);
  assert.deepEqual([...new Set(plans.map(p=>p.groupCode))].sort(),['106','107','108','112','113','209','210','211']);
  assert.equal(plans.reduce((n,x)=>n+x.planCount,0),763);
  assert.equal(new Set(plans.filter(p=>p.majorName.includes('土木工程')).map(p=>p.majorCode)).size,2);
  assert.equal(run({},rows).items.filter(x=>x.plan.sourceId==='csu-plan').length,35);
});
test('中南国家专项319组独立核对，不进入普通推荐',async()=>{
  const rows=await hunanRows(2026);
  const plans=rows.filter(x=>x.type==='plan'&&x.schoolName==='中南大学'&&x.admissionType==='国家专项计划');
  assert.equal(plans.length,23);
  assert.deepEqual(plans.filter(x=>x.groupCode==='319').map(x=>[x.majorName,x.planCount,x.subjectRequirements]).sort(),
    [['麻醉学',3],['精神医学',2],['预防医学',6],['临床药学',2],['法医学',2]].map(x=>[...x,'物理+化学+生物']).sort());
  assert.equal(run({},rows).items.some(x=>plans.includes(x.plan)),false);
});
test('湖南同分位次区分加分口径，100以下不假设为100分',async()=>{
  for(const [year,expected] of [[2024,[[81,1949],[77,1982],[375,14196],[376,14294]]],[2025,[[96,2369],[438,15860]]]]){
    const ranks=(await hunanRows(year)).filter(x=>x.type==='rank');
    assert.deepEqual(ranks.filter(x=>x.score===600).map(x=>[x.count,x.cumulative]),expected);
    assert.equal(ranks.filter(x=>x.scoreLabel==='100以下'&&x.score===undefined).length,expected.length);
    assert.equal(new Set(ranks.map(x=>x.batch)).size,year===2024?2:1);
  }
});

test('华工首选后再选不限不丢组，中南原组名只显示一次',async()=>{
  const rows=await hunanRows(2026);
  for(const [first,code] of [['物理','111'],['历史','109']]){
    const items=run({subjects:[first,'地理','生物']},rows).items;
    assert.ok(items.some(x=>x.plan.schoolName==='华南理工大学'&&x.plan.groupCode===code));
    assert.equal(items.some(x=>x.plan.schoolName==='华南理工大学'&&x.plan.groupCode!==code),false);
  }
  assert.equal(rows.filter(x=>x.sourceId==='csu-plan'&&/(物化生?\d组) \1/.test(x.text)).length,0);
});
test('湖南2024双口径同分位次不能自动混用，重复和合计行不作精确位次',async()=>{
  const rows=await hunanRows(2024);
  const query=rs=>sim.sameScoreHistory(rs,2024,'物理类',600);
  assert.deepEqual(query(rows).map(r=>r.cumulative),[14196,14294]);
  const [first,second]=query(rows);
  assert.deepEqual(query([first,first,second]),[second]);
  assert.deepEqual(query([{...first,isRange:true},{...second,province:'湖北'}]),[]);
});
test('专项计划必须同年同省同科同批同组且类型匹配',()=>{
  const special={...plan,admissionType:'国家专项计划',batch:'本科批',groupCode:'319'};
  const proof={...line,groupCode:'319',groupName:'第319组(国家专项)'};
  assert.deepEqual(sim.specialPlans([special],proof),[special]);
  for(const patch of [{year:2025},{province:'湖北'},{category:'历史类'},{schoolName:'乙大学'},{batch:'提前批'},{groupCode:'318'},{admissionType:'普通类'},{planCount:0}])
    assert.deepEqual(sim.specialPlans([{...special,...patch}],proof),[]);
});

test('在湘计划以学校和省组对应分档，同名及缺线不复用别组',async()=>{
  const items=run({},await hunanRows(2026)).items;
  for(const [school,major,group,count,score,band] of [
    ['长沙理工大学','交通工程','106',47,571,'保'],
    ['长沙理工大学','人力资源管理','103',53,547,'保'],
    ['北京科技大学','材料智能技术（高精尖班）','104',2,634,'高风险'],
    ['内蒙古大学','金融学','107',1,556,'保'],
    ['浙江理工大学','服装设计与工程(中外合作办学)(中美合作)','208',4,522,'保'],
    ['吉林建筑大学','建筑环境与能源应用工程(中外合作办学)','209',8,undefined,'待核']
  ]){
    const hit=items.filter(x=>x.plan.schoolName===school&&x.plan.majorName===major);
    assert.deepEqual(hit.map(x=>[x.plan.groupCode,x.plan.planCount,x.line?.minScore,x.band]),[[group,count,score,band]],school+major);
    if(major.includes('中外合作'))assert.equal(hit[0].kind,'中外合作办学');
  }
});

test('湖南组号补证不覆盖矿大跨省代号和专业代码，空分数不借邻组',async()=>{
 const rows=await hunanRows(2026);
 const pool=run({},rows).items;
 const mine=pool.find(x=>x.plan.schoolName==='中国矿业大学'&&x.plan.majorName==='人工智能');
 assert.deepEqual([mine.plan.applicationMajorCode,mine.plan.majorCode,mine.plan.groupCode,mine.line?.minScore],['0B','080717','106',603]);
 assert.match(mine.plan.groupSource,/555edu.com.*第22行/);
 const missing=pool.filter(x=>x.plan.schoolName==='江西师范大学'&&['226','227'].includes(x.plan.groupCode));
 assert.equal(missing.length,3);
 for(const item of missing)assert.equal(item.band,'待核');
});

test('湖南物理按校方计划、辅助组表和首投三方交叉核对，部分同义类型不再漏列',async()=>{
 const rows=await hunanRows(2026);
 const checks=[
  ['太原理工大学','软件工程','116',15,604,'冲'],
  ['广西大学','计算机科学与技术','109',6,599,'稳'],
  ['海南大学','物流管理','119',2,588,'保'],
  ['中国农业大学','理科试验班类（生命科学）','104',2,622,'高风险']
 ];
 const pool=run({},rows).items;
 for(const [name,major,group,n,score,band] of checks){
   const hits=pool.filter(x=>x.plan.schoolName===name&&x.plan.majorName===major);
   assert.deepEqual(hits.map(x=>[x.plan.groupCode,x.plan.planCount,x.line?.minScore,x.band]),[[group,n,score,band]],name);
   assert.match(hits[0].plan.groupSource,/555edu.com.*第\d+行/);
 }
 const noChem=run({subjects:['物理','地理','生物']},rows).items;
 assert.equal(noChem.some(x=>x.plan.schoolName==='中国农业大学'&&x.plan.groupCode==='104'),false);
 const item=pool.find(x=>x.plan.schoolName==='广西大学'&&x.plan.majorName==='计算机科学与技术');
 for(const patch of [{groupName:'第109组(国家专项)'},{batch:'专科批'},{round:'第二次投档'}])
   assert.equal(run({},[item.plan,{...item.line,...patch}]).items.length,0);
 for(const patch of [{groupSource:''},{admissionType:'定向'},{subjectRequirements:'未知'}])
   assert.equal(run({},[{...item.plan,...patch},item.line]).items.length,0);
});

test('湖南三年组线按物理对应院校适用加分取末位，逐年对照首投及独立学校计划原行',async()=>{
 const sets=await Promise.all([2026,2025,2024].map(hunanRows));
 const cases=[
  ['长沙理工大学','电气工程及其自动化(中外合作办学)',[['208',91,590,24065,590],['207',94,582,24579,589],['211',94,575,25798,586]]],
  ['长沙理工大学','机械设计制造及其自动化(中外合作办学)',[['209',90,557,46273,557],['208',100,549,45644,557],['210',100,543,46758,556]]],
  ['长沙理工大学','土木工程(中外合作办学)',[['210',79,485,122368,485],['209',87,493,98756,504],['212',87,510,77495,523]]],
  ['宁夏大学','建筑学',[['106',3,548,53708,548],['106',3,549,45644,557],['109',3,538,50562,551]]],
  ['中南大学',null,[['319',15,610,14355,610],['323',17,605,13804,611],['313',6,605,12426,614]]]
 ];
 const result=run({},sets[0]);
 for(const [name,major,expected] of cases){
   for(const [i,[code,seats,score,last]] of expected.entries()){
     const data=sets[i].filter(x=>x.category==='物理类'&&x.province==='湖南'&&x.year===2026-i);
     const evidence=data.filter(x=>x.type==='admission'&&x.level==='group'&&x.round==='第一次投档'&&x.batch==='本科批'&&x.schoolName===name&&x.groupCode===code);
     assert.deepEqual(evidence.map(x=>x.minScore),[score]);
     const batch=i===2?(name==='长沙理工大学'?'普通高考（含全国性和地方性加分）':'普通高考（含全国性加分）'):'普通高考';
     assert.deepEqual(data.filter(x=>x.type==='rank'&&x.batch===batch&&x.score===score).map(x=>x.cumulative),[last]);
     if(major)assert.deepEqual(data.filter(x=>x.type==='plan'&&x.schoolName===name&&x.majorName===major&&x.batch==='本科批（普通）').map(x=>x.planCount),[seats]);
   }
   const trend=major?result.items.find(x=>x.plan.schoolName===name&&x.plan.majorName===major).trend:result.specialTrend;
   assert.deepEqual(trend?.rows.map(r=>[r.group,r.seats,r.score,r.rank,r.equivalent]),expected,name);
 }
 const special=result.specialTrend;
 assert.deepEqual(special.rows.map(x=>[x.rankDelta,x.scoreDelta]),[[-4521,10],[-5072,11],[-6450,14]]);
 assert.equal(special.reference,null);
 assert.equal(result.items.some(x=>x.plan.schoolName==='中南大学'&&x.plan.groupCode==='319'),false);
 assert.equal(result.items.some(x=>x.plan.schoolName==='武汉大学'&&x.trend),false);
});

test('可比组按三年等效分演练，缩招取高；原始分差、手填位次和待核独立',async()=>{
 const data=await hunanRows(2026);
 const find=(p,rows=data)=>run(p,rows).items.find(x=>x.plan.schoolName==='长沙理工大学'&&x.plan.groupCode==='210');
 const civil=find({score:'510'});
 assert.deepEqual([civil.delta,civil.trend?.change,civil.trend?.reference,civil.referenceDelta,civil.band],[25,-8,523,-13,'冲']);
 for(const [score,band] of [[502,'高风险'],[503,'冲'],[523,'稳'],[532,'稳'],[533,'保']])
   assert.equal(find({score:String(score)}).band,band);
 const arch=run({score:'550'},data).items.find(x=>x.plan.schoolName==='宁夏大学'&&x.plan.groupCode==='106');
 assert.deepEqual([arch.trend.reference,arch.referenceDelta,arch.band],[551,-1,'冲']);
 assert.equal(run({rank:'18500'},data).specialTrend.rows[1].rankDelta,-4696);
 assert.equal(find({rank:'18000'}).band,'待核');
 assert.equal(find({rank:'18000'}).trend.rows[0].rankDelta,null);
 const tiny=data.filter(r=>r.type==='rank'||r===civil.plan||r===civil.line);
 const point=tiny.find(x=>x.type==='rank'&&x.category==='物理类'&&x.score===523);
 const missing=tiny.filter(x=>x!==point);
 for(const rows of [missing,[...tiny,point],[...tiny,civil.plan],[...tiny,{...point,score:522}],
   ...[{isRange:true},{scoreLabel:'523及以上'},{score:751},{category:'历史类'},{province:'湖北'},{year:2025},{count:0}].map(p=>[...missing,{...point,...p}])]){
   const x=find({score:'510'},rows);
   assert.deepEqual([x.trend,x.referenceDelta,x.band],[null,25,'保']);
 }
 assert.equal(find({},[...tiny,civil.line]).band,'待核');
 for(const patch of [{planCount:80},{majorName:'土木工程'},{subjectRequirements:'不提科目要求'}])
   assert.equal(find({},tiny.map(x=>x===civil.plan?{...x,...patch}:x)).trend,null);
 assert.equal(run({},data.filter(x=>x.majorName!=='法医学')).specialTrend,null);
});


test('三科必选逐项拦截，校方普通类下的中外合作独立标识，代码不作全国通配',async()=>{
 const data=await hunanRows(2026);
 const id='univ-4153010673-2026-18-21';
 const full=run({},data).items;
 assert.deepEqual(full.filter(x=>x.plan.id===id).map(x=>[x.plan.majorName,x.plan.planCount,x.plan.groupCode]),[['数据科学与大数据技术',6,'112']]);
 for(const subjects of [['物理','化学','地理'],['物理','生物','地理'],['历史','生物','地理']])
   assert.equal(run({subjects},data).items.some(x=>x.plan.id===id),false);
 const coop=full.find(x=>x.plan.schoolName==='太原理工大学'&&x.plan.groupCode==='217');
 assert.deepEqual([coop.plan.admissionType,coop.kind,coop.plan.planCount],['普通类 / 非定向','中外合作办学',10]);
 for(const patch of [{year:2025},{province:'湖北'},{category:'历史类'}]){
   const rows=[coop.plan,coop.line].map(x=>({...x,...patch}));
   assert.equal(run({...patch,year:String(patch.year||2026)},rows).items.length,0);
 }
});

test('损坏的位次即使同分也不得进入分档或显示伪差值',async()=>{
 const rows=await hunanRows(2026);
 for(const rank of ['abc','18870.5','0','-1','NaN','Infinity']){
   const result=run({rank},rows);
   assert.equal(result.conflict,true,rank);
   assert.equal(result.score,null);
   assert.equal(result.items.every(x=>x.band==='待核'&&x.rankDelta===null&&x.referenceDelta===null),true);
   assert.equal(result.specialTrend.rows.every(x=>x.rankDelta===null&&x.scoreDelta===null),true);
 }
});

test('湖南同号首投写明专项、预科或异组时不得用于普通计划和三年降级分档',async()=>{
 const rows=await hunanRows(2026);
 const civil=run({},rows).items.find(x=>x.plan.schoolName==='长沙理工大学'&&x.plan.groupCode==='210');
 for(const groupName of ['第210组(国家专项)','第210组(高校专项)','第210组(地方专项)','第210组(少数民族预科班)','第209组']){
   const item=run({score:'510'},rows.map(x=>x===civil.line?{...x,groupName}:x)).items.find(x=>x.plan===civil.plan);
   assert.deepEqual([item.trend,item.line,item.referenceDelta,item.band],[null,undefined,null,'待核'],groupName);
 }
});

test('湖南补录的四校按校方逐项人数、湖南省组号、选考科目核对',async()=>{
 const data=await hunanRows(2026);
 const items=run({},data).items;
 for(const [school,major,group,n,min,band] of [
  ['郑州大学','计算机科学与技术','116',12,614,'冲'],
  ['郑州大学','物理学','115',8,599,'稳'],
  ['西北农林科技大学','数学与应用数学','105',2,619,'冲'],
  ['兰州大学','经济学(数智经济创新班)','113',2,613,'冲'],
  ['桂林电子科技大学','计算机科学与技术','107',2,600,'稳']
 ]){
  const hit=items.filter(x=>x.plan.schoolName===school&&x.plan.majorName===major);
  assert.deepEqual(hit.map(x=>[x.plan.groupCode,x.plan.planCount,x.line?.minScore,x.band]),[[group,n,min,band]],school+major);
  assert.match(hit[0].plan.groupSource,/555edu.com.*第\d+行/);
 }
 const geo=rows=>rows.filter(x=>x.plan.schoolName==='西北农林科技大学'&&x.plan.groupCode==='118');
 assert.deepEqual(geo(items),[]);
 assert.deepEqual(geo(run({subjects:['物理','化学','地理']},data).items).map(x=>[x.plan.majorName,x.plan.planCount,x.line.minScore]),[['地理信息科学',2,603]]);
 assert.deepEqual(geo(run({subjects:['历史','生物','地理']},data).items),[]);
 const z=items.filter(x=>x.plan.schoolName==='郑州大学');
 assert.equal(z.length,26);
 assert.equal(z.find(x=>x.plan.majorName==='法学').plan.planCount,4);
 assert.equal(z.find(x=>x.plan.majorName==='临床医学(第五临床学院)').plan.tuition,'6300');
 assert.equal(z.filter(x=>x.plan.groupCode==='116').reduce((n,x)=>n+x.plan.planCount,0),51);
 const noChem=run({subjects:['物理','地理','生物']},data).items;
 assert.deepEqual([...new Set(noChem.filter(x=>x.plan.schoolName==='郑州大学').map(x=>x.plan.groupCode))].sort(),['112','113','114']);
});

test('校方批次空缺只用已核同一专业组本科首投补证，保留合作方、原始计划和选科',async()=>{
 const data=await hunanRows(2026);
 const pool=run({},data).items;
 for(const [name,code,major,n,score,type] of [
  ['武汉理工大学','212','布鲁内尔',4,603,'中外合作办学'],
  ['武汉理工大学','215','三一圣大卫',6,612,'中外合作办学'],
  ['中国海洋大学','108','食品营养与健康',2,620,'普通类'],
  ['北京交通大学','210','机械电子工程',4,604,'中外合作办学'],
  ['深圳大学','209','金融科技',2,605,'中外合作办学'],
  ['南昌大学','126','口腔医学',3,618,'普通类'],
  ['中国农业大学','107','水产养殖学',3,599,'普通类'],
  ['太原理工大学','107','人工智能',2,611,'普通类'],
  ['海南大学','122','软件工程',14,605,'普通类']
 ]){
  const hits=pool.filter(x=>x.plan.schoolName===name&&x.plan.groupCode===code&&x.plan.majorName.includes(major));
  assert.deepEqual(hits.map(x=>[x.plan.planCount,x.line?.minScore,x.kind]),[[n,score,type]],name+code);
 }
 const row=pool.find(x=>x.plan.schoolName==='武汉理工大学'&&x.plan.groupCode==='212');
 const original=data.find(x=>x.type==='plan'&&x.id===row.plan.id);
 assert.equal(original.batch,undefined);
 assert.equal(row.plan.batch,'本科批');
 assert.equal(row.plan.admissionType,'中外车辆(布鲁内尔)');
 const verify=(a,b,p={})=>run(p,[a,...b]).items.length;
 for(const change of [{admissionType:'高校专项'},{subjectRequirements:''},{subjectRequirements:'未知'},{groupSource:''},{batch:'本科提前批'},{groupCode:'215'},{groupLineId:'unverified'}])
   assert.equal(verify({...original,...change},[row.line]),0,JSON.stringify(change));
 for(const change of [{id:'别组'},{groupName:'第212组'},{groupName:'第212组(国家专项)'},{round:'征集志愿'},{year:2025},{schoolName:'武汉大学'},{minScore:null}])
   assert.equal(verify(original,[{...row.line,...change}]),0,JSON.stringify(change));
 assert.equal(verify(original,[row.line,row.line]),0);
 assert.equal(verify(original,[]),0);
 assert.equal(verify(original,[row.line],{subjects:['物理','生物','地理']}),0);
 const noBio=run({subjects:['物理','化学','地理']},data).items;
 assert.equal(noBio.some(x=>x.plan.schoolName==='南昌大学'&&x.plan.groupCode==='126'),false);
});


test('中国药科大学普通药学类与中外药学分列，不夹入国家专项，医学体检限制可追溯',async()=>{
 const rows=await hunanRows(2026);
 const cpu=run({},rows).items.filter(i=>i.plan.schoolName==='中国药科大学');
 assert.equal(cpu.length,16);
 assert.equal(cpu.reduce((n,x)=>n+x.plan.planCount,0),71);
 for(const [g,m,n,min,kind] of [['103','药学类',27,604,'普通类'],['205','药学（中外合作办学）',4,595,'中外合作办学']]){
   const exact=cpu.filter(x=>x.plan.majorName===m);
   assert.deepEqual(exact.map(x=>[x.plan.groupCode,x.plan.planCount,x.line?.minScore,x.kind]),[[g,n,min,kind]]);
   assert.match(exact[0].plan.text,/色盲.*色弱/);
   assert.match(exact[0].plan.noticeUrl,/^https:\/\/zb\.cpu\.edu\.cn\//);
 }
 assert.equal(cpu.some(x=>x.plan.groupCode==='307'),false);
 assert.equal(run({subjects:['物理','生物','地理']},rows).items.some(x=>x.plan.schoolName==='中国药科大学'),false);
});

test('校方限制与省表定位可查，区分辅助表头与数据行，不发布不能直接打开的查询链接',async()=>{
 const rows=await hunanRows(2026);
 const item=(name,major)=>rows.find(x=>x.type==='plan'&&x.category==='物理类'&&x.schoolName===name&&x.majorName===major);
 for(const [name,major,warning] of [
  ['西北农林科技大学','地理信息科学',/色盲.*不予录取/],
  ['西北农林科技大学','园艺（中外合作办学）',/英语.*70000.*不得/],
  ['郑州大学','计算机科学与技术',/单色识别/],
  ['兰州大学','生物制药(中外合作办学)',/90000.*不得转专业/]
 ]){
  const entry=item(name,major);
  assert.match(entry.notice||'',warning);
  assert.match(entry.noticeUrl,/^https:\/\//);
 }
 assert.match(item('中国农业大学','水产养殖学').groupSource,/第28行（含表头）/);
 assert.match(item('中国农业大学','城乡规划').groupSource,/第31行（含表头）/);
 assert.match(item('郑州大学','法学').groupSource,/第1行（不含表头）/);
 const {readFileSync}=await import('node:fs');
 const manifest=JSON.parse(readFileSync(new URL('../admissions-db/manifest.json',import.meta.url)));
 const links=manifest.sources.filter(x=>x.id.startsWith('hn26-near-guet-'));
 assert.equal(links.length,2);
 for(const x of links){
   assert.equal(x.url,'https://www.guet.edu.cn/zs/6003/list.htm');
   assert.equal(x.assetUrl,undefined);
   assert.match(x.notes,/湖南.*物理类/);
 }
});

test('兰大第十二和十四条对应外语及体检，专业独有限制不扩展至同组',async()=>{
 const lz=(await hunanRows(2026)).filter(x=>x.type==='plan'&&x.schoolName==='兰州大学'&&x.category==='物理类');
 assert.equal(lz.length,54);
 for(const x of lz){
   assert.match(x.notice,/第十二、十四条/);
   assert.equal(x.notice.includes('左利手'),x.majorName==='口腔医学');
   assert.equal(x.notice.includes('英语基础薄弱'),x.majorName==='生物制药(中外合作办学)');
 }
});

test('湖北普通非定向按政治必选过滤并排除专项',()=>{
const query=(subjects,rows)=>sim.recommend({province:'湖北',year:'2026',track:'新高考选科',subjects,score:'600'},rows).items.map(i=>i.plan.id)
const row={id:'a',province:'湖北',year:2026,type:'plan',category:'历史类',schoolName:'测试',majorName:'政治学',batch:'本科普通批',level:'major',planCount:1,subjectRequirements:'思想政治必选',admissionType:'普通类 / 非定向'}
const yes=['历史','思想政治','地理']
assert.deepEqual(query(yes,[row]),['a'])
assert.deepEqual(query(['历史','化学','地理'],[row]),[])
assert.deepEqual(query(yes,[{...row,admissionType:'国家专项'}]),[])
});
