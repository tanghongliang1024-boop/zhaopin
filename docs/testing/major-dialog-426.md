# 高就模拟志愿专业选择与保存验收

## 范围

2026-12-28 08:30 UTC+8，Codex。Windows，Node 24.3.0，Chrome，数据 20261227-hn-425。git fetch origin main 和 git status 核实目标 a11347c29412f1d7cfdc8018457789b4ba37518d，本地目录 hn135 工作区干净，原分支 ca0c793 与主线根树一致。git switch -c codex/major-dialog-426 origin/main。本文后续时间均为 UTC+8。原始运行附件位于工作区 outputs/dialog426，独立测试位于 outputs/selector-qa。使用合成样本，测试不写真实账号。

- #151 按掌上高考同条件对照点击后状态。专业组切换、专业搜索、选择与撤回、重置、确认、关闭、重开和持久化分别核验。
- #152 解决按钮数与可加入项不一致，保留省组、专业方向和中外等招生项目身份。边界包括同名、无计划主键、专项资格、计划冲突和跨省跨年。不得用组分数代替专业历史或虚构概率。
- 旧版本失败证据见 [#148 补充复核](https://github.com/tanghongliang1024-boop/zhaopin/pull/148#issuecomment-8124345994)。两站共 8 次卡内展开，已建空表武大 213、107 及华工 216 分别只有 0/1、2/4、0/1 个可用入口。未将旧回归通过视作对标通过。
- 新开独立黑盒测试 selector_qa。实现和测试准备完成后另开独立审查者。

## 参考交互及测试留痕

### 08:31–08:54 基准实测

旧版独立首败，selector_qa 从 git show a11347c:dist 固定镜像，运行 node initial.cjs red01 a11347c dist（08:34）。1280、375 各 4 场景 × 2 断言共 16 败，0 异常，0 缺资源，分别见 outputs/selector-qa/red01/result.json、events.jsonl 及 16 张截图。

开发者在 Chrome 1920×945 访问 [掌上高考](https://mnzy.gaokao.cn/)，院校优先，武汉大学中外 213 可填专业 1 → 107 可填 4，未登录测试用户以外的系统、未保存参照站志愿。观察在本地留存为以下可核验行为，用例不得从高就实现反推。

- 213 组打开 1200 宽独立面板，顶部浅暖色，校徽、校名、代号、人数、选科、院校详情、院校分析、排序、专业搜索、关闭。院校专业组横向标签，当前组有边框和小箭头。专业卡列方向、提示、专业优势、章程解析、招生量、专业代码、费用学制、分年分数及位次对照，专业无分留空标记。操作位于右侧，灰色滚动区底部固定操作条。
- 排序有录取概率、招生人数、最低位次、学费。213 搜“法学”出现暂无数据。切到 107 会清空搜索、替换院校人数和选科。临时选择不会串入其他组，切回 213 未带回原临时项。点击加入变为橙色“专业1”，再选“专业2”。撤下 1 后 2 仍为 2。点击重置后可重选，空白未改时底部重置和保存均禁用。关闭已改窗口会询问是否保存，取消回列表。未在参照站点击最终保存，保存后行为只在高就合成资料测试。参照站未显示的名单、概率算法、专项资格不得臆造。


### 09:00–09:02 开发者首败

- Windows Chrome，基线 a11347c，node tests/major-dialog.cjs（文件 Git blob 83225ef0），red-browser.log。第一个 1280×820 断言要求 213 组进入独立弹窗，实际 0，预期 1，进程 1。后续项未执行。测试还要求确认和放弃、无表首次创建、冲突和存储失败保留选择、CSV 及重开不丢方向。
- node node_modules/vitest/vitest.mjs run tests/unit/admissions/major-selection.test.ts（red-domain.log，新增模块仅空导出 cb0ff5c3）。0 通过 7 失败，无跳过。旧 duplicate 把两个空目录 ID 的不同招生方向视为相同，其余六项待实现，不能视作六处实证旧缺陷。
- 限制依据为[省考试院 2026 年问答](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202606/t20260616_34004507.html)专业服从与本科批普通志愿表。仅湖南 2026 已标组号的推荐项校验每组最多 6 个专业、45 组。服从项初始留空。用户可自由记录手动意向，模拟保存从不向省系统提交。
- 只读探针抽查三省物化生、历化生 2026。完整院校目录下湖南物理 1429、历史 178 条具唯一计划 ID，有院校对应。湖北、江西存在北京师范大学（珠海校区）未唯一匹配，将标注只读，禁止按别名擅配。此项归 #152。

### 09:03–09:15 规则、弹窗和第一轮回归

执行者 Codex，环境沿用前述设置。首个实现版本 9f5a53d。下面摘要后的字串为 git diff --binary HEAD | git hash-object --stdin 的缩写，新文件逐项哈希、执行时间与命令均保存在输出目录 timeline。除明确失败的轮次外本节列出的命令退出 0，无跳过。浏览器通过 example.test 映射受测静态文件，使用独立匿名上下文。存储失败和并发变更为注入的反例，未验证账号云端写入。

- 09:03 a11347c+14549c59，方向身份、选择槽位和来源换算实现完成。复跑上述 vitest 命令，7/7，domain1.log。09:06 同差异追加专项兼容断言，7 通过 1 失败，red-special.log。湖南本科首投“本科批”未能核对武大“本科批（普通）”，登记 #153。仅兼容这一批次名，仍需同校同组同专项类型、同年同科类。09:07 a11347c+3cd02872，npm.cmd run typecheck 通过，type1.log。
- 09:09 a11347c+74f89948，node scripts/build-simulation.mjs、node scripts/build/public-mirror.mjs、node tests/major-dialog.cjs，浏览器三宽通过，browser1/ 的 9 张截图及 browser1.log。预期匹配参考页已实测操作，补测高就保存、CSV、错误保留和并发保护。界面使用自绘校名图标，默认排序明确为按往年专业最低位次参考，不提供未经核验的单专业录取概率。当前年无已核分专业录取时保留空值标记。
- 09:12 9f5a53d+eb02351f。迁移原行内断言到真正弹窗，保留其他路径。node tests/recommend.cjs（rec1.log，1280 和 375）、node tests/mock-choice.cjs（mock1.log）通过。node --test tests/recommend.test.mjs tests/simulation.test.mjs（old1.log）41/41。重跑专业选择 vitest（domain2.log）8/8，含 #153。09:13 独立测试 selector_qa 固定 git 9f5a53d，node initial.cjs candidate01 9f5a53d764cb057e3135a61b0715ee2e20618d5a dist，原 16 个断言 16 通过，0 异常、0 缺资源。见 outputs/selector-qa/candidate01。
- 09:14 9f5a53d+99af5911。首轮截图和样式探针发现 #154 服从选项两行高 61.69px，桌面辅助按钮高 41px。新增断言后 node tests/major-dialog.cjs 在桌面服从标签处失败（red-layout.log），后续未执行。node --test mobile/tests/release.test.mjs 首次 1 失败 1 通过，旧版 code 27 预期 28，red-android.log。
- 09:14–09:15 9f5a53d+2895da83。限定旧按钮选择器作用域，调整服从选项及手机输入框，升级 4.1.26。node scripts/build/public-mirror.mjs 同步 949 文件。复跑上两命令，layout2.log 3/3（含 110 组六项上限与四个只读专项组），android2.log 2/2（仅版本与落地页）。npm.cmd run audit:business 追踪 49 项，0 错误，business1.log。初筛生成 .test-artifacts/business/admissions-gaps.json，274536 格中 27631 格缺计划，4427 格仍需核查，#127 全国完整性未通过。新增离线设备测试，需远端 Android API 35 实际执行，未以浏览器结果替代。

### 09:15–09:20 独立复核纠正 #155

- selector_qa 对 9f5a53d 运行 flows01，1280 与 375 共 10/10 项通过，含专项、按组重置、撤回补位、服从项和跨组保存。guards01 和 concurrency01 发现其他标签存储事件直接销毁当前选择。concurrency02 09:18–09:19 UTC+8 隔离同源新建方案、已有表变化和新年份三种情况均失去未保存选择，事件延迟时提交保护仍有效。登记 #155。相关脚本、截图及事件日志在 outputs/selector-qa 同名目录。
- 09:16 提交 1e38028，09:18 建立草稿 PR #156。09:19 原 node tests/major-dialog.cjs 增补真实双标签；首次 red-sync.log 失败在单标签的 Playwright fixture，未验证产品。换显式 newContext 后 1e38028+e4e2aaba，red-sync2.log 真实 storage 事件触发预期 1 实际 0，A 页未提交选择被销毁。
- 09:20 1e38028+728117b7，同一身份更新时拦截旧方案写入，保留待确认选择和搜索，放弃后加载新方案。身份变化立即卸载。node scripts/build-simulation.mjs、node scripts/build/public-mirror.mjs 后复跑上述浏览器用例，双标签首次建表、年份变化、身份切换、三宽主流程均通过（sync3.log）。npm.cmd run typecheck && npm.cmd run lint:architecture 通过（type2.log）。npm.cmd --prefix mobile run sync:android && npm.cmd --prefix mobile test 19/19 无跳过（mobile1.log），本地 Capacitor 生成的工作区路径已还原，不纳入分支。

### 09:21–09:35 逐项资料、跨组顺序和小屏反馈

- 独立数据审查 selector_sources 对照 2026 湖南首投 ZIP 内表、校方计划和章程，先完成原表摘录 outputs/selector-sources/hn-2026-physics-audit.json（SHA256 feae5d11bc14a238b16426febcc589438f85a7ede94baf17ad33c979cec924c7）和 review-153.md。仓库内[逐项交叉清单](major-dialog-426-sources.tsv)记录来源行、科类范围内的方向、考生选科、名额、费用、专业代号与首投。未以下发的程序数据反推预期。105 项为武大 59、华工 41、中南 319 组 5，覆盖 22 个组，其中专项仅查阅。
- 09:21 c520d4f 新增来源测试，node node_modules/vitest/vitest.mjs run tests/unit/admissions/major-facts.test.ts 104 失败 3 通过（red-fields.log）。#157 武大 107 的收费未指向已找到的校方原件，切组其他记录缺少代号、限制或收费依据。只在计划键、学校、招生类型、选科、年份、方向、组号和人数一致时补展示。09:23 c520d4f+c0b8f736 复跑同命令并加 tests/unit/admissions/major-selection.test.ts，115/115，npm.cmd run typecheck 通过（fields2.log）。
- 09:22 selector_qa 在 c520d4f 复核 #155。concurrency03 四例含事件延迟，refresh01 两宽含取消返回与放弃刷新，6/6 通过。另有 order01、discover01、landscape01、hidden01 独立首败，分别登记 #158、#159、#160、#161。limit01 实际保存并重开 45 组，拒绝第 46 组后原选择仍在，删除一组后可补入。见 outputs/selector-qa。
- 09:25 c520d4f+e7c11117 新增交错位置测试，专业选择 vitest 8 通过 1 败（red-order.log）。只改服从时第 2 项被移到末尾。修正保留条目的位置和插入顺序。c520d4f+2e3cab81 复跑两测试文件 116/116（order2.log）。
- 09:26 c520d4f+26727ad4 保存后输出原卡片状态数为 0，预期 1（red-return.log）。加入原卡状态、清单定位、继续选择与从清单修改专业，含跨组上移后回显。09:27 c520d4f+16a14a8e 三宽及双页通过（return2.log），node tests/recommend.cjs 两宽和 npm.cmd run typecheck 通过（rec2.log、type3.log）。
- 09:28 c520d4f+0a6087cd 短屏 568×320 切组后关闭按钮不在可点区域（red-short.log）。以短屏固定头尾替代滚动头部。09:29 c520d4f+738da9f7 补测 568×320、640×360、812×375、384×380 全通过（short2.log）。09:33 c520d4f+aeb3748f 筛选外已选两项，再选法学实际专业1、预期专业3（red-hidden.log），改用当前整组待提交顺序预览编号，显示隐藏数和整组说明，按专业的单项按钮也在满额时就地提示。09:34 c520d4f+57b591b5 双页、四短屏和三宽通过（hidden2.log）。以上交互测试均为 Codex 执行 node tests/major-dialog.cjs，DIALOG_EVIDENCE 指向同名日志旁的截图目录，重建走 node scripts/build-simulation.mjs 和 node scripts/build/public-mirror.mjs。失败轮次均中止，未执行后续场景，重跑全程无跳过。

### 资料使用范围

- [湖南省考试院首投表](https://www.hneeb.cn/hnxxg/741/742/2026071901.zip)只作组号、院校代号和分数复核。专业代号为湖南辅助资料，来源分别为[武大](http://www.555edu.com/school-2066-1-140/1281520.html)、[华工](http://www.555edu.com/school-1512-1-140/1281083.html)、[中南](http://www.555edu.com/school-2053-1-140/1281723.html)，中南另对照[第二份明细](https://www.6617.com/p_524021008729.html)。正式填报按省级当年计划。
- 清单 W、S、C 分别定位已有数据包的武大计划 JSON、华工计划表和中南国家专项计划 JSON。W费见[武大收费目录](https://info.whu.edu.cn/info/1576/299383.htm)，W章见[武大章程](https://aoff.whu.edu.cn/info/1067/26992.htm)。S费见[华工教育收费](https://xxgk.scut.edu.cn/2026/0724/c51a49401/page.htm)，S章见[华工章程](https://admission.scut.edu.cn/2026/0528/c30767a628133/page.htm)。C费见[中南新生标准](https://xxgk.csu.edu.cn/info/1049/5513.htm)，C章见[中南章程](https://zhaosheng.csu.edu.cn/info/1218/2622.htm)。12 条费用未核实不填。收费分段显示，表内数字仅为首阶段年费。
- 华工 048 有[设计学院培养说明](https://www2.scut.edu.cn/design/gysjwzwhzbxw/list.htm)。其余同名项目年限按[联招](https://admission.scut.edu.cn/2026/0518/c30830a627157/page.htm)和[澳招](https://admission.scut.edu.cn/2026/0507/c30767a626261/page.htm)同年项目交叉参考，标注“学制参考”，不当作在湘原计划所列。039 另有按四学年收费的依据。类别内不同学制和未匹配的方向不套用四年。


### 09:36–09:51 初审、纠正与再验证

下列为 713f0df 及其工作区，差异取 timeline 内 Git blob 前八位，新增文件 tests/major-dialog-regressions.cjs 另列。执行者 Codex。Windows 与 tsc、Chrome、数据同前。所有开发者浏览器回归拦截非静态请求，未连生产服务。修复后用 node scripts/build-simulation.mjs 和 node scripts/build/public-mirror.mjs 同步两份脚本。已完成的测试均无跳过。非本模块数据库、账号云端及正式投递不在测试范围。

- 09:36 npm.cmd run test:unit（unit3）117 文件 3601 通过。node --test tests/recommend.test.mjs tests/simulation.test.mjs mobile/tests/release.test.mjs（old3）43 通过。node scripts/build/public-mirror.mjs --check、node scripts/test/public-artifact.mjs、npm.cmd run lint:architecture、npm.cmd run typecheck（portable3）均通过，镜像 949 文件。npm.cmd --prefix mobile run prepare:web 后直接 npm.cmd --prefix mobile test（bundle3）18 通过 1 失败，复制前安卓仍用旧 CSS。09:36:57 在 mobile 下执行 npm.cmd run prepare:web、node_modules\.bin\cap.cmd copy android、npm.cmd test（bundle4）19 通过。前端打包检查不代表实际设备。
- 09:36–09:49 独立 review426 比对完整差异和记录，固定 713f0df 复现 6 项交互错误，测试审查和整体审查均未通过。见 outputs/review426/report-713f0df.md（SHA256 d902290f02ace986f0fcf7c5a2904e6a6a1099bc55bf7c92ca448c6c24b19c87）。另清理文档末尾空行。独立黑盒 selector_qa 在 713f0df 有 110 项通过、4 项保存后遮挡失败，另复现经济学漏查。见 outputs/selector-qa/r3-ledger.md。r3-plan-races 2/3、r3-edit-context 3/5 两轮误取旧页面和隐藏按钮，在等待切表完成及检查可见性、刷新持久性后分别 3/3、5/5，保留原日志。
- 独立 selector_sources 以原表对照实页，见 outputs/selector-sources/live-713f0df.md。1440 和 390 两宽各 1814 个字段断言，22 组 105 项，75 可选、30 专项只读。窄屏首轮因读取快照超时，缓存快照和无缓存复跑均通过，未调整时限。93 项有首阶段费用，12 缺；学制 65 明列、33 参考、7 缺。review426 复核 105 行，另查三省同名往年记录 62/54/60，批次均未明列，作为参考。
- 09:40 新增浏览器纠错套件 node tests/major-dialog-regressions.cjs（下同，DIALOG_EVIDENCE 指向日志同名子目录，文件 97d7c129），red-review 为 0 通过 9 失败。#162 长沙理工 210、宁夏大学 106 把演练分差 +77、+49 当成投档线分差 +115、+52 展示。#163 江西无组号普通与中外同名标签且缺选科。#164 横屏保存后反馈被遮。#165 后退仍有原生对话框锁住首页。#166 筛选法学后武大 107 的 22 人被改为 2。分离口径、标出匹配人数和缺项，按招生类型标记未列组号，修正定位和路由清理后 b4bc02c1 通过 9/9（review2）。09:41 加入浏览器真实后退四种状态及分年重试与慢响应隔离，文件 8683e880，12/12（review3）。npm.cmd run typecheck、node tests/recommend.cjs 和 node tests/major-dialog.cjs 均通过（type4、rec4、journey4）。
- 09:42–09:45 #167 经济学筛选 107 组应有两项，实际找不到组（red-discipline，c89a4a43，12 通过 1 败）。#168 按专业加入前也应显示武大 213 的限制、分段收费及原件，无表、有表两种均缺（red-mode，5582e31b，12 通过 3 败含 #167）。node node_modules/vitest/vitest.mjs run tests/unit/admissions/major-facts.test.ts 在 d2f79e70 首败 1、通过 107（red-code）。限定校方分类码只补分类，不用于专业身份，复用报考提示及来源，e3acbb39 复跑两文件 117/117、类型和架构通过（rules4），交互 15/15（review4）。
- #169 两个 CI 均因首屏超 650000 失败。[School profile](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52203328361) 及 [Growth](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52203328455) 分别记录 691300、694096。09:48 e3acbb39 设置 SITE_ROOT=dist、BROWSER_CHANNEL=chrome，node --test --test-name-pattern="admissions is useful" tests/e2e/ui/instant-home.cjs 为 695757，0 通过 1 败（red-size）。只对模拟志愿的 esbuild 输出使用 UTF-8 和压缩，09:51 976a9594 同命令 1/1，632294 字节，gzip 173427（size5）。未修改性能预算。
- #170 09:48 e3acbb39，新增套件文件 5b1e0e6d，太原理工 109 暂撤首项后，工学筛选使第 3 项显示专业 2，未筛选流程通过（red-slot，16 通过 1 败）。09:50 b891bf8c，node node_modules/vitest/vitest.mjs run tests/unit/admissions/major-selection.test.ts（red-anchor），9 通过 1 败，补位跨过了其他组和筛选隐藏项。引入已保存整组序号与占位撤回，首修 001e536f 使只有手填时的首次追加顺序回归，9 通过 1 败（green-anchor），恢复原追加位置后 92412490 同一命令 10/10，类型检查、构建通过（green-anchor2）。09:51 976a9594，slot5 共 17/17，筛选与不筛选均保留专业 3、新项补专业 1，刷新后同序。

- 09:51–09:52 976a9594 复跑 node tests/major-dialog.cjs（journey5）双页、四短屏、1280/375/320 三宽和异常/导出通过。old5 同 old3 加 node tests/recommend.cjs，43/43、1280 和 375 通过。portable5 同 portable3 通过；bundle5 同 bundle4 19/19。SITE_ROOT=dist、BROWSER_CHANNEL=chrome 下 npm.cmd run test:ui（ui5）首屏、校页、专业入口及窄屏均通过。完整差异、独立复审和 GitHub 设备结果随 [PR #156](https://github.com/tanghongliang1024-boop/zhaopin/pull/156) 更新，未用初审代替复审。

### 09:53–10:00 复选原专业、隐藏项与备注

- 09:53 版本 6876e518fd85bfb78b4152e7ea0f050e47590be7。npm.cmd run test:unit（unit5）117 文件 3603 通过。该轮 Android API 35 [52205378691](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52205378691) 通过，不是后续修复的验收。独立 selector_sources 再按 22 组 105 项逐项复核，两宽各 1814 个字段、5 个筛选和来源场景通过，210 份章程来源核对一致，见 outputs/selector-sources/live-6876e51.md。
- 独立 review426 在 6876e51 复验前 6 项和 #164、#167、#169 通过。新发现 #171，测试与整体复审仍未通过。太原理工 109 筛掉信息与计算科学后撤首项、补工程力学，再选回原首项；预览材料专业 3，保存后实际为 2。武大 107 手填法学穿插与跨组也会错位。输出 outputs/review426/report-6876e51.md、explicit02b.log，组合检查 3105 条无空位提交路径中发现 98 条错序。
- 09:56 Codex 在 6876e51+eeaaf2b8 运行 node tests/major-dialog-regressions.cjs（red-reselect），18 通过 1 失败，未筛选对照通过。09:56:59 1e864469 运行 node node_modules/vitest/vitest.mjs run tests/unit/admissions/major-selection.test.ts（red-number），10 通过 1 失败。选择时的编号次序与兼容旧调用的紧凑插入语义混淆，现显式传入 numbered，按编辑位置替换，删除多余填充。09:57:19 84fb8cce 同命令 11/11，类型与两份镜像构建通过（number6）。09:58:01 d930ba31 复跑纠错套件 19/19（slot6），node tests/major-dialog.cjs 三宽四短屏与双标签通过（journey6），首屏 632285 字节、gzip 173418（size6）通过。
- 09:58:47 针对独立实测的手填场景，先将扩展的 tests/major-dialog-regressions.cjs 指向 outputs/review426/6876e51 快照，运行前比对 simulation.js Git blob，18 通过 2 失败（manual-red），复现信息与计算科学和手填法学位置都被挤占。

- 09:59:31–10:00:25 同一扩展脚本对修正的 7708fa92 共 20/20 通过（manual6）。撤回后再补、复选、刷新与重开核对各编号，手填法学保持第 2 位及原备注。所有已完成的本轮用例均无跳过。

### 10:02–10:13 候选回归与截图纠正

- 5bc0910，Codex 在同一 Windows 环境复跑 portable6、bundle6、old6、unit6（同 portable3、bundle4、old3、unit3），949 文件、公开资源、类型和架构通过，移动 19/19、Node 43/43、117 文件 3604/3604。独立 review426 以同参数加 numbered 复测原 3105 条组合，0 错序，扩展 27342 条含空位和满额，0 错误。Chrome 操作 6/6，纠错套件 20/20。见 outputs/review426/report-5bc0910.md。selector_sources 两宽各核对 105 项专业，共执行两轮各 1814 个字段断言，各 5 项筛选，210 个章程子窗来源一致，见 outputs/selector-sources/live-5bc0910.md。
- 独立 selector_qa，见 outputs/selector-qa/r4-ledger.md 和 r5-ledger.md。上一轮三项并发超时同脚本、同时限串行复跑 4/4、6/6、4/4。5bc0910 共 61 项回归和 4 条复选场景通过。手填脚本先误切了目录全名，又忽略手填占位。两次工具失败保留；纠正后同一脚本 d1d4e571 在 6876e51 首败、5bc0910 通过。
- 10:03–10:09 [API 35 设备](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52206277026) 离线 4/4，旧版至本次候选签名升级 [52207013188](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52207013188) 通过。辅助分支 73a4ef8 仅作探针，不合入产品。独立审查见 outputs/review426/upgrade-73a4ef8.md。此候选未发布，因下述样式修正需要重新签署和测试。
- #172。开发者逐张查看 r5-flows 的 1280、375 确认提示截图，发现按钮下方大量空白。10:12:14 先给 node tests/major-dialog.cjs 增加几何和命中测试，5bc0910+6b6d5d5d 首轮双标签冲突提示实测底部空白 571 像素，超出 36 像素上限，后续中止（red-prompt）。固定定位四边约束会拉伸自动高度，改用内容高度并保留短屏最大高度。10:12:32 25efac90 在原流程复跑（prompt7），跨页冲突、四种短屏、1280/375/320 各保存和放弃共 11 个居中、底部留白和按钮命中检查通过，手工复看截图。首屏 632292 字节，gzip 173422，镜像 949 通过（size7），命令同 size5 加 node scripts/build/public-mirror.mjs --check。
