import { beforeAll,beforeEach,afterAll,expect,test } from 'vitest';
import { randomUUID } from 'node:crypto';
// @ts-expect-error Actual local PostgREST and PostgreSQL infrastructure.
import { startApi,tokenFor } from '../../scripts/test/api-server.mjs';
import { GROWTH_CATALOG_V2 } from '../../src/modules/careers/domain/catalog-v2';
import { a,b,profile,plan } from '../integration/v2-fixtures';
import type { GrowthCommandV2,GrowthMutationResultV2 } from '../../src/contracts/growth-v2';
let api:Awaited<ReturnType<typeof startApi>>;
const rpc=(name:string,body:Record<string,unknown>={},token=tokenFor(a))=>fetch(api.url+'/rpc/'+name,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
const write=(command:GrowthCommandV2,revision=0,id=randomUUID(),consent=true,token=tokenFor(a))=>rpc('mutate_growth_v2',{p_command:command,p_expected_revision:revision,p_command_id:id,p_privacy_consent:consent},token);
const upgrade=()=>write({type:'upgrade',profile:profile(),catalogVersion:GROWTH_CATALOG_V2.version});
beforeAll(async()=>{api=await startApi({pgPort:55452,apiPort:55453});});
beforeEach(async()=>{await api.db.client.query('truncate growth_private.profiles cascade');});
afterAll(async()=>{if(api)await api.stop();});
test('real HTTP read is non-mutating and writes require consent plus explicit upgrade',async()=>{
  const first=await rpc('read_growth_v2');expect(first.status).toBe(200);expect((await first.json()).needsUpgrade).toBe(true);
  const noConsent=await write({type:'upgrade',profile:profile(),catalogVersion:GROWTH_CATALOG_V2.version},0,randomUUID(),false);expect(noConsent.status).toBe(400);expect((await noConsent.json()).hint).toBe('consent');
  const premature=await write({type:'profile.save',profile:profile()});expect((await premature.json()).hint).toBe('upgrade_required');
  const r=await upgrade();expect(r.status).toBe(200);const saved=await r.json();expect(saved.workspace.schemaVersion).toBe(2);expect(saved.workspace.tasks).toEqual([]);
  expect((await(await rpc('read_growth_v2')).json()).revision).toBe(saved.appliedRevision);
});
test('real JWT rejection, RLS owner isolation and private API visibility hold for V2',async()=>{
  for(const token of ['',tokenFor(a,{exp:1}),tokenFor(a).slice(0,-5)+'wrong',tokenFor(a,{is_anonymous:true})])expect([401,403]).toContain((await rpc('read_growth_v2',{},token)).status);
  await upgrade();const other=await(await rpc('read_growth_v2',{},tokenFor(b))).json();expect(other.profile).toBeNull();expect(other.evidence).toEqual([]);
  expect((await rpc('read_growth_v2',{user_id:a},tokenFor(b))).status).toBe(404);
  for(const name of ['semester_plans','plan_tasks','evidence_items','evidence_links','feedback_reports','mutation_receipts'])expect((await fetch(api.url+'/'+name,{headers:{Authorization:'Bearer '+tokenFor(a)}})).status).toBe(404);
  expect((await fetch(api.url+'/semester_plans',{headers:{Authorization:'Bearer '+tokenFor(a),'Accept-Profile':'growth_private'}})).status).toBe(406);
});
test('real command retry and stale revision return distinct outcomes',async()=>{
  const first:GrowthMutationResultV2=await(await upgrade()).json();const id=randomUUID();
  const saved=await write(plan(),first.appliedRevision,id);expect(saved.status).toBe(200);const body=await saved.json();
  const retry=await write(plan(),first.appliedRevision,id);expect((await retry.json()).replayed).toBe(true);
  const reused=await write({...plan(),title:'different'},body.appliedRevision,id);expect((await reused.json()).hint).toBe('conflict');
  const stale=await write(plan('stale'),first.appliedRevision);expect(stale.status).not.toBe(200);expect((await stale.json()).code).toBe('40001');
});
test('real pagination returns summaries and detail enforces owner identity',async()=>{
  expect((await(await rpc('list_growth_history_v2')).json()).items).toEqual([]);
  let r:GrowthMutationResultV2=await(await upgrade()).json();r=await(await write(plan(),r.appliedRevision)).json();
  const response=await rpc('list_growth_history_v2',{p_anchor_revision:null,p_before_revision:null,p_limit:1});expect(response.status).toBe(200);const page=await response.json();
  expect(page.anchorRevision).toBe(r.appliedRevision);expect(page.items).toHaveLength(1);expect(page.items[0].snapshot).toBeUndefined();
  const detail=await rpc('get_growth_snapshot_v2',{p_revision:page.items[0].revision});expect(detail.status).toBe(200);expect((await detail.json()).snapshot.workspace.profile).toEqual(profile());
  const denied=await rpc('get_growth_snapshot_v2',{p_revision:page.items[0].revision},tokenFor(b));expect(denied.status).toBe(400);expect((await denied.json()).hint).toBe('not_found');
  const maximum=await rpc('list_growth_history_v2',{p_limit:50});expect(maximum.status).toBe(200);expect((await maximum.json()).items).toHaveLength(2);
  expect((await rpc('list_growth_history_v2',{p_limit:0})).status).toBe(400);
  expect((await rpc('list_growth_history_v2',{p_anchor_revision:-1})).status).toBe(400);
  expect((await rpc('list_growth_history_v2',{p_before_revision:0})).status).toBe(400);
  expect((await rpc('list_growth_history_v2',{p_anchor_revision:null,p_before_revision:null,p_limit:51})).status).toBe(400);
});
test('legacy write endpoint cannot overwrite V2 and legacy delete clears new children',async()=>{
  let r:GrowthMutationResultV2=await(await upgrade()).json();r=await(await write(plan(),r.appliedRevision)).json();
  const legacy=await rpc('save_growth_profile',{p_profile:{},p_expected_revision:r.appliedRevision,p_privacy_consent:true});expect((await legacy.json()).hint).toBe('upgrade_required');
  const deleted=await rpc('delete_growth_profile',{p_expected_revision:r.appliedRevision});expect(deleted.status).toBe(200);const tombstone=await deleted.json();expect(tombstone.deleted).toBe(true);
  const next=await(await rpc('read_growth_v2')).json();expect(next.plans).toEqual([]);expect(next.deleted).toBe(true);expect(next.schemaVersion).toBe(2);
  const late=await write({type:'profile.save',profile:profile()},r.appliedRevision);expect((await late.json()).code).toBe('40001');
});
