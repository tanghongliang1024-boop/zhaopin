/* 基础目录，核验日 2026-12-01。招生计划、专业组和录取数据须另行按生源省份及年份接入。 */
(() => {
  'use strict';
  const verifiedAt = '2026-12-01';
  const catalogueUrl = 'https://www.moe.gov.cn/srcsite/A08/moe_1034/s3882/202604/t20260427_1434931.html';
  const cataloguePdf = 'https://xcoss.henan.gov.cn/typtfile/20260428/3f78fd0f5b284a649d517186524bbf9c.pdf';
  const schoolRows = [
    ['csu','中南大学','湖南','长沙市','https://zhaosheng.csu.edu.cn/','https://zhaosheng.csu.edu.cn/info/1282/2269.htm'],
    ['hnu','湖南大学','湖南','长沙市','https://admi.hnu.edu.cn/'],
    ['hunnu','湖南师范大学','湖南','长沙市','https://zsb.hunnu.edu.cn/'],
    ['csust','长沙理工大学','湖南','长沙市','https://www.csust.edu.cn/zsw/'],
    ['xtu','湘潭大学','湖南','湘潭市','https://zs.xtu.edu.cn/'],
    ['hnust','湖南科技大学','湖南','湘潭市','https://zs.hnust.edu.cn/index.htm'],
    ['usc','南华大学','湖南','衡阳市','https://zsw.usc.edu.cn/'],
    ['whu','武汉大学','湖北','武汉市','https://zsdata.whu.edu.cn/public/wzgl/'],
    ['hust','华中科技大学','湖北','武汉市','https://zsb.hust.edu.cn/'],
    ['whut','武汉理工大学','湖北','武汉市','https://zs.whut.edu.cn/'],
    ['cug','中国地质大学（武汉）','湖北','武汉市','https://zhaosheng.cug.edu.cn/'],
    ['ctgu','三峡大学','湖北','宜昌市','https://zs.ctgu.edu.cn/index.htm'],
    ['wust','武汉科技大学','湖北','武汉市','https://zs.wust.edu.cn/'],
    ['zuel','中南财经政法大学','湖北','武汉市','https://bkzs.zuel.edu.cn/','https://bkzs.zuel.edu.cn/2026/0603/c5232a431673/page.htm'],
    ['ncu','南昌大学','江西','南昌市','https://bkzs.ncu.edu.cn/','https://zjc.ncu.edu.cn/'],
    ['nchu','南昌航空大学','江西','南昌市','https://zsw.nchu.edu.cn/'],
    ['ecjtu','华东交通大学','江西','南昌市','https://zjc.ecjtu.edu.cn/'],
    ['jxust','江西理工大学','江西','赣州市','https://zs.jxust.edu.cn/'],
    ['ecut','东华理工大学','江西','南昌市','https://zsb.ecut.edu.cn/main.htm'],
    ['jxnu','江西师范大学','江西','南昌市','https://zs.jxnu.edu.cn/'],
    ['ncepu','华北电力大学','北京','北京市','https://goto.ncepu.edu.cn/index.htm','https://www.ncepu.edu.cn/zsjy/bkszs/index.htm'],
    ['neepu','东北电力大学','吉林','吉林市','https://zs.neepu.edu.cn/','https://zs.neepu.edu.cn/zsjh.htm'],
    ['shiep','上海电力大学','上海','上海市','https://zs.shiep.edu.cn/'],
    ['bjtu','北京交通大学','北京','北京市','https://zsw.bjtu.edu.cn/'],
    ['swjtu','西南交通大学','四川','成都市','https://zhaosheng.swjtu.edu.cn/index.htm','https://zhaosheng.swjtu.edu.cn/info/1047/2799.htm'],
    ['hhu','河海大学','江苏','南京市','https://zsw.hhu.edu.cn/'],
    ['upc','中国石油大学（华东）','山东','青岛市','https://zhaosheng.upc.edu.cn/'],
    ['cumt','中国矿业大学','江苏','徐州市','https://zs.cumt.edu.cn/','https://xxgk.cumt.edu.cn/a4/a4/c2054a697508/page.htm'],
    ['xjtu','西安交通大学','陕西','西安市','https://zs.xjtu.edu.cn/'],
    ['dlut','大连理工大学','辽宁','大连市','https://zs.dlut.edu.cn/','https://zs.dlut.edu.cn/recruitmentGuide'],
    ['scut','华南理工大学','广东','广州市','https://admission.scut.edu.cn/','https://xxgk.scut.edu.cn/2026/0528/c108a48854/page.htm']
  ];
  const schools = schoolRows.map(([id,name,province,city,admissionsUrl,sourceUrl]) => ({
    id,name,province,city,level:'本科',admissionsUrl,
    sourceUrl:sourceUrl || admissionsUrl,sourceTitle:name+'官方本科招生信息',
    sourceYear:2026,verifiedAt,sourceYearNote:'来源年份表示本轮官网核验年度，不表示已收录该年招生计划。',
    locationNote:'城市为学校或招生办公室所在地；具体就读校区须核对当年招生计划。',
    planYear:null,plans:null,rankHistory:null,subjectRequirements:null,groups:null,
    dataStatus:'基础目录；分省招生计划、专业组及历年位次尚未接入'
  }));
  schools.find(s=>s.id==='ncepu').locationNote='此入口为北京校部，保定校区招生另见官方入口。校部与校区须按当年计划分别核对。';
  schools.find(s=>s.id==='ncepu').campusSources=[{name:'保定校区招生网',url:'https://zhaosheng.ncepu.edu.cn/zs/'}];
  schools.find(s=>s.id==='ecjtu').sourceTitle='华东交通大学招生就业处（内含招生信息网入口）';
  const majorRows = [
    ['080601','电气工程及其自动化','电气类','学习电路、电机、电力系统及其控制，关注电能的生产、传输和使用。',['电气','电力']],
    ['080901','计算机科学与技术','计算机类','学习程序设计、算法、计算机系统与网络，建立解决计算问题的基础。',['计算机','信息技术']],
    ['080902','软件工程','计算机类','围绕软件需求、设计、开发、测试与维护，学习软件系统的工程方法。',['软件','开发']],
    ['080801','自动化','自动化类','学习自动控制、传感测量与系统集成，理解设备和生产过程的控制方法。',['自动化','控制']],
    ['080703','通信工程','电子信息类','学习信号传输、通信原理与网络技术，了解通信系统的设计与运行。',['通信','信号']],
    ['080202','机械设计制造及其自动化','机械类','学习机械设计、制造工艺与控制技术，理解设备从设计到生产的过程。',['机械','制造']],
    ['080401','材料科学与工程','材料类','研究材料的结构、性能、制备和应用，学习材料分析与工程实践方法。',['材料','冶金']],
    ['080501','能源与动力工程','能源动力类','学习热能转换、流体与动力设备，理解能源利用和动力系统运行。',['能源','动力']],
    ['081001','土木工程','土木类','学习工程力学、结构设计与施工，了解建筑和基础设施的建设过程。',['土木','建筑']],
    ['081101','水利水电工程','水利类','学习水工结构、水力学和水利工程建设，了解水资源开发及水电工程。',['水利','水电']],
    ['081801','交通运输','交通运输类','学习运输组织、运营管理与交通系统分析，理解不同运输方式的协同。',['交通','运输']],
    ['081301','化学工程与工艺','化工与制药类','学习化工过程、反应与分离技术，理解化工生产流程和工艺设计。',['化工','化学']],
    ['081502','石油工程','矿业类','学习油气资源开发相关工程基础，了解钻井、采油与油藏工程。',['石油','油气']],
    ['081401','地质工程','地质类','学习地质调查、工程勘察与地质问题分析，理解地质条件与工程建设的关系。',['地质','勘察']],
    ['082901','安全工程','安全科学与工程类','学习风险识别、安全技术与管理方法，关注生产过程中的事故预防。',['安全','应急']],
    ['082502','环境工程','环境科学与工程类','学习污染防治与环境工程技术，了解水、气和固体废物治理的方法。',['环境','环保']],
    ['120203K','会计学','工商管理类','学习会计核算、财务报告与审计基础，理解组织经济活动的记录和分析。',['会计','财务']],
    ['120204','财务管理','工商管理类','学习筹资、投资、预算和财务分析，理解组织资金配置与管理。',['财务','资金']],
    ['020301K','金融学','金融学类','学习货币、金融机构与金融市场的基础知识，理解融资与风险管理。',['金融','银行']],
    ['030101K','法学','法学类','学习法律体系、法律解释与案例分析，培养规范分析和法律实务基础。',['法学','法律','法务']]
  ];
  const majors = majorRows.map(([code,name,category,description,keywords]) => ({
    id:'major-'+code,code,name,category,description,keywords,
    sourceUrl:catalogueUrl,sourcePdf:cataloguePdf,
    sourceTitle:'教育部《普通高等学校本科专业目录（2026年）》',sourceYear:2026,verifiedAt,
    descriptionSource:'高就编辑概述；具体课程以高校培养方案为准',
    subjectRequirements:null,
    employmentNote:'关键词用于检索当前招聘公告；是否符合岗位要求须逐项核对招聘原文。'
  }));
  const provinceSources = [
    {province:'湖南',name:'湖南省教育考试院',url:'https://jyt.hunan.gov.cn/sjyt/hnsjyksy/web/index.html',type:'省考试院',sourceYear:2026,verifiedAt},
    {province:'湖北',name:'湖北省教育考试院',url:'https://www.hbea.edu.cn/',type:'省考试院',sourceYear:2026,verifiedAt},
    {province:'江西',name:'江西省教育考试院',url:'https://www.jxeea.cn/',type:'省考试院',sourceYear:2026,verifiedAt}
  ];
  window.GaojiuAdmissionsData = {
    updatedAt:verifiedAt,version:'20261201-basic-1',schools,majors,provinceSources,
    schoolDirectorySource:{name:'教育部全国高等学校名单（截至2026年6月17日）',url:'https://www.moe.gov.cn/jyb_xxgk/s5743/s5744/A03/202606/t20260618_1441074.html',year:2026},
    majorDirectorySource:{name:'普通高等学校本科专业目录（2026年）',url:catalogueUrl,pdf:cataloguePdf,year:2026},
    coverage:'首批基础目录，包含湖南、湖北、江西及部分其他省市院校；不代表全国完整院校库。',
    admissionsStatus:'未接入按生源省份、年份和批次划分的招生计划与历年位次，暂不生成冲稳保结论或录取概率。'
  };
})();
