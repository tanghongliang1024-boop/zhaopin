import * as catalog from '../modules/career-atlas-v4';
import {nationalRegions} from '../modules/graduation';
import {mountJourney} from '../modules/journey-ui-v4';
import type {Atlas} from '../modules/journey-ui-v4/contracts';
import {publicReads} from '../modules/journey-ui-v4/application/public-services';
import type {Envelope} from '../modules/journey-store-v4';
interface AccountBridge {
  ready():Promise<unknown>;user():{id:string}|null;subscribe(fn:(u:{id:string}|null)=>void):()=>void;
  signInUI():void;journeyV4(input:Envelope):Promise<unknown>;
}
export function bootstrapJourney(browser:Window & {GaojiuAccount:AccountBridge}){
  const root=browser.document.getElementById('journey');
  if(!root)throw Error('缺少学业与职业规划入口。');
  const a=browser.GaojiuAccount;
  const atlas:Atlas={version:catalog.atlasVersion,careers:catalog.careers,majors:catalog.majors,cities:catalog.cities,regions:nationalRegions,sources:catalog.pilotSources,exploreMajor:catalog.exploreMajor};
  return mountJourney(root,{atlas,...publicReads(atlas,catalog.queryAtlasJobs),now:()=>new Date(),id:()=>browser.crypto.randomUUID(),
    account:{ready:()=>a.ready(),user:()=>a.user(),login:()=>a.signInUI(),subscribe:fn=>a.subscribe(fn),rpc:args=>a.journeyV4(args as unknown as Envelope)}});
}
bootstrapJourney(window as unknown as Window & {GaojiuAccount:AccountBridge});
