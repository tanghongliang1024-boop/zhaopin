import type {Career,Entry} from '../contracts';
import {facts,item,note,panel} from './html';

export function primaryJobSummary(entry:Entry|undefined,careers:readonly Career[]){
  if(!entry)return '';
  const snapshot=entry.data;
  if(!Number.isSafeInteger(snapshot.applicationVersion))return panel('本人确认的主求职岗位',note('历史申请版本未知，可重新确认当前主求职岗位。'));
  const career=careers.find(c=>c.id===snapshot.careerId);
  const direction=career?.directions.find(d=>d.id===snapshot.directionId);
  return panel('本人确认的主求职岗位',item(String(snapshot.title??'岗位名称未知'),facts([
    ['确认时职业',career?.name??snapshot.careerId],['确认时方向',direction?.name??snapshot.directionId],
    ['申请记录版本',snapshot.applicationVersion],['岗位标识',snapshot.jobId],['招聘批次',snapshot.batch],
    ['公告版本',snapshot.jobVersion],['确认时间',entry.createdAt]
  ])));
}
