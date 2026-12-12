import { GROWTH_CATALOG_V2,GROWTH_CATALOG_RELEASES_V2 } from '../modules/careers/domain/catalog-v2';
import { compareJobs } from '../modules/careers/domain/jobs';
import { readPublicJobs } from '../modules/careers/adapters/legacy-jobs';
import {applyBoardTimingReview,type BoardTimingRow} from '../modules/career-atlas-v4/board-timing';
import { createGrowthV2Service } from '../modules/learning/application/v2-service';
import { createGrowthV2Repository, type GrowthAccountBridgeV2 } from '../modules/learning/adapters/v2-repository';
import { mountGrowthV2 } from '../modules/learning/web/growth-v2';
import type { AccountPort } from '../contracts/growth';
type Browser = Window & {GaojiuAccount: AccountPort & GrowthAccountBridgeV2; POSITIONS?:unknown;JOBS?:unknown;ENTRIES?:unknown;JobCompare?:unknown;Deadlines?: {info:(role:unknown,now?:number)=>unknown}};
/** The only legacy-global bridge. No private choices or resume storage is read. */
export function bootstrapGrowth(browser: Browser): ()=>void {
  const root=browser.document.getElementById('growthApp');
  if(!root || !browser.GaojiuAccount) return ()=>{};
  const now=()=>new Date();
  const service=createGrowthV2Service(createGrowthV2Repository(browser.GaojiuAccount),GROWTH_CATALOG_RELEASES_V2,{now});
  const instance=mountGrowthV2(root,{catalog:GROWTH_CATALOG_V2,releases:GROWTH_CATALOG_RELEASES_V2,service,account:browser.GaojiuAccount,now,id:()=>browser.crypto.randomUUID(),
    jobs:()=>{
      const at=now().getTime();
      const reviewed=(rows:unknown)=>Array.isArray(rows)?rows.map(row=>
        row&&typeof row==='object'?applyBoardTimingReview(row as BoardTimingRow,at):row):rows;
      return readPublicJobs({POSITIONS:reviewed(browser.POSITIONS),JOBS:reviewed(browser.JOBS),
        ENTRIES:reviewed(browser.ENTRIES),JobCompare:browser.JobCompare});
    },
    compare:(profile,jobs)=>compareJobs(profile,jobs,GROWTH_CATALOG_V2.catalog.regions,now(),browser.Deadlines?.info as never)
  });
  const render=()=>instance.render();browser.addEventListener('gaojiu:recruitment-ready',render);
  return ()=>{browser.removeEventListener('gaojiu:recruitment-ready',render);instance.dispose();};
}
bootstrapGrowth(window as unknown as Browser);
