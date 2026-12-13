import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {directMajorName} from '../../../src/modules/admissions/domain/major-query';

type Row={schoolName:string;year:number;province:string;planCount:number;majorName:string;type:string;category:string;sourceId:string;sourceLocator:string;id:string;groupCode?:string;educationLevel:string;level:string;text?:string};
const file=(name:string)=>JSON.parse(readFileSync('dist/admissions-db/'+name,'utf8'));
const manifest=file('manifest.json');
const publications=new Map<string,{sha256:string;years:number[];url:string}>(manifest.sources.map((s:{id:string})=>[s.id,s]));
const added:Row[]=[];
const previous=new Set<string>();
const key=(r:Row)=>JSON.stringify([r.schoolName,r.province,r.year]);
for(const p of manifest.provinces)for(const f of p.files)if(f.type==='plan'){
 for(const r of file(f.file).records){
    if(/^(under|extra)-/.test(r.sourceId))added.push(r);else previous.add(key(r));
 }
}
const sum=(rows:Row[])=>rows.reduce((a,r)=>a+r.planCount,0);
const school=(name:string,year:number)=>added.filter(r=>r.schoolName===name&&r.year===year);
it('requires source evidence for every new record and leaves previous school-year-province sets untouched',()=>{
 expect(added.length).toBeGreaterThan(0);
 expect(new Set(added.map(r=>r.id)).size).toBe(added.length);
 for(const r of added){
   const s=publications.get(r.sourceId);
   expect(s?.url).toMatch(/^https?:\/\//);
   expect(s?.sha256).toMatch(/^[0-9a-f]{64}$/);
   expect(s?.years).toContain(r.year);
   expect(previous.has(key(r)),key(r)).toBe(false);
   expect(r.sourceLocator).toBeTruthy();
   expect(r.category).toBeTruthy();
   expect(r.majorName).not.toMatch(/合计|小计|总计/);
   expect(r.planCount).toBeGreaterThan(0);
 }
});
it.each([[2024,1188],[2025,1038],[2026,1000]])('checks the Moutai %i plan against each annual table and excludes duplicate Fujian places',(year,seats)=>{
 const rows=school('茅台学院',year);
 expect(sum(rows)).toBe(seats);
 expect(new Set(rows.map(r=>r.province)).size).toBe(17);
 expect(rows.some(r=>r.province==='福建')).toBe(false);
 const major=rows.filter(r=>directMajorName(r)==='白酒酿造工程');
 expect(sum(major)).toBe(30);
 expect(sum(major.filter(r=>r.province==='湖南'))).toBe(2);
});
it('keeps Mongolian medicine special programmes and pharmacy separate from preparatory classes',()=>{
 const rows=school('内蒙古医科大学',2026).filter(r=>r.province==='内蒙古');
 expect(sum(rows)).toBe(34+1995-80);
 expect(rows.some(r=>r.majorName.includes('预科'))).toBe(false);
 for(const [name,groupCode,planCount] of [['蒙医学','201',49],['蒙医学','401',40],['蒙药学','202',18]] as const)
   expect(rows).toContainEqual(expect.objectContaining({majorName:name,groupCode,planCount}));
});
it('checks specialist groups separately in three formerly missing schools',()=>{
 const bj=school('平顶山工业职业技术学院',2024);
 expect(['文理','对口类','艺术类'].map(c=>sum(bj.filter(r=>r.category===c)))).toEqual([3148,800,300]);
 expect(sum(school('平顶山工业职业技术学院',2025))).toBe(280);
 const sq=school('宿迁学院',2024);
 expect([sum(sq.filter(r=>r.province==='江苏')),sum(sq.filter(r=>r.province!=='江苏'))]).toEqual([4172,522]);
 const sx=school('陕西科技大学镐京学院',2026);
 expect(sum(sx)).toBe(2032);
 expect(sx.filter(r=>r.province==='新疆'&&r.majorName==='电气工程及其自动化'&&r.category==='理工')).toHaveLength(0);
});
it('accounts for external places and the six human resource development programme groups',()=>{
 const nonLocal=school('内蒙古医科大学',2026).filter(r=>r.province!=='内蒙古');
 expect(sum(nonLocal)).toBe(701);
 expect(nonLocal.some(r=>['黑龙江','福建'].includes(r.province))).toBe(false);
 for(const name of ['蒙医学','蒙药学'])
   expect(sum(nonLocal.filter(r=>r.province==='吉林'&&directMajorName(r)===name))).toBe(2);
 const g=school('广东财经大学',2026);
 expect(sum(g)).toBe(1804+3597+529+424);
 const major=g.filter(r=>directMajorName(r)==='人才发展与管理');
 expect(major).toHaveLength(6);
 expect(['广东','河北','湖北','湖南','新疆'].map(p=>sum(major.filter(r=>r.province===p)))).toEqual([23,1,2,2,2]);
});
it.each([[2024,2286,1000,75,781+290,376],[2025,2184,750,65,1709,276],[2026,2107,760,61,2235,386]])('checks Jinan and Wuxi %i including shared art cells', (year,summer,spring,other,jiangsu,external)=>{
 const jinan=school('济南工程职业技术学院',year);
 const local=jinan.filter(r=>r.province==='山东');
 expect([sum(local.filter(r=>r.category.startsWith('夏季'))),sum(local.filter(r=>r.category==='春季高考')),sum(jinan.filter(r=>r.province!=='山东'))]).toEqual([summer,spring,other]);
 const wx=school('无锡商业职业技术学院',year);
 expect([sum(wx.filter(r=>r.province==='江苏')),sum(wx.filter(r=>r.province!=='江苏'))]).toEqual([jiangsu,external]);
 if(year===2024){
    const ah=wx.filter(r=>r.province==='安徽');
    expect(sum(ah)).toBe(111);
    expect(ah.filter(r=>r.category.includes('文理合计')).map(r=>r.planCount).sort()).toEqual([3,8]);
 }
});
it('checks the six Jiangsu groups and external province seats in the Changzhou textile plans, excluding prior exam scores',()=>{
 const rows=school('常州纺织服装职业技术学院',2026);
 const js=rows.filter(r=>r.province==='江苏');
 expect(['125101','125102','125103','125104','125105','125106'].map(g=>sum(js.filter(r=>r.groupCode===g)))).toEqual([338,55,338,65,123,30]);
 expect(sum(rows)).toBe(949+347);
 expect(['安徽','浙江','河南','湖南'].map(p=>sum(rows.filter(r=>r.province===p)))).toEqual([90,72,35,15]);
});
it('keeps both fee and study length variants on the same Henan course',()=>{
 const rows=school('平顶山工业职业技术学院',2024).filter(r=>r.province==='河南'&&r.category==='文理');
 for(const [majorName,longPlaces] of [['计算机应用技术',98],['软件技术',80]] as const){
   expect(rows.filter(r=>r.majorName===majorName)).toEqual(expect.arrayContaining([
     expect.objectContaining({studyLength:'3年',tuition:'4800',planCount:longPlaces}),
     expect.objectContaining({studyLength:'2年',tuition:'8000',planCount:40})
   ]));
 }
});
it('preserves the BFSU comprehensive evaluation requirement on three rare languages',()=>{
 const rows=school('北京外国语大学',2026);
 expect(sum(rows)).toBe(342);
 for(const [name,seats] of [['斯洛文尼亚语',3],['拉丁语',1],['库尔德语',1]] as const){
   const matches=rows.filter(r=>directMajorName(r)===name);
   expect(sum(matches)).toBe(seats);
   for(const m of matches)expect(m).toMatchObject({admissionType:'综合评价',text:expect.stringContaining('测试且入围')});
 }
});
it('keeps Luoyang medical groups and Zhejiang ordinary plans separate',()=>{
 const rows=school('洛阳职业技术学院',2026);
 expect(sum(rows)).toBe(5222);
 const medicine=rows.filter(r=>r.majorName==='临床医学');
 expect(medicine).toHaveLength(2);
 expect(medicine).toContainEqual(expect.objectContaining({planCount:72,text:expect.stringContaining('服务6年')}));
 expect(medicine).toContainEqual(expect.objectContaining({planCount:103,admissionType:'高职(专科)提前批医学类'}));
 for(const [year,places] of [[2025,1104],[2026,598]] as const)expect(sum(school('浙江警官职业学院',year))).toBe(places);
});
it('does not use row numbers as programme group codes in merged header columns',()=>{
 const free=school('内蒙古医科大学',2026).filter(r=>r.sourceId==='under-51787dae9f8793f7'&&r.province==='内蒙古'&&/Sheet1!F[56] /.test(r.sourceLocator));
 expect(free.map(r=>r.planCount).sort((a,b)=>a-b)).toEqual([8,26]);
 for(const r of free)expect(r.groupCode).toBeUndefined();
});
