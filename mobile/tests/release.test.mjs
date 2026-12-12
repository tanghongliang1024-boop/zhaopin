import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../../', import.meta.url);
const read = name => readFile(new URL(name, root), 'utf8');

test('the distributed package upgrades the public 4.1.2 APK and matches its download page', async () => {
  const gradle = await read('mobile/android/app/build.gradle');
  const version = JSON.parse(await read('mobile/package.json')).version;
  const lock = JSON.parse(await read('mobile/package-lock.json'));
  const landing = await read('android.html');
  const releases = 'https://github.com/tanghongliang1024-boop/zhaopin/releases';

  assert.match(gradle, /^\s*applicationId "com\.gaojiu\.career"$/m);
  assert.ok(Number(gradle.match(/^\s*versionCode (\d+)$/m)?.[1]) > 4, 'versionCode must allow upgrading 4.1.2');
  assert.equal(version, '4.1.3');
  assert.equal(gradle.match(/^\s*versionName "([^"]+)"$/m)?.[1], version);
  assert.equal(await read('dist/android.html'), landing);
  assert.equal(lock.version, version);
  assert.equal(lock.packages[''].version, version);
  assert.ok(landing.includes('href="' + releases + '/download/android-v' + version + '/gaojiu-v' + version + '.apk"'));
  assert.ok(landing.includes('href="' + releases + '/tag/android-v' + version + '"'));
  assert.ok(landing.includes('V' + version + ' 外测版'));
});
