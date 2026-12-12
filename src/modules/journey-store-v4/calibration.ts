import {createHash} from 'node:crypto';
import type {Client} from 'pg';
import {careers,nationalRegions} from '../career-atlas-v4';

type Db = Pick<Client,'query'>;
interface Forecast {owner:string;cohort:number;group:string;career:string;baseline:number;candidate:number}
export interface EvaluationPlan {
  ruleId:string;
  trainCohort:number;
  holdoutCohort:number;
  groups:string[];
  minCases:number;
  toleratedLoss:number;
  forecasts:Forecast[];
}
interface Outcome {owner:string;cohort:number;career:string;region:string;observedAt:string;source:string}
const digest=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');

const validCareers=new Set<string>(careers.map(c=>c.id));
const cities=new Set(nationalRegions.filter(r=>r.kind!=='province_level').map(r=>r.code));

// Offline, privileged job only. Never project workspace records, names or free text.
// Take the latest outcome BEFORE validation so a later "seeking" replaces an old job.
export async function readCalibrationOutcomes(client:Db,owners?:string[],ruleId?:string):Promise<Outcome[]> {
  const {rows}=await client.query<Outcome>(`
    with latest as (
      select distinct on(e.owner) e.owner,e.command_id,e.at,e.facts
      from journey_private_v4.events e
      join journey_private_v4.workspaces w on w.owner=e.owner
      join lateral (select h.enabled,h.at from journey_private_v4.consent_history h
        where h.owner=w.owner and h.purpose='calibration' order by h.sequence desc limit 1) grant_log
        on grant_log.enabled and grant_log.at<=e.at
      left join journey_private_v4.evaluation_protocol p on p.rule_id=$2
      where not w.erasing and not w.pending and w.consents->>'calibration'='true'
        and e.purpose='calibration' and e.source_domain='career' and e.kind='outcome'
        and ($1::uuid[] is null or e.owner=any($1::uuid[]))
        and ($2::text is null or (grant_log.at<=p.registered_at and e.at>=p.registered_at))
      order by e.owner,e.at desc,e.command_id desc
    )
    select owner,command_id as source,at::text as "observedAt",facts->'cohort' as cohort,
      facts->>'career' as career,facts->>'region' as region from latest
    where facts->'employed'='true'::jsonb
  `,[owners??null,ruleId??null]);
  return rows.filter(x=>validCareers.has(x.career)&&cities.has(x.region)&&Number.isInteger(x.cohort)&&x.cohort>=2000&&x.cohort<=2150);
}

// Each label commits the proposal to a complete prospective forecast manifest.
// A later change to the predictions, population or split fails the protocol check.
export function calibrationLabels(plan:EvaluationPlan){
  if(!Number.isInteger(plan.trainCohort)||!Number.isInteger(plan.holdoutCohort)||
    plan.trainCohort<2000||plan.trainCohort>=plan.holdoutCohort||plan.holdoutCohort>2150)throw Error('Invalid cohort split');
  if(!plan.ruleId.trim()||!Number.isInteger(plan.minCases)||plan.minCases<1||!probability(plan.toleratedLoss)||
      !plan.groups.length||plan.groups.some(g=>!g.trim())||new Set(plan.groups).size!==plan.groups.length)throw Error('Invalid protocol');
  const ids=new Set<string>();
  for(const f of plan.forecasts){
    if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(f.owner)||ids.has(f.owner))throw Error('Invalid or repeated owner');
    ids.add(f.owner);
    if(f.cohort!==plan.trainCohort&&f.cohort!==plan.holdoutCohort)throw Error('Unexpected cohort');
    if(!plan.groups.includes(f.group)||!validCareers.has(f.career)||!probability(f.baseline)||!probability(f.candidate))throw Error('Invalid forecast');
  }
  if(!plan.forecasts.some(f=>f.cohort===plan.trainCohort)||
    plan.groups.some(g=>plan.forecasts.filter(f=>f.cohort===plan.holdoutCohort&&f.group===g).length<plan.minCases))throw Error('Insufficient forecast population');
  const key=digest(['career-agreement-v1',plan.ruleId,plan.minCases,plan.toleratedLoss,[...plan.groups].sort(),
    plan.trainCohort,plan.holdoutCohort,[...plan.forecasts].sort((a,b)=>a.owner<b.owner?-1:1).map(f=>[f.owner,f.cohort,f.group,f.career,f.baseline,f.candidate])]);
  return {baseline:'train:'+plan.trainCohort+':'+key,holdout:'holdout:'+plan.holdoutCohort+':'+key};
}
function probability(x:number){return Number.isFinite(x)&&x>=0&&x<=1}

