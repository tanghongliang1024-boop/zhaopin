import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
it('offers a V4 route from the rendered portal in each identity and from the graduate board',()=>{
  for(const file of ['dist/site-shell.js','dist/index.html','dist/graduate.html']){
    expect(readFileSync(file,'utf8'),file).toContain('./journey.html');
  }
});
