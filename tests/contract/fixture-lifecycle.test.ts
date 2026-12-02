import {beforeEach,expect,test,vi} from 'vitest';
import {EventEmitter} from 'node:events';
const fixture=vi.hoisted(()=>({migrate:vi.fn(),stop:vi.fn(),client:{end:vi.fn()},database:{stop:vi.fn()}}));
vi.mock('../../scripts/test/local-db.mjs',()=>({startDatabase:async()=>fixture}));
// @ts-expect-error Node-only real fixture entry point.
import {startApi} from '../../scripts/test/api-server.mjs';
// @ts-expect-error Node-only resource lifecycle helpers.
import {onceCleanup,rethrowAfterCleanup,stopOwnedChild} from '../../scripts/test/fixture-resources.mjs';
beforeEach(()=>vi.resetAllMocks());

test('a failed API migration releases its already-started database and preserves the startup error',async()=>{
  const failure=new Error('synthetic migration failure');fixture.migrate.mockRejectedValue(failure);
  await expect(startApi()).rejects.toBe(failure);
  expect(fixture.database.stop).toHaveBeenCalledOnce();
});

test('cleanup attempts every owned resource once and reports every failure',async()=>{
  const first=new Error('synthetic child failure'),last=new Error('synthetic database failure');
  const a=vi.fn(async()=>{throw first;}),b=vi.fn(async()=>{}),c=vi.fn(async()=>{throw last;});
  const stop=onceCleanup([a,b,c]),one=stop(),two=stop();expect(one).toBe(two);
  await expect(one).rejects.toMatchObject({errors:[first,last]});
  expect(a).toHaveBeenCalledOnce();expect(b).toHaveBeenCalledOnce();expect(c).toHaveBeenCalledOnce();
});

test('an API client close failure cannot skip its database shutdown or replace the startup cause',async()=>{
  const startup=new Error('synthetic migration failure'),cleanup=new Error('synthetic connection close failure');
  fixture.migrate.mockRejectedValue(startup);fixture.client.end.mockRejectedValue(cleanup);
  await expect(startApi()).rejects.toMatchObject({cause:startup,errors:[startup,{errors:[cleanup]}]});
  expect(fixture.database.stop).toHaveBeenCalledOnce();
});

test('cleanup failure preserves both the triggering error and shutdown error',async()=>{
  const startup=new Error('synthetic bind failure'),cleanup=new Error('synthetic stop failure');
  await expect(rethrowAfterCleanup(startup,async()=>{throw cleanup;})).rejects.toMatchObject({errors:[startup,cleanup],cause:startup});
});

test('a child termination exception removes its own deadline and listeners',async()=>{
  vi.useFakeTimers();
  try{
    const failure=new Error('synthetic terminate failure'),child=Object.assign(new EventEmitter(),{pid:123,exitCode:null,signalCode:null,kill(){throw failure;}});
    await expect(stopOwnedChild(child)).rejects.toBe(failure);
    expect(child.listenerCount('exit')).toBe(0);expect(child.listenerCount('error')).toBe(0);expect(vi.getTimerCount()).toBe(0);
  }finally{vi.useRealTimers();}
});
