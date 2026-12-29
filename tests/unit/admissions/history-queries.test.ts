import {describe,expect,it} from 'vitest';
import {historyQueries} from '../../../src/modules/admissions/web/history-queries.ts';

function fixture(){
  const controller=new AbortController();
  const requests:{year:number;send:(n:number)=>void;fail:()=>void;completed:Promise<unknown>}[]=[];
  const queries=historyQueries<number>(year=>{
    let send!:(value:number)=>void,fail!:()=>void;
    const packet=new Promise<number>((ok,no)=>{send=ok;fail=()=>no(Error('offline'))});
    requests.push({year,send,fail,completed:packet.catch(()=>undefined)});
    return packet;
  },controller.signal);
  function view(year=2025){
    const node={isConnected:true},log:(string|number)[]=[];
    queries.watch(year,node,{
      loading(){log.push('pending')},error(){log.push('error')},success(n){log.push(n)}
    });
    return {node,log};
  }
  return {controller,requests,queries,view};
}
describe('同一份推荐资料中的历史记录请求',()=>{
  it('按年度合并读取，失败的年份只在主动重试时重发，新卡片不能自动重发',async()=>{
    const {requests,queries,view}=fixture();
    const a=view(),b=view(),prior=view(2024);
    expect(requests.map(r=>r.year)).toEqual([2025,2024]);
    requests[0]!.fail();await requests[0]!.completed;
    const c=view();await requests[0]!.completed;
    expect(c.log.at(-1)).toBe('error');
    expect(requests).toHaveLength(2);
    queries.retry(2024);queries.retry(2025);queries.retry(2025);
    expect(requests.map(r=>r.year)).toEqual([2025,2024,2025]);
    requests[2]!.send(20982);await requests[2]!.completed;
    const d=view();await requests[2]!.completed;
    expect(d.log.at(-1)).toBe(20982);
    expect(a.log).toEqual(['pending','error','pending',20982]);
    expect(b.log).toEqual(a.log);expect(c.log.slice(-2)).toEqual(['pending',20982]);
    expect(prior.log).toEqual(['pending']);
    requests[1]!.send(16589);await requests[1]!.completed;
    expect(prior.log).toEqual(['pending',16589]);
    queries.retry(2025);expect(requests).toHaveLength(3);
  });
  it('连续失败只更新仍在场的行，关闭的控件不再接收重试或迟到结果',async()=>{
    const {requests,queries,view}=fixture();
    const closed=view(),detached=view(),live=view();
    requests[0]!.fail();await requests[0]!.completed;
    closed.node.isConnected=false;
    queries.retry(2025);detached.node.isConnected=false;
    requests[1]!.fail();await requests[1]!.completed;
    queries.retry(2025);
    requests[2]!.send(20982);await requests[2]!.completed;
    expect(closed.log).toEqual(['pending','error']);
    expect(detached.log).toEqual(['pending','error','pending']);
    expect(live.log).toEqual(['pending','error','pending','error','pending',20982]);
  });
  it('省份、考生或版本变更后使用独立实例，已卸载视图不接受旧版读数',async()=>{
    const a=fixture(),b=fixture();
    const old=a.view(),active=b.view();
    a.controller.abort();
    a.requests[0]!.send(600);b.requests[0]!.send(615);
    await Promise.all([a.requests[0]!.completed,b.requests[0]!.completed]);
    a.queries.retry(2025);a.view();
    expect(old.log).toEqual(['pending']);
    expect(active.log).toEqual(['pending',615]);
    expect(a.requests).toHaveLength(1);
  });
  it('没有活跃页面时不重发失败的请求',async()=>{
    const {requests,queries,controller,view}=fixture();
    const left=view(2024),current=view(2025);
    requests[0]!.fail();requests[1]!.fail();
    await Promise.all(requests.map(r=>r.completed));
    left.node.isConnected=false;queries.retry(2024);controller.abort();queries.retry(2025);
    expect(requests).toHaveLength(2);expect(current.log).toEqual(['pending','error']);
  });
});
