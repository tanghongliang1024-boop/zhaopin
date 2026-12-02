import type { Catalog, GrowthRepository, GrowthService } from '../../../contracts/growth';
import { assess, validateProfile } from '../domain/engine';
export interface Clock { now(): Date }
export function createGrowthService(repository: GrowthRepository, catalog: Catalog, clock: Clock): GrowthService {
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(clock.now());
  return {
    read:()=>repository.read(),
    save:(profile, revision, privacyConsent)=>repository.save(validateProfile(profile,catalog,today()),revision,privacyConsent),
    remove:(revision)=>repository.remove(revision),
    validate:(profile)=>validateProfile(profile,catalog,today()),
    preview:(profile)=>assess(validateProfile(profile,catalog,today()),catalog,clock.now().toISOString())
  };
}
