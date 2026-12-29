import {describe,expect,it} from 'vitest';
import {scoreRank} from '../../../src/modules/admissions/application/score-rank.ts';
import {recommend,type Fact} from '../../../src/modules/admissions/domain/simulation.ts';

const now=Date.parse('2026-12-29T09:00:00+08:00');
const profile={year:'2027',scoreMode:'estimate',examType:'普通类',province:'湖南',track:'新高考选科',subjects:['物理','化学','生物'],score:'600'};
// HNEEB 4687, 4686. The rollover-only 2027+ samples are synthetic.
const row:Fact={type:'rank',year:2026,category:'物理类',province:'湖南',batch:'普通高考',score:600,count:493,cumulative:18876};
const history={...row,category:'历史类',count:75,cumulative:2139};
const table=(year:number)=>({type:'rank',year,records:1});
const files=[table(2025),{type:'plan',year:2028,records:1000},table(2026),table(2024)];
function source(records:Fact[]=[row,history],parts=files){
  const calls:unknown[]=[];
  return {calls,rankFiles:async(province:string)=>{calls.push(province);return parts},
    recommendationData:async(province:string,year:string,types:string[])=>{
      calls.push([province,year,types]);return {records};
    }};
}

describe('对应位次按已发布的一分一段，不依赖估分所属年级',()=>{
  it.each(['2026','2027','2028','2029'])('同一估分 %s 届均使用最近已公布的 2026 表',async year=>{
    const data=source();
    const result=await scoreRank({...profile,year},data,now);
    expect(result).toMatchObject({year:'2026',category:'物理类',range:[18384,18876],reference:year!=='2026'});
    expect(data.calls).toEqual(['湖南',['湖南','2026',['rank']]]);
  });
  it('元旦、换届及空文件不代表已经出分，清单真正更新后才切换，往届也跟随',async()=>{
    const january=Date.parse('2027-01-01T09:00:00+08:00');
    const next=Date.parse('2027-09-01T09:00:00+08:00');
    const all=[{...row,year:2027,cumulative:17200},row];
    const announced=source(all,[table(2027),...files,table(2030)]);
    const pending=source(all,[...files,{...table(2027),records:0}]);
    expect((await scoreRank(profile,announced,now))?.year).toBe('2026');
    expect((await scoreRank(profile,pending,january))?.year).toBe('2026');
    expect(await scoreRank({...profile,year:'2026'},announced,next)).toMatchObject({year:'2027',range:[16708,17200],reference:true});
    expect(await scoreRank({...profile,year:'2027'},announced,next)).toMatchObject({year:'2027',reference:false});
  });
  it('仅首选科目决定一分一段，不放宽填报需三门的条件',async()=>{
    expect(await scoreRank({...profile,subjects:['历史']},source(),now)).toMatchObject({category:'历史类',range:[2065,2139]});
    expect(recommend({...profile,subjects:['历史'],year:'2026'},[history]).range).toBeNull();
    expect(recommend(profile,[row]).range).toBeNull();
  });
  it('正式成绩严格按所选高考年，不使用预估位次替代',async()=>{
    const data=source();
    const official={...profile,scoreMode:'official'};
    expect((await scoreRank(official,data,now))?.range).toBeNull();
    expect(data.calls).toEqual([['湖南','2027',['rank']]]);
    expect(await scoreRank({...official,year:'2026'},data,now)).toMatchObject({year:'2026',range:[18384,18876],reference:false});
  });
  it('未收录最新表、下载失败或表内没有精确值均不得借用其他年份',async()=>{
    const missing=source([row],[]);
    expect(await scoreRank(profile,missing,now)).toBeNull();
    expect(missing.calls).toEqual(['湖南']);
    const failing={...source(),recommendationData:async()=>{throw new Error('unavailable')}};
    await expect(scoreRank(profile,failing,now)).rejects.toThrow('unavailable');
    for(const rows of [[{...row,year:2025}],[{...row,province:'江西'}],[history],[row,row],
      [{...row,batch:'艺术类'}],[{...row,type:'admission'}],[{...row,score:599}],
      [{...row,isRange:true}],[{...row,scoreLabel:'600及以上'}],[{...row,count:0}],
      [{...row,cumulative:492}],[{...row,count:0.2}],[{...row,cumulative:1e18}]]){
      const data=source(rows);
      expect((await scoreRank(profile,data,now))?.range,JSON.stringify(rows)).toBeNull();
      expect(data.calls).toEqual(['湖南',['湖南','2026',['rank']]]);
    }
  });
  it('缺科类、艺术、未选省份、越界及小数不发请求，不臆测位次',async()=>{
    const data=source();
    for(const patch of [{subjects:[]},{subjects:['化学','生物']},{subjects:['物理','历史']},
        {province:''},{track:'尚未确定'},{examType:'艺术类'},{score:''},{score:' '},{score:'750.1'},
        {score:'600.5'},{score:'-1'},{score:'751'},{score:'NaN'}]){
      expect(await scoreRank({...profile,...patch},data,now),JSON.stringify(patch)).toBeNull();
    }
    expect(data.calls).toEqual([]);
  });
});
