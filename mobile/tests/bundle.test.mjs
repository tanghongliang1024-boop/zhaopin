import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {createHash} from 'node:crypto';
import { execFileSync } from 'node:child_process';

const root = new URL('../../', import.meta.url);
const bundle = new URL('mobile/android/app/src/main/assets/public/', root);
const tracked = execFileSync('git', ['ls-files', '-z', '--', 'dist'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
const bundledText = name => readFile(new URL(name, bundle), 'utf8');
const bundledJson = async name => JSON.parse(await bundledText(name));

test('Android contains all tracked V4 assets and the three enhanced entry points', async () => {
  for (const entry of ['index.html', 'journey.html', 'graduate.html', 'admissions-db/manifest.json']) {
    assert.ok(tracked.includes('dist/' + entry), entry);
  }
  for (const path of tracked) {
    const src = await readFile(new URL(path, root));
    const dest = await readFile(new URL(path.slice(5), bundle));
    if (['dist/index.html','dist/journey.html','dist/graduate.html'].includes(path)) {
      const template = dest.toString().match(/<template id="app-screen">([\s\S]*?)<\/template>/);
      assert.ok(template, path);
      assert.equal(template[1], src.toString().split('<body>')[1].split('</body>')[0], path);
    } else {
      assert.ok(dest.equals(src), path);
    }
  }
});

test('Android loads the pinned simulation index without dropping the full data directory', async () => {
  const file = 'simulation-index.json';
  assert.ok(tracked.includes('dist/'+file));
  const page = await bundledText('index.html');
  const content = await readFile(new URL(file,bundle));
  const full = 'sha256-'+createHash('sha256').update(await readFile(new URL('admissions-db/manifest.json',bundle))).digest('base64');
  const integrity = 'sha256-'+createHash('sha256').update(content).digest('base64');
  const tag = createHash('sha256').update(await readFile(new URL('admissions-facts.js',bundle))).digest('hex').slice(0,12);
  const ranks=JSON.parse(content).provinces.flatMap(p=>p.files).filter(f=>f.type==='rank');
  assert.ok(ranks.length>0);
  const pins=await Promise.all(ranks.map(async ({file})=>{
    const bytes=await readFile(new URL('admissions-db/'+file,bundle));
    return file+':sha256-'+createHash('sha256').update(bytes).digest('base64');
  }));
  assert.ok(page.includes('<script src="./admissions-facts.js?v=439-'+tag+'" data-simulation-index="'+integrity+'" data-simulation-manifest="'+full+'" data-rank-integrity="'+pins.join(' ')+'">'));
  assert.equal(JSON.parse(content).version,(await bundledJson('admissions-db/manifest.json')).version);
});

test('the admissions entry loads the major query and matching coverage index offline', async () => {
  const page = await bundledText('index.html');
  for (const script of ['major-query.js', 'admissions-facts.js', 'exam-years.js', 'simulation.js', 'admissions.js', 'voluntary.js', 'voluntary.css']) {
    assert.ok(tracked.includes('dist/' + script), script);
    assert.ok(page.includes(script), script);
  }
  assert.ok((await bundledText('admissions-facts.js')).includes('major-coverage.json'));
  assert.ok(tracked.includes('dist/major-coverage.json'));
  const index = await bundledJson('major-coverage.json');
  const manifest = await bundledJson('admissions-db/manifest.json');
  assert.ok(manifest.version);
  assert.equal(index.version, manifest.version);
  const education = index.byCode['040117TK'];
  for (const [province, expected] of [
    ['黑龙江', ['安徽师范大学', '江南大学']],
    ['福建', ['北京师范大学', '宁夏大学', '安徽师范大学']],
  ]) {
    const row = education.find(([name, year]) => name === province && year === 2026);
    assert.ok(row, province);
    assert.equal(row[2], expected.length, province);
    assert.deepEqual([...row[3]].sort(), expected.sort(), province);
  }
});

test('Android includes every declared admissions shard for all 31 provincial regions', async () => {
  const { provinces } = await bundledJson('admissions-db/manifest.json');
  const regions = '北京 天津 河北 山西 内蒙古 辽宁 吉林 黑龙江 上海 江苏 浙江 安徽 福建 江西 山东 河南 湖北 湖南 广东 广西 海南 重庆 四川 贵州 云南 西藏 陕西 甘肃 青海 宁夏 新疆'.split(' ');
  assert.deepEqual(provinces.map(p => p.province).sort(), regions.sort());
  const seen = new Set();
  for (const { province, files } of provinces) {
    assert.ok(files.length, province);
    for (const { file, type, year, records: expected } of files) {
      assert.ok(!seen.has(file), file);
      seen.add(file);
      assert.ok(tracked.includes('dist/admissions-db/' + file), file);
      const { records } = await bundledJson('admissions-db/' + file);
      assert.ok(expected > 0, file);
      assert.equal(records.length, expected, file);
      assert.ok(records.every(r => r.province === province && r.year === year && r.type === type), file);
    }
  }
});

test('the bundled SZU plans retain major details and planned seats in Hunan and Guangdong', async () => {
  const { provinces } = await bundledJson('admissions-db/manifest.json');
  // SZU plan tables, as documented in tests/data/szu-admissions.test.ts.
  for (const [province, year, count, seats] of [
    ['湖南', 2026, 37, 70],
    ['广东', 2024, 137, 5214],
    ['广东', 2025, 147, 5288],
    ['广东', 2026, 165, 5249],
  ]) {
    const { files } = provinces.find(p => p.province === province);
    const plans = files.filter(f => f.type === 'plan' && f.year === year);
    const shards = await Promise.all(plans.map(f => bundledJson('admissions-db/' + f.file)));
    const rows = shards.flatMap(s => s.records).filter(r => r.schoolName === '深圳大学');
    const label = province + year;
    assert.equal(rows.length, count, label);
    assert.equal(rows.reduce((sum, r) => sum + r.planCount, 0), seats, label);
    if (province === '湖南') {
      assert.ok(rows.some(r => r.majorName === '人工智能（IEEE荣誉班）' && r.planCount === 1));
    } else if (year === 2026) {
      assert.ok(rows.some(r => r.majorCode === '253' && r.majorName === '人工智能' && r.planCount === 94));
    }
  }
});

test('the minimum WebView fallback is present offline and uses no scripts', async () => {
  const config = JSON.parse(await readFile(new URL('../capacitor.config.json', import.meta.url), 'utf8'));
  const html = await readFile(new URL(config.server.errorPath, bundle), 'utf8');
  assert.match(html, new RegExp('WebView 或 Chrome 更新到 ' + config.android.minWebViewVersion));
  assert.doesNotMatch(html, /<script\b/i);
});

test('Android delivers every SZU origin/year and all currently named AI education plan rows', async () => {
  const { provinces } = await bundledJson('admissions-db/manifest.json');
  const { byCode } = await bundledJson('major-coverage.json');
  assert.equal(byCode['040117TK'].filter(r => r[1] === 2026).length, 17);
  assert.equal(byCode['040117TK'].reduce((n,r) => n + r[2], 0), 30);
  // 安徽师大校方综合改革表第20条，保留师范方向和选科条件。
  assert.deepEqual(byCode['040117TK'].filter(r=>r[0]==='浙江'), [['浙江',2026,1,['安徽师范大学']]]);
  const ahnu = [];
  const shangqiu = [];
  assert.deepEqual(byCode['040117TK'].filter(r=>r[3].includes('商丘工学院')).map(r=>r.slice(0,3)), [['河南',2026,4],['新疆',2026,1]]);
  let count = 0;
  for (const { province, files } of provinces) {
    for (const year of [2024,2025,2026]) {
      const plans = files.filter(f => f.type === 'plan' && f.year === year);
      const pages = await Promise.all(plans.map(f => bundledJson('admissions-db/' + f.file)));
      const records = pages.flatMap(p => p.records);
      if(province==='浙江'){
        for(const r of records)if(r.schoolName==='安徽师范大学' && r.majorName?.startsWith('人工智能教育')){
          ahnu.push([year,r.majorName,r.planCount,r.category,r.subjectRequirements]);
        }
      }
      const rows = records.filter(r => r.schoolName === '深圳大学');
      for(const r of records)if(r.schoolName==='商丘工学院' && r.majorName==='人工智能教育'){
        shangqiu.push([province,year,r.category,r.planCount]);
      }
      assert.ok(rows.some(r => r.majorName && r.planCount > 0 && r.sourceLocator), province + year);
      count++;
    }
  }
  assert.equal(count, 93);
  assert.deepEqual(ahnu, [[2026,'人工智能教育（师范）',2,'综合改革','不提科目要求']]);
  // 2026 school prospectus, rows 51, 52, 113, including the new Xinjiang entry.
  assert.deepEqual(shangqiu.sort(), [['河南',2026,'历史类',100],['河南',2026,'物理类',16],['新疆',2026,'文史',8]].sort());
});

// Verify the shipped files, not a development input. The two indistinguishable
// 河北音乐学（师范） lines 45 and 46 are not individually attributable.
test('the Android snapshot retains the reviewed Henan University plan rows and campus details', async () => {
  const {provinces, sources} = await bundledJson('admissions-db/manifest.json');
  for (const [name, code, expected, seats] of [['河北',13,46,277],['江西',36,22,140]]) {
    const scope = provinces.find(p => p.province === name);
    const rows = [];
    for (const part of scope.files.filter(f => f.year === 2026 && f.type === 'plan')) {
      const items = await bundledJson('admissions-db/' + part.file);
      rows.push(...items.records.filter(r => r.schoolName === '河南大学'));
    }
    assert.equal(rows.length, expected, name);
    assert.equal(rows.reduce((n,r) => n + r.planCount, 0), seats);
    assert.equal(new Set(rows.map(r => r.id)).size, expected);
    const source = sources.find(s => s.id === 'henu-2026-' + code);
    assert.equal(source.url, 'https://zs.henu.edu.cn/app/jhcx/index.html');
    for (const r of rows) {
      assert.equal(r.sourceId, source.id);
      assert.ok(r.campus && r.duration && r.tuition && r.sourceLocator);
      assert.ok(source.reviewNotes[r.id].text.includes(r.campus));
      assert.equal(r.majorCode, undefined);
    }
    if (name === '河北') {
      const major = rows.find(r => r.majorName === '人工智能');
      assert.deepEqual([major.campus,major.planCount,major.subjectRequirements], ['郑州龙子湖校区',3,'物理+化学']);
      assert.deepEqual(rows.filter(r => r.majorName.startsWith('音乐学')).map(r => r.majorName).sort(),
        ['音乐学（器乐）（师范）','音乐学（声乐）（师范）'].sort());
      assert.ok(source.notes.includes('音乐学') && source.notes.includes('暂缓'));
    } else {
      assert.deepEqual(rows.filter(r => r.groupCode === '508').map(r => r.majorName).sort(),
        ['软件工程（工程智能软件）','软件工程（数智空间）'].sort());
    }
  }
});
