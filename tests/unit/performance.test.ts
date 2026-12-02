import { mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { performance } from 'node:perf_hooks';
import { describe, expect, test } from 'vitest';
import { CATALOG } from '../../src/modules/careers/domain/catalog';
import { assess, validateProfile } from '../../src/modules/learning/domain/engine';
import type { Profile } from '../../src/contracts/growth';

const requirementIds=CATALOG.careers.flatMap(c=>c.requirements.map(r=>r.id));
function maximumProfile():Profile {
  return {stage:'university',education:'unknown',major:'学'.repeat(100),term:'2026-秋',travel:'unknown',shifts:'unknown',
    goals:CATALOG.careers.map(c=>({careerId:c.id,regionCodes:CATALOG.regions.map(r=>r.code)})),
    evidence:requirementIds.map((id,i)=>({requirementId:id,state:i%3===0?'has':i%3===1?'unknown':'lacks',title:'合成成果'.repeat(25),note:'以合成资料记录输入预期结果实际结果与本人承担的工作。'.repeat(100).slice(0,2000),url:'https://example.test/'+ 'x'.repeat(1979),date:'2026-12-01'})),taskStates:{},taskNotes:{}};
}

describe('NFR-001 valid V1 aggregate capacity and production rule measurement',()=>{
  test('accepts 3 goals with all 42 regions and all 9 per-capability evidence records at long-text boundaries',()=>{
    const p=maximumProfile();expect(p.goals).toHaveLength(3);expect(p.goals.every(g=>g.regionCodes.length===42)).toBe(true);expect(p.evidence).toHaveLength(9);
    expect(p.evidence.every(e=>[...e.title].length===100&&[...e.note].length===2000&&e.url.length===2000)).toBe(true);
    expect(validateProfile(p,CATALOG,'2026-12-02')).toEqual(p);
  });
  test.each(requirementIds)('FR-010 rejects an over-2000-character explanation for %s independently',id=>{
    const p=maximumProfile();p.evidence.find(e=>e.requirementId===id)!.note='文'.repeat(2001);
    expect(()=>validateProfile(p,CATALOG,'2026-12-02')).toThrow();
  });
  test('measures 20 production assess runs at the valid V1 maximum and p95 stays below 200ms',()=>{
    const p=validateProfile(maximumProfile(),CATALOG,'2026-12-02'),samples:number[]=[];
    for(let i=0;i<20;i++){
      const start=performance.now(),result=assess(p,CATALOG,'2026-12-02T00:00:00Z');samples.push(performance.now()-start);
      expect(result.items).toHaveLength(9);expect(result.tasks).toHaveLength(5);expect(result.items.filter(item=>item.state==='met')).toHaveLength(3);
    }
    const sorted=[...samples].sort((a,b)=>a-b),p95=sorted[Math.ceil(samples.length*.95)-1]!;
    const report={layer:'production-domain-only',measuredAt:new Date().toISOString(),runtime:process.version,platform:platform(),arch:arch(),cpu:cpus()[0]?.model,samples:20,goals:3,regionsPerGoal:42,evidence:9,explanationCodePoints:2000,p95Method:'nearest-rank',p95Ms:p95,limitMs:200,durationsMs:samples};
    mkdirSync('artifacts/performance',{recursive:true});writeFileSync('artifacts/performance/learning.json',JSON.stringify(report,null,2));
    expect(p95).toBeLessThan(200);
  });
});
