const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const {chromium,expect} = require('@playwright/test');
const {build} = require('esbuild');

async function run() {
  const root = path.resolve(__dirname,'../../..');
  const html = await fs.readFile(path.join(root,'dist/journey.html'),'utf8').catch(()=> '');
  assert.match(html,/<main[^>]+id="journey"/,'学生需要一个可访问的 V4 页面入口');
  const output = await build({
    bundle:true,write:false,platform:'browser',target:'es2022',format:'iife',
    entryPoints:[path.join(__dirname,'journey-v4-fixture.ts')],
  });
  const browser = await chromium.launch({...(process.platform==='win32'?{channel:'chrome'}:{})});
  try {
    const page = await browser.newPage({viewport:{width:320,height:800}});
    page.setDefaultTimeout(5500);
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    await page.route('**/*',async route=>{
      const name=new URL(route.request().url()).pathname;
      if(name==='/journey.html')return route.fulfill({contentType:'text/html; charset=utf-8',body:html});
      if(name==='/journey-v4.js')return route.fulfill({contentType:'text/javascript',body:output.outputFiles[0].text});
      if(name==='/journey-v4.css')return route.fulfill({contentType:'text/css',body:await fs.readFile(path.join(root,'src/modules/journey-ui-v4/web/journey-v4.css'),'utf8')});
      return route.fulfill({contentType:'text/javascript',body:''});
    });
    await page.goto('https://journey.test/journey.html');
    await page.getByRole('heading',{name:'学业与职业规划'}).waitFor();
    await page.getByRole('button',{name:'探索职业与城市'}).click();
    await page.getByLabel('选择职业',{exact:true}).selectOption('school-teacher');
    await expect(page.getByRole('region',{name:'职业资料'})).toContainText('测试试讲材料');
    await expect(page.getByRole('region',{name:'职业资料'}).getByRole('link',{name:'查看职业依据'})).toHaveAttribute('href','https://example.org/teacher');
    await page.getByRole('button',{name:'学期成长',exact:true}).click();
    await expect(page.getByRole('button',{name:'登录后保存个人资料'})).toBeVisible();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'320 像素页面产生水平溢出');
    await page.getByRole('button',{name:'登录后保存个人资料'}).click();
    await page.getByRole('button',{name:'高考与录取',exact:true}).click();
    await page.getByLabel('生源省份',{exact:true}).fill('湖南');
    await page.getByLabel('科类或首选科目').fill('历史');
    await page.getByLabel('想查询的招生专业').fill('汉语言文学');
    await page.getByRole('button',{name:'查询并比较方案'}).click();
    const ranked=page.getByRole('region',{name:'可推荐单位',exact:true});
    await expect(ranked.getByRole('heading',{level:3})).toHaveText(['合成学校甲 · 汉语言文学','合成学校乙 · 汉语言文学']);
    await expect(ranked).toContainText('并列');
    await expect(page.getByRole('region',{name:'就业适配资料不足'})).toContainText('合成缺资料学校');
    await ranked.getByRole('button',{name:'加入方案比较'}).first().click();
    await page.getByLabel('本次选择或放弃其他方案的理由').fill('重视师范课程');
    await page.getByRole('button',{name:'确认并保存决策快照'}).click();
    await expect(page.getByRole('region',{name:'决策历史'})).toContainText('重视师范课程');
    for(const pass of [1,2]){
      await page.getByLabel('实际录取院校').fill('隔离测试师范学院');
      await page.getByLabel('实际录取专业').fill('汉语言文学');
      await page.getByLabel('实际入学年月').fill('2027-09');
      await page.getByRole('button',{name:'确认实际录取'}).click();
      await expect(page.getByRole('region',{name:'录取登记'})).toContainText('隔离测试师范学院');
    }
    const applied=await page.evaluate(()=>window.journeyTest.calls.filter(x=>x.command?.type==='admission.confirm').map(x=>x.command.id));
    assert.equal(new Set(applied).size,1,'重复确认同一录取应沿用同一录取记录标识');
    await page.getByRole('button',{name:'学期成长',exact:true}).click();
    await page.getByLabel('学期名称').fill('2028年春季');
    await page.getByLabel('本人实际专业').fill('汉语言文学');
    await page.getByLabel('目标方向',{exact:true}).selectOption('junior-chinese');
    await page.getByRole('button',{name:'保存学期目标'}).click();
    await page.getByRole('button',{name:'确认加入本学期'}).click();
    await expect(page.getByRole('region',{name:'学期任务'})).toContainText('本学期已确认');
    await page.getByLabel('成果标题').fill('甲学生私有教案');
    await page.getByLabel('本人承担的部分').fill('写了阅读材料和课堂问题');
    await page.getByLabel('验证方法或待核实事项').fill('指导教师现场观察');
    await page.getByRole('button',{name:'保存本人填报的成果'}).click();
    await expect(page.getByRole('region',{name:'我的成果'})).toContainText('甲学生私有教案');
    await page.getByRole('button',{name:'查看本人高考版本'}).click();
    await page.getByRole('checkbox',{name:'专业',exact:true}).check();
    await page.getByRole('button',{name:'同意带入所选字段'}).click();
    const transfers=await page.evaluate(()=>window.journeyTest.calls.filter(x=>x.command?.type==='transfer.apply'));
    assert.deepEqual(transfers.at(-1).command.data.fields,['major']);
    await page.evaluate(()=>window.journeyTest.login('student-B'));
    await expect(page.getByRole('region',{name:'我的成果'})).not.toContainText('甲学生私有教案');
    await page.getByRole('button',{name:'学校与运营',exact:true}).click();
    await expect(page.getByRole('region',{name:'学校与运营',exact:true})).toContainText('没有可用的学校或运营权限');
    await page.getByRole('button',{name:'求职与录用',exact:true}).click();
    await page.getByLabel('求职职业',{exact:true}).selectOption('electrical-automation');
    await page.getByRole('button',{name:'下一页岗位'}).click();
    await expect(page.getByRole('heading',{name:'合成供配电助理 49',exact:true})).toBeVisible();
    await page.getByRole('button',{name:'核对岗位及条款'}).click();
    await page.getByLabel('我的选岗理由').fill('希望有带教轮班');
    await page.getByLabel('当前申请状态').selectOption('已投递');
    await page.getByRole('button',{name:'确认记录这次申请'}).click();
    await expect(page.getByRole('region',{name:'申请进度与主求职岗位'})).toContainText('希望有带教轮班');
    await page.getByLabel('录用岗位名称').fill('机房运维助理');
    await page.getByLabel('录用薪资原文').fill('仅本人可见');
    await page.getByRole('button',{name:'保存录用意向'}).click();
    await expect(page.getByRole('region',{name:'录用比较'})).toContainText('仅本人可见');
    const priorOutcomes=await page.evaluate(()=>window.journeyTest.calls.filter(x=>x.command?.type==='outcome.save').length);
    assert.equal(priorOutcomes,0,'保存录用不应代替本人确认入职');
    await page.getByLabel('本人当前去向').selectOption('employed');
    await page.getByLabel('实际职业').selectOption('electrical-automation');
    await page.getByLabel('最终实际工作城市').selectOption('430100');
    await page.getByRole('button',{name:'本人确认去向'}).click();
    await expect(page.getByRole('button',{name:'撤回本人去向'})).toBeVisible();
    await page.evaluate(()=>window.journeyTest.login('counselor'));
    await page.getByRole('button',{name:'学校与运营',exact:true}).click();
    await page.getByRole('button',{name:'读取授权汇总'}).click();
    await expect(page.getByRole('region',{name:'授权汇总'})).toContainText('人数未达到披露条件');
    assert.equal(await page.getByRole('region',{name:'授权汇总'}).locator('dd').count(),0,'抑制组不得显示人数');
    await page.evaluate(()=>window.journeyTest.login('student-B'));
    await expect(page.getByRole('region',{name:'学校与运营',exact:true})).toContainText('没有可用的学校或运营权限');
    await page.addInitScript(()=>{window.testJourneyFeatures={recommendations:false,transfer:false,notifications:false,schoolReports:false};});
    await page.goto('https://journey.test/journey.html?revision=paused#admissions');
    await expect(page.getByRole('button',{name:'查询并比较方案'})).toHaveCount(0);
    await expect(page.getByRole('region',{name:'决策历史'})).toBeVisible();
    await page.getByRole('button',{name:'探索职业与城市'}).click();
    await expect(page.getByLabel('选择职业',{exact:true})).toBeVisible();
    assert.deepEqual(errors,[]);
    console.log('V4 browser UI: public discovery, 320px, admission snapshots, repeated admission, semester tasks, evidence, transfer, two users and role isolation passed.');
  } finally {await browser.close();}
}
run().catch(error=>{ console.error(error);process.exitCode=1; });
