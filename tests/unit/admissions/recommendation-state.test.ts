import {describe,it,expect} from 'vitest';
import {restoreFilters} from '../../../src/modules/admissions/web/voluntary.ts';

describe('#296 恢复的只允许本页已确认的搜索条件',()=>{
  it('院校和专业查询分别保留，筛选条件深拷贝',()=>{
    const source={mode:'专业',scope:'院校',schoolQuery:'4201',majorQuery:'计算机',band:'冲',limit:18,sort:'招生人数从低到高',criteria:{regions:['湖南'],maxFee:'5000',avoidCoop:true},compare:true,anchor:'plan-1'};
    const saved=restoreFilters(source);
    expect(saved).toEqual(source);source.criteria.regions[0]='湖北';
    expect(saved.criteria).toMatchObject({regions:['湖南']});
  });
  it('过滤越界分页、未知排序、错误类型和未经确认的保存反馈',()=>{
    const restored=restoreFilters({mode:'xxx',scope:'院校1',sort:'录取概率',returnTo:'1',feedback:'保存',limit:1e9,band:'null',compare:'true',criteria:{jobs:12}});
    expect(restored).toEqual({});
  });
});
