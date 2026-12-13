import {expect,it} from 'vitest';
import {careers,pilotSources,resolveCareer} from '../../src/modules/career-atlas-v4';

// Editorial review matrix keyed by stable identity. Each row binds an entry skill and a
// verifiable work product, so swapping two paths with the same number of tasks must fail.
const anchors=`software-development 输入 程序
software-testing 需求 复现
data-analysis 指标 数据表
ai-application 复核 演示
ai-evaluation 评分 误差
ml-engineer 训练 实验
ai-inference 延迟 吞吐
ai-product 需求 原型
ai-label 标签 质检
electrical-automation 原理图 仿真
embedded-software 接口 固件
process-engineer 工序 试制
quality-engineer 检验 验证
equipment-repair 部件 工单
robot-maintenance 报警 调试
cnc-operator 公差 试件
fitter 装配 精度
welder 焊接 工件
auto-mechanic 故障 工单
rail-maintenance 车辆 复测
hvac-service 温度 曲线
procurement 规格 供应商
logistics-dispatch 运力 调度
ecommerce 成交 分析
foreign-trade 贸易 报价
accountant 会计 对账
nurse 护理 交接
eldercare 需求 照护
food-testing 样品 复核
visual-design 视觉 样稿
data-engineer 主键 血缘
software-implementation 需求 验收
hardware-engineer 原理图 测量
mechanical-design 制图 模型
power-system-operations 接线图 交接
environment-monitoring 采样 质控
construction-cost 计价 单价
production-planner 产能 排程
technical-sales 规格 演示
audit-assistant 抽样 底稿
hr-specialist 甄选 招聘
rehab-therapist 功能 复评
school-teacher 阅读 试讲
kindergarten-teacher 儿童 试教
social-worker 意愿 转介
industrial-design 制造 原型
video-producer 镜头 脚本
agri-extension 地块 田间
food-rd 原料 配方
rail-station 站务 交班
hotel-front-desk 预订 房态
embodied-robotics 场景 示教
industrial-vision 成像 样件
additive-manufacturing 模型 切片
ndt-inspector 检测 样件
datacenter-operations 机位 告警
storage-station 储能 巡检
charging-maintenance 供电 工单
connected-vehicle-test 工况 日志
smart-building 楼宇 联动
water-facilities 设施 巡查
legal-assistant 争议 证据
content-editor 事实 修订
museum-guide 展品 讲解
market-research 抽样 匿名
bank-service 身份 模拟
translator 语域 译稿
clinical-doctor 症状 病例
lab-technologist 标本 质控
pharmacist 药品 审核
sports-instructor 运动 训练
chemical-control 仪表 趋势
textile-inspector 抽样 检验
pharma-production 制剂 偏差
animal-health 群体 防疫
tour-planner 合同 行程
research-assistant 复现 索引
survey-technician 坐标 外业
stage-lighting 灯具 预演
relic-restorer 材料 模拟件`.split('\n').map(line=>line.split(' ') as [string,string,string]);

it('M02 ties all four actions and work products to each reviewed path, without making a teaching standard a recruitment requirement',()=>{
  expect(anchors).toHaveLength(80);
  expect(anchors.map(a=>a[0]).sort()).toEqual(careers.map(c=>c.id).sort());
  for(const [id,skill,work] of anchors){
    const career=resolveCareer(id)!;
    expect(career.requirement,id).toContain(skill);
    expect(career.evidence,id).toContain(work);
    expect(career.sourceTitle,id).toContain('教学标准');
    expect(career.sourceUrl,id).toMatch(/^https:\/\/(www\.)?moe\.gov\.cn\//);
    expect(career.tasks.map(t=>t.phase),id).toEqual(['foundation','project','internship','job']);
    expect(career.tasks[0]!.action,id).toContain(skill);
    expect(career.tasks[1]!.deliverable,id).toContain(work);
    expect(career.tasks[2]!.deliverable,id).toContain('带教');
    expect(career.tasks[3]!.deliverable,id).toContain(work);
  }
});

it.each([
  ['cx.mem.gov.cn','electrical-automation equipment-repair robot-maintenance welder rail-maintenance hvac-service power-system-operations datacenter-operations storage-station charging-maintenance smart-building chemical-control stage-lighting'],
  ['cnse.samr.gov.cn','welder ndt-inspector'],
  ['zwfw.nhc.gov.cn','clinical-doctor nurse'],
  ['sportosta.org.cn','sports-instructor'],
  ['jszg.edu.cn','school-teacher kindergarten-teacher'],
  ['21wecan.com','rehab-therapist pharmacist lab-technologist'],
  ['app.gjzwfw.gov.cn','pharmacist']
])('M02 directs applicable qualifications to their own source and time of verification (%s)',(host,roles)=>{
  const missing=roles!.split(' ').filter(id=>{
    const career=resolveCareer(id)!;
    return !career.qualificationSources.some(s=>new URL(s.url).hostname.split('.').slice(-host!.split('.').length).join('.')===host&&s.scope&&s.checkedAt)||
      !/时点|时间|日期|报名|上岗|取证/.test(career.qualification);
  });
  expect(missing).toEqual([]);
});
it('M02 checks both pilots against the schools and the dated Changsha notices',()=>{
  expect(pilotSources).toContainEqual(expect.objectContaining({careerId:'school-teacher',school:'湖南师范大学',majorCode:'050101',sourceUrl:'https://news.hunnu.edu.cn/info/1009/70049.htm'}));
  expect(pilotSources).toContainEqual(expect.objectContaining({careerId:'electrical-automation',school:'湖南机电职业技术学院',majorCode:'460306',sourceUrl:'https://www.hnjdzy.edu.cn/dianqigc/contents/1275/43.html'}));
  expect(pilotSources).toContainEqual(expect.objectContaining({careerId:'school-teacher',regionCode:'430100',jobCode:'62024',publishedAt:'2025-10-16',professionalDirectory:'该批公告附件5《学科专业目录汇编》'}));
  expect(pilotSources).toContainEqual(expect.objectContaining({careerId:'electrical-automation',regionCode:'430100',kind:'enterprise',opensAt:'2026-09-14',closesAt:'2027-07-01',employer:'中机国际工程设计研究院有限责任公司'}));
});
