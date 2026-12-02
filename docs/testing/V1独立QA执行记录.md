# V1独立QA执行记录

日期：2026年12月2日（Asia/Shanghai）  
状态：分层执行记录，尚非发布通过结论。  
受测工作区：`D:/codex/highjob/.growth-v1/.sites-checkout`，开发中的未提交工作树；14:27核对HEAD为`502a36ae4aa9351259bcbee62435fa3c0c018752`，测试包含其上的未提交修改，不能把该HEAD单独当作最终受测产物。最终发布提交与构建标识仍待总报告补齐。

## 1. 证明范围

本记录仅汇总独立QA实际执行或观察的结果。旧脚本VM测试使用真实生产脚本及注入的浏览器/网络边界，不能证明云端授权。PostgreSQL使用独立本地端口55435及合成A/B用户，真实执行迁移、受限角色、RLS和事务；其auth辅助函数不是生产Supabase Auth。真实JWT/PostgREST、系统E2E、线上结构和实际公开发布冒烟由相应独立记录补齐。

测试环境：Windows x64，Node v24.3.0，Vitest v5.1.2；性能记录CPU为13th Gen Intel Core i7-13700。测试只使用本地服务、合成用户和最小公开fixture，未调用生产数据库、发送邮件或投递。

## 2. 已执行测试

| 时间 | 命令/套件 | 实际结果 | 说明 |
| --- | --- | --- | --- |
| 14:07:05 | `npx.cmd vitest run tests/characterization/eligibility.test.ts` | 14项：3失败、11通过 | 红阶段：长沙随项目、长沙/全国项目分配、湖南/全国项目分配被误判match |
| 14:08:30 | `npx.cmd vitest run tests/characterization` | 4文件、30项全部通过 | 修复仅将原不确定地点判断移到城市/省份命中之前；包含eligibility14、deadlines8、choices4、招生分片4 |
| 14:11 | `npx.cmd vitest run tests/unit/engine-boundaries.test.ts tests/integration/growth-security.test.ts` | 32项：14失败、18通过 | 独立QA首次发现并真实复现第3节问题；DB为真实本地PostgreSQL |
| 14:16:39 | `npx.cmd vitest run tests/contract/account-bridge.test.ts tests/unit/performance.test.ts` | 26项：4失败、22通过 | adapter当时15项中4个超时要求失败；性能与长说明边界11项通过 |
| 14:17:37 | 使用`-t`选择同意及超时红阶段案例 | 11项执行且全部失败；23项未被选择 | 新同意参数尚未实现；省略同意实际可保存，false签名尚不存在；其他案例未选择不计通过 |
| 14:18:44 | `npx.cmd vitest run tests/unit/engine-boundaries.test.ts` | 19项全部通过 | 独立复测确认严格枚举、100字、Unicode码点与前端规则修复；不是DB复测替代品 |
| 14:19:37，root执行并提供结果 | 完整Vitest | 15文件、162项全部通过 | 包含当时的真实DB、HTTP API、领域、数据与适配器测试；此后新增测试和修改不由这次旧结果自动担保 |
| 14:20:14，独立复测 | `npx.cmd vitest run tests/contract/account-bridge.test.ts tests/integration/growth-security.test.ts` | 2文件、34项全部通过，无skip | account19及security15；确认同意、超时以及先前SQL缺陷修复 |
| 14:21:11，独立补测 | `npx.cmd vitest run tests/integration/growth-security.test.ts -t 'consent version and server time'` | 新增1项通过；先前15项本次未选择 | 真DB验证同意版本/服务端时间私有保存、不进入普通读取结果、删除后清空，并验证snapshot的engineVersion；security现16项 |
| 14:24:18，UI负责人执行并提供日志 | `npx.cmd playwright test --reporter=line` | 16项全部通过：UI10、真实system2、legacy4 | 26.3秒；日志`test-results-final.log`；截图`test-results/growth-system-{320,390,1280}.png`由UI负责人实际查看 |
| 本轮，数据负责人执行并提供结果 | `npx.cmd vitest run tests/integration/growth-parity.test.ts` | 真实PG端口55437，8项全部通过 | 目录seed及7组TS/SQL全结果一致；不替代独立真值或真实API验证 |
| 14:25:52，独立补测 | `npx.cmd vitest run tests/unit/job-complex-conditions.test.ts` | 7项：2失败、5通过 | 未结构化“软件工程且/或数学与应用数学”被误判gap，应unknown；保留真实失败等待修复 |
| 14:27:07，独立复测 | `npx.cmd vitest run tests/unit/job-complex-conditions.test.ts` | 7项全部通过 | 数据负责人修复专业且/并/或条件门卫；保留合法专业名称中的“与”，原失败案例已关闭 |
| 最近一次本阶段 | `npm.cmd run typecheck` | 退出码0 | 类型检查通过；不证明运行时业务或权限 |

Windows执行策略禁止直接调用`npx.ps1`的尝试属于环境失败，改用`npx.cmd`后运行。环境错误未计为有效TDD红阶段。

