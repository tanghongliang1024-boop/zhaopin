import { describe, expect, it } from 'vitest';
import { regions } from '../../src/modules/regions/domain/catalog.ts';
import { careers, CATALOG } from '../../src/modules/careers/domain/catalog.ts';

// Independent release-scope fixtures, transcribed from the official sources listed
// in docs/data/V1数据来源与缺口.md; never generated from the implementation.
const cities = {
  湖南: '430100:长沙 430200:株洲 430300:湘潭 430400:衡阳 430500:邵阳 430600:岳阳 430700:常德 430800:张家界 430900:益阳 431000:郴州 431100:永州 431200:怀化 431300:娄底',
  湖北: '420100:武汉 420200:黄石 420300:十堰 420500:宜昌 420600:襄阳 420700:鄂州 420800:荆门 420900:孝感 421000:荆州 421100:黄冈 421200:咸宁 421300:随州',
  江西: '360100:南昌 360200:景德镇 360300:萍乡 360400:九江 360500:新余 360600:鹰潭 360700:赣州 360800:吉安 360900:宜春 361000:抚州 361100:上饶',
};

describe('FR-002/004/013: reviewed release catalogs', () => {
  it('contains the exact 36 prefecture-level cities in their provinces', () => {
    expect(regions.filter(r => r.kind === 'city')).toHaveLength(36);
    for (const [province, fixture] of Object.entries(cities)) {
      const expected = fixture.split(' ').sort();
      expect(regions.filter(r => r.province === province && r.kind === 'city')
        .map(r => `${r.code}:${r.name}`).sort()).toEqual(expected);
    }
  });

  it('keeps six supplemental regions at their real administrative levels', () => {
    expect(regions.filter(r => r.kind !== 'city').map(r => [r.code, r.name, r.province, r.kind])).toEqual([
      ['433100', '湘西土家族苗族自治州', '湖南', 'autonomous_prefecture'],
      ['422800', '恩施土家族苗族自治州', '湖北', 'autonomous_prefecture'],
      ['429004', '仙桃市', '湖北', 'direct_city'],
      ['429005', '潜江市', '湖北', 'direct_city'],
      ['429006', '天门市', '湖北', 'direct_city'],
      ['429021', '神农架林区', '湖北', 'forest_district'],
    ]);
    expect(regions).toHaveLength(42);
    expect(new Set(regions.map(r => r.code)).size).toBe(42);
    expect(new Set(regions.map(r => r.name)).size).toBe(42);
    expect(regions.every(r => /^(36|42|43)\d{4}$/.test(r.code))).toBe(true);
  });

  it('uses only unambiguous verified county mappings and never merges near names', () => {
    const aliases = regions.flatMap(r => (r.aliases ?? []).map(alias => [alias, r.code] as const));
    expect(new Set(aliases.map(([alias]) => alias)).size).toBe(aliases.length);
    const owner = (name: string) => aliases.find(([alias]) => alias === name)?.[1];
    expect(owner('浏阳市')).toBe('430100');
    expect(owner('宁乡市')).toBe('430100');
    expect(owner('古丈县')).toBe('433100');
    expect(regions.find(r => r.name === '郴州')?.code).toBe('431000');
    expect(regions.find(r => r.name === '抚州')?.code).toBe('361000');
    expect(regions.find(r => r.name === '荆州')?.code).toBe('421000');
    expect(regions.find(r => r.name === '宜昌')?.code).toBe('420500');
    expect(regions.find(r => r.name === '宜春')?.code).toBe('360900');
    expect(owner('开发区')).toBeUndefined();
  });

  it('publishes exactly the three agreed careers and a reproducible version', () => {
    expect(careers.map(c => [c.id, c.name])).toEqual([
      ['software-development', '软件开发'],
      ['software-testing', '软件测试'],
      ['electrical-automation', '电气自动化'],
    ]);
    expect(CATALOG.version).toBe('growth-2026-12-v1');
    expect(CATALOG.regions).toEqual(regions);
    expect(CATALOG.careers).toEqual(careers);
  });

  it('has globally unique stable learning requirements with actionable explanations', () => {
    const requirements = careers.flatMap(c => c.requirements);
    expect(requirements.map(r => r.id).sort()).toEqual([
      'dev-code', 'dev-project', 'dev-git', 'qa-design', 'qa-bug', 'qa-automation',
      'electrical-drawing', 'electrical-plc', 'electrical-safety',
    ].sort());
    expect(new Set(requirements.map(r => r.id)).size).toBe(requirements.length);
    for (const career of careers) {
      expect(career.requirements.length).toBeGreaterThanOrEqual(3);
      expect(career.requirements.length).toBeLessThanOrEqual(5);
      expect(career.description).toContain('学习');
      for (const requirement of career.requirements) {
        expect(requirement.title.trim().length).toBeGreaterThan(3);
        expect(requirement.description.trim().length).toBeGreaterThan(15);
        expect(Number.isInteger(requirement.priority)).toBe(true);
        expect(requirement.priority).toBeGreaterThanOrEqual(1);
        expect(requirement.priority).toBeLessThanOrEqual(5);
        expect(requirement.description).not.toMatch(/必须持有|必须取得.*证|保证就业/);
      }
    }
  });

  it('has legitimate official source references, not fabricated certification claims', () => {
    const requirements = careers.flatMap(c => c.requirements);
    expect(requirements).toHaveLength(9);
    for (const requirement of requirements) {
      const source = requirement.source;
      const url = new URL(source.url);
      expect(url.protocol).toBe('https:');
      expect(['www.moe.gov.cn', 'jwc.hbsy.cn']).toContain(url.hostname);
      expect(source.title.trim().length).toBeGreaterThan(10);
      expect(source.kind).toBe('official');
      expect(source.checkedAt).toBe('2026-12-02');
    }
    // This checks offline provenance metadata; live URL checks are documented separately.
  });

  it('explains advanced practice as a stage-scoped suggestion, not a student-selected exemption', () => {
    const requirements = careers.flatMap(c => c.requirements);
    for (const id of ['dev-project', 'qa-automation', 'electrical-plc']) {
      expect(requirements.find(r => r.id === id)?.appliesTo).toEqual(['university', 'graduate']);
    }
    expect(requirements.find(r => r.id === 'electrical-safety')?.appliesTo).toBeUndefined();
    expect(requirements.find(r => r.id === 'electrical-plc')?.description).toContain('仿真');
    expect(requirements.find(r => r.id === 'electrical-safety')?.description).toContain('带电');
  });
});
