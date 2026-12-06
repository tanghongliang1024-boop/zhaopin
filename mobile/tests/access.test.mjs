import assert from 'node:assert/strict';
import test from 'node:test';
import { registeredAccount, latestVerification } from '../src/access.ts';

const now = 1_800_000_000_000;
const issuer = 'https://auth.example.test/auth/v1';
const session = {id:'fixture',email:'registered@example.test',confirmedAt:'2026-01-01T00:00:00Z',anonymous:false};
const claims = {iss:issuer,sub:session.id,email:session.email,is_anonymous:false,exp:now/1000+60,
  role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},amr:[{method:'password'}]};

test('registration requires a matching verified email/password credential for this issuer', () => {
  assert.equal(registeredAccount(session,claims,issuer,now),session.id);
  for (const invalid of [null, {}, {...claims,iss:'other'}, {...claims,sub:'other'}, {...claims,email:'other'},
    {...claims,role:'anon'}, {...claims,aud:'guest'}, {...claims,is_anonymous:true}, {...claims,exp:now/1000},
    {...claims,exp:NaN}, {...claims,app_metadata:{}}, {...claims,amr:[{method:'anonymous'}]}]) {
    assert.equal(registeredAccount(session,invalid,issuer,now),null);
  }
  for (const invalid of [null, {}, {...session,anonymous:true}, {...session,confirmedAt:''}]) {
    assert.equal(registeredAccount(invalid,claims,issuer,now),null);
  }
});

test('a superseded verification cannot unlock the previous account after logout or account switch', async () => {
  const check = latestVerification();
  const stale = Promise.withResolvers();
  const first = check.run(() => stale.promise);
  check.cancel();
  assert.equal(await check.run(async () => 'second'), 'second');
  stale.resolve('first');
  assert.equal(await first, undefined);
});