## 3. 缺陷与复测状态

| ID | 影响 | 初始独立证据 | 当前独立复测状态 |
| --- | --- | --- | --- |
| QA-001 | 条件地点先命中城市，被误报确定匹配 | 3个公开行为案例match与unknown预期冲突 | 已修复，legacy30项通过 |
| QA-002 | SQL把NBSP、全角空格、tab/newline组成的空白成果判met | 3个真DB保存均成功并产生met | 已修复，14:20独立真DB完整复测通过 |
| QA-003 | 删除尚无档案不留tombstone，旧save(0)随后复活 | 真DBdelete(0)后save(0)成功 | 已修复，14:20独立真DB完整复测通过 |
| QA-004 | TS强制String转换接受数组伪装stage/education/travel/shifts/evidence/task枚举 | 6个独立单测未抛错 | 已修复，19项规则边界复测通过 |
| QA-005 | 两端专业上限120而PRD为100 | 101字被TS与真DB接受 | 已修复，TS与真DB均已独立复测通过 |
| QA-006 | TS UTF16长度与PG码点长度不一致，100emoji标题拒绝/10emoji说明误met | TS两项失败，DB同语义边界通过 | TS与真DB已独立复测通过；UI原生maxlength另由UI负责人对齐，最后版UI回归待总报告 |
| QA-007 | 成长RPC无15秒超时信号 | 三方法信号缺失与中止不生效共4项失败 | 已修复，14:20 account19项完整复测通过 |
| QA-008 | 新增显式云保存同意契约未实现 | adapter未发送同意；DB省略同意成功，false签名缺失 | 已修复，14:20 adapter/DB拒绝测试通过；14:21同意载荷私有保存与删除补测通过 |
| QA-009 | 未结构化专业AND/OR被当单一专业字符串，误判明确gap | 14:25两个真实独立案例失败 | 已修复，14:27独立原套件7/7通过；数据负责人另加合法“与”专业正向保护，不靠范围澄清豁免 |

发现assessment缺少独立engineVersion后已报告实现者；实现者已新增字段，14:21独立真DB快照断言确认实际值为growth-rules-1.0.0。此项只证明本版写入正确，不等于已演练所有未来算法升级。

## 4. 性能与有效容量

原PRD的200条逐条经历是假设，不符合本版每能力一条的聚合契约。本次同步更正PRD与测试计划为：3目标、每目标42地区、9条聚合能力证据；每条100字符标题、2000字符说明、2000字符HTTP(S)链接。延迟门槛仍为p95≤200ms，没有降低。

已执行生产`assess`20轮，采用nearest-rank分位数，2026年12月2日14:16:39记录p95约0.282ms；原始结果位于受测工作区`artifacts/performance/learning.json`。11项性能/有效容量/逐能力2001字拒绝案例通过。该结果只证明本机生产领域模块，**不证明真实API、数据库、公网或浏览器端到端性能**。未把无效重复能力记录用作性能输入。

root于14:19完整运行重新生成领域性能报告，p95约0.759ms；文件保留最近一次结果。root提供的真实HTTP API性能为2用户各20组保存/读取，共40组、80个请求，组耗时p95约11.50ms，记录于`artifacts/performance/api.json`。这是真实本地PostgREST＋PostgreSQL测试，不是公网延迟保证；最终受测版本仍须总报告冻结。

## 5. 尚待完成的发布证据

- 最后一次变更后的完整release套件及最终构建版本；独立复测已完成34项加新补1项，不以定向测试排除项充当通过。
- root提供真实PostgREST API5项通过，包括合成JWT签名/失效/匿名拒绝、私有schema不暴露、持久化、性能与删除；最终总报告需链接原始执行证据。它不覆盖真实GoTrue注册、邮件发行及在线密码登录。
- 浏览器负责人14:24完整16项通过，UI mock10、真实system2、legacy4分开计；此后正在补键盘、字段定位及地区计数，最后门禁必须重跑。新增专项尚未取得最终结果，不标为已通过。
- 忙碌/超时的最终浏览器可见反馈；adapter可中止不单独证明页面表现。
- root已报告架构、产物秘密/私人标记扫描、typecheck通过，`npm audit`为0漏洞。SDK前缀误报已修正；这些是对应工作树的检查，不构成渗透测试或最终发布产物认证。最后构建仍须重跑门禁。
- 线上数据库/权限配置验证、公开URL发布后冒烟和安全回滚证据。

范围澄清：root已明确本版三个职业模板为单条学习建议，不提供通用AND/OR资格推理器；已同步PRD及测试计划。实际JD的复杂未结构化条件须unknown、保留原文、不拆成多个必补项。新独立测试发现QA-009后按真实缺陷修复并复测，未因澄清而豁免。

以上不能由本记录的30项旧回归、19项规则边界或领域性能通过替代。全部关键阻断案例必须实际执行通过，缺环境、未执行、skip与计划项均不计通过。
