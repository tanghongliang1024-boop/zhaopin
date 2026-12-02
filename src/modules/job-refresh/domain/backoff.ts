function object(value:unknown):Record<string,unknown>{
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('Invalid collector state');
  return value as Record<string,unknown>;
}
function cooldowns(value:unknown):Record<string,number>{
  if(value===undefined)return {};
  const result:Record<string,number>={};
  for(const [host,until] of Object.entries(object(value))){
    if(!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)||typeof until!=='number'||!Number.isFinite(until)||until<0)throw new Error('Invalid per-host cooldown');
    result[host]=until;
  }
  return result;
}
/** A failed scan may extend rate limits, but cannot advance a business cursor. */
export function mergeBackoff(previous:unknown,failed:unknown):Record<string,unknown>{
  const retained=object(previous),candidate=object(failed),before=cooldowns(retained['backoff']),after={...before};
  for(const [host,until] of Object.entries(cooldowns(candidate['backoff'])))after[host]=Math.max(before[host]??0,until);
  if(Object.keys(after).every(host=>after[host]===before[host]))return {...retained};
  return {...retained,backoff:after};
}
