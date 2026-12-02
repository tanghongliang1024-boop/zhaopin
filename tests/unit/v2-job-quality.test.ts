import { describe, expect, it } from 'vitest';
import { jobQuality } from '../../src/modules/careers/domain/job-quality';

const now = '2026-12-02T04:00:00.000Z';
const sourceUrl = 'https://example.org/recruit/123';
describe('FR-10 招聘资料的核验时效不等于招聘状态', () => {
  it('只按真实核验时间判断，不把发布日当核验日', () => {
    expect(jobQuality({ sourceUrl, publishedAt: '2026-12-02' }, now).freshness).toBe('unknown');
  });
  it('30天边界包含当天，31天需重新核对', () => {
    expect(jobQuality({ sourceUrl, verifiedAt: '2026-11-02' }, now).freshness).toBe('current');
    expect(jobQuality({ sourceUrl, verifiedAt: '2026-11-01' }, now).freshness).toBe('stale');
  });
  it.each(['2026-12-03', '2026-02-30', '今天', '', '2026-12-02T20:00:00Z'])('拒绝无效或未来核验时间 %s', verifiedAt => {
    expect(jobQuality({ sourceUrl, verifiedAt }, now).freshness).toBe('unknown');
  });
  it('不同UTC日期按北京时间核对日期精度', () => {
    expect(jobQuality({ sourceUrl, verifiedAt: '2026-12-03' }, '2026-12-02T17:00:00Z').freshness).toBe('current');
  });
  it.each(['javascript:alert(1)', 'https://user:secret@example.org/jobs', '/jobs', ''])('不把不安全或缺失来源链接标为已核验 %s', url => {
    const result=jobQuality({ sourceUrl:url, verifiedAt:'2026-12-02' },now);
    expect(result.freshness).toBe('unknown');
    expect(result.issues).toContain('source_missing_or_invalid');
  });
  it('旧资料仍无权宣告岗位关闭，也无权宣告现在可以投递', () => {
    const result=jobQuality({ sourceUrl, verifiedAt:'2025-01-01' },now);
    expect(result.freshness).toBe('stale');
    expect(result).not.toHaveProperty('status');
    expect(result.explanation).toContain('不代表招聘结束');
  });
  it('无效评估时间和阈值明确报错，不悄悄用系统实时钟', () => {
    expect(()=>jobQuality({sourceUrl},'bad')).toThrow();
    expect(()=>jobQuality({sourceUrl},now,-1)).toThrow();
  });
});
