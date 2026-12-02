import {describe,it,expect} from 'vitest';
import {GROWTH_CATALOG_RELEASES_V2} from '../../src/modules/careers/domain/catalog-v2';
describe('FR-05/06 V2 路径目录来源与发布完整性',()=>{
  it.each(GROWTH_CATALOG_RELEASES_V2)('$version 保持三个职业42地区且各阶段有三职业学习建议', release=>{
    expect(release.catalog.careers).toHaveLength(3);expect(release.catalog.regions).toHaveLength(42);
    expect(release.catalog.version).toBe(release.version);
    expect(release.paths.map(p=>p.phase)).toEqual(['foundation','project','internship','job-search']);
    expect(new Set(release.taskTemplates.map(t=>t.id)).size).toBe(36);
    for(const path of release.paths){
      expect(path.templateIds).toHaveLength(9);
      expect(new Set(path.templateIds.map(id=>release.taskTemplates.find(t=>t.id===id)?.careerId)).size).toBe(3);
    }
    for(const t of release.taskTemplates){
      expect(t.id).not.toContain(release.version);
      expect(t.source.url).toMatch(/^https:\/\//);
      expect(release.catalog.careers.find(c=>c.id===t.careerId)?.requirements.some(r=>r.id===t.requirementId)).toBe(true);
    }
  });
  it('两版本的修订不更换任务语义身份、不原地改前一版',()=>{
    const [oldVersion,newVersion]=GROWTH_CATALOG_RELEASES_V2;
    expect(oldVersion!.taskTemplates.map(t=>t.id)).toEqual(newVersion!.taskTemplates.map(t=>t.id));
    const oldProject=oldVersion!.taskTemplates.find(t=>t.phase==='project')!;
    const newProject=newVersion!.taskTemplates.find(t=>t.id===oldProject.id)!;
    expect(oldProject.description).not.toContain('材料完整也不表示');
    expect(newProject.description).toContain('材料完整也不表示');
  });
});
