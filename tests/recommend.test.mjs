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
