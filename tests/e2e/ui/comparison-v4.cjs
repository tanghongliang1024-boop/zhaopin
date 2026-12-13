const {chromium,expect}=require('@playwright/test');
const {build}=require('esbuild');
const assert=require('node:assert/strict');

const base='https://sample.test/';
const plan={sourceId:'plan',province:'湖南',year:2026,batch:'普通本科',category:'物理',level:'major',
  majorName:'电气工程',schoolName:'合成学校',subjectRequirements:'物理+化学',id:'unit',type:'plan'};
const files=['plan','2023','2024','2025'];
const tables={
  'manifest.json':{sources:files.map(id=>({id,url:'https://example.org/'+id})),provinces:[{province:'湖南',
    files:files.map(id=>({type:id==='plan'?'plan':'admission',year:id==='plan'?2026:Number(id),file:id+'.json'}))}]},
  'plan.json':{records:[plan,{...plan,id:'wrong',subjectRequirements:'物理+生物',schoolName:'选科冲突学校'},
    {...plan,id:'short',schoolName:'缺少资料学校'},{...plan,id:'unknown',schoolName:'选科未明学校',subjectRequirements:'另有要求'}]}
};
for(const [y,minRank] of [[2023,9000],[2024,10000],[2025,12000]])tables[y+'.json']={records:[{...plan,id:'history'+y,type:'admission',year:y,minRank,sourceId:String(y)}]};

