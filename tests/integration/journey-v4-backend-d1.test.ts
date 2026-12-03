import {expect,it} from 'vitest';
import {admissionRecords,stageAdmission,purgeAdmissions,discardOld} from '../../src/modules/journey-store-v4/admissions';
// @ts-expect-error The fixture uses the real SQLite engine.
import {openJourneyD1} from '../../scripts/test/journey-v4-backend-sqlite.mjs';

it('stores large historical choices across bounded SQLite bindings, preserving Unicode, independently of other owners and generations',async()=>{
  const db=openJourneyD1(':memory:',{maxBindingBytes:96*1024});
  try{
    const p={generation:0,revision:0,head:null};
    const record={legacy:[1,2,3].map(n=>({id:String(n),version:7,data:{value:'高职🌱'.repeat(72000)+n}}))};
    await stageAdmission(db,'aa',p,'one','equal',record);
    const saved={generation:0,revision:1,head:'one'};
    expect(await admissionRecords(db,'aa',saved)).toEqual(record);
    expect(await admissionRecords(db,'bb',p)).toEqual({});
    await stageAdmission(db,'bb',p,'other','other-fp',record);
    await stageAdmission(db,'aa',saved,'two','next',{});
    await discardOld(db,'aa',{generation:0,revision:2,head:'two'});
    await purgeAdmissions(db,'aa',1);
    expect(db.sql.prepare("select count(*) n from admission_blocks where owner_key='aa'").get().n).toBe(0);
    expect(db.sql.prepare("select count(*) n from admission_blocks where owner_key='bb'").get().n).toBeGreaterThan(3);
    await expect(stageAdmission(db,'aa',p,'stale','late',record)).rejects.toThrow();
  }finally{db.close();}
});
it('cannot promote a staged command from an obsolete parent revision after a competing commit',async()=>{
  const db=openJourneyD1();
  try{
    const parent={generation:0,revision:0,head:null},winner={generation:0,revision:1,head:'a'};
    const a={decision:[{id:'a',version:1,data:{title:'winner'}}]},b={id:'b',version:1,data:{title:'loser'}};
    await stageAdmission(db,'o',parent,'a','fpA',a);await discardOld(db,'o',winner);
    await stageAdmission(db,'o',parent,'b','fpB',{decision:[b]});
    await expect(stageAdmission(db,'o',winner,'b','fpB',{decision:[b,...a.decision]})).rejects.toMatchObject({status:409});
    await expect(admissionRecords(db,'o',{generation:0,revision:2,head:'b'})).rejects.toThrow();
    expect(await admissionRecords(db,'o',winner)).toEqual(a);
  }finally{db.close();}
});

