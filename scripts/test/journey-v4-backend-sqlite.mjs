import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';

export function openJourneyD1(filename=':memory:',{maxBindingBytes=Infinity}={}) {
  const sql=new DatabaseSync(filename);
  sql.exec('PRAGMA foreign_keys=ON');
  const directory=new URL('../../hosting/journey-api/drizzle/',import.meta.url);
  const journal=JSON.parse(readFileSync(new URL('meta/_journal.json',directory),'utf8'));
  for(const {tag} of journal.entries)sql.exec(readFileSync(new URL(tag+'.sql',directory),'utf8').replaceAll('--> statement-breakpoint',''));
  const statement=(text,args=[])=>({
    bind(...values){if(values.some(v=>typeof v==='string'&&Buffer.byteLength(v)>maxBindingBytes))throw Error('SQLite fixture D1 binding limit exceeded');return statement(text,values);},
    async first(){return sql.prepare(text).get(...args)??null;},
    async all(){return {results:sql.prepare(text).all(...args)};},
    async run(){return sql.prepare(text).run(...args);},
    syncRun(){return sql.prepare(text).run(...args);}
  });
  return {prepare:statement,async batch(statements){
    sql.exec('BEGIN IMMEDIATE');
    try {const result=statements.map(st=>st.syncRun());sql.exec('COMMIT');return result;}
    catch(e){sql.exec('ROLLBACK');throw e;}
  },sql,close(){sql.close();}};
}
