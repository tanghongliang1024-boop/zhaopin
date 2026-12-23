import {it,expect} from 'vitest'
import {readFileSync} from 'node:fs'
import {readClasses} from '../../scripts/data/bnu-classes.ts'
const text=readFileSync('scripts/data/bnu-classes-evidence.json','utf8')
it('从原表的跨行表头还原四地，取第七列，预科与普通志愿分开',()=>{
 const q=readClasses(text)
 expect(q.records).toHaveLength(24);expect(q.sources).toHaveLength(4)
 expect(q.records[3]).toMatchObject({province:'新疆',category:'理工类',majorName:'化学',planCount:2})
 expect(q.records[4]).toMatchObject({province:'西藏',category:'理工类',admissionType:'内地班（公费师范生）',schoolName:'北京师范大学'})
 expect(q.records[6]?.schoolName).toBe('北京师范大学(珠海校区)')
 expect(q.records[13]?.educationLevel).toBe('预科')
 expect(q.records[23]).toMatchObject({province:'新疆',educationLevel:'普通本科',admissionType:'民族班（普通类）'})
})
for(const [key,disturb]of Object.entries({
 公费:(s:string)=>s.replace('公费师范生','非公费'),名额:(s:string)=>s.replace('"2"','"617"'),
 年份:(s:string)=>s.replace('2026年','2025年'),校区:(s:string)=>s.replace('珠海校区','珠海分校'),
 人群:(s:string)=>s.replace('内地班','普通类'),科类:(s:string)=>s.replace('理工类','文史类'),
 专业:(s:string)=>s.replace('心理学','应用心理学'),生源:(s:string)=>s.replace('新疆','江西'),
 来源:(s:string)=>s.replace('admission.bnu.edu.cn','invalid.example'),摘要:(s:string)=>s.replace('16aa1a8f','16aa1a00')
})){
 it(key+'变动需重审',()=>{const bad=disturb(text);expect(bad).not.toBe(text);expect(()=>readClasses(bad)).toThrow('重新核对')})
}
