import type { Career, Catalog, Source } from '../../../contracts/growth.ts';
import { regions } from '../../regions/index.ts';

const softwareStandard: Source = {
  title: '教育部《软件工程技术专业教学标准（高等职业教育本科）》2025版，第4—5页',
  url: 'https://www.moe.gov.cn/s78/A07/zcs_ztzl/2017_zt06/17zt06_bznr/bznr_zyjyzyjxbz/gdzyjy_bk/bk_dzyxxdl/dzxxdl_jsjl/202502/P020250207566227063194.pdf#page=4',
  checkedAt: '2026-12-02', kind: 'official',
};
const electricalStandard: Source = {
  title: '教育部《电气自动化技术专业教学标准（高等职业教育专科）》2025版，第4页',
  url: 'https://www.moe.gov.cn/s78/A07/zcs_ztzl/2017_zt06/17zt06_bznr/bznr_zyjyzyjxbz/gdzyjy_zk/zk_zbzzdl/zbzzdl_zdhl/202502/P020250207524248703966.pdf#page=4',
  checkedAt: '2026-12-02', kind: 'official',
};
const safetyCurriculum: Source = {
  title: '湖北水利水电职业技术学院教务处《电气自动化技术专业2021级人才培养方案》电气安全课程',
  url: 'https://jwc.hbsy.cn/info/1017/2267.htm',
  checkedAt: '2026-12-02', kind: 'official',
};

// These are learning suggestions derived from curricula, never statutory hiring
// thresholds. Stage-scoped practice is a product choice, not an age prohibition.
export const careers: readonly Career[] = [
  {
    id: 'software-development', name: '软件开发',
    description: '围绕编程、项目表达和版本管理形成可展示的学习成果；本模板不代替具体招聘条件。',
    requirements: [
      { id: 'dev-code', title: '编程与调试基础', priority: 1, source: softwareStandard,
        description: '说明一个自己编写的小程序，记录输入输出、遇到的问题和调试过程，作为编程学习证据。' },
      { id: 'dev-project', title: '小型项目与说明文档', priority: 3, source: softwareStandard,
        description: '围绕一个明确需求完成小型项目，说明功能、个人承担部分和验证方法；高中阶段可了解路径，本版暂不评价此工程实践项。',
        appliesTo: ['university', 'graduate'] },
      { id: 'dev-git', title: '代码版本与修改记录', priority: 2, source: softwareStandard,
        description: '学习代码版本管理，保存一次修改前后差异、提交说明与回看过程；可使用本地仓库，不要求公开个人代码。' },
    ],
  },
  {
    id: 'software-testing', name: '软件测试',
    description: '围绕测试设计、问题表达和测试工具学习形成成果；不以模板条目保证招聘资格。',
    requirements: [
      { id: 'qa-design', title: '测试用例与边界设计', priority: 1, source: softwareStandard,
        description: '针对一个简单功能列出正常与边界场景，写明输入、预期结果及设计理由，作为测试设计学习成果。' },
      { id: 'qa-bug', title: '问题复现与缺陷说明', priority: 2, source: softwareStandard,
        description: '整理一个问题的复现步骤、预期与实际结果以及影响范围，使用合成示例，不披露真实用户资料。' },
      { id: 'qa-automation', title: '测试工具与自动化练习', priority: 3, source: softwareStandard,
        description: '在可控练习环境运行一个自动化测试，说明断言及结果；高中阶段可了解工具，本版暂不评价此工程实践项。',
        appliesTo: ['university', 'graduate'] },
    ],
  },
  {
    id: 'electrical-automation', name: '电气自动化',
    description: '从电气识图、安全知识和控制逻辑学习入手；学习记录不等于取得操作资格或招聘所需证书。',
    requirements: [
      { id: 'electrical-drawing', title: '电气图与元件识读', priority: 2, source: electricalStandard,
        description: '选择教学图例，说明主要元件符号和控制关系，形成识图笔记；不要求连接实际带电设备。' },
      { id: 'electrical-plc', title: 'PLC控制逻辑仿真', priority: 3, source: electricalStandard,
        description: '在教学仿真环境表达一个简单控制流程并记录验证结果；高中阶段可了解路径，本版暂不评价此工程实践项。',
        appliesTo: ['university', 'graduate'] },
      { id: 'electrical-safety', title: '电气安全知识与边界', priority: 1, source: safetyCurriculum,
        description: '整理用电风险识别、实验室规则与求助流程的学习记录；不要求独立带电作业，真实操作须遵守所在机构的安全要求。' },
    ],
  },
];
export const CATALOG: Catalog = { version: 'growth-2026-12-v1', regions, careers };