// Callers supply an exclusively leased PostgreSQL client, never a pool or a browser.
// Taking workspace locks before the rule lock matches withdrawal's lock order.
async function withPlan<T>(client:Db,input:EvaluationPlan,work:(plan:EvaluationPlan,owners:string[],labels:ReturnType<typeof calibrationLabels>)=>Promise<T>){
  const plan=structuredClone(input),labels=calibrationLabels(plan);
  const owners=plan.forecasts.map(f=>f.owner);
  await client.query('begin');
  try{
    await client.query('select owner from journey_private_v4.workspaces where owner=any($1::uuid[]) order by owner for update',[owners]);
    const rule=await client.query(`select id from journey_private_v4.rules where id=$1 and state='proposed'
      and entry#>>'{data,baseline}'=$2 and entry#>>'{data,holdout}'=$3 and entry#>>'{data,phase}'='career' for update`,
      [plan.ruleId,labels.baseline,labels.holdout]);
    if(rule.rowCount!==1)throw Error('Unbound protocol or locked rule');
    const result=await work(plan,owners,labels);
    await client.query('commit');
    return result;
  }catch(error){
    await client.query('rollback');
    throw error;
  }
}

export async function registerCalibration(client:Db,input:EvaluationPlan){
  return withPlan(client,input,async (plan,owners,labels)=>{
    const eligible=await client.query(`select owner from journey_private_v4.workspaces w
      where owner=any($1::uuid[]) and not erasing and not pending and consents->>'calibration'='true'
        and (select h.enabled from journey_private_v4.consent_history h where h.owner=w.owner and h.purpose='calibration' order by h.sequence desc limit 1)
        and not exists(select 1 from journey_private_v4.events e where e.owner=w.owner and e.purpose='calibration' and e.kind='outcome')`,[owners]);
    if(eligible.rowCount!==owners.length)throw Error('Missing prior consent or previously observed outcome');
    await client.query(`insert into journey_private_v4.evaluation_protocol(rule_id,min_cases,tolerated_loss,groups,baseline_set,holdout_set)
      values ($1,$2,$3,$4,$5,$6)`,[plan.ruleId,plan.minCases,plan.toleratedLoss,plan.groups,labels.baseline,labels.holdout]);
  });
}

export async function evaluateCalibration(client:Db,input:EvaluationPlan){
  return withPlan(client,input,async (plan,owners,labels)=>{
    const existing=await client.query(`select rule_id from journey_private_v4.evaluation_protocol
      where rule_id=$1 and min_cases=$2 and tolerated_loss=$3 and groups=$4 and baseline_set=$5 and holdout_set=$6 for update`,
      [plan.ruleId,plan.minCases,plan.toleratedLoss,plan.groups,labels.baseline,labels.holdout]);
    if(existing.rowCount!==1)throw Error('Protocol has not been registered');
    const predictions=new Map(plan.forecasts.map(f=>[f.owner,f]));
    const rows=await readCalibrationOutcomes(client,owners,plan.ruleId);
    await client.query('delete from journey_private_v4.evaluation_cases where rule_id=$1',[plan.ruleId]);
    const counts={train:0,holdout:0};
    for(const row of rows){
      const f=predictions.get(row.owner);
      if(!f||f.cohort!==row.cohort)throw Error('Outcome cohort does not match forecast');
      const partition=f.cohort===plan.trainCohort?'train':'holdout';
      await client.query(`insert into journey_private_v4.evaluation_cases
        (rule_id,partition,sample_key,group_id,owner,source,observed_at,actual,baseline,candidate)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[plan.ruleId,partition,digest([plan.ruleId,row.owner]),f.group,row.owner,
          'outcome:'+row.source,row.observedAt,Number(f.career===row.career),f.baseline,f.candidate]);
      counts[partition]++;
    }
    const decision=await client.query<{passed:boolean}>('select journey_private_v4.evaluation_passes($1) as passed',[plan.ruleId]);
    return {...counts,passed:decision.rows[0]!.passed};
  });
}
