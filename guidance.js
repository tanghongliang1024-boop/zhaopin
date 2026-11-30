(() => {
  'use strict';
  // A guide belongs to a particular posting or notice. Never reuse it merely
  // because two employers have the same controlling group.
  const noticeGuides = new Map([
    ['https://www.sdgzkg.com/js/f/view-A1006-2125417964673896448.html', {
      materials:['网报限选一个职位。准备电子证件照、身份证件及岗位所需的资格证明，按报名网站提示上传。','按个人情况准备学历学位证明和学信网验证报告；境内应届生尚未取得证书时提交学籍验证报告，境外学历按公告准备留服认证。'],
      assessments:['先进行资格审查和履历评价，再通知入围人员参加笔试、面试。','考试后进行综合考察和体检，随后公示拟聘名单。考试时间、地点另行通知。']
    }],
    ['https://job.hust.edu.cn/zpinfo1/2453002.htm', {
      assessments:['提前批先网申，再进行简历筛选和综合测评。测评后安排签约或发放直通卡。']
    }]
  ]);
  const exercises = [
    {name:'金融财会', match:/财务|会计|审计|审计师|资金|税务|金融|信贷|融资|投资|风控|精算/, questions:[
      ['报表中的一个数字与业务台账对不上，你会怎样找原因？','说明核对口径、追溯凭证和记录调整依据的顺序。'],
      ['讲一次你用数据支持判断的经历。你如何验证自己的结论？','用一组可解释的数据展示分析过程，说清楚假设和风险。']]},
    {name:'软件与数据', match:/软件|程序|算法|人工智能|开发工程师|计算机|信息化|数据|网络|通信|信息安全|后台|前端|架构|AI工程/i, questions:[
      ['选一个你做过的项目。如果用户量增加十倍，你会先测什么？','交代系统目标，选一个可测量的瓶颈，再说明改动前后如何验证。'],
      ['一次上线后用户反馈异常，你如何缩小问题范围？','说明如何复现、看日志、定位变化，并安排回退和复盘。']]},
    {name:'轨道交通', match:/铁路|车务|机务|车辆运用|动车|列车|行车|乘务|接触网|信号设备/, questions:[
      ['交接班时发现记录与现场情况不一致，你会怎样处理？','说清信息核对、按制度报告、记录留痕和交接确认的顺序。'],
      ['举一个在多人协作时防止遗漏关键信息的例子。','说明岗位分工、复诵确认方式，以及你如何检查结果。']]},
    {name:'工程与生产', match:/电气|电力|机械|设备|制造|施工|工程|生产|检修|运维|工艺|质量|试验|技术|勘察|设计院|操作工/, questions:[
      ['生产或施工中某项指标偏离标准，你会先核对哪些信息？','区分现象与原因，说明安全边界、核查步骤和验收标准。'],
      ['讲一次你根据图纸、试验或现场数据改进方案的经历。','说出个人负责的环节，比较改进前后的结果，并解释取舍。']]},
    {name:'市场与运营', match:/营销|市场|销售|运营|产品|客户|商务|品牌|宣传|编辑|媒体|策划/, questions:[
      ['面向一类新客户推广服务，你会如何判断他们的真实需求？','明确目标人群，说明访谈或数据依据，以及如何验证方案。'],
      ['一次活动没有达到预期，你会用哪些指标找到原因？','从触达、参与到转化逐步拆解，说明下一轮只改变哪个变量。']]},
    {name:'科研与实验', match:/研究|研发|科研|实验|博士后|化学|材料|药学|生物/, questions:[
      ['试验结果与预期不一致时，你怎样判断问题出在哪一步？','说明假设、控制变量、重复验证和可追溯的记录。'],
      ['选一个研究项目，怎样向业务同事解释它的用途与局限？','从应用场景出发，说明证据、成本和下一步验证。']]},
    {name:'组织与综合管理',match:/综合|行政|人力|法务|合规|党群|党建|秘书|管理|采购/,questions:[
      ['跨部门任务临近截止，但关键信息还没收到，你会怎样推进？','明确责任人和时间点，并说明升级沟通及结果留痕的办法。'],
      ['讲一次你让一项流程更准确或更高效的经历。','指出原有问题、个人采取的行动和能够验证的结果。']]},
    {name:'岗位经历表达',match:/.*/,questions:[
      ['选一段与你应聘岗位最相关的经历。你亲自做了什么？','用情境、行动和结果组织回答，区分团队成果和自己的贡献。'],
      ['入职后第一次接到不熟悉的任务，你会怎样确认工作标准？','说明会向谁核实要求、如何安排步骤，以及用什么标准交付。']]},
  ];
  const text=(tag,content)=>Object.assign(document.createElement(tag),{textContent:content});
  function group(parent,heading,items,fallback){
    parent.append(text('h4',heading));
    if(!items?.length){parent.append(text('p',fallback));return;}
    const list=document.createElement('ul');for(const item of items)list.append(text('li',item));parent.append(list);
  }
  function mount(host,role,stage,notice){
    if(!host)return;
    host.replaceChildren(text('h3','这个岗位怎么准备'));
    const noticeEvidence=noticeGuides.get(role.source)||{};
    const materials=role.materials||noticeEvidence.materials;
    let assessments=role.assessments||noticeEvidence.assessments;
    if(!assessments&&notice?.url===role.source&&!notice.sourceIsDirectory&&notice.summary){
      const explicit=notice.summary.split(/(?<=[。！？])/).filter(sentence=>/选拔含|招聘流程包括|统一笔试包括/.test(sentence));
      if(explicit.length)assessments=explicit;
    }
    group(host,'公告列明的报名材料',materials,'当前收录内容未列明材料清单。请到岗位原文的报名说明或附件核实。');
    group(host,'公告列明的考核环节',assessments,'当前收录内容未列明考核安排。可在招聘原文查阅选拔程序或后续通知。');
    const sources=new Map();
    if(role.source)sources.set(role.source,'核对这份招聘原文');
    if(role.materialsSource&&!sources.has(role.materialsSource))sources.set(role.materialsSource,'查阅材料要求来源');
    if(role.assessmentsSource&&!sources.has(role.assessmentsSource))sources.set(role.assessmentsSource,'查阅考核安排来源');
    for(const [url,label] of sources){
      const link=text('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.className='companyroles';host.append(link);
    }
    const suggestions=['准备一份针对「'+role.title+'」的简历，用一段课程项目、实习或工作经历说明自己能完成的任务。'];
    if(role.major||role.education)suggestions.push('把自己的'+[role.education?'学历层次':'',role.major?'专业全称':''].filter(Boolean).join('和')+'与岗位条件逐项核对。');
    group(host,'报名准备建议',suggestions);
    const category=exercises.find(x=>x.match.test(role.title))||exercises.at(-1);
    const practice=document.createElement('details');practice.className='tutor-practice';practice.open=stage==='面试';
    practice.append(text('summary',category.name+' · 面试练习'));
    practice.append(text('small','本站模拟练习题'));
    const question=text('p',''),hint=text('p',''),actions=document.createElement('div');
    const reveal=text('button','查看作答思路'),next=text('button','换一道练习');
    reveal.type=next.type='button';reveal.className=next.className='modalbtn';
    let index=0;
    function show(){question.textContent=category.questions[index][0];hint.textContent=category.questions[index][1];hint.hidden=true;reveal.setAttribute('aria-expanded','false');reveal.textContent='查看作答思路';}
    reveal.onclick=()=>{hint.hidden=!hint.hidden;reveal.setAttribute('aria-expanded',String(!hint.hidden));reveal.textContent=hint.hidden?'查看作答思路':'收起作答思路';};
    next.onclick=()=>{index=(index+1)%category.questions.length;show();};
    actions.append(reveal,next);practice.append(question,actions,hint);host.append(practice);show();
  }
  window.JobGuidance={mount};
})();
