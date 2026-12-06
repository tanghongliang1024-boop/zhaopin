import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

for (const page of ['index.html','journey.html','graduate.html']) {
  test(page + ' starts at registration with business scripts and controls inert', async () => {
    const html = await readFile(new URL('../www/'+page,import.meta.url),'utf8');
    const live = html.replace(/<template id="app-screen">[\s\S]*?<\/template>/, '');
    assert.match(live, /id="app-account-gate"/);
    assert.match(live, /注册账号/);
    assert.doesNotMatch(live, /id="(?:portalApp|journey|v3-results)"|src="[^"]*(?:journey-v4|graduate|site-shell|choices)\.js/);
  });
}
