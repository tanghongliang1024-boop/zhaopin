import { execFileSync } from 'node:child_process';
import { copyFile, cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = fileURLToPath(new URL('./www/', import.meta.url));
const files = execFileSync('git', ['ls-files', '-z', '--', 'dist/'], {
  cwd: root, encoding: 'utf8',
}).split('\0').filter(Boolean);
const pages = ['dist/index.html', 'dist/journey.html', 'dist/graduate.html'];
for (const entry of pages) {
  if (!files.includes(entry)) throw new Error('Missing V4 entry point ' + entry);
}

await rm(output, { recursive: true, force: true });
for (const path of files) {
  const target = join(output, path.slice('dist/'.length));
  await mkdir(dirname(target), { recursive: true });
  if (pages.includes(path)) {
    const html = await readFile(join(root, path), 'utf8');
    if (!html.includes('</body>')) throw new Error('Missing body in ' + path);
    await writeFile(target, html.replace('</body>', '<script type="module" src="./mobile/main.js"></script></body>'));
  } else {
    await copyFile(join(root, path), target);
  }
}
await cp(new URL('./web/', import.meta.url), join(output, 'mobile'), { recursive: true });
console.log('Prepared ' + files.length + ' tracked V4 files for mobile.');
