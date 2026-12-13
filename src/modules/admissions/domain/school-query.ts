const comparable=(name:string)=>name.replaceAll('（','(').replaceAll('）',')');

// Keep all campus and track words. The provincial application number isn't a national school identifier.
export function schoolNameFilter(name:string,schools:readonly {name:string;code:string}[]){
  const key=comparable(name);
  const candidates=key.includes('(')&&key.includes(')')?schools.filter(s=>comparable(s.name)===key):[];
  const unique=candidates.length===1&&/^\d{10}$/.test(candidates[0]!.code);
  return (raw:string|null|undefined)=>raw===name||(unique&&!!raw&&comparable(raw)===key);
}
