import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { execFileSync } from 'node:child_process';

const root = new URL('../../', import.meta.url);
const bundle = new URL('mobile/android/app/src/main/assets/public/', root);
const tracked = execFileSync('git', ['ls-files', '-z', '--', 'dist'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);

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

test('the minimum WebView fallback is present offline and uses no scripts', async () => {
  const config = JSON.parse(await readFile(new URL('../capacitor.config.json', import.meta.url), 'utf8'));
  const html = await readFile(new URL(config.server.errorPath, bundle), 'utf8');
  assert.match(html, new RegExp('WebView 或 Chrome 更新到 ' + config.android.minWebViewVersion));
  assert.doesNotMatch(html, /<script\b/i);
});
