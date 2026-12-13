export const normalizedTerm=(term:string)=>term.normalize('NFKC').replace(/\s+/g,'').toLowerCase();

export function careerLookup<T extends {id:string;name:string}>(careers:readonly T[]){
  const approved=new Map<string,T>();
  for(const career of careers){
    for(const alias of [career.id,career.name,...career.name.split('／')]){
      const key=normalizedTerm(alias);
      if(approved.has(key)&&approved.get(key)!.id!==career.id)throw Error('职业别名冲突 '+key);
      approved.set(key,career);
    }
  }
  return (term:string)=>approved.get(normalizedTerm(term));
}
