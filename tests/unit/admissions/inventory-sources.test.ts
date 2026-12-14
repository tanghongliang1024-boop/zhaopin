import {majorCodeLookup} from '../../../src/modules/admissions/domain/major-query';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {expect,it} from 'vitest';
type Row={schoolName:string;year:number;province:string;id:string;sourceId:string;majorName:string;category:string;planCount:number;sourceLocator:string;level:string;educationLevel:string;admissionType?:string;studyLength?:string;subjectRequirements?:string;text?:string};
const db=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest=db('manifest.json');
const sources=new Map<string,{sha256:string;url:string;years:number[];retrievedAt:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
const inventory:Row[]=[],added:Row[]=[],combined:Row[]=[],groupNotes:Row[]=[],options:Row[]=[],cases:Row[]=[];
const old=new Set<string>();
const key=(r:Row)=>[r.schoolName,r.province,r.year].join('/');
for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan')
 for(const r of db(f.file).records){
   if(/任选|选择/.test(r.text)||['pubfj-2026-0-document-004-p351-r10','pubfj-2024-2-document-001-p368-r48','pubfj-2024-2-document-001-p342-r8'].includes(r.id))cases.push(r);
   if(/按类招|分流|任选/.test(r.text))options.push(r);
   if(/按类招生|大类招生/.test(r.text)||['szu-gd-plan-2026-227','szu-gd-plan-2026-228'].includes(r.id))groupNotes.push(r);
   if(r.majorName?.includes('大类招生')||r.admissionType?.includes('大类招生'))combined.push(r);
   if(/^inv(school|major|extra)-/.test(r.sourceId)){
      inventory.push(r);
      // Printed column totals below belong to the December 13 sources only.
      if(sources.get(r.sourceId)?.retrievedAt==='2026-12-13')added.push(r);
   }else old.add(key(r));
 }
const sum=(rows:Row[])=>rows.reduce((n,r)=>n+r.planCount,0);
const select=(school:string,year:number)=>added.filter(r=>r.schoolName===school&&r.year===year);
it('requires traceable, positive disaggregated quotas and rejects overlap with existing schools in the same province and year',()=>{
 expect(added.length).toBeGreaterThan(0);
 expect(new Set(added.map(r=>r.sourceId)).size).toBe(363);
 expect(new Set(inventory.map(r=>r.id)).size).toBe(inventory.length);
 const prior=new Set([...old,...added.map(key)]);
 const overlaps:Record<string,number>={};
 const nanchang:Record<string,number>={};
 const priorBachelor=new Set(added.filter(r=>r.schoolName==='南昌职业大学'&&r.educationLevel==='职业本科').map(key));
 for(const r of inventory){
   const s=sources.get(r.sourceId);
   // Keep every row in scope without constructing hundreds of thousands of matcher objects.
   assert.ok(s,r.sourceId);
   assert.match(s.sha256,/^[0-9a-f]{64}$/,r.sourceId);
   assert.match(s.url,/^https?:\/\//,r.sourceId);
   assert.ok(s.years.includes(r.year),r.id);
   assert.ok(r.sourceLocator,r.id);
   assert.equal(r.level,'major',r.id);
   assert.ok(Number.isSafeInteger(r.planCount)&&r.planCount>0,r.id);
   assert.ok(r.category,r.id);
   assert.doesNotMatch(r.majorName,/合计|小计|总计/,r.id);
   if(s?.retrievedAt==='2026-12-13'){
     assert.ok(r.educationLevel,r.id);
     assert.equal(old.has(key(r)),false,key(r));
   }else{
     // Leave education level unknown if the school's own table does not specify it.
     assert.equal(s.retrievedAt,'2026-12-14',r.sourceId);
     if(r.educationLevel!==undefined)assert.ok(['本科','专科','职业本科','普通本科'].includes(r.educationLevel),r.id);
     if(prior.has(key(r))){
       if(r.schoolName==='哈尔滨幼儿师范高等专科学校'){
         expect([r.province,r.year,r.sourceId]).toEqual(['黑龙江',2025,'invschool-2aef7e6984c82fdd']);
         expect(['单招考试','中高职贯通','职教高考','单独招生']).toContain(r.admissionType);
       }else if(r.schoolName==='南昌职业大学'){
         expect(old.has(key(r))).toBe(false);
         expect(priorBachelor.has(key(r))).toBe(true);
         expect(r.educationLevel).toBe('专科');
         const pair=r.province+r.year;
         nanchang[pair]=(nanchang[pair]??0)+1;
       }else{
         const channel=r.province==='上海'?r.admissionType:r.schoolName+'/'+r.province+'/'+r.admissionType;
         overlaps[String(channel)]=(overlaps[String(channel)]??0)+1;
       }
     }
   }
 }
 expect(nanchang).toEqual({
   山西2024:13,浙江2024:17,安徽2024:27,江西2024:31,河南2024:19,湖北2024:15,广东2024:15,海南2024:23,重庆2024:25,四川2024:27,
   河北2026:8,浙江2026:10,安徽2026:8,江西2026:10,河南2026:8
 });
 expect(overlaps).toEqual({'专科自主招生':433,'三校生高考':277,'宜春学院/福建/运动训练单招 / 非定向':4,'宜春学院/黑龙江/运动训练单招 / 非定向':1});
});
// Annual column subtotals printed at the head of the school's three public tables.
it.each([[2024,500,325,60,0,32,40],[2025,650,480,30,0,30,37],[2026,400,336,10,10,39,40]])('verifies Maanshan vocational college %i by track, region and major',(year,hist,phys,art,gs,a,b)=>{
 const rows=select('马鞍山职业技术学院',year);
 const ah=rows.filter(r=>r.province==='安徽');
 expect(['历史类','物理类','艺术类'].map(c=>sum(ah.filter(r=>r.category===c)))).toEqual([hist,phys,art]);
 expect(['广东','河北','江苏','甘肃'].map(p=>sum(rows.filter(r=>r.province===p)))).toEqual([30,20,10,gs]);
 expect(ah.filter(r=>r.majorName==='机电一体化技术').map(r=>r.planCount).sort((x,y)=>x-y)).toEqual([a,b]);
 expect(new Set(rows.map(r=>r.educationLevel))).toEqual(new Set(['专科']));
});
it('checks published quotas for five university tables without inferring a missing total',()=>{
 const wh=select('武汉商学院',2026),hs=select('衡水学院',2026);
 expect(sum(wh)).toBe(3095-80-4-20);
 expect(['湖北','河南','湖南','广西','四川','贵州'].map(p=>sum(wh.filter(r=>r.province===p&&r.majorName==='马术运动与管理')))).toEqual([93,4,4,4,4,3]);
 expect(sum(hs)).toBe(2982);
 expect(['体育物理','体育历史'].map(c=>sum(hs.filter(r=>r.category===c&&r.majorName==='马术运动与管理')))).toEqual([12,40]);
 for(const [name,major,quota,total] of [['宁波城市职业技术学院','乡村治理技术',80,1869],['宁波大学','智慧渔业',20,3477],['临沂大学','材料设计科学与工程',40,9200-95]] as const){
   const rows=select(name,2026).filter(r=>name!=='宁波城市职业技术学院'||r.province==='浙江');
   expect(sum(rows)).toBe(total);expect(sum(rows.filter(r=>r.majorName===major))).toBe(quota);
 }
});
it('retains separate single-admission places, local and external totals and original years',()=>{
 const hb=select('河北政法职业学院',2026);
 expect(sum(hb)).toBe(1431+24);
 for(const [majorName,planCount]of [['民事执行',30],['知识产权管理',35]] as const)
   expect(hb).toContainEqual(expect.objectContaining({majorName,planCount,category:'单招·五类',admissionType:'河北高职单招',province:'河北'}));
 expect([2024,2025].map(y=>sum(select('河北水利电力学院',y)))).toEqual([2500,2900]);
 expect(sum(select('包头轻工职业技术学院',2026))).toBe(748+782+90+60);
 const sjz=select('石家庄学院',2025);
 expect([sum(sjz),sum(sjz.filter(r=>r.province==='河北')),sum(sjz.filter(r=>r.province==='湖南'))]).toEqual([4300,3987,45]);
 expect([2025,2026].map(y=>sum(select('山西药科职业学院',y).filter(r=>r.admissionType==='普通高考')))).toEqual([1808,1737]);
});
it('checks specialist tracks, major names and annual splits in the second publications',()=>{
 const space=select('重庆航天职业技术学院',2026);
 expect(sum(space)).toBe(929);
 for(const [name,n]of [['航天装备精密制造技术',17],['航天装备智能装配技术',40]] as const)
   expect(sum(space.filter(r=>r.majorName===name))).toBe(n);
 const hn=select('湖南城建职业技术学院',2026);
 expect(sum(hn)).toBe(773+1805+13+9);
 expect(hn.filter(r=>r.majorName==='工业设备安装工程技术').map(r=>r.planCount).sort((a,b)=>a-b)).toEqual([1,51,108]);
 const js=select('江苏工程职业技术学院',2026);
 expect(sum(js)).toBe(75+75+320+619+682);
 expect(sum(js.filter(r=>r.majorName==='现代家用纺织品设计'))).toBe(16);
 for(const [school,y,total] of [['张家口职业技术学院',2025,2120],['张家口职业技术学院',2026,1000],['华北理工大学冀唐学院',2026,270],
   ['石家庄职业技术学院',2026,1596],['包头轻工职业技术学院',2024,1247],['包头轻工职业技术学院',2025,1941]] as const)expect(sum(select(school,y).filter(r=>school!=='石家庄职业技术学院'||r.sourceId==='invschool-b3c12da4e7f01cfa')),school).toBe(total);
 const nm=select('内蒙古北方职业技术学院',2026);
 expect(['浙江','山东','江西','安徽','江苏'].map(p=>sum(nm.filter(r=>r.province===p)))).toEqual([30,30,23,32,10]);
});
it('cross-checks five Anhui universities against the printed provincial columns, preserving local special quotas',()=>{
 const hf=select('合肥理工学院',2026);
 expect(sum(hf)).toBe(1000);expect(sum(hf.filter(r=>r.admissionType==='地方专项计划'))).toBe(24);
 expect(sum(select('合肥理工学院',2025))).toBe(744+24);
 expect(sum(hf.filter(r=>r.majorName==='人工智能'&&r.province==='安徽'))).toBe(95+2);
 expect(sum(select('六安职业技术学院',2024))).toBe(40+498+575+116+70+60+50);
 expect(sum(select('安徽工业经济职业技术学院',2025))).toBe(2485+60+30+10+10+52);
 expect(sum(select('安徽工业职业技术学院',2026))).toBe(369+589);
 const vocational=select('安徽职业技术大学',2025);
 expect(['物理类','历史类'].map(c=>sum(vocational.filter(r=>r.category===c)))).toEqual([900,100]);
});
it('checks the Anhui annual publications by track including Suzhou joint teaching and Tongling art',()=>{
 const sz=select('宿州学院',2024).filter(r=>!['对口本科','分类考试'].includes(r.admissionType||''));
 expect([sum(sz),sum(sz.filter(r=>r.province==='安徽'))]).toEqual([4652,4340]);
 const college=sz.filter(r=>r.educationLevel==='专科');
 expect(sum(college)).toBe(221);expect(college.every(r=>r.text?.includes('联合培养'))).toBe(true);
 expect([2024,2025,2026].map(y=>sum(select('马鞍山师范高等专科学校',y)))).toEqual([480+840+222,1121,660+960+130]);
 for(const [year,art,regular,bh] of [[2024,105,650,1099],[2025,50,1211,1057],[2026,50,2433,1236]] as const){
   const tl=select('铜陵职业技术学院',year);
   expect(sum(tl)).toBe(regular+art+90);
   expect(sum(tl.filter(r=>r.category==='艺术类'))).toBe(art);
   expect(sum(select('民办合肥滨湖职业技术学院',year))).toBe(bh+70);
 }
 expect(['河南','河北'].map(p=>sum(select('亳州职业技术学院',2024).filter(r=>r.province===p)))).toEqual([40,10]);
});
it('retains split vocational columns and the silk engineering early round as published',()=>{
 const silk=select('浙江理工大学',2026).filter(r=>r.majorName==='丝绸设计与工程');
 expect(['河南','上海','浙江'].map(p=>sum(silk.filter(r=>r.province===p)))).toEqual([4,2,20]);
 expect(sum(select('浙江理工大学',2026))).toBe(3894-58);
 expect([2025,2026].map(y=>sum(select('四川长江职业学院',y).filter(r=>r.majorName==='眼视光仪器技术')))).toEqual([22,17]);
 expect(sum(select('宁波城市职业技术学院',2026).filter(r=>r.majorName==='乡村治理技术'))).toBe(80+6+3+3);
 expect(sum(select('宁波城市职业技术学院',2026).filter(r=>r.province!=='浙江'))).toBe(220);
 expect(sum(added.filter(r=>r.schoolName==='烟台南山学院'&&r.majorName==='现代家用纺织品设计'))).toBe(136+8);
});
it('cross checks regional subtotals in Jiangsu and Shandong',()=>{
 expect(sum(select('南通大学杏林学院',2025))).toBe(411+1500+232+8+1000);
 expect(sum(select('无锡工艺职业技术学院',2026).filter(r=>!['提前招生','职教高考'].includes(r.admissionType||'')))).toBe(763+510);
 expect(sum(select('无锡工艺职业技术学院',2025))).toBe(155);
 expect(sum(select('菏泽家政职业学院',2025))).toBe(600+1793);
 expect(sum(select('烟台职业学院',2026))).toBe(61);
});
it('retains Henan local and cross-province totals without duplicating combined streams',()=>{
 expect(sum(select('商丘职业技术学院',2026))).toBe(267);
 expect(sum(select('濮阳职业技术学院',2025).filter(r=>r.province!=='河南'))).toBe(599);
 expect(sum(select('濮阳职业技术学院',2025))).toBe(599+1322+1398+1200+2500);
 const zz=select('郑州健康学院',2025);
 expect(sum(zz)).toBe(3112+1100+109);
 expect(sum(zz.filter(r=>r.province==='河南'&&r.majorName==='临床医学'))).toBe(220+466);
 expect(sum(select('周口城市职业学院',2025))).toBe(1522+20+25+25);
});
it('checks independent Anhui stream totals, combined exams and explicit out-of-province notes',()=>{
 expect([2025,2026].map(y=>sum(select('芜湖职业技术大学',y).filter(r=>r.admissionType!=='对口本科'&&(r.educationLevel==='本科'||r.province==='安徽'||y===2025))))).toEqual([1000+65+3775,1037+70+4332]);
 expect([2024,2025].map(y=>sum(select('桐城师范高等专科学校',y).filter(r=>!['对口本科','分类考试'].includes(r.admissionType||''))))).toEqual([100,100]);
 expect([2024,2025,2026].map(y=>sum(select('安徽水利水电职业技术学院',y).filter(r=>!['对口本科','分类考试'].includes(r.admissionType||''))))).toEqual([15,15,15+36]);
 const huang=select('黄山健康职业学院',2026);
 expect(sum(huang)).toBe(1467);expect(sum(huang.filter(r=>r.province==='山东'))).toBe(40);
 expect([2024,2025,2026].map(y=>sum(select('巢湖学院',y).filter(r=>!['对口本科','分类考试'].includes(r.admissionType||''))))).toEqual([3762,3152,3285]);
 expect(sum(select('巢湖学院',2026).filter(r=>r.province==='安徽'))).toBe(2999);
});
it('keeps Shandong spring and summer quotas apart',()=>{
 expect([2024,2025,2026].map(y=>sum(select('烟台卫生健康职业学院',y)))).toEqual([2000,3200,2310+990]);
 expect(sum(select('山东胜利职业学院',2026))).toBe(3400);
 expect(sum(select('山东服装职业学院',2025))).toBe(700+408+1056+480);
 expect(sum(select('济宁职业技术学院',2025))).toBe(5963);
});
it('checks restricted early and secondary vocational recruitment separately from other years',()=>{
 expect(sum(select('南阳科技职业学院',2026))).toBe(1780);
 expect(sum(select('河南水利与环境职业学院',2026))).toBe(900+1400);
 expect(sum(select('商丘职业技术学院',2025).filter(r=>r.province==='河南'))).toBe(500);
 expect(sum(select('商丘职业技术学院',2025))).toBe(500+263);
 expect([2024,2025,2026].map(y=>sum(select('江苏海事职业技术学院',y).filter(r=>r.majorName==='邮轮内装技术')))).toEqual([40,40,50]);
 expect([2024,2025].map(y=>sum(select('长江工程职业技术学院',y)))).toEqual([3211+889-10,3701+899-10]);
 const flight=select('绵阳飞行职业学院',2026);
 expect(sum(flight)).toBe(3487-70);
 expect(sum(flight.filter(r=>r.majorName==='定翼机驾驶技术'))).toBe(8+5+2);
});
it('validates Sichuan and Chongqing tables, including repeated rows spanning multiple secondary tracks',()=>{
 expect([2024,2025,2026].map(y=>sum(select('重庆工商大学派斯学院',y)))).toEqual([3344,3344,2387]);
 expect([2024,2026].map(y=>sum(select('四川信息职业技术学院',y)))).toEqual([436+478+80,628+835+35]);
 expect(sum(select('广安职业技术学院',2026))).toBe(858+408+109+446+114+46+3+10);
 expect([2025,2026].map(y=>sum(select('乐山职业技术学院',y).filter(r=>r.province!=='四川')))).toEqual([50,50]);
 expect([2024,2025,2026].map(y=>sum(select('四川艺术职业学院',y)))).toEqual([757+85,1126+87,1331+100]);
 expect(sum(select('达州职业技术学院',2024).filter(r=>r.category.includes('艺术')))).toBe(25+7+15+5);
 expect([2024,2025,2026].map(y=>sum(select('达州职业技术学院',y)))).toEqual([25+7+15+5+567+831+157+146+174+16+19+16+24+5+33,459+930+90+350+10+55+5+15+10+40+7+8,438+871+55+289+15+50+3+7+7+31+4+20]);
});
it('checks Puyang, Shangqiu and Henan vocational columns',()=>{
 expect(sum(select('濮阳职业技术学院',2025).filter(r=>r.province==='河南'&&!['高职单招','对口招生'].includes(r.admissionType||'')))).toBe(1322+1398);
 expect(sum(select('商丘幼儿师范高等专科学校',2025))).toBe(903+807);
 expect([2024,2025].map(y=>sum(select('河南科技职业大学',y)))).toEqual([1755+4295+320,4672+970]);
});
it('cross checks Guizhou admissions without including already admitted students',()=>{
 expect([2024,2025,2026].map(y=>sum(select('贵州工程职业学院',y)))).toEqual([5487,5951,2433+2780+510+93]);
 expect([2024,2025,2026].map(y=>sum(select('贵州护理职业技术学院',y)))).toEqual([701,658,1004]);
 const gy=select('贵阳康养职业大学',2025);
 expect(sum(gy)).toBe(1840+160+304);
 expect(sum(gy.filter(r=>r.educationLevel==='专科'))).toBe(217+87);
 const yb=select('宜宾医药健康职业学院',2026);
 expect(sum(yb)).toBe(2500);expect(sum(yb.filter(r=>r.province==='重庆'))).toBe(60);
});
it('checks Hubei group tables and excludes conflicting Jiangxi Youth College Hebei columns',()=>{
 expect(sum(select('河北资源环境职业技术学院',2025))).toBe(2383);
 expect(sum(select('湖北孝感美珈职业学院',2025))).toBe(110+280);
 expect([2025,2026].map(y=>sum(select('三峡旅游职业技术学院',y)))).toEqual([3911,2324+1676]);
 const jx=select('江西青年职业学院',2026);expect(sum(jx)).toBe(1691);
 expect(jx.some(r=>r.province==='河北')).toBe(false);
});
it('counts Guangdong, Guangxi, Hunan and Henan across special channels and provincial split tables',()=>{
 expect([2024,2025,2026].map(y=>sum(select('湖南理工职业技术学院',y)))).toEqual([1213,1311+89,1251+89]);
 expect(sum(select('清远职业技术学院',2025))).toBe(864+119+248);
 expect(sum(select('南宁职业技术大学',2026))).toBe(3225+420+165+1736+214);
 expect([2024,2025,2026].map(y=>sum(select('广东水利电力职业技术学院',y)))).toEqual([1107+282+21+610-10,2438+1852,1477+2112]);
 const gx=select('广西国际商务职业技术学院',2026);
 expect(sum(gx)).toBe(3506+5051+715);
 expect(sum(gx.filter(r=>r.province==='广西'&&r.majorName==='香料香精技术与工艺'))).toBe(50);
 expect(sum(select('信阳科技职业学院',2025))).toBe(2382+1700+330);
 expect(sum(select('濮阳职业技术学院',2025).filter(r=>r.admissionType==='高职单招'))).toBe(1200);
});
it('cross checks public transport joint quotas, construction tracks, nautical engineering and medical tables',()=>{
 expect(sum(select('重庆公共运输职业学院',2026))).toBe(470+170+200+140);
 expect([2025,2026].map(y=>sum(select('重庆建筑工程职业学院',y)))).toEqual([378+36+376,462+36+467+383+377+30]);
 expect(sum(select('四川机电职业技术学院',2024))).toBe(1053);
 expect(sum(select('成都工贸职业技术学院',2026))).toBe(499+207+226+130+85+55);
 const gz=select('广州航海学院',2026);
 expect(sum(gz)).toBe(3855);
 expect(sum(gz.filter(r=>r.majorName==='邮轮工程与管理'))).toBe(40);
 const am=select('安徽医科大学',2024);
 expect(sum(am)).toBe(4260-280-17-22-5-10);
 expect(sum(am.filter(r=>r.majorName==='卫生监督'&&r.province==='安徽'))).toBe(30);
});
it('uses independent Hetao, Wuxi and Henan subtotals across different channels',()=>{
 expect([2024,2025,2026].map(y=>sum(select('河套学院',y)))).toEqual([2210,2350,2300]);
 expect(sum(select('河套学院',2024).filter(r=>r.majorName==='翻译'))).toBe(20+30);
 expect(sum(select('吕梁师范高等专科学校',2026))).toBe(1663);
 expect(sum(select('无锡工艺职业技术学院',2026))).toBe(763+510+1534+1150);
 const hn=select('河南国医学院',2026);
 expect(sum(hn)).toBe(98+600);
 expect(sum(hn.filter(r=>r.majorName==='中医学'))).toBe(58+140);
});
it('keeps confirmed vocational bachelor records apart from general and junior college admissions',()=>{
 expect([2025,2026].map(y=>sum(select('山东青年政治学院',y).filter(r=>r.educationLevel==='职业本科'&&r.majorName==='党务工作')))).toEqual([40,40]);
 expect([2025,2026].map(y=>sum(select('山东青年政治学院',y)))).toEqual([4652,4031]);
 expect(sum(added.filter(r=>r.schoolName==='金华职业技术大学'))).toBe(606+858-9);
 expect(select('金华职业技术大学',2026).filter(r=>r.province==='新疆'&&r.sourceId==='invmajor-67a5c704ebfd8ce9'&&['园林技术','畜牧兽医','绿色食品生产技术','旅游管理'].includes(r.majorName))).toEqual([]);
 expect(sum(added.filter(r=>r.schoolName==='南昌职业大学'))).toBe(4450+6377+4968);
 expect([2025,2026].map(y=>sum(select('滇西科技师范学院',y)))).toEqual([2800,2950]);
 expect(sum(select('沧州幼儿师范高等专科学校',2026))).toBe(1658);
 expect(sum(select('娄底幼儿师范高等专科学校',2026))).toBe(955+1);
 expect(sum(select('广西工业学院',2026))).toBe(300);
});
it('excludes institution-wide special quotas without a named major and retains the published Wuhan engine technology rows',()=>{
 expect(added.filter(r=>/^(?:地方|国家|高校)专项计划$/.test(r.majorName))).toEqual([]);
 const rows=select('武汉船舶职业技术学院',2024).filter(r=>r.majorName==='内燃机制造与应用技术');
 expect(sum(rows)).toBe(20+10+10);
 expect(sum(rows.filter(r=>r.province==='湖北'))).toBe(5+6+10);
 expect(new Set(rows.map(r=>r.province)).size).toBe(8);
});
it('checks the Wuhan total independently of the non-major regression',()=>{
 expect(select('武汉船舶职业技术学院',2024).filter(r=>r.majorName==='内燃机制造与应用技术')).toHaveLength(12);
});
it('matches the original nautical design programme on Guangdong prospectus p.4 with the common art group',()=>{
 const gz=select('广州航海学院',2026);
 for(const [code,name,count] of [['052','数字媒体艺术',132],['053','环境设计（船艇空间装饰设计）',68]] as const){
   const rows=gz.filter(r=>r.sourceLocator.includes('专业代码'+code+'所在行'));
   expect(rows).toHaveLength(1);
   expect(rows[0]).toMatchObject({majorName:name,planCount:count,category:'艺术类（美术统考）',subjectRequirements:'首选物理或历史，再选不限'});
 }
});
it('checks Eastern province tables including art, separate enrolment and merged subject columns',()=>{
 const wx=select('皖西卫生职业学院',2024);
 expect(sum(wx.filter(r=>r.province==='安徽'))).toBe(754+1127);
 for(const y of [2024,2025,2026])expect(sum(select('皖西卫生职业学院',y).filter(r=>r.province!=='安徽'))).toBe(205);
 expect(sum(select('上海海事职业技术学院',2026))).toBe(60+10+10+10);
 expect(sum(select('芜湖职业技术大学',2026).filter(r=>r.province!=='安徽'&&r.educationLevel==='专科'))).toBe(101);
 expect(sum(select('南通大学杏林学院',2024).filter(r=>r.province==='江苏'))).toBe(1417+495+232+8);
 expect(sum(select('浙江体育职业技术学院',2025))).toBe(25*4);
 expect(sum(select('上海现代化工职业学院',2024))).toBe(20+155+5);
 expect(sum(select('南通职业大学',2026))).toBe(1350);
 expect(sum(select('泰州职业技术学院',2026))).toBe(1462+1030);
 expect(sum(select('宿迁泽达职业技术学院',2026))).toBe(1800);
});
it('preserves the distinction between provincial exams and ordinary admissions in Anhui',()=>{
 const cls=(s:string,y:number)=>sum(select(s,y).filter(r=>r.admissionType==='分类考试'));
 expect(cls('安徽林业职业技术学院',2025)).toBe(574+846+80);
 expect(cls('安徽水利水电职业技术学院',2025)).toBe(1545+1515+80+220);
 expect(cls('六安职业技术学院',2025)).toBe(1040+2779+87+174);
 expect(cls('桐城师范高等专科学校',2025)).toBe(810+770);
 expect(cls('皖西卫生职业学院',2025)).toBe(276+200+30+649);
 expect(cls('皖西卫生职业学院',2026)).toBe(548+359+30+91+127);
 expect(cls('宿州学院',2024)).toBe(300);
 expect(sum(select('巢湖学院',2024).filter(r=>r.admissionType==='对口本科'))).toBe(50+120+100+30);
 expect(sum(select('芜湖职业技术大学',2026).filter(r=>r.admissionType==='对口本科'))).toBe(166);
 expect(sum(select('宿州学院',2024).filter(r=>r.admissionType==='对口本科'))).toBe(270);
});
it('does not count college transfer, admissions results or other provinces in the local quotas',()=>{
 const sx=select('山西能源学院',2024);
 expect(sum(sx)).toBe(1800);expect(sum(sx.filter(r=>r.province==='山西'))).toBe(1538);
 expect(sum(select('河北政法职业学院',2025))).toBe(20+40+30+10);
 expect(sum(select('乌兰察布职业学院',2026))).toBe(895);
 expect(sum(select('山东理工职业学院',2026))).toBe(660+525);
 expect(sum(select('山西文化旅游职业大学',2026))).toBe(15+10);
 expect(sum(select('内蒙古北方职业技术学院',2026).filter(r=>['内蒙古','陕西'].includes(r.province)))).toBe(485+10);
});
it('checks western and southern subtotals including reported stream discrepancies',()=>{
 expect([2025,2026].map(y=>sum(select('广西现代职业技术学院',y)))).toEqual([896+1084+220,1363+1773+200]);
 expect([2024,2025].map(y=>sum(select('成都工贸职业技术学院',y)))).toEqual([674+499+59+51,617+654+85+65]);
 const cq=select('重庆安全技术职业学院',2025);
 expect(sum(cq)).toBe(2019);expect(sum(cq.filter(r=>r.province==='新疆'))).toBe(112);
 expect(sum(select('广西体育高等专科学校',2026))).toBe(1433+856);
 expect(sum(select('保山中医药高等专科学校',2025))).toBe(1540+150);
 expect([2025,2026].map(y=>sum(select('乐山职业技术学院',y).filter(r=>r.province==='四川')))).toEqual([20,20]);
});
it('checks the separate provincial entrance examinations in Shaanxi and Shanxi',()=>{
 const xy=select('咸阳职业技术学院',2026),tc=select('铜川职业技术学院',2026);
 expect(sum(xy)).toBe(4800);expect(sum(xy.filter(r=>r.majorName==='护理'))).toBe(380);
 expect(sum(tc)).toBe(1500);expect(sum(tc.filter(r=>r.majorName==='数字媒体技术'))).toBe(95);
 expect([2024,2025].map(y=>sum(select('晋中师范高等专科学校',y)))).toEqual([500,1200]);
 expect(sum(select('晋中师范高等专科学校',2025).filter(r=>r.majorName==='软件技术'))).toBe(60+100);
 expect(sum(select('山西财贸职业技术学院',2026))).toBe(100+100);
});
it('counts the two unnamed Jilin columns once and distinguishes spring admission routes',()=>{
 const px=select('广西培贤国际职业学院',2026);
 expect(sum(px)).toBe(853+1277+30+10+10);
 expect(sum(px.filter(r=>r.province==='吉林'))).toBe(10);
 expect(sum(select('玉林职业技术学院',2025))).toBe(450+450);
 expect(sum(select('清远职业技术学院',2026))).toBe(1382+1170);
});
it('numbers tables in the publisher’s page order even when the second table is longer',()=>{
 const nt=select('南通大学杏林学院',2024).filter(r=>r.province==='江苏');
 for(const [category,t,entries]of [['历史类',1,14],['物理类',2,34],['艺术类（历史）',3,4],['艺术类（物理）',4,4]]as const){
  const group=nt.filter(r=>r.category===category);
  expect(group).toHaveLength(entries);
  expect(group.every(r=>r.sourceLocator.startsWith('原表'+t+'第'))).toBe(true);
 }
 expect(nt.find(r=>r.sourceLocator==='原表1第4行 江苏 历史类')).toMatchObject({majorName:'汉语言文学',planCount:70});
 expect(nt.find(r=>r.sourceLocator==='原表2第4行 江苏 物理类')).toMatchObject({majorName:'汉语言文学',planCount:10});
});
it('keeps Bozhou Hebei before Henan in the published source locator',()=>{
 const bz=select('亳州职业技术学院',2024);
 expect(bz.filter(r=>r.province==='河北'&&r.sourceLocator.endsWith(' 表1'))).toHaveLength(3);
 expect(bz.filter(r=>r.province==='河南'&&r.sourceLocator.endsWith(' 表2'))).toHaveLength(6);
});
it('preserves Zhejiang 0188 as a single 70-seat intake, without assigning 70 to each direction',()=>{
 const z=select('宁波东方理工大学',2025).filter(r=>r.province==='浙江');
 expect(z).toHaveLength(1);
 expect(z[0]).toMatchObject({majorName:'计算机科学与技术(大类招生)',schoolCode:'0188',planCount:70,category:'普通批',subjectRequirements:'物理&化学',tuition:'96000'});
 expect(z[0]?.text).toContain('第一学年不分专业');
 expect(sources.get(z[0]?.sourceId??'')?.sha256).toBe('b7e2a3b33a95c0ca88a42cd6434b9efce24d6b2a4f4483a376676066b919bcd6');
});
it('distinguishes integrated vocational admission from the Shanxi ordinary plan',()=>{
 const y=select('山西药科职业学院',2026);
 expect(sum(y)).toBe(1737+60+30);
 expect(sum(y.filter(r=>r.admissionType==='普通高考'))).toBe(1737);
 const z=y.filter(r=>r.admissionType==='高本贯通'&&r.province==='山西');
 expect(z.map(r=>[r.majorName,r.planCount,r.studyLength])).toEqual([['中药学',60,'3年'],['药学',30,'3年']]);
 expect(z.every(r=>sources.get(r.sourceId)?.url.endsWith('/1859.htm'))).toBe(true);
});
it('distinguishes the Hebei joint program from the general advertising design quota',()=>{
 const y=select('石家庄职业技术学院',2026);
 expect(sum(y)).toBe(1596+30);
 expect(sum(y.filter(r=>r.majorName==='广告艺术设计'))).toBe(16);
 const z=y.filter(r=>r.majorName==='广告艺术设计(中外合作办学)');
 expect(z).toHaveLength(1);
 expect(z[0]).toMatchObject({province:'河北',category:'考试八类—美术设计类',schoolCode:'19962',majorCode:'01',planCount:30,studyLength:'3年',tuition:'20000'});
 expect(sources.get(z[0]?.sourceId??'')?.sha256).toBe('06be68516fd041529eeb9ac8696d95f780658dd28fe57b80f50ddfecd84829ac');
});
it('keeps the Jiangsu secondary vocational examination subject group and admission scope',()=>{
 const z=select('常州铁道职业技术学院',2026).filter(r=>r.admissionType==='中职职教高考');
 expect(z).toHaveLength(1);
 expect(z[0]).toMatchObject({province:'江苏',schoolCode:'1257',majorName:'城市轨道交通机电技术',category:'13 机电一体化',planCount:23,tuition:'5300'});
 expect(sources.get(z[0]?.sourceId??'')?.sha256).toBe('1a5229b751ba77d07a66940bf8ce4e13945246b245bf8806cee4e0dd32bb1672');
});
it('keeps multi-program intake out of one-major quotas even when the title starts with a specific major',()=>{
 const lookup=majorCodeLookup([{name:'计算机科学与技术',code:'080901',level:'bachelor'}]);
 const row={level:'major',schoolName:'甲大学',educationLevel:'本科',majorName:'计算机科学与技术(大类招生)',admissionType:'大类招生'};
 expect(lookup(row)).toBeUndefined();
 expect(lookup({...row,majorName:'计算机科学与技术(人工智能方向)',admissionType:'普通批'})).toBe('080901');
});
it('checks the Shanghai institute autumn matrix by province and separates the Hebei columns',()=>{
 const z=select('上海科创职业技术学院',2025);
 expect(['上海','浙江','山东','江苏','安徽','江西','河北','河南'].map(p=>sum(z.filter(r=>r.province===p)))).toEqual([88,79,26,18,23,24,24,36]);
 expect(sum(z.filter(r=>r.province==='河北'&&r.category==='历史类'))).toBe(8);
 expect(z.find(r=>r.province==='江苏'&&r.majorName==='工业机器人技术')).toMatchObject({planCount:3,category:'物理类'});
});
it('keeps Xinyang 2025 junior college plans apart from university-level majors',()=>{
 const z=select('信阳农林学院',2025).filter(r=>r.province==='河南'&&r.educationLevel==='专科');
 expect(z).toHaveLength(34);
 expect(sum(z.filter(r=>r.category==='历史类'))).toBe(443);
 expect(sum(z)).toBe(1850);
 expect(sum(z.filter(r=>r.majorName==='休闲体育'))).toBe(60+100);
});
it('aggregates horizontal merged cells once for the Chongqing college and preserves subject splits',()=>{
 const z=select('重庆护理职业学院',2026);
 expect(sum(z)).toBe(564);
 expect(sum(z.filter(r=>r.majorName==='护理'))).toBe(304);
 expect(sum(z.filter(r=>r.province==='重庆'))).toBe(204);
 expect(sum(z.filter(r=>r.province==='山东'&&r.category==='未分科类'))).toBe(10);
 expect(z.find(r=>r.province==='河北'&&r.category==='物理类')).toMatchObject({majorName:'护理',planCount:9});
});
it('keeps Chongzuo examination tracks and original physical restrictions distinct across years',()=>{
 const p=['江西','湖南','海南','四川','贵州','云南','广东'];
 const y=select('崇左幼儿师范高等专科学校',2025),z=select('崇左幼儿师范高等专科学校',2026);
 expect(p.map(x=>sum(y.filter(r=>r.province===x)))).toEqual([38,46,42,63,43,34,32]);
 expect(p.map(x=>sum(z.filter(r=>r.province===x)))).toEqual([46,46,52,50,35,33,0]);
 const sports=y.filter(r=>r.majorName==='体育教育');
 expect(sports.filter(r=>r.province==='湖南').map(r=>r.planCount)).toEqual([1,2]);
 expect(sports.find(r=>r.province==='四川')).toMatchObject({planCount:5,category:'未分科类'});
 expect(sports.every(r=>r.text?.includes('165cm'))).toBe(true);
 expect(z.filter(r=>r.majorName==='学前教育').every(r=>r.text?.includes('色弱'))).toBe(true);
});
it('keeps the two Guiyang levels and provinces apart in 2024',()=>{
 const g=select('贵阳康养职业大学',2024);
 expect(sum(g.filter(r=>r.province==='贵州'&&r.educationLevel==='专科'))).toBe(500);
 expect(sum(g.filter(r=>r.province!=='贵州'))).toBe(160);
 expect(sum(g.filter(r=>r.majorName==='护理'&&r.province==='贵州'))).toBe(320);
 expect(sum(g.filter(r=>r.majorName==='护理'&&r.province==='湖北'))).toBe(2);
});
it('checks the Three Gorges out-of-province total and Henan examination channels',()=>{
 const y=select('三峡旅游职业技术学院',2024);
 expect(sum(y)).toBe(3611);
 expect(sum(y.filter(r=>r.province==='青海'))).toBe(7);
 const h='河南工业贸易职业学院';
 expect([2024,2025,2026].map(k=>sum(select(h,k)))).toEqual([6900,6900,6850]);
 const z=select(h,2026).filter(r=>r.province==='河南'&&r.majorName==='粮食工程技术与管理');
 expect(Object.fromEntries(z.map(r=>[r.category,r.planCount]))).toEqual({'历史类':20,'物理类':28,'单招':52,'对口':50});
});
it('checks Lüliang normal college channels and the provincial totals for Shijiazhuang',()=>{
 const l=select('吕梁师范高等专科学校',2025).filter(r=>r.province==='山西');
 expect(sum(l)).toBe(1418+600);
 expect(l.filter(r=>r.majorName==='人工智能技术应用'&&r.planCount===40)).toHaveLength(2);
 const s=select('石家庄学院',2026);
 expect(sum(s)).toBe(4300);
 expect(sum(s.filter(r=>r.province==='河北'))).toBe(3977);
 expect(sum(s.filter(r=>r.province==='山西'))).toBe(50);
});
it('checks the out-of-region split between Inner Mongolia vocational bachelor and college quotas',()=>{
 const z=select('内蒙古建筑职业技术大学',2026);
 expect(sum(z.filter(r=>r.province!=='内蒙古'&&r.educationLevel==='专科'))).toBe(77);
 expect(sum(z.filter(r=>r.province!=='内蒙古'&&r.educationLevel.includes('本科')))).toBe(85);
 expect(sum(z.filter(r=>r.province==='内蒙古'&&r.educationLevel.includes('本科')))).toBe(715);
});
it('separates Shandong summer, spring, directional and integrated channels',()=>{
 const s='山东电力高等专科学校';
 expect([2024,2025].map(y=>sum(select(s,y)))).toEqual([1200,1200]);
 expect(sum(select(s,2025).filter(r=>r.province==='北京'))).toBe(60);
 const z=select('山东电子职业技术学院',2026);
 expect(sum(z.filter(r=>r.province!=='山东'))).toBe(275);
 expect(sum(z.filter(r=>r.category==='3+2专本贯通'))).toBe(620);
 expect(sum(z.filter(r=>r.province==='山东'))).toBe(95+620+2035+1200);
 expect(z.find(r=>r.category==='艺术类')).toMatchObject({majorName:'数字媒体艺术设计(艺术类)',planCount:95,majorCode:'52',tuition:'7700'});
});
it('checks Changzhou provincial intake, Anqing and annual Bozhou university totals',()=>{
 const c=select('常州铁道职业技术学院',2026);
 expect(sum(c.filter(r=>r.province==='江苏'))).toBe(103+474+23);
 expect(sum(c.filter(r=>r.province==='安徽'))).toBe(16+24);
 expect(sum(select('安庆职业技术学院',2025).filter(r=>r.province!=='安徽'))).toBe(150);
 const b='亳州学院';
 expect([2024,2025,2026].map(y=>sum(select(b,y)))).toEqual([3320,3600,3600]);
 expect([2024,2025,2026].map(y=>sum(select(b,y).filter(r=>r.province!=='安徽')))).toEqual([297,297,297]);
});
it('excludes unallocated seats and preparatory intake from the province and major breakdown',()=>{
 const sx=select('山西电子科技学院',2026);
 expect(sum(sx)).toBe(2400-5);
 const e='鄂尔多斯应用技术学院';
 expect([2024,2025,2026].map(y=>sum(select(e,y)))).toEqual([1812,2530,2533]);
 expect([2024,2025,2026].map(y=>sum(select(e,y).filter(r=>r.province!=='内蒙古')))).toEqual([185,250,309]);
});
it('separates Huzhou provincial channels and West Anhui local special plans',()=>{
 const u='湖州职业技术学院';
 expect([2025,2026].map(y=>sum(select(u,y).filter(r=>r.province==='浙江')))).toEqual([1047+35+1566,995+40]);
 expect([2025,2026].map(y=>sum(select(u,y).filter(r=>r.province!=='浙江')))).toEqual([275,275]);
 const w='皖西学院';
 expect([2025,2026].map(y=>sum(select(w,y)))).toEqual([5199,4902]);
 expect([2025,2026].map(y=>sum(select(w,y).filter(r=>r.province==='安徽')))).toEqual([4931+50,4614+50]);
});
it('reconciles Anhui vocational university by level, subject and provincial scope',()=>{
 const a=select('安徽职业技术大学',2026);
 const local=a.filter(r=>r.province==='安徽'),other=a.filter(r=>r.province!=='安徽');
 expect(sum(local.filter(r=>r.educationLevel==='专科'))).toBe(1451+764+441+80);
 expect(sum(local.filter(r=>r.educationLevel==='职业本科'))).toBe(566+155);
 expect(sum(local.filter(r=>r.majorName==='智慧社区管理'))).toBe(35+40);
 expect(sum(other.filter(r=>r.educationLevel==='专科'))).toBe(200);
 expect(sum(other.filter(r=>r.educationLevel==='职业本科'))).toBe(80);
});
it('uses only explicitly attributed Hebei seats in the Shanxi economic and trade table',()=>{
 const r=select('山西经贸职业学院',2024).filter(x=>x.province==='河北');
 expect(r).toHaveLength(6);
 expect(sum(r)).toBe(21+24);
 expect(new Set(r.map(x=>x.majorName)).size).toBe(3);
});
it('reads the physical subjects across the 2026 West Anhui page break, separate from the history row',()=>{
 const z=select('皖西学院',2026).filter(r=>r.province==='安徽');
 for(const [major,n,subject] of [['中药学',140,'物理+化学'],['法学',40,'物理+不限'],['英语',70,'物理+不限'],['法学',130,'历史+不限']]as const){
   expect(z.find(r=>r.majorName===major&&r.planCount===n)).toMatchObject({category:subject,subjectRequirements:subject});
 }
});
it('does not attribute combined intakes to a single program when the channel is ordinary',()=>{
 const data=JSON.parse(readFileSync('dist/admissions-data.js','utf8').split(' = ')[1]!.trim().replace(/;$/,''));
 const lookup=majorCodeLookup(data.majors,data.schools);
 expect(combined).toHaveLength(32);
 expect(combined.filter(r=>r.schoolName==='北京邮电大学'&&r.majorName==='人工智能(大类招生)')).not.toHaveLength(0);
 expect(combined.some(r=>r.majorName==='金融工程(大类招生,项目选拔进入,分流时专业任选)')).toBe(true);
 expect(combined.filter(r=>lookup(r)!==undefined).map(r=>r.id)).toEqual([]);
 const row={level:'major',schoolName:'甲大学',educationLevel:'本科',majorName:'人工智能（大类招生，入校后分流）',admissionType:'普通高考'};
 expect(lookup(row)).toBeUndefined();
 expect(lookup({...row,majorName:'人工智能（实验班）'})).toBe('080717T');
});
it('reads explicit grouped admission notes without mistaking a past ranking reference for the current plan',()=>{
 const data=JSON.parse(readFileSync('dist/admissions-data.js','utf8').split(' = ')[1]!.trim().replace(/;$/,''));
 const lookup=majorCodeLookup(data.majors,data.schools);
 const j=groupNotes.filter(r=>r.schoolName==='吉林大学'&&r.majorName==='勘查技术与工程');
 expect(j.map(r=>r.year).sort()).toEqual([2024,2025]);
 expect(j.map(lookup)).toEqual([undefined,undefined]);
 const expected=new Map([['szu-gd-plan-2026-227','080702'],['szu-gd-plan-2026-228','080704']]);
 expect(new Map(groupNotes.filter(r=>lookup(r)).map(r=>[r.id,lookup(r)]))).toEqual(expected);
});
it('distinguishes a list of selectable majors from separate degree intakes and optional tracks',()=>{
 const data=JSON.parse(readFileSync('dist/admissions-data.js','utf8').split(' = ')[1]!.trim().replace(/;$/,''));
 const lookup=majorCodeLookup(data.majors,data.schools);
 for(const id of ['pubprov-heilongjiang-2024-physics-p145-t1-r18','pubprov-heilongjiang-2025-history-p54-t1-r34',
   'pubprov-heilongjiang-2025-physics-p122-t2-r2','pubfj-2026-0-document-004-p55-r41',
   'pubfj-2025-1-document-004-p42-r15','pubfj-2026-2-document-004-p46-r36']){
   const row=options.find(r=>r.id===id);
   expect(row,id).toBeDefined();
   expect(lookup(row!),id).toBeUndefined();
 }
 const separate=options.filter(r=>r.schoolName==='西南财经大学'&&r.text?.includes('大类培养自由分流'));
 expect(separate.map(r=>r.planCount)).toEqual([1,1,1,1,1]);
 expect(separate.every(r=>lookup(r))).toBe(true);
 const row={schoolName:'甲大学',level:'major',educationLevel:'本科',majorName:'车辆工程'};
 for(const text of ['按类招,含车辆工程、智能车辆工程','按类招。含车辆工程、智能车辆工程','含车辆工程、智能车辆工程，上述专业分流任选',
   '包含车辆工程、智能车辆工程，专业自由分流','含车辆工程、智能车辆工程，专业分流时在上述专业内任选']){
   expect(lookup({...row,text}),text).toBeUndefined();
 }
 for(const text of ['按专业招生，无需分流','含设计、制造两个专业方向','仅与机械工程专业同学域培养','车辆工程专业，入学后按班内方向分流']){
   expect(lookup({...row,text}),text).toBe('080207');
 }
});
it('uses the original enumerated program choices, not a choice of duration or training module',()=>{
 const data=JSON.parse(readFileSync('dist/admissions-data.js','utf8').split(' = ')[1]!.trim().replace(/;$/,''));
 const lookup=majorCodeLookup(data.majors,data.schools);
 const plans=new Map(cases.map(r=>[r.id,r]));
 for(const id of ['univ-4123010217-2026-30-5','pubfj-2024-2-document-001-p148-r51','pubfj-2024-2-document-000-p57-r15',
   'pubprov-xizang-initial-2026-t22-r11','pubroot-upc-upc-2026-陕西-91-5','pubfj-2026-0-document-004-p536-r30',
   'pubprov-heilongjiang-2026-history-p126-t1-r20','pubfj-2026-2-document-004-p187-r47']){
   expect(plans.has(id),id).toBe(true);
   expect(lookup(plans.get(id)!),id).toBeUndefined();
 }
 for(const id of ['pubfj-2026-0-document-004-p351-r10','pubfj-2024-2-document-001-p368-r48','pubfj-2024-2-document-001-p342-r8']){
   expect(plans.has(id),id).toBe(true);
   expect(lookup(plans.get(id)!),id).toBeDefined();
 }
});
