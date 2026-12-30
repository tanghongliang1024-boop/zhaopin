'use strict';
// Independent UI expectations from the public filing, college and rank tables in score-metrics-430.md.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
const evidence=process.env.METRICS_EVIDENCE,site=process.env.METRICS_SITE;
if(site)assert.ok(['https://139.199.78.12/zhaopin/','https://tanghongliang1024-boop.github.io/zhaopin/'].includes(site));
const base=site||'http://metrics.test/';
const profile={province:'湖南',year:'2026',batch:'本科批',examType:'普通类',track:'新高考选科',subjects:['物理','化学','生物'],score:'600',rank:'18876',scoreMode:'estimate'};
const btn=(p,name)=>p.getByRole('button',{name,exact:true});
// Physical science, 600 points. Year 2026 rank and equivalent score from the provincial bands.
const historicalExamples=new Map([
 // 2026 provincial physics charts. Hunan r54, Hubei c2 r22, Jiangxi 637.
 ['bnu-beijing-2026-43-43-19',[18876,644]],['bnu-beijing-2026-42-42-21',[23608,643]],
 ['bnu-beijing-2026-36-36-27',[15022,637]],
 ['whu-whu-plan-18-2026-da39a3-37',[18876,655]],['whu-whu-plan-18-2026-da39a3-35',[18876,662]],
 ['whu-whu-plan-17-2026-da39a3-31',[23608,652]],['whu-whu-plan-17-2026-da39a3-35',[23608,668]],
 ['whu-whu-plan-14-2026-da39a3-23',[15022,661]],['whu-whu-plan-14-2026-da39a3-30',[15022,662]],
 ['whu-whu-plan-14-2026-da39a3-72',[15022,599]]
]);
// Independent 2026 score-band lookups (province, my rank at 600, plan suffix -> equivalent).
for(const [code,rank,values] of [
 ['18',18876,{8:631,7:641,11:631,12:632,13:634,15:632,17:628}],
 ['17',23608,{10:639,17:637,19:640,13:638,7:639,6:641,11:639,15:638}],
 ['14',15022,{10:636,17:630,19:632,13:642,8:634,7:640,11:636,15:635}]
]){
 for(const [n,value] of Object.entries(values))historicalExamples.set('univ-4123010217-2026-'+code+'-'+n,[rank,value]);
}
// Look up the raw 2026 provincial bands directly. This oracle neither imports
// the recommendation engine nor uses the scores or rank rendered by the app.
const charts=new Map();
function fiveCells(raw){
 const province=raw.local_province_name,track=raw.local_type_name;
 const code=({'湖南':43,'湖北':42,'江西':36})[province];
 assert.ok(code&&['物理类','历史类'].includes(track),raw.id);
 if(!charts.has(code)){
  const file='admissions-db/province-'+code+'-rank-2026-01.json';
  charts.set(code,JSON.parse(fs.readFileSync(file,'utf8')).records);
 }
 const rows=charts.get(code).filter(r=>r.type==='rank'&&r.province===province&&
   r.category===track&&r.year===2026&&r.batch==='普通高考'&&!r.isRange&&Number.isInteger(r.score));
 const rank=Number(raw.min_section);
 const mine=rows.filter(r=>r.score===600);
 const band=rows.filter(r=>r.cumulative-r.count<rank&&rank<=r.cumulative);
 assert.equal(mine.length,1,raw.id+' 600 分必须对应唯一的同科类位次');
 assert.equal(band.length,1,raw.id+' 专业位次必须落到唯一的分数行');
 const gap=rank-mine[0].cumulative,score=band[0].score;
 return ['最低分'+raw.min+'分','最低位次'+rank+'名',
  '比我位次'+(gap===0?'同位次':(gap<0?'靠前':'靠后')+Math.abs(gap)+'名'),
  '等效分'+score+'分','等效分差'+(score===600?'同分':(score>600?'高':'低')+Math.abs(score-600)+'分')];
}
async function renamedHistory(page,width,search){
 const shot=async name=>{
  if(!evidence)return;
  fs.mkdirSync(evidence,{recursive:true});
  await page.screenshot({path:path.join(evidence,width+'-renamed-'+name+'.png')});
 };
 const reports=[];
 const verifyNotice=async (name,area)=>{
  const value=await area.innerText();
  reports.push([name,/同省同科类.*同名专业.*经核实的更名/.test(value)&&!value.includes('同名专业往年记录')]);
 };
 const policy=page.locator('.ad-recommend .rec-policy');
 await policy.locator('summary').click();
 await verifyNotice('推荐说明',policy);
 await policy.locator('summary').click();
 const current='遥感科学与技术(知卓创新班)',previous='遥感科学与技术(知卓菁英创新班)';
 const original=async (area)=>{
  const record=area.locator('.score-year[data-level="major"][data-year="2025"]');
  await record.filter({hasText:previous}).waitFor();
  assert.match((await record.innerText()).replace(/\s/g,''),/最低分656分最低位次1566名比我位次靠前17310名等效分662分等效分差高62分.*武汉大学原表/);
  assert.equal(await record.count(),1);
 };
 await search(current);
 const plan=page.locator('article.rec-card[data-plan="whu-whu-plan-18-2026-da39a3-35"]');
 await original(plan);
 await btn(plan,'历年录取').click();
 const dialog=page.getByRole('dialog',{name:'历年录取'});
 await original(dialog);
 assert.ok((await dialog.innerText()).includes(current));
 await verifyNotice('历年录取',dialog);await shot('history');
 await btn(dialog,'关闭').click();
 await btn(plan,'加入志愿表').click();
 const picker=page.getByRole('dialog',{name:'可填专业'});
 const major=picker.locator('.md-card').filter({has:btn(page,'专业1')});
 await original(major);
 await picker.getByText(/含经核实的更名/).waitFor();
 await verifyNotice('可填专业',picker);
 await btn(picker,'保存志愿').click();
 await btn(page.locator('.rec-saved'),'查看志愿表').click();
 const sheet=page.locator('.vs-sheet');
 await sheet.getByRole('radio',{name:'详细模式'}).check();
 const expand=btn(sheet,'已填专业1');
 if(await expand.getAttribute('aria-expanded')!=='true')await expand.click();
 const selected=sheet.locator('.vs-major').filter({hasText:current});
 await original(selected);
 await verifyNotice('志愿表详细模式',selected.locator('.vs-history'));
 await selected.scrollIntoViewIfNeeded();await shot('sheet');
 assert.deepEqual(reports.filter(([,ok])=>!ok),[],'历史专业更名说明 '+JSON.stringify(reports));
 console.log('CHECK',width,'更名专业的原始录取与保存',base);
}
async function run(browser,width,height,patch={},scenario='standard'){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'});
 const page=await ctx.newPage(),errors=[],attempts=[],p={...profile,...patch};
 page.setDefaultTimeout(site?50000:6000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('response',r=>{if(r.status()>=400)errors.push([new URL(r.url()).pathname,r.status()])});
 await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(!u.href.startsWith(base)||!['GET','HEAD'].includes(req.method())){attempts.push(req.method()+' '+u.origin);return r.abort()}
   if(site)return r.continue();
   const file=path.join(width===1280?'.':'dist',u.pathname.slice(1)||'index.html');
   return fs.existsSync(file)&&fs.statSync(file).isFile()?r.fulfill({path:file}):r.abort();
 });
 await page.addInitScript(data=>localStorage.setItem('gaojiu:admissions-profile:1',JSON.stringify(data)),p);
 try{
   await page.goto(base+'#admissions/plans',{waitUntil:'domcontentloaded'});
   if(p.year!=='2026')await btn(page,'查看 2026 年历史演练').click();
   const field=page.locator('[data-rec-search]'),cards=page.locator('article.rec-card');
   const search=async q=>{await field.fill(q);await page.locator('[data-band="全部"]').click()};
 await require('./recommendation-controls.cjs').priority(page,'专业');
 if(scenario==='jxnu'){
  const sample=JSON.parse(fs.readFileSync('tests/data/jxnu-448.json')).concat(JSON.parse(fs.readFileSync('tests/data/jxnu-physics.json')),JSON.parse(fs.readFileSync('tests/data/hnfnu-ordinary.json')),JSON.parse(fs.readFileSync('tests/data/ordinary-109.json')),JSON.parse(fs.readFileSync('tests/data/physics-217.json')),JSON.parse(fs.readFileSync('tests/data/physics-20.json')),JSON.parse(fs.readFileSync('tests/data/portal-56.json'))).filter(r=>r[1]===p.province&&r[2]===p.subjects[0]+'类');
  assert.ok(sample.length);
  for(const [id,,,major,count] of sample){
   await search(major);
   const plan=page.locator('article.rec-card[data-plan="'+id+'"]');
   for(let n=0;n<20&&!await plan.count()&&await btn(page,'显示更多').count();n++)await btn(page,'显示更多').click();
   assert.equal(await plan.count(),1,id);
   const text=(await plan.innerText()).replace(/\s/g,'');
   assert.ok(text.includes(major)&&text.includes('专业计划'+count+'人'),id+text);
   console.log('PLAN',id);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(attempts,[]);
  return;
 }
 if(scenario==='renamed'){
  await renamedHistory(page,width,search);
  assert.deepEqual(errors,[]);assert.deepEqual(attempts,[]);
  return;
 }
 assert.ok(scenario.length,'按生源地和科类的非空样本');
 if(scenario.some(x=>x.score||x.official||x.beijing)){
  await page.getByRole('combobox',{name:'排序',exact:true}).selectOption('优先去年同位次可录取');
  await page.locator('.rf-rank-status[data-state="done"]').waitFor();
 }
 for(const {raw:r,id,major,score,previous,current,official,beijing} of scenario){
  await search(major||r.sp_name)
  const plan=page.locator('article.rec-card[data-plan="'+id+'"]').filter({hasText:r.name});
  for(let n=0;n<30&&!await plan.count()&&await btn(page,'显示更多').count();n++)await btn(page,'显示更多').click();
  assert.equal(await plan.count(),1,id+' 目标计划唯一');
  const annual=plan.locator('.score-year[data-level="major"][data-year="'+r.year+'"]');
  const row=annual.filter({hasText:'掌上高考'});
  await row.first().waitFor({timeout:site?50000:6000}).catch(async e=>{console.log(r.name,await cards.filter({hasText:r.name}).allInnerTexts());throw e})
  assert.equal(await row.count(),1,'一个专业年份只列一次 '+id);
  const lines=await row.allInnerTexts()
  assert(lines.some(l=>l.replace(/\s/g,'').includes(r.min+'分最低位次'+r.min_section+'名')),r.id+JSON.stringify(lines))
  // Count before filtering by source. A second, conflicting row can otherwise
  // survive if it has an unrelated credit or no credit at all.
  assert.equal(await annual.count(),1,r.id+' 同一专业年份只能显示一行');
  const shown=await row.evaluate(el=>{
    const visible=node=>{
      if(!node||!node.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
      const rect=node.getBoundingClientRect();
      return rect.width>0&&rect.height>0;
    };
    const cells=Array.from(el.querySelectorAll(':scope > span')).slice(1);
    return {
      source:visible(el)&&Array.from(el.children).some(child=>
        visible(child)&&child.innerText.includes('掌上高考')),
      values:cells.map(cell=>visible(cell)&&visible(cell.querySelector('b'))?
        cell.innerText.replace(/\s/g,''):null)
    };
  });
  assert.equal(shown.source,true,r.id+' 应显示专业年度来源');
  assert.deepEqual(shown.values,fiveCells(r),r.id+' 五项录取指标');
  if(score||official||beijing){
    const [reference,equivalent]=historicalExamples.get(id);
    const text=lines[0].replace(/\s/g,'');
    if(beijing){
      assert.ok(text.includes('北京校区2025年生物科学类历史参考'),r.id+' 北京校区');
      assert.ok(text.includes('智慧育种为2026年计划标注'),r.id+' 不倒推上年方向');
    }else if(official){
      assert.ok(text.includes('哈工程原表「'+official[4]+'」'),r.id+' 校方原名');
      const sourceRanks=Number(official[6])===Number(r.min_section)?'校方与掌上高考位次均为'+official[6]+'名':
        '表中采用掌上高考'+r.min_section+'名，校方列'+official[6]+'名（同分末位）';
      assert.ok(text.includes(sourceRanks),r.id+' '+sourceRanks+' '+text);
    }else assert(lines.some(l=>l.includes(score.zymc)&&l.includes(score.zdfwc)),r.id);
    const gap=r.min_section-reference;
    const label=gap<0?'靠前':'靠后';
    assert.ok(text.includes('比我位次'+label+Math.abs(gap)+'名等效分'+equivalent+'分等效分差'+
      (equivalent<600?'低':'高')+Math.abs(equivalent-600)+'分'),r.id+' '+text);
    const basis=await plan.locator(':scope > .rec-basis').allInnerTexts();
    const expected=beijing||official||previous.zslb===current.zslb?'上年位次 '+r.min_section+' 名 · 本人位次低于上年参考线':'上年位次待核';
    assert.ok(basis.includes(expected),r.id+' '+expected+' '+basis.join(' '));
    if(!beijing&&!official&&previous.zslb!==current.zslb)assert.match(text,/单设投档.*招生类型不同.*不参与上年同位次排序/);
  }
  console.log('PASS',r.id)
 }
 assert.deepEqual(attempts,[]);assert.deepEqual(errors,[])
 } finally {await ctx.close()}
}
;(async()=>{const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||(process.platform==='win32'?'chrome':undefined)});try{
for(const province of ['湖南','湖北','江西'])for(const first of ['历史','物理'])
 await run(browser,375,812,{province,rank:'',subjects:[first,'化学','生物']},'jxnu');
const failed=[];
for(const [w,h] of [[320,640],[375,812],[1280,820]]){
 try{await run(browser,w,h,{},'renamed')}catch(error){failed.push([w,error.message]);console.error('FAIL',w,error.message)}
}
assert.deepEqual(failed,[]);
const original=JSON.parse(fs.readFileSync('tests/data/eol-686.json'));
const additional=JSON.parse(fs.readFileSync('tests/data/eol-155.json'));
assert.equal(original.length,48);
assert.equal(additional.length,202);
const directions=JSON.parse(fs.readFileSync('tests/data/eol-230.json'));
assert.equal(directions.length,77);
const all=original.concat(additional,directions);
assert.equal(new Set(all.map(x=>x.raw.id)).size,327);
const excluded=new Set(['gkspecialscore20241416107','gkspecialscore2024887821','gkspecialscore20252651787',
 'gkspecialscore2025609537','gkspecialscore2025609536','gkspecialscore20241175569','gkspecialscore20252304402']);
for(const x of directions){
 assert.ok(x.major,'专业方向不可缺失');
 assert.equal(x.accepted,!excluded.has(x.raw.id),x.raw.id);
}
const data=all.filter(x=>!excluded.has(x.raw.id));
assert.equal(data.length,320);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,320);
const whu=JSON.parse(fs.readFileSync('tests/data/whu-482.json'));
assert.equal(whu.length,7);
// The architecture source also occurs in the direction file. Only the specific
// mapping corroborated by the two years of university plans is displayable.
const rechecked=whu.filter(x=>excluded.has(x.raw.id));
assert.deepEqual(rechecked.map(x=>x.raw.id),['gkspecialscore20252304402']);
assert.equal(rechecked[0].id,directions.find(x=>x.raw.id===rechecked[0].raw.id).id);
data.push(...whu.map(x=>({...x,major:x.current.zymc})));
assert.equal(data.length,327);
assert.equal(new Set(data.map(x=>x.raw.id)).size,327);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,327);
const hrbeu=JSON.parse(fs.readFileSync('tests/data/hrbeu-475.json'));
assert.equal(hrbeu.length,23);
const bnu=JSON.parse(fs.readFileSync('tests/data/bnu-452.json'));
assert.equal(bnu.length,3);
assert.deepEqual([...historicalExamples.keys()].sort(),whu.concat(hrbeu,bnu).map(x=>x.id).sort());
data.push(...hrbeu.map(x=>({...x,major:x.official[4].replace('兴海领军','兴海领军班')})));
assert.equal(data.length,350);
assert.equal(new Set(data.map(x=>x.raw.id)).size,350);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,350);
assert.equal(new Set(all.concat(whu,hrbeu).map(x=>x.raw.id)).size,356);
data.push(...bnu.map(x=>({...x,beijing:true})));
assert.equal(data.length,353);
assert.equal(new Set(data.map(x=>x.raw.id)).size,353);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,353);
assert.equal(new Set(all.concat(whu,hrbeu,bnu).map(x=>x.raw.id)).size,359);
const bjtu=JSON.parse(fs.readFileSync('tests/data/bjtu-449.json'));
assert.equal(bjtu.length,1);
data.push(...bjtu);
assert.equal(new Set(data.map(x=>x.raw.id)).size,354);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,354);
data.push(...JSON.parse(fs.readFileSync('tests/data/bit-448.json')));
assert.equal(new Set(data.map(x=>x.raw.id)).size,355);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,355);
data.push(...JSON.parse(fs.readFileSync('tests/data/cumt-448.json')));
assert.equal(new Set(data.map(x=>x.raw.id)).size,356);
assert.equal(new Set(data.map(x=>x.id+'/'+x.raw.year)).size,356);
const seen=[];
for(const province of ['湖南','湖北','江西'])for(const s of ['物理','历史']){
 const subset=data.filter(x=>x.raw.local_province_name===province&&x.raw.local_type_name===s+'类');
 assert.ok(subset.length,province+s+'样本为空');
 for(const elective of ['生物','思想政治']){
  const group=subset.filter(x=>x.raw.sg_info.includes('思想政治')===(elective==='思想政治'));
  if(!group.length)continue;
  await run(browser,375,812,{province,rank:'',subjects:[s,'化学',elective]},group);
  seen.push(...group.map(x=>x.raw.id));
 }
}
assert.deepEqual(seen.sort(),data.map(x=>x.raw.id).sort(),'每一条公开历史分均实测一次');
}finally{await browser.close()}})()
