import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { parse } from 'parse5';

const root = new URL('../../', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');

test('the distributed package upgrades the public 4.1.38 APK and matches its download page', async () => {
  const gradle = await read('mobile/android/app/build.gradle');
  const version = JSON.parse(await read('mobile/package.json')).version;
  const lock = JSON.parse(await read('mobile/package-lock.json'));
  const landing = await read('android.html');
  const releases = 'https://github.com/tanghongliang1024-boop/zhaopin/releases';

  assert.match(gradle, /^\s*applicationId "com\.gaojiu\.career"$/m);
  assert.equal(Number(gradle.match(/^\s*versionCode (\d+)$/m)?.[1]), 41, 'versionCode 41 upgrades 4.1.38 (code 40)');
  assert.equal(version, '4.1.39');
  assert.equal(gradle.match(/^\s*versionName "([^"]+)"$/m)?.[1], version);
  assert.equal(await read('dist/android.html'), landing);
  assert.doesNotMatch(landing,/档案推荐|高考档案/);
  assert.match(landing,/高考信息.*选科.*位次/);
  assert.match(landing,/高考信息.*保存高考信息.*定制方案.*模拟填报/);
  assert.match(landing,/取消.*草稿/);
  assert.match(landing,/所属年级.*高考年份/);
  assert.match(landing,/预估分数.*最近.*一分一段.*对应位次.*年级/);
  assert.match(landing,/对应位次.*湖南、湖北、江西普通类 2026/);
  assert.match(landing,/湖南、湖北、江西 2026 可查同分位次/);
  assert.match(await read('mobile/README.md'),/湖南、湖北、江西普通类 2026/);
  assert.match(landing,/可填专业.*加入志愿表.*保存志愿.*志愿表/);
  assert.match(landing,/精简.*详细.*表格/);
  assert.match(landing,/选科要求.*首选物理.*再选不限.*查看计划与来源.*原文/);
  assert.match(await read('mobile/README.md'),/4\.1\.39.*versionCode 41.*4\.1\.38/);
  assert.match(landing,/表格模式.*学费.*左右滑动.*各年/);
  assert.match(landing,/已填专业.*删除专业.*删除志愿/);
  assert.match(landing,/最低分.*最低位次.*比我位次.*等效分.*等效分差/);
  assert.match(landing,/专业组投档.*专业录取.*同分末位.*缺/);
  assert.match(landing,/院校优先.*专业优先.*筛选/);
  assert.match(landing,/专业最低分.*待核.*保存志愿/);
  assert.match(landing,/历年.*选中的文字.*加入志愿表/);
  assert.match(landing,/历年.*查看计划与来源.*阅读位置.*收起/);
  assert.match(landing,/查看计划与来源.*触摸.*键盘.*空格.*展开.*收起/);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  assert.ok(landing.includes('href="' + releases + '/download/android-v' + version + '/gaojiu-v' + version + '.apk"'));
  assert.ok(landing.includes('href="' + releases + '/tag/android-v' + version + '"'));
  assert.ok(landing.includes('V' + version + ' 外测版'));
});

// Read the HTML tree that the browser builds. Comments, text and template
// contents are inert. Relative URLs can name the same file in different ways.
function checkChoices(html,expected,page){
  const scripts=[];
  const entry=new URL(page,'https://example.invalid/zhaopin/');
  function visit(node){
    const attrs=Object.fromEntries((node.attrs??[]).map(a=>[a.name,a.value]));
    if(node.tagName==='base')assert.equal(attrs.href,undefined,'unexpected base URL');
    if(node.tagName==='script'&&attrs.src){
      const src=new URL(attrs.src,entry);
      if(decodeURIComponent(src.pathname).endsWith('/choices.js')){
        assert.equal(node.namespaceURI,'http://www.w3.org/1999/xhtml');
        assert.equal(attrs.type,undefined,'choices must be a classic script');
        assert.equal(attrs.nomodule,undefined,'choices must run in a modern browser');
        assert.equal(attrs.async,undefined,'preserve script order');
        assert.equal('defer' in attrs,page==='index.html','keep the entry loading strategy');
        scripts.push(src.href);
      }
    }
    for(const child of node.childNodes??[])visit(child);
  }
  visit(parse(html));
  assert.deepEqual(scripts,[new URL(expected,entry).href],page+' must load the current choices bundle once');
}

test('both entries refresh the exam dialog script and style and keep the reviewed bundles', async () => {
  const index=await read('index.html');
  assert.equal(await read('dist/index.html'),index);
  // Hash the actual published LF bytes, including when the Windows checkout uses CRLF.
  const tag=async name=>(name.startsWith('voluntary.')?'439-':'438-')+createHash('sha256').update((await read('dist/'+name)).replaceAll('\r\n','\n')).digest('hex').slice(0,12);
  const expectedChoices='choices.js?v='+await tag('choices.js');
  assert.equal(await read('choices.js'),await read('dist/choices.js'));
  for(const page of ['index.html','graduate.html']){
    const html=await read(page);
    assert.equal(await read('dist/'+page),html);
    checkChoices(html,expectedChoices,page);
    const start=page==='index.html'?'<script defer':'<script';
    const element=start+' src="./'+expectedChoices+'"></script>';
    const inert=['<!--'+element+'-->','<template>'+element+'</template>','<textarea>'+element+'</textarea>'];
    const repeated=['./choices.js','././choices.js?v=429','old/../choices.js','%63hoices.js','choic&#101;s.js']
      .map(src=>element+start+' src='+src+'></script>');
    for(const invalid of [...inert,...repeated]){
      assert.throws(()=>checkChoices(invalid,expectedChoices,page),{code:'ERR_ASSERTION'});
    }
  }
  for(const [bundle,version] of [['simulation.js',await tag('simulation.js')],['voluntary.js',await tag('voluntary.js')],['voluntary.css',await tag('voluntary.css')],
    ['admissions.js','438'],['admissions.css',await tag('admissions.css')]]){
    const pattern=bundle.endsWith('.css')?/<link rel="stylesheet" href="\.\/([^"]+)"/g:/<script src="\.\/([^"]+)"/g;
    const links=[...index.matchAll(pattern)].map(m=>m[1]).filter(v=>v.split('?')[0]===bundle);
    assert.deepEqual(links,[bundle+'?v='+version]);
    assert.equal(await read(bundle),await read('dist/'+bundle));
  }
});

test('the download page explains the new admissions lookup and the limits of coverage', async () => {
  const page = await read('dist/android.html');
  for (const term of ['河南大学','音乐学','河北','江西','江汉大学','省重点建设高校','核对日期','浙江','山东','投档表列计划数','宁夏','黑龙江','前50名','萍乡学院','宜春学院','江西和湖南','全国仍有缺项','按招生原名查计划','高职专科','职业本科','2,033','深圳大学', '湖南', '广东', '31 个生源地', '2024 至 2026 年', '人工智能教育', '查询目标院校','综合评价','高考与录取','渭南职业技术学院', '未收录不等于不招生']) {
    assert.ok(page.includes(term), term);
  }
});
