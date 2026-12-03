import {describe,test,expect} from 'vitest';
import {nationalRegions,regions} from '../../src/modules/regions';
import raw from '../../src/modules/regions/domain/national-regions.json';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import manifest from '../fixtures/sources/national-regions/source-manifest.json';
describe('official nationwide destination catalogue',()=>{
 test('the recorded source snapshot integrity is reproducible across Windows checkouts',()=>{
  const source=readFileSync(manifest.snapshot,'utf8').replace(/\r\n/g,'\n');
  expect(createHash('sha256').update(source).digest('hex')).toBe(manifest.sha256);
  const tree=JSON.parse(source).data.children;
  for(const province of tree)for(const child of province.children??[])if(child.level===2)expect(nationalRegions.some(r=>r.code===String(child.code).padEnd(6,'0'))).toBe(true);
 });
 test('373 destinations cover 333 prefecture units, four municipalities, 33 direct counties and three province-level choices',()=>{
  expect(nationalRegions).toHaveLength(373);expect(new Set(nationalRegions.map(r=>r.code)).size).toBe(373);
  expect(new Set(nationalRegions.map(r=>r.province)).size).toBe(34);
  expect(nationalRegions.filter(r=>['city','autonomous_prefecture','prefecture','league'].includes(r.kind))).toHaveLength(333);
  expect(nationalRegions.filter(r=>r.kind==='municipality')).toHaveLength(4);
  expect(nationalRegions.filter(r=>['direct_city','direct_county','forest_district'].includes(r.kind))).toHaveLength(33);
  expect(nationalRegions.filter(r=>r.kind==='province_level')).toHaveLength(3);
 });
 test('old 42 destinations remain exactly compatible, and JSON is the same public contract',()=>{
  expect(regions).toHaveLength(42);for(const old of regions)expect(nationalRegions.find(r=>r.code===old.code)).toEqual(old);
  expect(nationalRegions).toEqual(raw);expect(nationalRegions.every(r=>/^\d{6}$/.test(r.code))).toBe(true);
 });
 test.each([['110000','北京市'],['152500','锡林郭勒盟'],['232700','大兴安岭地区'],['632500','海南藏族自治州'],['419001','济源市'],['469025','白沙黎族自治县'],['659013','草湖市'],['710000','台湾省'],['810000','香港特别行政区'],['820000','澳门特别行政区']])('%s preserves official identity %s',(code,name)=>{
  expect(nationalRegions.find(r=>r.code===code)?.name).toBe(name);
 });
 test('province aggregates and ordinary counties are not destination duplicates',()=>{
  for(const code of ['430000','440000','110100','469000','659000','430121','320583'])expect(nationalRegions.some(r=>r.code===code)).toBe(false);
 });
});
