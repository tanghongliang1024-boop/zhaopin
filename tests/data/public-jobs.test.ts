import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { readPublicJobs } from '../../src/modules/careers/adapters/legacy-jobs.ts';

const raw=(changes:Record<string,unknown>={})=>({company:'公开测试单位',title:'软件开发工程师',code:'A01',source:'https://example.org/notice/1',location:'长沙',education:'本科',major:'软件工程',deadline:'2026-12-31',...changes});

describe('FR-012/014 public legacy job adapter',()=>{
  it('keeps batches distinct and refuses mismatched detail links',()=>{
    const source='https://www.iguopin.com/job/detail?id=1234567';
    const positions=['2027','2028','2027'].map(batch=>raw({source,batch}));
    const jobs=readPublicJobs({POSITIONS:positions,JobCompare:{resolve:()=>({source,batch:'2028'})}});
    expect(jobs.map(j=>[j.id,j.batch,j.legacyHref])).toEqual([
      ['gp-1234567','2027',undefined],['gp-1234567','2028','#job?id=gp-1234567']]);
    expect(readPublicJobs({POSITIONS:positions,JobCompare:{resolve:()=>({source})}}).every(j=>!j.legacyHref)).toBe(true);
  });
  it('keeps a traceable local revision independent from verification and publication dates',()=>{
    const read=(changes:Record<string,unknown>)=>readPublicJobs({POSITIONS:[raw(changes)]})[0]!;
    const initial=read({});
    expect(initial.version).toMatch(/^local-v1-[0-9a-f]{16}$/);
    expect(initial.verifiedAt).toBeUndefined();
    expect(read({unrelated:'not part of the public record'}).version).toBe(initial.version);
    for (const changes of [{requirements:'需持证'},{location:'武汉'},{deadlineAt:'2026-12-12T01:00:00Z'},{batch:'2027春'}]) {
      expect(read(changes).id).toBe(initial.id);
      expect(read(changes).version).not.toBe(initial.version);
    }
    expect(read({sourceVersion:'notice-revision-7'}).version).toBe('notice-revision-7');
    expect(read({sourceVersion:'notice-revision-7',version:'source-8'}).version).toBe('source-8');
  });
  it('recognizes clear job families and rejects vague titles or unsafe sources',()=>{
    const jobs=readPublicJobs({POSITIONS:[raw(),raw({code:'A02',title:'软件测试工程师'}),raw({code:'A03',title:'电气自动化'}),raw({code:'A04',title:'工程师'}),raw({code:'A05',title:'电气工程师'}),raw({code:'A06',title:'软件销售经理'}),raw({code:'A07',source:'javascript:alert(1)'})]});
    expect(jobs.map(j=>j.careerIds)).toEqual([['software-development'],['software-testing'],['electrical-automation']]);
  });
  it('keeps identity stable when a source-coded position changes title or location',()=>{
    const first=readPublicJobs({POSITIONS:[raw()]})[0]!;
    const revised=readPublicJobs({POSITIONS:[raw({title:'软件开发（校招）',location:'武汉',major:'计算机科学与技术'})]})[0]!;
    expect(revised.id).toBe(first.id);
    expect(readPublicJobs({POSITIONS:[raw(),raw()]})).toHaveLength(1);
    expect(readPublicJobs({POSITIONS:[raw({code:''})]})).toHaveLength(0);
  });
  it('uses verified old gp IDs and routes; it does not invent compatible legacy hashes',()=>{
    const source='https://www.iguopin.com/job/detail?id=1234567';
    const data={POSITIONS:[raw({source,code:'1234567'})],JobCompare:{resolve:(id:string)=>id==='gp-1234567'?{source}:null}};
    const job=readPublicJobs(data)[0]!;
    expect(job.id).toBe('gp-1234567');expect(job.legacyHref).toBe('#job?id=gp-1234567');
    expect(readPublicJobs({POSITIONS:[raw()]})[0]?.legacyHref).toBeUndefined();
    expect(readPublicJobs({...data,JobCompare:{resolve:()=>({source:'https://example.org/wrong'})}})[0]?.legacyHref).toBeUndefined();
  });
  it('preserves raw timing, verification and public source fields without reading private stores',()=>{
    const jobs=readPublicJobs({POSITIONS:[raw({opens:'2026-12-03',deadlineAt:'2026-12-31 24:00',sourceStatus:'pending',verifiedAt:'2026-12-01',published:'2026-11-01'})],localStorage:{getItem:()=>{throw new Error('private access');}}});
    expect(jobs[0]?.timing).toMatchObject({opens:'2026-12-03',deadlineAt:'2026-12-31 24:00',sourceStatus:'pending'});
    expect(jobs[0]?.verifiedAt).toBe('2026-12-01');expect(jobs[0]?.publishedAt).toBe('2026-11-01');
    expect(readPublicJobs({ENTRIES:[raw({isPosition:false})]})).toEqual([]);
  });
  it('finds real public examples for all three careers in the shipped dataset',()=>{
    const sandbox={window:{} as Record<string,unknown>};
    const context=vm.createContext(sandbox);
    for(const name of ['jobs.js','positions.js','workbook.js'])vm.runInContext(readFileSync(new URL(`../../dist/${name}`,import.meta.url),'utf8'),context,{filename:name});
    const jobs=readPublicJobs(sandbox.window);
    expect(jobs.length).toBeGreaterThan(0);
    for(const id of ['software-development','software-testing','electrical-automation']) {
      const sample=jobs.find(job=>job.careerIds.includes(id as never));
      expect(sample,`missing real public example for ${id}`).toBeDefined();
      expect(sample!.sourceUrl).toMatch(/^https?:\/\//);
      expect(sample!.id).toMatch(/^(gp-|src-)/);
    }
    expect(new Set(jobs.map(j=>JSON.stringify([j.id,j.batch]))).size).toBe(jobs.length);
    expect(jobs.filter(j=>!j.version).map(j=>j.id)).toEqual([]);
  });
});
