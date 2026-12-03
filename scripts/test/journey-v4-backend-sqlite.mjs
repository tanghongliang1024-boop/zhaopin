import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

export function openJourneyD1(filename=':memory:') {
  const sql=new DatabaseSync(filename);
  sql.exec(readFileSync(new URL('../../hosting/journey-api/drizzle/0000_journey_decisions.sql',import.meta.url),'utf8').replaceAll('--> statement-breakpoint',''));
  const statement=(text,args=[])=>({
    bind(...values){return statement(text,values);},
    async first(){return sql.prepare(text).get(...args)??null;},
    async run(){return sql.prepare(text).run(...args);},
    syncRun(){return sql.prepare(text).run(...args);}
  });
  return {prepare:statement,async batch(statements){
    sql.exec('BEGIN IMMEDIATE');
    try {const result=statements.map(st=>st.syncRun());sql.exec('COMMIT');return result;}
    catch(e){sql.exec('ROLLBACK');throw e;}
  },sql,close(){sql.close();}};
}
