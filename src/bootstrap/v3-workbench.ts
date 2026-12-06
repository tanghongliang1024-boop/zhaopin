import {atlasJobs} from '../modules/career-atlas-v4';
import {GROWTH_CATALOG_RELEASES_V2} from '../modules/careers/domain/catalog-v2';
import {listLegacy} from '../modules/graduation-history/index';
import {listGrowthChoices,readGrowthChoice,confirmGrowthTask} from '../modules/graduation-history/growth';
import {mountPrivate} from '../modules/graduate-ui/web/private';
import {mountPublic,type EvidenceSelection} from '../modules/graduate-ui/web/public';
import type {AccountPort} from '../contracts/growth';

type Browser=Window & {
  GaojiuAccount:AccountPort & {graduateRpc(name:string,args:Record<string,unknown>):Promise<unknown>;growthV2Rpc(name:string,args:Record<string,unknown>):Promise<unknown>};
  Tracker:Parameters<typeof listLegacy>[0];
};
export function bootstrapGraduate(browser:Browser){
  const doc=browser.document, account=browser.GaojiuAccount;
  const clock=()=>new Date();
  const publishedTemplates=GROWTH_CATALOG_RELEASES_V2.filter(r=>r.status==='published').flatMap(r=>r.taskTemplates);
  const publicPane=mountPublic(doc,{
    taskRequirement:key=>publishedTemplates.find(t=>t.id===key),
    add:job=>privatePane.add(job),view:job=>privatePane.view(job),
    locateGrowth:()=>privatePane.locateGrowth(),confirmTask:key=>void privatePane.confirmTask(key)
  },clock);
  const privatePane=mountPrivate(doc,{
    account,rpc:(name,args)=>account.graduateRpc(name,args),
    choices:()=>listGrowthChoices(account),
    evidence:(revision,careerId)=>readGrowthChoice(account,revision,careerId),
    confirmTask:(revision,careerId,key,id)=>confirmGrowthTask(account,revision,careerId,key,id),
    legacy:()=>listLegacy(browser.Tracker,atlasJobs),id:()=>browser.crypto.randomUUID(),now:clock
  },(data:EvidenceSelection|null)=>publicPane.setEvidence(data),leaving=>publicPane.clearPrivate(leaving),j=>publicPane.addComparison(j),j=>publicPane.showJob(j));
  return ()=>{privatePane.dispose();publicPane.dispose();};
}
bootstrapGraduate(window as unknown as Browser);
