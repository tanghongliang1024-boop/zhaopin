import {describe,expect,it} from 'vitest';
import {atlasJobs} from '../../src/modules/career-atlas-v4/jobs';
import {queryAtlasJobs} from '../../src/modules/career-atlas-v4/geography';
import {careerIdsForPosition,verifiedBoardJobs} from '../../src/modules/career-atlas-v4/board-mapping';
import {openingStatus} from '../../src/modules/graduation/domain/openings';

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
   expect(job).toMatchObject({education:'大专',cohorts:[2027]});
   expect(openingStatus(job!,Date.parse('2026-12-08T00:00:00+08:00'))).toBe('closed');
   expect(queryAtlasJobs({...q,cohort:2026}).items.some(r=>r.job.id===job!.id)).toBe(false);
 });
});

