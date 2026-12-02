import type {GrowthRepositoryV2,GrowthProfileV2,EvidenceItemV2,CatalogReleaseV2,AssessmentV2} from '../../../contracts/growth-v2';
import {assessV2,validateProfileV2,validateEvidenceV2,catalogChangesV2} from '../domain/engine-v2';
export interface GrowthServiceV2 extends GrowthRepositoryV2{
  preview(profile:GrowthProfileV2,evidence:readonly EvidenceItemV2[],release:CatalogReleaseV2):AssessmentV2;
  changes(before:CatalogReleaseV2,after:CatalogReleaseV2):ReturnType<typeof catalogChangesV2>;
}

/** Persisted assessments remain authoritative. Domain preview can be composed here. */
export function createGrowthV2Service(repository:GrowthRepositoryV2,releases:readonly CatalogReleaseV2[],clock:{now:()=>Date}):GrowthServiceV2{
  let current=releases.at(-1)!;
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(clock.now());
  return {
    read:async()=>{const workspace=await repository.read();if(workspace.catalog)current=workspace.catalog;return workspace;},listHistory:q=>repository.listHistory(q),getSnapshot:r=>repository.getSnapshot(r),
    preview:(profile,evidence,release)=>assessV2(validateProfileV2(profile,release,today()),evidence,release,clock.now().toISOString()),
    changes:catalogChangesV2,
    mutate:async input=>{
      if(input.command.type!=='delete'&&input.privacyConsent!==true)return Promise.reject(Object.assign(new Error('请先明确同意本次成长资料保存。'),{code:'consent'}));
      if(input.command.type==='profile.save')validateProfileV2(input.command.profile,current,today());
      if(input.command.type==='upgrade'){const command=input.command;validateProfileV2(command.profile,releases.find(r=>r.version===command.catalogVersion)||current,today());}
      if(input.command.type==='evidence.save')validateEvidenceV2(input.command.evidence,current,today());
      const result=await repository.mutate(input);if(result.workspace.catalog)current=result.workspace.catalog;return result;
    },
  };
}
