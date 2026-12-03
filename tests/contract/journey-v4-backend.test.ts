import {afterAll,beforeAll,expect,it} from 'vitest';
// @ts-expect-error Existing real isolated API fixture is JavaScript.
import {startApi,tokenFor} from '../../scripts/test/api-server.mjs';

let api: Awaited<ReturnType<typeof startApi>>;
beforeAll(async()=>{api=await startApi({pgPort:55861,apiPort:55862});});
afterAll(async()=>{if(api)await api.stop();});

it('refuses direct authenticated access to the journey gateway, including a claimed owner', async()=>{
  const result=await fetch(api.url+'/rpc/journey_workspace_v4',{method:'POST',headers:{Authorization:'Bearer '+tokenFor(),'Content-Type':'application/json'},body:JSON.stringify({p_body:'{"subject":"forged"}',p_mac:'invalid'})});
  expect(result.status,await result.text()).toBe(403);
});
