import {changedFields} from '../../journey-match-v4';
import {entries,value,type Atlas,type Entry,type Workspace} from '../contracts';
import {facts,item,link,note} from './html';

const labels:Record<string,string>={
  evidenceRefs:'当时的职业成果',taskRefs:'当时的学期任务',careerId:'职业',directionId:'方向',
  region:'城市',term:'学期',phase:'阶段',major:'专业',education:'学历',school:'院校',reason:'修改理由'
};
export function profileAt(w:Workspace|undefined,key:string){
  return entries(w,'profile').find(x=>!x.hidden&&x.id+'@'+x.version===key);
}

// Resolve the two snapshots against the current workspace every time. Holding a
// formatted excerpt in component state can leak evidence after a withdrawal.
export function studyHistory(atlas:Atlas,w:Workspace|undefined,before:string,after:string){
  if(!before||!after)return '';
  const a=profileAt(w,before),b=profileAt(w,after);
  if(!a||!b)return note('所选版本已不可用，请重新选择。');
  const career=(row:Entry)=>atlas.careers.find(c=>c.id===value(row,'careerId'));
  function display(row:Entry,key:string,v:unknown){
    if((key==='evidenceRefs'||key==='taskRefs')&&Array.isArray(v))return v.map(ref=>{
      const entry=entries(w,key==='taskRefs'?'plan':'evidence').find(e=>!e.hidden&&e.id===ref?.id&&e.version===ref?.version);
      return entry?value(entry,'title')+'（版本 '+entry.version+'）':'原引用已撤回';
    }).join('、')||'暂无';
    if(key==='directionId')return !v?'未分方向':career(row)?.directions.find(d=>d.id===v)?.name??'方向待核实';
    if(key==='careerId')return career(row)?.name??'职业待核实';
    if(key==='region')return (atlas.regions??atlas.cities).find(x=>x.code===v)?.name??'城市待核实';
    return v===null||v===undefined||v===''?'未填':String(v);
  }
  const differences=changedFields(a.data,b.data).filter(x=>Object.hasOwn(labels,x.key));
  const summary=differences.length?facts(differences.map(({key,before,after})=>[
    labels[key]!,display(a,key,before)+' → '+display(b,key,after)
  ])):note('所比较字段相同。');
  const prev=career(a),next=career(b);
  const changed=differences.some(d=>d.key==='careerId'||d.key==='directionId');
  const guidance=changed?facts([
    ['原目标的基础要求',prev?.requirement],
    ['可对照的原有成果类型',prev?.evidence],
    ['新目标的基础要求',next?.requirement],
    ['新方向需核对的实践',next?.tasks.find(t=>t.phase==='internship')?.action],
    ['新方向的成果要求',next?.evidence],
    ['资格要求',next?.qualification]
  ])+note('请按新方向逐项核对已有成果和实践经历。能否沿用、补修学分和所需时间待核实。')+
    link(prev?.sourceUrl,'原方向依据')+' '+link(next?.sourceUrl,'目标方向依据'):'';
  return item('版本 '+a.version+' → '+b.version,summary+guidance);
}
