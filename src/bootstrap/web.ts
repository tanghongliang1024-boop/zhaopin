import { CATALOG } from '../modules/careers/domain/catalog';
import { compareJobs } from '../modules/careers/domain/jobs';
import { readPublicJobs } from '../modules/careers/adapters/legacy-jobs';
import { createGrowthService } from '../modules/learning/application/service';
import { createAccountRepository, type GrowthAccountBridge } from '../modules/learning/adapters/account-repository';
import { mountGrowth } from '../modules/learning/web/growth';
import type { AccountPort } from '../contracts/growth';
type Browser = Window & {GaojiuAccount: AccountPort & GrowthAccountBridge; POSITIONS?:unknown;JOBS?:unknown;ENTRIES?:unknown;JobCompare?:unknown;Deadlines?: {info:(role:unknown,now?:number)=>unknown}};
/** The only legacy-global bridge. No private choices or resume storage is read. */
export function bootstrapGrowth(browser: Browser): ()=>void {
  const root=browser.document.getElementById('growthApp');
  if(!root || !browser.GaojiuAccount) return ()=>{};
  const now=()=>new Date();
  const service=createGrowthService(createAccountRepository(browser.GaojiuAccount),CATALOG,{now});
  const instance=mountGrowth(root,{catalog:CATALOG,service,account:browser.GaojiuAccount,now,
    jobs:()=>readPublicJobs(browser as never),
    compare:(profile,jobs)=>compareJobs(profile,jobs,CATALOG.regions,now(),browser.Deadlines?.info as never)
  });
  const render=()=>instance.render();browser.addEventListener('gaojiu:recruitment-ready',render);
  return ()=>{browser.removeEventListener('gaojiu:recruitment-ready',render);instance.dispose();};
}
bootstrapGrowth(window as unknown as Browser);
