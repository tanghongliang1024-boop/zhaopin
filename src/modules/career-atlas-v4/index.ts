import {careers as v3, coverageCells, priorityRegions} from '../graduation';
export {coverageCells};
export const cities=priorityRegions;
export const careers=v3.map(c=>({...c,batch:'v3',requirement:'',qualification:'',tasks:[] as {phase:string;action:string;deliverable:string}[],directions:[] as {id:string}[]}));
export const resolveCareer=(s:string)=>careers.find(c=>c.id===s || c.name===s);
export const majors:{level:string;code:string;name:string}[]=[];
export const exploreMajor=(_level:string,_code:string)=>({state:'pending',matches:[] as {careerId:string}[]});
export const pilotSources:{careerId:string;kind:string;regionCode:string;status:string}[]=[];
