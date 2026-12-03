import {randomBytes} from 'node:crypto';
import worker from '../../hosting/journey-api/dist/server/index.js';
import {openJourneyD1} from './journey-v4-backend-sqlite.mjs';

export async function startJourneyFixture(client,origin){
  const key=randomBytes(32).toString('hex');
  await client.query('INSERT INTO journey_private_v4.bridge_secret(singleton,secret_hex) VALUES(true,$1) ON CONFLICT (singleton) DO UPDATE SET secret_hex=EXCLUDED.secret_hex',[key]);
  const db=openJourneyD1();
  const env={DB:db,SUPABASE_URL:origin,SUPABASE_PUBLISHABLE_KEY:'isolated-local-public-key',JOURNEY_BRIDGE_KEY:key};
  return {
    close:()=>db.close(),
    async serve(req,res,url){
      const chunks=[];
      for await(const chunk of req)chunks.push(chunk);
      const init={method:req.method,headers:req.headers};
      if(!['GET','HEAD'].includes(req.method))init.body=Buffer.concat(chunks);
      const response=await worker.fetch(new Request(url,init),env);
      res.writeHead(response.status,Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    }
  };
}
