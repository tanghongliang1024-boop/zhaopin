import test from 'node:test';
import assert from 'node:assert/strict';
import { exportRequest } from '../web/documents.js';

test('recognizes an in-app calendar download and preserves its filename', () => {
  assert.deepEqual(exportRequest('blob:https://gaojiu.test/unique', '报名截止.ics', 'https://gaojiu.test'),
    { filename: '报名截止.ics', mime: 'text/calendar' });
});
test('leaves normal links, foreign blobs and other file types to the web platform', () => {
  for (const [url, filename] of [
    ['https://gaojiu.test/jobs', 'job.csv'],
    ['blob:https://other.test/id', 'job.csv'],
    ['blob:https://gaojiu.test/id', 'run.apk'],
  ]) assert.equal(exportRequest(url, filename, 'https://gaojiu.test'), null);
});
