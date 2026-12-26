import {test} from 'node:test';
import assert from 'node:assert/strict';
import {subjectError,duplicate,audit} from '../src/modules/admissions/domain/simulation.ts';
for(const region of ['湖南','湖北','江西','广东']){
  test(region+'首选一门再选两门',()=>{
    const check=(...values)=>subjectError(region,'新高考选科',values);
    assert.match(check('物理','历史','生物'),/首选/);
    assert.match(check('地理','化学','生物'),/首选/);
    assert.match(check('物理','地理','地理'),/再选/);
    assert.match(check('历史','生物'),/再选/);
    assert.match(check('历史','生物','地理','化学'),/再选/);
    assert.equal(check('历史','思想政治','地理'),'');
    assert.equal(check('物理','生物','化学'),'');
  });
}
test('3+3 任意三科，技术仅浙江',()=>{
  assert.match(subjectError('北京','新高考选科',['化学','历史']),/3/);
  assert.match(subjectError('北京','新高考选科',['化学','物理','技术']),/3/);
  assert.equal(subjectError('浙江','新高考选科',['历史','物理','技术']),'');
});
test('其他模式不强制分组',()=>{
  assert.equal(subjectError('浙江','新高考选科',['历史','物理','化学']),'');
  assert.equal(subjectError('湖南','尚未确定',[]),'');
});
test('草表按院校、专业、组区分，排除当前条目',()=>{
  const row={id:'a',schoolId:'s',majorId:'m',groupCode:'101'};
  assert.equal(duplicate([row],row),false);
  assert.equal(duplicate([row],{...row,id:'b',groupCode:' 101 '}),true);
  for(const key of ['schoolId','majorId','groupCode'])assert.equal(duplicate([row],{...row,id:'b',[key]:'2'}),false);
  assert.deepEqual(audit([row,{schoolId:'s'}]),{schools:1,majorsPending:1,groupsPending:1});
});
