import type {CatalogReleaseV2} from '../../../contracts/growth-v2';
import type {GrowthServiceV2} from '../application/v2-service';
import type {AccountPort,PublicJob,JobComparison,Profile} from '../../../contracts/growth';
export interface GrowthUIOptionsV2{
  catalog:CatalogReleaseV2;releases:readonly CatalogReleaseV2[];service:GrowthServiceV2;account:AccountPort;
  now:()=>Date;id:()=>string;jobs:()=>PublicJob[];compare:(profile:Profile,jobs:PublicJob[])=>JobComparison[];
}
export {mountGrowthV2} from './v2-controller';