(async()=>{
  const output=await build({entryPoints:[__dirname+'/comparison-v4-fixture.ts'],bundle:true,write:false,platform:'browser',target:'es2022'});
  const browser=await chromium.launch({channel:'chrome'});
  try {
    const page=await browser.newPage({viewport:{width:320,height:800},serviceWorkers:'block'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
    await page.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(u.origin!==new URL(base).origin||route.request().method()!=='GET')return route.abort();
      const name=u.pathname.slice(1);
      if(name==='journey-v4.js')return route.fulfill({body:output.outputFiles[0].text,contentType:'text/javascript'});
      if(name==='journey.html'||name==='journey-v4.css')return route.fulfill({path:'dist/'+name});
      if(name.startsWith('admissions-db/'))return route.fulfill({json:tables[name.split('/').at(-1)]});
      return route.fulfill({body:'',contentType:'text/javascript'});
    });
    await page.goto(base+'journey.html');
    await page.getByRole('button',{name:'高考与录取',exact:true}).click();
    const field=name=>page.locator('form[data-form="ad-search"] [name="'+name+'"]');
    for(const [name,value] of Object.entries({province:'湖南',subjectGroup:'物理',major:'电气',subjects:'物理、化学',year:'2026'}))await field(name).fill(value);
    const compareButton=page.getByRole('button',{name:'查询并比较方案'});
    await field('major').fill('');
    await field('school').fill('  合成学校  ');
    await compareButton.click();
    await expect(page.getByRole('heading',{name:'合成学校 · 电气工程',exact:true})).toBeVisible();
    assert.equal(await page.getByText(/选科冲突学校/).count(),0);
    assert.equal(await field('major').inputValue(),'');
    for(const empty of ['','  ']){
      await field('school').fill(empty);
      await field('major').fill(empty);
      await compareButton.click();
      await expect(page.getByText('请至少填写院校名称或招生专业。',{exact:true})).toBeVisible();
      await expect(page.getByRole('heading',{name:'合成学校 · 电气工程',exact:true})).toBeVisible();
    }
    await field('school').fill('');
    await field('major').fill('电气');
    await field('region').selectOption('1');
    await page.getByText('历年可比位次与偏好权重',{exact:true}).click();
    for(const n of [1,2,3])await field('rankYear'+n).fill('10000');
    const submit=async()=>{
      await page.getByRole('button',{name:'查询并比较方案'}).click();
      await expect(page.getByRole('heading',{name:'合成学校 · 电气工程',exact:true})).toBeVisible();
    };
    await submit();
    // The previous school-only result has the same heading. Wait for the
    // additional school that appears only in this broader major search.
    await expect(page.getByRole('region',{name:'条件不符',exact:true})).toContainText('选科冲突学校');
    const ranked=page.getByRole('region',{name:'可推荐单位',exact:true});
    const run=async(name,check)=>{try{await check();console.log(name+' passed')}catch(e){console.error(name+' failed: '+e.message.slice(0,330));process.exitCode=1}};
    await run('A02 score, eligibility and independent history',async()=>{
      assert.equal(await ranked.count(),1);
      assert.deepEqual(await ranked.getByRole('heading',{level:3}).allTextContents(),['合成学校 · 电气工程']);
      assert.match(await ranked.innerText(),/78\.5/);
      assert.match(await ranked.innerText(),/历史偏稳/);
      assert.match(await ranked.innerText(),/2024、2025/);
      const excluded=page.getByRole('region',{name:'条件不符',exact:true});
      assert.match(await excluded.innerText(),/选科冲突学校/);
      assert.equal(await excluded.getByRole('button',{name:'加入方案比较'}).count(),0);
      const unknown=page.getByRole('region',{name:'招生条件待核实',exact:true});
      assert.match(await unknown.innerText(),/选科未明学校/);
      for(const year of [2023,2024,2025])assert.equal(await ranked.locator('a[href="https://example.org/'+year+'"]').count(),1);
      await ranked.getByText('查看分项与权重').click();
      for(const label of ['职业 · 25%','城市 · 20%','院校专业 · 40%','风险修正 · 15%'])assert.ok((await ranked.innerText()).includes(label));
      await page.getByText('历年可比位次与偏好权重',{exact:true}).click();
      await field('rankYear3').fill('');
      await submit();
      await expect(ranked).toContainText('无法分层');
      assert.match(await ranked.innerText(),/78\.5/);
      await page.getByText('历年可比位次与偏好权重',{exact:true}).click();
      await field('weight-mode').selectOption('balanced');
      await submit();
      await expect(ranked.locator('dt:has-text("就业适配") + dd')).toHaveText('75');
      await expect(ranked).toContainText('无法分层');
    });
    await run('A02 missing evidence',async()=>{
      const region=page.getByRole('region',{name:'就业适配资料不足',exact:true});
      assert.match(await region.innerText(),/缺少资料学校/);
      await region.getByText('查看分项与权重').first().click();
      assert.match(await region.innerText(),/薪资.*政策/);
      assert.doesNotMatch(await region.innerText(),/78\.5/);
    });
    await page.getByRole('button',{name:'探索职业与城市'}).click();
    const city=page.getByLabel('目标城市',{exact:true});
    const other=page.getByLabel('对照城市',{exact:true});
    await city.selectOption('1');await other.selectOption('2');
    const compare=page.getByRole('region',{name:'城市对照'});
    await run('A05 one position, two cities',async()=>{
      const body=await compare.innerText();
      assert.equal((body.match(/至少 1/g)||[]).length,2);
      assert.equal((body.match(/未达到可比样本门槛/g)||[]).length,2);
      assert.equal((body.match(/缺同批人数或名额/g)||[]).length,2);
      assert.match(body,/全国.*当前开放.*去重.*1 条/);
      assert.match(body,/近90天可用税前月薪样本/);
      assert.doesNotMatch(body,/近 90 天核验的全国/);
    });
    await other.selectOption('');
    for(const [code,label] of [['3','本站已核验 0 条'],['4','部分盘点'],['5','未盘点'],['6','暂不可读']]){
      await city.selectOption(code);
      await run('A05 '+label,async()=>{
        const text=await compare.innerText();
        assert.ok(text.includes(label),text.slice(0,145));
        if(code!=='3')assert.doesNotMatch(text,/已核验 0 条/);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      });
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
