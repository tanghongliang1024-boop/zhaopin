# 高考信息的年级和高考年份

执行者 Codex。2026-12-28，UTC+8。功能与资料完整性分开。Windows，Node 24.3，Chrome 159，Playwright 1.65.2。沿用资料 20261227-hn-425，未写生产账号。本机证据在 outputs/grade428，黑盒在 outputs/grade428-qa，执行命令与起止、基线、Git 差异、返回值逐轮记入 timeline。

## 验收依据与回溯

- 15:39–15:42 核对 git status、fetch origin main 和 diff。干净，高就 main 5ef185ba7b091623c67702242e70940a9983e989，dist 树 b6e9dd40cf82fa873209da61e91cdc2201eb8085，旧工作区文件和 main 相同。从最新 main 创建 codex/grade-exam-year-428。
- 15:42–15:54 在 [掌上高考模拟填报](https://mnzy.gaokao.cn/)新访客弹窗和已打开页面“我的成绩”依次展开“所属年级”。两个入口显示“高三、高二、高一”，未显示年份。查看后关闭，未保存第三方信息。首次浏览器连接超时后重新连接，未将页面加载失败计为验收。按用户明确的“高一2029年高考”补足文案。当前 2026 秋学期三个完整选项按高三2027年高考、高二2028年高考、高一2029年高考检查。湖南省教育厅[2027 年选考要求](https://jyt.hunan.gov.cn/jyt/sjyt/xxgk/tzgg/202501/t20250113_1153332.html)可交叉核对 2024 年入学与 2027 年高考的对应关系。按产品约定使用北京时间 9 月 1 日起算新学年。另保留显式的往届选项以兼容高就 2026 年演练和已有信息，旧年份不自动平移。
- [缺陷 #201](https://github.com/tanghongliang1024-boop/zhaopin/issues/201)。15:48–15:56 追溯 #121、docs/testing/exam-420.md 和 5ef185b 的 tests/recommend.cjs 第 25–29 行。将当时 2026 演练的高三年作固定起点，浏览器测试要求三个裸年级，之后按值选 2026 直接测推荐。旧独审验证了成绩选科和推荐，没有验收按学年推算的完整标签与保存后的年份。#188 审查的是组内选择与志愿表。独立黑盒 /root/grade428qa 已从旧版固定文件直接填写，实证高一被保存为 2028。初始失败与截图已归档在独立目录的 README.md、viewsbase、lifebase、migratebase、widthsbase，含普通类、艺术类和移动端。新测试预期来自用户实例和固定时间表。

## TDD 和第一轮回归

- 15:57:19，5ef185b + aa5980986e，node tests/recommend.cjs。固定时间并按 2026 秋季逐项对照名称和值，失败，旧输出高三 2026、高二 2027、高一 2028。后续场景未执行。15:57:20，node --test mobile/tests/release.test.mjs，1 过 1 败，实际 29、预期 30。见 red-labels 和 red-version。
- 15:57:48，node node_modules/vitest/vitest.mjs run tests/unit/admissions/exam-years.test.ts。新增模块尚未创建，套件加载失败，无用例运行。15:57:57 将旧版三项固定表提取到相同接口，原命令四项失败，覆盖 2026 秋学期、北京时间 9 月 1 日和元旦、下一届保留、无效时间。见 red-domain 和 red-old-calendar。15:58:45 运行 node tests/exam-grade.cjs，原版三个尺寸均在选项和值对照失败，保留 red-ui 原图和输出。Android 增补原生年级选择、触摸保存再打开的设备测试，合成账号，设备测试待 CI。
- 15:59:58，纯 TypeScript 由显式传入时间计算北京时间和学年，表单渲染与方案年份验证共用同一组选项。green-domain 同一套件 4/4，node scripts/build-simulation.mjs、同步静态镜像，node node_modules/typescript/bin/tsc --noEmit 通过。
- 16:02:28，5ef185b + 34fbfe22bf，node tests/exam-grade.cjs。1280、375 过，320×640 失败。[#202](https://github.com/tanghongliang1024-boop/zhaopin/issues/202) 未调整列宽前仅 85px 可用，文字需 100.19px，截图 ui-prewidth/320-01-new.png 可见“高三2027年高”缺最后一字。单看 DOM 和页面无横向溢出会误判。16:02:42–16:03:23，node tests/recommend.cjs 1280/375 过，期间调整布局，下一轮复跑。
- 16:03:19–16:04:15，修正移动端地区与年级两列宽度，310 以下分行。更新 Android 4.1.28 / 30、镜像和资源版本，新增测试纳入 scripts/test/release.mjs。5ef185b + cf3edc7128，compile-02 编译和类型通过。ui-02 执行 node tests/exam-grade.cjs，1280×820、375×812、320×640 三宽通过，含高考信息及首次模拟、逐年级按完整文本选择、下拉实际可用宽度与点击命中、普通与艺术、换年不串位次与批次、历史演练只读、保存刷新和方案隔离。version-02 2/2。quick-02 执行 node scripts/test/architecture.mjs、node scripts/build/public-mirror.mjs --check、node node_modules/vitest/vitest.mjs run tests/unit/admissions，架构、951 文件、21 文件 369 项均过。mobile-02 在 mobile 下 npm run sync:android、npm test 19 过，清理同步生成的本机路径变更。manual-02 执行 node tests/mock-choice.cjs 通过。以上未作真实设备、真实账号、全国计划完整性结论。
- 16:04:15–16:05:13，recommend-02 和 journey-02，node tests/recommend.cjs 两宽普通、艺术与历史只读及 node tests/voluntary.cjs 三宽 2026 已存样本的弹窗、保存、志愿表和刷新通过。启动时前者另含 Capacitor 同步路径临时变更，已核实还原，业务文件无变化。后续核验和独审见 PR 及留存附件。
