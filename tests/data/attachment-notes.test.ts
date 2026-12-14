import {readFileSync,readdirSync} from 'node:fs';
import {expect,it} from 'vitest';

const root='dist/admissions-db/';
type Row={province:string;schoolName:string;year:number;majorName:string;level:string;type:string;planCount:number;
  sourceLocator:string;category:string;sourceId:string;duration?:string;educationLevel?:string;text?:string;universityPrintedCode?:string};
const plans:Row[]=readdirSync(root).filter(n=>/^province-(33-plan-202[56]|37-plan-2025)-/.test(n))
  .flatMap(f=>(JSON.parse(readFileSync(root+f,'utf8')) as {records:Row[]}).records);
it('广州大学浙江地理信息科学专业的条件须保留原图4.8和800度',()=>{
  const rows=plans.filter(x=>x.schoolName==='广州大学'&&x.year===2026&&x.majorName==='地理信息科学');
  expect(rows).toHaveLength(1);
  expect(rows[0]?.text).toContain('不招色盲，任何一眼矫正到4.8镜片度数大于800度的不宜就读');
});
it.each([[2025,18,'生态环境工程技术','220801'],[2026,32,'人工智能工程技术','310209']] as const)(
  '景德镇艺术职业大学 %i 浙江本科表按科类区分，不能把合计57人拆给普通类',(year,n,name,code)=>{
    const rows=plans.filter(x=>x.schoolName==='景德镇艺术职业大学'&&x.year===year&&x.educationLevel==='本科');
    expect(rows).toHaveLength(9);
    expect(rows.reduce((a,r)=>a+r.planCount,0)).toBe(n);
    for(const row of rows)expect(row.category).toBe('综合改革');
    expect(rows.filter(x=>x.majorName===name)).toMatchObject([{universityPrintedCode:code,planCount:2}]);
  });
it('图片科类逐行对应且不能将同表所有专业的科类作为某个专业的值',()=>{
  const cells=plans.filter(r=>r.schoolName==='宜春职业技术学院'&&r.sourceId.startsWith('followc-'));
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
