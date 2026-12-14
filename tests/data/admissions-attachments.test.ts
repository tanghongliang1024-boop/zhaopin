import {readdirSync,readFileSync} from 'node:fs';
import {describe,expect,it} from 'vitest';
import {publishedQuota} from '../../src/modules/admissions/domain/major-query';

type Row=Parameters<typeof publishedQuota>[0] & {campus?:string;educationLevel?:string;sourceLocator?:string};
const dir='dist/admissions-db/';
const plans=readdirSync(dir).filter(f=>/^province-(33-plan-202[56]|37-plan-2025)-/.test(f))
  .flatMap(f=>(JSON.parse(readFileSync(dir+f,'utf8')) as {records:Row[]}).records);
const source=(id:string)=>plans.filter(r=>r.sourceId===id);

describe('校方原表中容易遗漏的说明与分栏',()=>{
  it('肇庆医学院省外表下方的色觉限制适用本专科，不能只读表格',()=>{
    const rows=source('table997-f21fc3');
    expect(rows.filter(r=>r.educationLevel==='专科')).toHaveLength(5);
    expect(rows).toHaveLength(13);
    for(const row of rows)expect(row.text).toContain('不招色盲色弱');
  });
  it('河北医科大学临床学院第15行注2明确浙江不分文理',()=>{
    const rows=source('table997-d7e26e');
    expect(rows.map(r=>[r.majorName,r.planCount])).toEqual([
      ['临床医学',4],['麻醉学',2],['口腔医学',3],['医学影像技术',3],['护理学',3],
    ]);
    for(const r of rows){
      expect(r).toMatchObject({province:'浙江',category:'综合改革'});
      expect(r.text).toContain('不分文理科');
    }
  });
  it('广厦2025本科图未写学制。两年校区不能由上一年行序推断',()=>{
    const first=source('zjpub50-gs65');
    expect(first).toHaveLength(24);
    for(const row of first)expect(row.text??'').not.toMatch(/四年|4年/);
    for(const id of ['zjpub50-gs65','zjpub50-gs60','zjpub50-gs61']){
      const [a,b]=id.endsWith('61')?['社区管理与服务','计算机应用技术']:['智慧机场运行与管理','现代物流管理'];
      const edge=id.endsWith('60')?13:11;
      expect(source(id).slice(edge-1,edge+1).map(r=>[r.majorName,r.campus]))
        .toEqual([[a,'江北校区'],[b,'木雕小镇校区']]);
    }
    const all=[...first,...source('zjpub50-gs60'),...source('zjpub50-gs61')];
    expect(all).toHaveLength(76);
    expect(all.filter(r=>r.campus==='江北校区')).toHaveLength(35);
    expect(all.filter(r=>r.campus==='木雕小镇校区')).toHaveLength(41);
  });
  it('校表院校代号保留前导零，浙江工贸每年分别处理合并单元格的范围',()=>{
    const hz=source('pic997-hzpt26');
    expect(hz).toHaveLength(24);
    for(const r of hz)expect(r.schoolCode).toBe('0076');
    for(const [year,n]of [[25,35],[26,34]] as const){
      const rows=source('pic997-zjitc'+year);
      expect(rows).toHaveLength(n);
      expect(rows.slice(28,30).map(r=>[r.majorName,r.campus])).toEqual([
        [year===25?'旅游管理':'知识产权管理','瓯江口校区'],['商务英语','府东路校区'],
      ]);
      expect(rows.filter(r=>r.campus==='瓯江口校区')).toHaveLength(29);
      expect(rows.filter(r=>r.campus==='府东路校区')).toHaveLength(n-29);
    }
    const tj=source('pic997-tjzy26');
    expect(tj).toHaveLength(25);
    for(const r of tj)expect(r.batch).toBe('普通类');
  });
  it('吉林师大2025年山东列扣除艺术、体育项目后剩96人，浙江两年各25人',()=>{
    for(const [id,province,n,total]of [['f6bbee','山东',35,96],['f6bbee','浙江',8,25],['a89514','浙江',8,25]] as const){
      const rows=source('table997-'+id).filter(r=>r.province===province);
      expect(rows).toHaveLength(n);
      expect(rows.reduce((s,r)=>s+Number(r.planCount),0)).toBe(total);
    }
  });
  it('新疆理工学院第2页第8和9行文理分列，不复用山东人数或投档合数',()=>{
    const rows=source('table997-28073f').filter(r=>r.majorName==='国际经济与贸易');
    expect(rows).toHaveLength(4);
    for(const province of ['浙江','山东']){
      const selected=rows.filter(r=>r.province===province);
      expect(selected.map(r=>r.planCount)).toEqual(province==='浙江'?[2,1]:[2,2]);
      expect(selected[0]?.text).toContain('文');
      expect(selected[1]?.text).toContain('理');
      expect(selected.some(publishedQuota)).toBe(false);
    }
  });
});
