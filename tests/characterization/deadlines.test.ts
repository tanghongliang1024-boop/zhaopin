import { describe, expect, it } from 'vitest';
import { loadLegacy } from './legacy-harness';

const at = (text: string) => Date.parse(text);
const api = () => loadLegacy('deadlines.js').Deadlines;

describe('legacy recruitment deadlines', () => {
  it('keeps a date-only deadline open through its complete Beijing day', () => {
    const d = api(), role = {deadline: '2026-12-02'};
    expect(d.info(role, at('2026-12-02T23:59:59.999+08:00')).state).toBe('open');
    expect(d.info(role, at('2026-12-03T00:00:00+08:00')).state).toBe('closed');
  });
  it('closes at an explicitly stated time, including 24:00', () => {
    const d = api();
    expect(d.info({deadlineAt: '2026-12-02 09:00'}, at('2026-12-02T08:59:59+08:00')).state).toBe('open');
    expect(d.info({deadlineAt: '2026-12-02 09:00'}, at('2026-12-02T09:00:00+08:00')).state).toBe('closed');
    expect(d.info({deadlineAt: '2026-12-02 24:00'}, at('2026-12-03T00:00:00+08:00')).state).toBe('closed');
  });
  it.each(['2026-02-30', 'not-a-date', '2026-12-02 25:00', ''])('does not roll invalid/missing deadline %s into an open recruitment', deadline => {
    expect(api().info({deadline}, at('2026-01-01T00:00:00+08:00')).state).toBe('unknown');
  });
  it('preserves upcoming, pending and removed states', () => {
    const d = api(), now = at('2026-12-02T08:00:00+08:00');
    expect(d.info({opens: '2026-12-03', deadline: '2026-12-08'}, now).state).toBe('upcoming');
    expect(d.info({sourceStatus: 'pending', deadline: '2026-12-08'}, now).state).toBe('pending');
    expect(d.info({archived: true, deadline: '2026-12-08'}, now).state).toBe('closed');
    expect(d.info({sourceIsDirectory: true, deadline: '2026-12-08'}, now).state).toBe('unknown');
  });
  it('exports Beijing time correctly and escapes calendar text instead of injecting properties', () => {
    const text = api().calendar({deadlineAt: '2026-12-03 17:00', title: '测试\nATTENDEE:evil;值,值', company: '测试单位', source: 'javascript:alert(1)'}, at('2026-12-02T08:00:00+08:00'));
    expect(text).toContain('DTSTART:20261203T090000Z');
    expect(text).toContain('测试\\nATTENDEE:evil\\;值\\,值');
    expect(text).not.toMatch(/\r\nATTENDEE:/);
    expect(text).not.toContain('javascript:');
    expect(text.split('\r\n').every((line: string) => Buffer.byteLength(line, 'utf8') <= 75)).toBe(true);
  });
});
