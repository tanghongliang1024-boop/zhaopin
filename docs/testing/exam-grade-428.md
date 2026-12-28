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

## 首轮独立审查和纠正

- 16:06 起 PR #203，9601e2124e61a5e8686849f21236a98611343f00。/root/grade428qa 从合成数据和固定 Git 资源重跑年级、首次入口、普通与艺术、刷新、旧存量、跨时区和文字宽度。74 个上下文，2,047 个检查点包含重复尺寸及状态，不能等同 2,047 个独立场景。见 outputs/grade428-qa/review-9601e21.md 和 compare.html。Android 35 模拟器原生用例 [52253437656](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52253437656) 通过，不能代替签名包升级。
- 16:10–16:18，/root/grade428_review 检查上轮 23 文件、重建镜像、复核黑盒摘要、另测 22 组触摸或普通窄屏。年级标签和学年计算通过，整体要求修改。旧 5ef185b 与 9601e21 两版、每版 320/1280 各 4 组两标签用例均复现 [#209](https://github.com/tanghongliang1024-boop/zhaopin/issues/209)。同一浏览器 A 编辑 2026 成绩，B 改为 2027 后，A 仍能把 2026 分数和位次拼进新的 2027 资料。另有普通保存广东后仍显示原表单，成功消息在遮罩下 [#210](https://github.com/tanghongliang1024-boop/zhaopin/issues/210)。独审记录在 outputs/grade428-review/README.md、base01、conflict01。
- 16:13:19–16:14:53，9601e21 + tests/exam-changes.cjs，node tests/exam-changes.cjs，red-209。失败 7，通过 1。真实浏览器两个同源访客标签页，以 storage 事件为屏障。变年、省份、首次、外部改位次、同时改年、通知前提交六项均发生旧稿写入，广东保存未关闭，只有无关收藏变更能正常保存。未跳过。附各项截图。
- 16:18:15 修正。以高考信息渲染时的身份和原文为草稿基准，自动位次回填后同步草稿。响应通知、重绘及提交前复核，冲突时禁用三种提交，保留草稿和重新读取入口。普通省份保存成功回到志愿首页，开始模拟仍进入模拟填报。补重绘后各字段断言和等待路由结束的条件，纳入完整发布检查。
- 16:18:21–16:19:31，9601e21 + d57e1d40c0。green-209 同一浏览器命令 8/8。grade-03 执行 node tests/exam-grade.cjs 三宽通过，manual-03 执行 node tests/mock-choice.cjs 通过，recommend-03 执行 node tests/recommend.cjs 两宽通过。node --check admissions.js、git diff --check 通过。无真实账号和服务端写入，浏览器双页不能证明独立设备离线同步，也不证明数据库原子性。后续独立复审见 PR。

## 短横屏实测与提示位置

- 16:20–16:28，600ca269792db9866216bac50208f803f825e4b9，/root/grade428_review 正式测试旧版 7 败 1 过、候选 8/8。独立双页 8 组和普通尺寸保存反馈 8 组通过，限定范围代码和测试通过。见 outputs/grade428-review/review-600ca26.md。/root/grade428qa 最初 2,047 检查点、多标签 84、广东保存字段 72 通过。随后专测 568×320、640×360、667×375、812×375、915×412，前四种短横屏共 12 个画面存在保存回执部分或全部不可见，240 个检查点中失败 21 个，见 outputs/grade428-qa/review-600ca26.md、r2-visibility/trace.jsonl。增记 [#215](https://github.com/tanghongliang1024-boop/zhaopin/issues/215)，本轮未通过。
- 16:25:59，600ca26 + 5acd3a37aa，node tests/exam-changes.cjs 增加短横屏两个入口、提示唯一性、首屏位置和触点。red-215 9/10，直接保存后提示在首屏之外。16:28:02 改为成功信息优先于资料卡显示。16:28:14–16:28:54，600ca26 + 015e326758，green-215 同命令 10/10，ui-215 执行 node tests/exam-grade.cjs 三宽通过，guard-215 执行 node scripts/build/public-mirror.mjs --check 951 文件及 node tests/mock-choice.cjs 通过。上述 Chrome 均未跳过用例，独立新增尺寸复核另记。

## 取消和短屏操作复审

- 16:29–16:34，5d86c5aff57756ff41895698cc160d0328b9806c。/root/grade428qa 以原脚本复查 #215，12 个失败画面全部恢复，11 组 114 个隔离上下文、2,534 个检查点通过。另有 568×320 保存后修改按钮下沿被遮 13px，滚动后可见。见 outputs/grade428-qa/review-5d86c5a.md、issue-215.json。/root/grade428_review 复核证据、补测取消，8 个场景数据未变但旧的“已保存”仍显示，记录 [#216](https://github.com/tanghongliang1024-boop/zhaopin/issues/216)，原提交整体不通过。见 outputs/grade428-review/review-5d86c5a.md、cancel02、cancel03。
- 16:32:08，5d86c5a + 5c4c460d5e，node tests/exam-changes.cjs，red-216 10 过 4 败，关闭和 Escape 都会误报。16:32:30，重新编辑和取消时清除旧回执。16:32:31–16:33:38，5d86c5a + b273949ea1，green-216 14/14，grade-216 执行 node tests/exam-grade.cjs 三宽全过，reco-216 执行 node tests/recommend.cjs 两宽全过。
- 16:35:35，5d86c5a + 5bfa6830ad，同命令 red-215-button 13 过 1 败。为 #215 继续检查修改按钮上下边缘，568×320 下缘被导航遮挡。16:36:08 针对高度不超 375px 的手机横屏收紧卡片和反馈间距，5d86c5a + fe21473e0d，green-215-button 全 14 项通过。16:36:24–16:36:29 mirror-216 执行 node scripts/build/public-mirror.mjs --check 951 文件和 node tests/mock-choice.cjs 通过。以上均无跳过，摘要较长时可滚动阅读，未要求整页内容单屏显示。
