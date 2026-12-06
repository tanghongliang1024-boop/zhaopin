import identities from './data/board-identities.json';
import archived from './data/board-historical.json';
import pending from './data/board-pending.json';

export const boardReviewInstant='2026-12-06T20:15:00+08:00';

export interface BoardPosition {
  company?: string;
  title?: string;
  unit?: string;
  source?: string;
  batch?: string;
  code?: string | number;
  location?: string;
  major?: string;
  kind?: string;
  legacyBookmarkKey?: string;
}

export interface BoardClassification {
  careerIds: readonly string[];
  basis: 'reviewed' | 'historical' | 'pending' | 'unreviewed';
}
const unreviewed:BoardClassification={basis:'unreviewed',careerIds:[]};
const unresolved:BoardClassification={basis:'pending',careerIds:[]};

function positionKey(row: BoardPosition): string {
  return JSON.stringify([row.company,row.unit,row.title,row.batch,String(row.code ?? ''),row.source]);
}
const identityIndex=new Map(identities.map(row=>[positionKey(row),row]));
export function reviewedPositionFor(row:BoardPosition) {
  return identityIndex.get(positionKey(row));
}

const current=new Map<string,BoardClassification>();
for (const row of pending) current.set(positionKey(row),unresolved);
for (const row of identities) current.set(positionKey(row),row.careerIds.length?{basis:'reviewed',careerIds:row.careerIds}:unresolved);

const historical=new Map<string,BoardClassification>();
const historicalAliases=new Map<string,BoardClassification>();
for (const [bookmark,reference,careerIds] of archived as [string[],string,string[]][]) {
  const source=/^\d+$/.test(reference)?'https://www.iguopin.com/job/detail?id='+reference:reference;
  const classification:BoardClassification={basis:'historical',careerIds};
  historical.set(JSON.stringify([source,...bookmark]),classification);
  historicalAliases.set(JSON.stringify([source,JSON.stringify(bookmark),bookmark[0],bookmark[2],bookmark[3],bookmark[4]]),classification);
}

/** Match raw board rows before display aliases are applied. Original bookmark keys distinguish jobs in a shared notice. */
export function boardClassification(row: BoardPosition): BoardClassification {
  const reviewed=current.get(positionKey(row));
  if (reviewed) return reviewed;
  if (row.legacyBookmarkKey) {
    const alias=historicalAliases.get(JSON.stringify([row.source,row.legacyBookmarkKey,row.company,row.title,row.batch,String(row.code ?? '')]));
    if (alias) return alias;
  }
  const oldKey=[row.source,row.company,row.unit,row.title,row.batch,String(row.code ?? ''),row.location ?? '',row.major ?? ''];
  return historical.get(JSON.stringify([...oldKey,row.kind])) ?? historical.get(JSON.stringify(oldKey)) ?? unreviewed;
}
export function careerIdsForPosition(row: BoardPosition): readonly string[] {
  return boardClassification(row).careerIds;
}

