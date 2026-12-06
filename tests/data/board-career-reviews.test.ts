import {describe,expect,it} from 'vitest';
import {atlasJobs} from '../../src/modules/career-atlas-v4/jobs';
import {queryAtlasJobs} from '../../src/modules/career-atlas-v4/geography';
import {careerIdsForPosition,verifiedBoardJobs} from '../../src/modules/career-atlas-v4/board-mapping';
import {openingStatus} from '../../src/modules/graduation/domain/openings';

import {boardClassification} from '../../src/modules/career-atlas-v4/board-index';
const at='2026-12-06T23:00:00+08:00';
const software={company:'内蒙古航天红峡化工有限公司',unit:'内蒙古航天红峡化工有限公司',title:'软件开发',batch:'国聘 · 校园招聘',code:'215714948901240941',source:'https://www.iguopin.com/job/detail?id=215714948901240941'};
describe('从主库岗位原文核实职业和选岗状态',()=>{
 it('准确识别经核实的具体岗位，其他单位或同名记录不能继承职业',()=>{
   expect(careerIdsForPosition(software)).toEqual(['software-development']);
   for(const changed of [{source:''},{company:'其他单位'},{title:'软件销售代表'},{batch:'其他批次'},{code:'215714948901240942'}]){
     expect(careerIdsForPosition({...software,...changed})).toEqual([]);
   }
 });
 it('按实际工作核对数据中心、储能和变电运维，区分销售岗',()=>{
   const job=(id:string)=>verifiedBoardJobs.find(j=>j.id==='gp-'+id);
   expect(job('215279473778492954')?.careerIds).toContain('datacenter-operations');
   expect(job('218613458583683283')?.careerIds).toContain('storage-station');
   expect(job('219653644818055911')?.careerIds).toContain('power-system-operations');
   expect(job('191358440117898098')?.careerIds??[]).not.toContain('storage-station');
 });
 it('保留可追溯版本，按单位职位去重，软开职位仅写应届时不计入当届开放',()=>{
   const result=queryAtlasJobs({careerId:'software-development',cohort:2027,at});
   const hits=result.items.filter(({job})=>job.id==='gp-215714948901240941');
   expect(hits).toHaveLength(1);
   expect(hits[0]).toMatchObject({job:{version:'board-20261206',cohorts:[],regionCodes:['150100']},eligible:false});
   expect(atlasJobs.some(j=>j.id==='gp-215714948901240941'&&j.version==='legacy-49932b9')).toBe(true);
 });
 it('同时核实大专焊工的届别、原文报名期和城市，截止后计为历史岗位',()=>{
   const q={careerId:'welder',regionCode:'510600',cohort:2027,at,openOnly:true};
   const rows=queryAtlasJobs(q).items;
   const job=rows.find(r=>r.job.id==='gp-217493866691953940')?.job;
   expect(job).toMatchObject({education:'大专及以上',cohorts:[2027]});
   expect(openingStatus(job!,Date.parse('2026-12-08T00:00:00+08:00'))).toBe('closed');
   expect(queryAtlasJobs({...q,cohort:2026}).items.some(r=>r.job.id===job!.id)).toBe(false);
 });
});


it('保留现场岗位的班次、证书与学历核验口径',()=>{
  const byId=(code:string)=>verifiedBoardJobs.find(j=>j.id==='gp-'+code)!;
  expect(byId('219653644818055911').shift).toContain('倒班');
  expect(byId('225712348587885944').certificate).toContain('焊接与热切割作业');
  const welder=byId('217493866691953940');
  expect(welder.requirements.find(x=>x.id==='minimum-education')?.conditions)
    .toEqual([{key:'education',operator:'atLeast',value:'college'}]);
});

it('相同公告与原始岗位身份才能沿用历史归类，当前否决有优先权',()=>{
  const previous={company:'国家数据集团有限公司',unit:'国家数据集团有限公司',title:'后端开发工程师',batch:'2027届秋季校园招聘',location:'河北雄安新区',major:'计算机、软件工程、数据科学等',kind:'校园招聘',source:'https://www.iguopin.com/job/detail?id=225031724650725987'};
  expect(boardClassification(previous)).toEqual({basis:'historical',careerIds:['software-development']});
  expect(careerIdsForPosition({...previous,title:'销售'})).toEqual([]);
  expect(careerIdsForPosition({...previous,location:'上海'})).toEqual([]);
  expect(careerIdsForPosition({...previous,source:'https://example.org/'})).toEqual([]);
  expect(boardClassification({company:'南方水泥有限公司',unit:'南方水泥有限公司',title:'电气自动化',batch:'国聘 · 校园招聘',code:'221723855394178549',source:'https://www.iguopin.com/job/detail?id=221723855394178549'})).toEqual({basis:'pending',careerIds:[]});
  expect(boardClassification({company:'国药集团新疆新特药业有限公司',unit:'国药集团新疆新特药业有限公司',title:'基础架构运维工程师（社招、计算机或软件开发专业）',batch:'国聘 · 社会招聘',code:'228315847871958174',source:'https://www.iguopin.com/job/detail?id=228315847871958174'})).toEqual({basis:'pending',careerIds:[]});
});

it('用人单位正文列明专业和经验时取正文，避免把平台宽泛标签当成报名资格',()=>{
  const job=(id:string)=>verifiedBoardJobs.find(j=>j.id==='gp-'+id)!;
  expect(job('223273106653842098').major).toContain('财务管理');
  expect(job('223273106653842098').experience).toContain('1年内');
  expect(job('217217539065775270').major).toContain('化工过程装备');
  expect(job('217323100939748513').major).toContain('机械工程');
  for (const id of ['223273106653842098','217217539065775270','217323100939748513']) {
    expect(job(id).major).not.toContain('专业不限');
  }
});

it('焊接技能、会计资格证及设计软件不能冒充毕业专业',()=>{
  const job=(id:string)=>verifiedBoardJobs.find(j=>j.id==='gp-'+id)!;
  expect(job('218492691921502388').major).not.toContain('知识');
  expect(job('218408141329531061').major).toContain('金融学类');
  expect(job('214935322193036632').major).toContain('机械设计制造及其自动化');
});
