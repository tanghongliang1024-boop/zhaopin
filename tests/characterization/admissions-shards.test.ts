import { describe, expect, it, vi } from 'vitest';
import { deferred, loadLegacy } from './legacy-harness';

const manifest = {
  version: 'synthetic-v1', updatedAt: '2026-12-02',
  provinces: [{province: '湖南', years: [2025, 2026], counts: {plan: 1, rank: 1}, files: [
    {file: 'hunan-plan-2026.json', type: 'plan', year: 2026},
    {file: 'hunan-plan-2025.json', type: 'plan', year: 2025},
    {file: 'hunan-rank-2026.json', type: 'rank', year: 2026},
  ]}],
};
const records = [{type: 'plan', year: 2026, schoolName: '<script>synthetic-school</script>', majorName: '测试专业', planCount: 2}];

function view(fetcher: (url: URL) => Promise<unknown>, hash = '#admissions/data?province=湖南&type=plan&year=2026') {
  let markup = '';
  const events = new Map<string, (event: any) => void>();
  const waiters: {needle: string; resolve: (value: string) => void}[] = [];
  const target = {
    isConnected: true,
    get innerHTML() { return markup; },
    set innerHTML(next: string) {
      markup = next;
      for (const waiter of [...waiters]) if (next.includes(waiter.needle)) {
        waiters.splice(waiters.indexOf(waiter), 1); waiter.resolve(next);
      }
    },
    addEventListener(type: string, listener: (event: any) => void) { events.set(type, listener); },
    querySelector: () => null,
  };
  const fetch = vi.fn(fetcher);
  const window = loadLegacy('admissions-facts.js', {fetch, location: {hash}});
  const root = {querySelector: () => target};
  return {target, fetch, events, mount: () => window.GaojiuAdmissionsFacts.mount(root),
    until(needle: string): Promise<string> {
      if (markup.includes(needle)) return Promise.resolve(markup);
      return new Promise(resolve => waiters.push({needle, resolve}));
    },
  };
}
const response = (body: unknown) => ({ok: true, json: async () => body});

describe('legacy admissions: real loader with synthetic source shards', () => {
  it('loads only the selected year/type and safely renders original text', async () => {
    const v = view(async url => response(url.pathname.endsWith('manifest.json') ? manifest : {records}));
    v.mount();
    const markup = await v.until('查询结果');
    expect(v.fetch.mock.calls.map(([url]) => url.pathname)).toEqual(['/admissions-db/manifest.json', '/admissions-db/hunan-plan-2026.json']);
    expect(markup).toContain('&lt;script&gt;synthetic-school&lt;/script&gt;');
    expect(markup).not.toContain('<script>');
    expect(markup).toContain('未提供');
  });

  it('reports a shard failure and retries that shard instead of caching its failure or showing empty success', async () => {
    let shardCalls = 0;
    const v = view(async url => {
      if (url.pathname.endsWith('manifest.json')) return response(manifest);
      if (++shardCalls === 1) return {ok: false, status: 503};
      return response({records});
    });
    v.mount();
    expect(await v.until('数据暂时未加载成功')).toContain('503');
    expect(v.target.innerHTML).not.toContain('当前条件下没有已收录记录');
    const button = {hasAttribute: (name: string) => name === 'data-facts-retry'};
    v.events.get('click')!({target: {closest: (selector: string) => selector === 'button' ? button : null}, stopPropagation() {}});
    await v.until('查询结果');
    expect(shardCalls).toBe(2);
  });

  it('refuses a manifest shard outside its own admissions directory', async () => {
    const unsafe = {...manifest, provinces: [{province: '湖南', files: [{file: '../private.json', type: 'plan', year: 2026}]}]};
    const v = view(async () => response(unsafe));
    v.mount();
    expect(await v.until('数据暂时未加载成功')).toContain('省份数据地址无效');
    expect(v.fetch).toHaveBeenCalledTimes(1);
  });

  it('does not let a late shard response replace a disconnected page', async () => {
    const payload = deferred<unknown>(), started = deferred<void>(), consumed = deferred<void>();
    const v = view(async url => {
      if (url.pathname.endsWith('manifest.json')) return response(manifest);
      started.resolve();
      return {ok: true, json: async () => { const result = await payload.promise; consumed.resolve(); return result; }};
    });
    v.mount();
    await started.promise;
    v.target.isConnected = false;
    v.target.innerHTML = 'replacement page';
    payload.resolve({records});
    await consumed.promise;
    // Drain the resolved promise chain before observing absence of a render; no timed sleep or retry.
    await new Promise<void>(resolve => setImmediate(resolve));
    expect(v.target.innerHTML).toBe('replacement page');
  });
});
