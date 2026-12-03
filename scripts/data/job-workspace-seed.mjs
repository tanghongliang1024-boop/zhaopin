import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

// Produce a reviewable SQL migration from the exact browser release. PostgreSQL
// stays authoritative when the client subsequently asks to freeze a decision.
const {values,positionals} = parseArgs({
  options: {write:{type:'boolean'}, check:{type:'boolean'}, version:{type:'string'}},
  allowPositionals: true
});
const [migration,sourceDirectory] = positionals;
if (!!values.write === !!values.check || !migration || positionals.length > 2 || values.version === '') {
  throw new Error('Usage: node scripts/data/job-workspace-seed.mjs --write|--check [--version <release version>] <migration path> [data directory]');
}
const dataDirectory = sourceDirectory || fileURLToPath(new URL('../../src/modules/graduation/data/', import.meta.url));
const groups = await Promise.all(['jobs.json','legacy-jobs.json'].map(async name => JSON.parse(await readFile(resolve(dataDirectory,name),'utf8'))));
const reviews = JSON.parse(await readFile(resolve(dataDirectory,'classification-reviews.json'),'utf8'));
const sqlText = value => "'" + value.replaceAll("'", "''") + "'";
const versions = new Set();
const lines = [];
for (const job of groups.flat()) {
  const {id,batch,version,versionAt} = job;
  if (values.version && version !== values.version) continue;
  if ([id,batch,version,versionAt].some(value => typeof value!=='string'||!value.trim()) || !Number.isFinite(Date.parse(versionAt))) {
    throw new Error('Invalid source job identity/version');
  }
  const key=JSON.stringify([id,batch,version]);
  if (versions.has(key)) throw new Error('Duplicate source job revision: '+key);
  versions.add(key);
  lines.push('('+[id,batch,version,versionAt,JSON.stringify(job)].map(sqlText).join(',')+')');
}
if (!lines.length) throw new Error('No trusted postings in release');
let sql = '-- Generated with scripts/data/job-workspace-seed.mjs from the published V3 job data.\n'
  + 'set standard_conforming_strings=on;\n'
  + 'insert into job_private.postings(job_id,batch,version,published_at,terms) values\n'
  + lines.join(',\n')+';\n';
// Rejected postings remain in the review denominator, even when they have
// deliberately been removed from the published job directory.
if (!Array.isArray(reviews)) throw new Error('Missing public review ledger');
const selectedReviews=values.version ? reviews.filter(review=>review.version===values.version) : reviews;
if (selectedReviews.length) {
  const records=selectedReviews.map(review=>{
    const {id,batch,version,reviewedAt,confirmed,sourceUrl,reason}=review;
    if ([id,batch,version,reviewedAt,sourceUrl,reason].some(v=>typeof v!=='string'||!v.trim())
        || typeof confirmed!=='boolean' || !Number.isFinite(Date.parse(reviewedAt))) throw new Error('Invalid editorial review');
    return '('+[id,batch,version,reviewedAt,sourceUrl,reason].map(sqlText).join(',')+','+String(confirmed)+')';
  });
  sql+='insert into job_private.posting_reviews(job_id,batch,version,reviewed_at,source_url,review_note,incorrect) values\n'
    +records.join(',\n')+';\n';
}
if (values.check) {
  const existing=(await readFile(migration,'utf8')).replaceAll('\r\n','\n');
  if (existing!==sql) throw new Error('Trusted DB seed diverges from the public data release');
} else await writeFile(migration, sql);
console.log(versions.size+' immutable job revisions and '+selectedReviews.length+' editorial reviews '+(values.check?'verified':'written'));
