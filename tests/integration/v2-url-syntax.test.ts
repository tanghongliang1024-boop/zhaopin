import {beforeAll,afterAll,test,expect} from 'vitest';
// @ts-expect-error Test-only actual PostgreSQL helper.
import {startDatabase} from '../../scripts/test/local-db.mjs';
import {validateEvidenceV2} from '../../src/modules/learning/domain/engine-v2';
import {GROWTH_CATALOG_V2} from '../../src/modules/careers/domain/catalog-v2';
let db:Awaited<ReturnType<typeof startDatabase>>;
beforeAll(async()=>{db=await startDatabase(55459);await db.migrate();});
afterAll(async()=>{if(db)await db.stop();});
const valid=[
  '', 'https://example.test', 'https://example.test:/', 'https://example.test:00000080/',
  'https://[2001:db8::1]/', 'https://[::ffff:192.0.2.1]:443/',
  'http://127.1/', 'http://0x7f000001/', 'http://2130706433/', 'http://0177.0.0.1/',
  'http://%65xample.test/?q=a@b', 'https://例子.测试/作品', 'https://xn--fsqu00a.xn--0zwm56d/',
];
const invalid=[
  'http://example.test:port/', 'http://example.test:999999999999999999/', 'http://example.test:-1/',
  'http://user:secret@example.test/', 'http://[127.0.0.1]/', 'http://[::1]extra/', 'http://::1/',
  'http://[2001:db8:::1]/', 'http://[fe80::1%25eth0]/', 'http://999.0.0.1/', 'http://4294967296/',
  'http://example.123/', 'http://09.0.0.1/', 'http://%zz/', 'http://exa%2fmple.test/', 'http://%00/',
  'http://example.test\\path', 'http://example.test/\uFEFFx', 'http://example.test/\u00a0x',
  'http://exa<mple.test/', 'http://exa|mple.test/',
];
test.each([...valid.map(url=>({url,valid:true})),...invalid.map(url=>({url,valid:false}))])('HTTP authority syntax $url permits=$valid in TS and real SQL',async({url,valid})=>{
  const input={kind:'project',title:'合成成果',description:'说明',contribution:'个人部分',verification:'验证方法',url,occurredOn:'',links:[{careerId:'software-development',requirementId:'dev-code'}]};
  if(valid)expect(validateEvidenceV2(input,GROWTH_CATALOG_V2,'2026-12-02').url).toBe(url);
  else expect(()=>validateEvidenceV2(input,GROWTH_CATALOG_V2,'2026-12-02')).toThrow();
  expect((await db.client.query('select growth_private.v2_http_url($1) as valid',[url])).rows[0].valid).toBe(valid);
});
test('private URL helper is immutable and denied to anonymous/public callers',async()=>{
  const row=(await db.client.query("select provolatile, has_function_privilege('anon',oid,'EXECUTE') as anon, has_function_privilege('authenticated',oid,'EXECUTE') as owner from pg_proc where oid='growth_private.v2_http_url(text)'::regprocedure")).rows[0];
  expect(row).toEqual({provolatile:'i',anon:false,owner:true});
});
