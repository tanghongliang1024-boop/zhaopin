import {performance} from 'node:perf_hooks';
import type {Client} from 'pg';
import {expect} from 'vitest';

/** A write may wait on the first writer's account advisory lock instead of the fixture row. */
async function waitingWriters(observer:Client, gate:number):Promise<number[]> {
  const {rows}=await observer.query<{pid:number; blockers:number[]}>(
    'select distinct pid, pg_blocking_pids(pid) as blockers from pg_locks where not granted and pid is not null'
  );
  const direct=new Set(rows.filter(row=>row.blockers.includes(gate)).map(row=>row.pid));
  return rows.filter(row=>direct.has(row.pid)||row.blockers.some(pid=>direct.has(pid))).map(row=>row.pid);
}

export async function overlappingWrites<T>(
  observer:Client, user:string, target:'growth'|'first-application',
  writes:readonly [()=>Promise<T>,()=>Promise<T>]
) {
  await observer.query('begin');
  let results:Promise<PromiseSettledResult<T>[]>|undefined;
  let waiting:number[]=[];
  try {
    // A temporary, uncommitted owner blocks both initial inserts. Rollback restores the empty account.
    const {rows}=await observer.query<{pid:number}>(target==='growth'
      ? 'select pg_backend_pid() as pid from growth_private.profiles where user_id=$1 for update'
      : 'insert into job_private.owners(user_id) values ($1) returning pg_backend_pid() as pid',[user]);
    expect(rows).toHaveLength(1);
    let finished=false;
    results=Promise.allSettled(writes.map(async write=>write())).finally(()=>{finished=true;});
    const timeout=performance.now()+5000;
    do {
      waiting=await waitingWriters(observer,rows[0]!.pid);
    } while (waiting.length<2 && !finished && performance.now()<timeout);
  } finally {
    await observer.query('rollback');
    await results;
  }
  expect(new Set(waiting).size,target+' blocked database writers').toBe(2);
  return results;
}
