(() => {
  'use strict';

  const families = [
    {id:'finance', name:'金融财会', words:/财务|财会|会计|审计|税务|金融|信贷|融资|投资|风控|精算|财经|柜员|理赔|追偿|风险管理|固定收益|FICC/i},
    {id:'electrical', name:'电工电气', words:/电工|电气|电力系统|输变电|变电|继电|配电|电机学|高电压|接触网/},
    {id:'software', name:'软件与数据', words:/软件|程序|算法|计算机|人工智能|数据|信息安全|网络安全|信息化|开发工程师|前端|后端|系统开发/},
    {id:'communications', name:'通信', words:/通信|通讯|电子信息|无线|信号处理/},
    {id:'mechanical', name:'机械', words:/机械|机电|车辆|工艺|制造|设备检修/},
    {id:'editorial', name:'新闻出版', words:/编辑|出版|新闻|采编|文案|语言文学|中文|英语|日语|宣传|编目/},
    {id:'law', name:'法务', words:/法务|法律|法学|合规/},
    {id:'management', name:'综合管理', words:/管理|行政|人力资源|党群|党建|秘书|文秘|综合类|综合岗/},
    {id:'marketing', name:'市场运营', words:/市场|销售|营销|运营|产品|商务|策划|客户服务/},
    {id:'civil', name:'土木工程', words:/土木|建筑|桥梁|道路|隧道|测绘|勘测|施工|工程管理|工程造价/},
    {id:'chemical', name:'化工', words:/化工|化学|炼油|石油工程|材料|地质|采矿|冶金/}
  ];
  // Each alias names a specific group. Industry or province alone never establishes a match.
  const groups = [
    ['国家电网', ['国家电网','国网']],
    ['南方电网', ['中国南方电网','南方电网','广东电网','广西电网','云南电网','贵州电网','海南电网']],
    ['中国移动', ['中国移动','海南移动']],
    ['中国电信', ['中国电信']],
    ['中国联通', ['中国联合网络通信','中国联通']],
    ['中国石油', ['中国石油天然气','中国石油集团','中国石油']],
    ['中国石化', ['中国石油化工','中国石化','中石化']],
    ['中国人民保险', ['中国人民保险','中国人民财产保险','中国人保','人保财险']],
    ['中国出口信用保险', ['中国出口信用保险','中国信保']],
    ['中国银行', ['中国银行']],
    ['中国农业银行', ['中国农业银行']],
    ['中国农业发展银行', ['中国农业发展银行']],
    ['中国工商银行', ['中国工商银行']],
    ['中国建设银行', ['中国建设银行']],
    ['交通银行', ['交通银行']],
    ['中国邮政储蓄银行', ['中国邮政储蓄银行','中国邮储银行','邮政储蓄银行']],
    ['国家开发银行', ['国家开发银行']],
    ['中国进出口银行', ['中国进出口银行']],
    ['中信银行', ['中信银行']],
    ['浦发银行', ['上海浦东发展银行','浦发银行']],
    ['南京银行', ['南京银行']],
    ['徽商银行', ['徽商银行']],
    ['江苏银行', ['江苏银行']],
    ['广发银行', ['广发银行']],
    ['天津银行', ['天津银行']],
    ['中国出版集团', ['中国出版集团','人民文学出版社','中华书局','商务印书馆','华文出版社','东方出版中心','新华书店总店','中国图书进出口','中国出版传媒商报','天天出版社']],
    ['外研社', ['外语教学与研究出版社','北京外研在线']],
    ['西部机场集团', ['西部机场集团']],
    ['中国国际金融', ['中国国际金融']]
  ];
  const taskIds = ['read-notice', 'practice', 'review'];
  const normalize = value => String(value || '').replace(/[\s（）()·]/g, '').replace(/(?:股份有限公司|有限责任公司|有限公司|总公司|公司)$/, '');
  const entityNames = role => [role.unit,role.company,role.listedBy,role.name,role.parent].filter(value => typeof value === 'string' && value.trim());
  const mainEntity = role => {
    const unit = (role.unit || '').split(' · ')[0].trim();
    return /公司|银行|出版社|书局|集团|总店|分行|厂/.test(unit) ? unit : role.company;
  };
  function groupOf(names) {
    const matches = groups.flatMap(([name, aliases]) => aliases.filter(alias => names.some(value => alias === '国网' ? normalize(value).startsWith(alias) : normalize(value).includes(normalize(alias)))).map(alias => ({name,length:alias.length})));
    return matches.sort((a,b) => b.length - a.length)[0]?.name || '';
  }
  function directions(text) {
    const found = families.filter(family => family.words.test(text || ''));
    return found.length > 1 ? found.filter(family => family.id !== 'management') : found;
  }
  function directionOf(role) {
    const title = directions(role.title);
    const found = title.length ? title : directions(role.major);
    return found.length === 1 ? found[0] : {id:'unknown',name:'岗位方向待确认'};
  }
  function safeUrl(value) {
    try {
      const url = new URL(value);
      return ['https:','http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }
  function matchingGuide(guide, role, group, direction) {
    if (!safeUrl(guide.url)) return false;
    if (guide.sourceUrls?.length) {
      const source = safeUrl(role.source || role.url);
      return Boolean(source) && guide.sourceUrls.some(url => safeUrl(url) === source);
    }
    const names = entityNames(role);
    const aliases = guide.companyAliases || [];
    const identityMatches = aliases.some(alias => names.some(name => normalize(name) === normalize(alias))) ||
      (guide.scope === 'group' && group && groupOf(aliases) === group);
    if (!identityMatches) return false;
    if (guide.jobFamilies?.length && !guide.jobFamilies.includes(direction.id)) return false;
    if (guide.region) {
      const province = [role.location,...(role.workProvinces || []),mainEntity(role)].filter(Boolean).join(' ');
      if (!province.includes(guide.region)) return false;
    }
    return true;
  }
  function match(role) {
    const names = entityNames(role);
    const entity = normalize(mainEntity(role));
    const group = groupOf(names);
    const direction = directionOf(role);
    const recommendations = [], otherPapers = [];
    for (const paper of window.GaojiuExamPapers || []) {
      const sameUnit = entity && entity === normalize(paper.company);
      const sameGroup = group && group === groupOf([paper.company]);
      if ((!sameUnit && !sameGroup) || !safeUrl(paper.url)) continue;
      const paperDirections = directions(paper.title.replace(paper.company || '', ''));
      const sameDirection = direction.id !== 'unknown' && paperDirections.some(item => item.id === direction.id);
      const general = !paperDirections.length;
      const recommendation = {
        paper,
        score:sameDirection ? (sameUnit ? 100 : 70) : (sameUnit ? 40 : 20),
        reason:(sameUnit ? '同一招聘单位' : '同属' + group) + '，' + (sameDirection ? '题目方向涉及' + direction.name : general ? '题名未注明专业方向，请核对卷内内容' : '用于了解同集团其他岗位的考试内容'),
        sameUnit, sameDirection
      };
      if (sameDirection || general) recommendations.push(recommendation);
      else otherPapers.push(recommendation);
    }
    const sort = (a,b) => b.score - a.score || Number(b.paper.year) - Number(a.paper.year) || a.paper.title.localeCompare(b.paper.title,'zh-CN');
    recommendations.sort(sort);
    otherPapers.sort(sort);
    const guides = (window.GaojiuExamGuides || []).filter(guide => matchingGuide(guide,role,group,direction));
    return {recommendations,otherPapers,guides,direction,group};
  }

  const node = (tag, value, className) => {
    const element = document.createElement(tag);
    if (value !== undefined) element.textContent = value;
    if (className) element.className = className;
    return element;
  };
  function link(label, url) {
    const element = node('a',label,'ep-link');
    element.href = safeUrl(url);
    element.target = '_blank';
    element.rel = 'noopener noreferrer';
    return element;
  }
  function button(label, action, primary = false) {
    const element = node('button',label,primary ? 'ep-primary' : 'ep-secondary');
    element.type = 'button';
    element.onclick = action;
    return element;
  }
  function section(title) {
    const element = node('section',undefined,'ep-section');
    element.append(node('h3',title));
    return element;
  }
  let dialog, body, activeRole, returnFocus, heading;
  function close() {
    if (dialog?.open) dialog.close();
  }
  function openPapers(mode) {
    const role = activeRole;
    const options = {mode,returnToPrep:role};
    if (mode === 'archive') options.query = '';
    close();
    window.openGaojiuPapers?.(options);
  }
  function paperCard(item) {
    const {paper,reason} = item;
    const card = node('article',undefined,'ep-paper');
    card.append(node('p',[paper.year + ' 年',paper.kind,paper.region].filter(Boolean).join(' · '),'ep-meta'),node('h4',paper.title),node('p',reason,'ep-reason'));
    if (paper.note) card.append(node('p',paper.note));
    card.append(node('p','来源 ' + paper.source,'ep-meta'));
    card.append(link(paper.linkLabel || '查看试卷原文',paper.url));
    if (safeUrl(paper.verificationUrl)) card.append(link('查看来源标注',paper.verificationUrl));
    return card;
  }
  function render() {
    if (!activeRole || !body) return;
    const role = activeRole;
    const record = window.Tracker?.get(role);
    const result = match(role);
    const noWrittenExam = result.guides.some(guide => guide.writtenExam === false);
    heading.textContent = noWrittenExam ? '准备材料与面试' : '准备笔试';
    body.replaceChildren();
    const overview = node('section',undefined,'ep-overview');
    overview.append(node('h3',role.title || '招聘岗位'),node('p',mainEntity(role) || role.company || '用人单位待核实'));
    overview.append(node('p',[role.location || '工作地点待核实',result.direction.name].join(' · '),'ep-meta'));
    if (role.archived) overview.append(node('p','该岗位已离开当前招聘库，以下采用投递时保存的岗位信息。','ep-meta'));
    if (record?.writtenAt) overview.append(node('p','已记录笔试时间 ' + record.writtenAt.replace('T',' ') + '（北京时间）','ep-time'));
    else overview.append(node('p',noWrittenExam ? '考核安排见本次公告和后续通知。' : '笔试时间尚未记录，可在岗位的投递进度中补充。','ep-meta'));
    body.append(overview);

    const notice = section('核对本次考试安排');
    if (noWrittenExam) notice.append(node('p','这批招聘公告未列笔试环节。请按原文准备材料评价和面试，具体安排以招聘单位后续通知为准。','ep-reason'));
    const assessments = Array.isArray(role.assessments) ? role.assessments.filter(value => typeof value === 'string') : [];
    if (assessments.length) {
      const list = node('ul');
      for (const value of assessments) list.append(node('li',value));
      notice.append(list);
      if (safeUrl(role.assessmentsSource)) notice.append(link('查看考核安排来源',role.assessmentsSource));
    } else if (!noWrittenExam) notice.append(node('p','当前岗位资料未列明笔试科目。先查看招聘原文和收到的笔试通知，确认考试形式、科目及时间。'));
    if (safeUrl(role.source || role.url)) notice.append(link('打开本岗位招聘原文',role.source || role.url));
    if (safeUrl(role.attachment)) notice.append(link('查看岗位附件',role.attachment));
    body.append(notice);

    if (result.guides.length) {
      const official = section('已核实的招聘考试资料');
      for (const guide of result.guides) {
        const card = node('article',undefined,'ep-paper');
        card.append(node('h4',guide.title));
        if (guide.cohort) card.append(node('p','适用届别 ' + guide.cohort,'ep-meta'));
        const roleYear = /(20\d{2})届/.exec(role.batch || '')?.[1] || /20\d{2}/.exec(role.batch || '')?.[0];
        const guideYear = /(20\d{2})届/.exec(String(guide.cohort || ''))?.[1] || /20\d{2}/.exec(String(guide.cohort || ''))?.[0];
        if (roleYear && guideYear && roleYear !== guideYear) card.append(node('p','这份资料对应其他届别，可用于了解考试范围。本岗位适用要求请核对本次公告。','ep-meta'));
        if (guide.summary) card.append(node('p',guide.summary));
        if (guide.subjects?.length) card.append(node('p','公告列明的内容为' + guide.subjects.join('、') + '。'));
        if (guide.sourceLabel) card.append(node('p','来源 ' + guide.sourceLabel,'ep-meta'));
        card.append(link('查看发布原文',guide.url));
        if (guide.verifiedAt) card.append(node('p','最近核验 ' + guide.verifiedAt,'ep-meta'));
        official.append(card);
      }
      body.append(official);
    }

    const papers = section(noWrittenExam ? '自选拓展练习资料' : '与这个岗位相关的试卷');
    papers.append(node('p','按招聘单位、所属集团及岗位方向筛选。卷面年份和回忆范围见各套说明，本次考试要求以本次招聘公告和笔试通知为准。','ep-meta'));
    if (result.recommendations.length) {
      for (const item of result.recommendations.slice(0,6)) papers.append(paperCard(item));
      if (result.recommendations.length > 6) {
        const more = node('details',undefined,'ep-more');
        more.append(node('summary','展开其余 ' + (result.recommendations.length - 6) + ' 套相关资料'));
        for (const item of result.recommendations.slice(6)) more.append(paperCard(item));
        papers.append(more);
      }
    } else papers.append(node('p',noWrittenExam ? '本批可先按公告准备材料和面试，下方通用能力题供自行练习。' : '当前卷库还没有找到可按单位与岗位方向推荐的资料。可以先核对本次通知，再进行通用能力练习。','ep-empty'));
    if (result.otherPapers.length) {
      const other = node('details',undefined,'ep-more');
      other.append(node('summary','查看同集团其他岗位资料（' + result.otherPapers.length + ' 套）'));
      for (const item of result.otherPapers) other.append(paperCard(item));
      papers.append(other);
    }
    body.append(papers);

    const tasks = section('今天先完成这三步');
    const status = node('p',undefined,'ep-meta');
    status.setAttribute('role','status');
    const saveHint = node('p','勾选后加入待投递，并保存准备进度。','ep-meta');
    if (!record) tasks.append(saveHint);
    const taskText = [
      noWrittenExam ? '读完本次公告，确认材料评价和面试的要求。' : '读完本次招聘原文或笔试通知，确认科目、时长、地点与设备要求。',
      noWrittenExam ? '按公告核对报名材料，并准备一段与岗位相关的经历。' : result.recommendations.length ? '选一份上方相关资料练习 20 分钟，记录未完成和不确定的题目。' : '完成下方 3 道通用能力练习，记录做题时间与不确定的地方。',
      noWrittenExam ? '记录面试准备中的待补充内容，关注后续通知。' : '核对可获得的答案或解析，写下需要复习的知识点。'
    ];
    const progress = node('p',undefined,'ep-meta');
    const updateProgress = () => {
      const current = window.Tracker?.get(role)?.prepDone || {};
      progress.textContent = '准备进度 ' + taskIds.filter(id => current[id] === true).length + ' / 3';
    };
    tasks.append(progress);
    taskIds.forEach((id,index) => {
      const label = node('label',undefined,'ep-task');
      const check = node('input');
      check.type = 'checkbox';
      check.checked = record?.prepDone?.[id] === true;
      check.dataset.prepTask = id;
      check.onchange = () => {
        try {
          if (window.Tracker?.setPrep(role,id,check.checked) !== true) throw new Error('save');
          status.textContent = '已保存准备进度。' + (window.GaojiuChoices?.describe?.() || '');
          saveHint.remove();
          updateProgress();
        } catch {
          check.checked = !check.checked;
          status.textContent = '准备进度保存失败，请检查浏览器存储后重试。';
        }
      };
      label.append(check,node('span',taskText[index]));
      tasks.append(label);
    });
    updateProgress();
    const actions = node('div',undefined,'ep-actions');
    actions.append(button('练 3 道通用能力题',() => openPapers('practice'),true),button('查看全部历年试卷',() => openPapers('archive')));
    tasks.append(actions,status);
    body.append(tasks);
  }
  function open(role) {
    if (!role?.isPosition) return;
    if (!dialog) {
      dialog = node('dialog');
      dialog.id = 'examPrepDialog';
      dialog.setAttribute('aria-labelledby','examPrepTitle');
      const header = node('div',undefined,'ep-heading');
      heading = node('h2','准备笔试');
      heading.id = 'examPrepTitle';
      heading.tabIndex = -1;
      const dismiss = button('×',close);
      dismiss.className = 'ep-close';
      dismiss.setAttribute('aria-label','关闭笔试准备');
      header.append(heading,dismiss);
      body = node('div',undefined,'ep-body');
      dialog.append(header,body);
      document.body.append(dialog);
      dialog.addEventListener('click',event => {
        if (event.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close();
      });
      dialog.addEventListener('close',() => {
        if (dialog.open) return;
        activeRole = null;
        body.replaceChildren();
        if (returnFocus?.isConnected) returnFocus.focus({preventScroll:true});
      });
    }
    if (!dialog.open) returnFocus = document.activeElement;
    activeRole = role;
    render();
    if (!dialog.open) dialog.showModal();
    body.scrollTop = 0;
    heading.focus({preventScroll:true});
  }
  document.addEventListener('gaojiu:choices-changed',({detail}) => {
    if (!dialog?.open || !activeRole) return;
    if (detail?.keys && !detail.ownerChanged && !detail.keys.includes('xiangqi:application:1:' + activeRole.bookmarkKey)) return;
    const selected = document.activeElement?.dataset.prepTask;
    const top = body.scrollTop;
    render();
    body.scrollTop = top;
    if (selected && taskIds.includes(selected)) body.querySelector('[data-prep-task="' + selected + '"]')?.focus({preventScroll:true});
  });
  window.ExamPrep = Object.freeze({open,close,match});
})();
