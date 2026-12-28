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

