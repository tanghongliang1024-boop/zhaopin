import * as catalog from '../modules/career-atlas-v4';
import {compareCities} from '../modules/journey-match-v4';
import {nationalRegions} from '../modules/graduation';
import {mountJourney} from '../modules/journey-ui-v4';
import type {Atlas,Features,Policy} from '../modules/journey-ui-v4/contracts';
import {publicReads} from '../modules/journey-ui-v4/application/public-services';
import type {Envelope} from '../modules/journey-store-v4';
interface AccountBridge {
  ready():Promise<unknown>;user():{id:string}|null;subscribe(fn:(u:{id:string}|null)=>void):()=>void;
  signInUI():void;signOut():Promise<unknown>;journeyFeatures():Promise<Features>;journeyPolicy():Promise<Policy>;journeyV4(input:Envelope):Promise<unknown>;
}
export function bootstrapJourney(browser:Window & {GaojiuAccount:AccountBridge}){
  const root=browser.document.getElementById('journey');
  if(!root)throw Error('缺少学业与职业规划入口。');
  const a=browser.GaojiuAccount;
  const atlas:Atlas={version:catalog.atlasVersion,careers:catalog.careers,majors:catalog.majors,cities:catalog.cities,regions:nationalRegions,sources:catalog.pilotSources,exploreMajor:catalog.exploreMajor,coverage:catalog.educationCoverage,skills:catalog.findSkills};
  return mountJourney(root,{atlas,market:(careerId,cohort,at,regions)=>{const query={careerId,cohort,at};const rows=catalog.atlasMarketPostings(query);const market=compareCities(rows,{...query,cities:regions,payBasis:'before-tax',period:'month',currency:'CNY'});return market.cities.map(r=>{const c=catalog.atlasCityCoverage({...query,regionCode:r.cityCode});return {...r,...c,code:r.cityCode,coverage:c.state};});},policy:()=>a.journeyPolicy(),features:()=>a.journeyFeatures(),...publicReads(atlas,catalog.queryAtlasJobs),now:()=>new Date(),id:()=>browser.crypto.randomUUID(),
    account:{ready:()=>a.ready(),user:()=>a.user(),login:()=>a.signInUI(),afterErase:()=>a.signOut(),subscribe:fn=>a.subscribe(fn),rpc:args=>a.journeyV4(args as unknown as Envelope)}});
}
bootstrapJourney(window as unknown as Window & {GaojiuAccount:AccountBridge});
