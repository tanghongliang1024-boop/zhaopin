# 志愿流程漏测复查和纠正

执行者 Codex。时间为 2026-12-28 UTC+8，Windows，Node 24.3，Playwright 1.65.2，Chrome 159。浏览器用合成访客和资料 20261227-hn-425，未提交正式志愿。命令、返回值、起止、本机 Git 基线、改动哈希和新增文件哈希逐轮记录在 outputs/flow428/timeline，各标签同名日志和图片目录。功能回归不作全国数据完整性证明。

## 复核起点

- 16:01 起对 #188 已发布 main 5ef185ba7b091623c67702242e70940a9983e989 做独立反查。#188 的 22 项兼容和 49 个比较点不能表述成 71 个独立参考场景。49 项中有 22 次重复的横向溢出检查。上次测试在武大 213 和 107 等常用路径可拦截选择、补位、落盘和回表问题。部分断言只看是否出现某段文案、能否点到或是否解锁页面，漏了相邻页面的数字、原值和可写范围。
- /root/flow428_audit 依据 426、427 原站观察、上轮代码和既有证据另测路径，见 outputs/flow428-audit/README.md、verification.json。/root/flow428_integrity 对同源双页、客户侧同步和连续点击独立复现，见 outputs/flow428-integrity/README.md。两份都是旧版不通过结论。外部切换/删除锁定原专业弹窗、专项和历史不写入等有正例。未把本地合成路径、假服务、Android WebView 互相替代。旧表在掌上高考已有授权模拟记录，本轮未改其资料。
- 16:09:54 干净独立 worktree flow428 从 #203 草稿 9601e21 建分支。16:20 快进 600ca26，工作区仍干净。与上一版本共用的修正见 exam-grade-428.md。按不同问题登记 #204–#208、#211–#214。高考信息问题另见 #201、#202、#209、#210、#215。

## 旧表保护和并发笔记

- 16:22:39，600ca26 + b6a9327c5e。red-context 执行 node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts，创建时类别与批次丢失，1 败 24 过。16:23:26，red-ui-context 执行 node tests/voluntary-integrity.cjs，8 败 1 过。换年份/省份仍可改名，专科和艺术条件使原备选 10 消失，新表丢两字段，两标签旧笔记/表名覆盖新值，通知前同样能覆盖，不同行笔记各自保存通过。另有固定旧版反例证明原清单移除和备选错位写回。
- 16:24:09，#205、#206，以建表省年、批次、类别定位，复制继承来源。老表没有后两字段，按旧版默认的普通类本科批呈现，不重写存量，不推断具备录取资格。条件不符时保留查看和导出，停用表内和旧清单的编辑，持久化再检查。增加显式空值和同为专科的断言。16:24:14–16:24:28，build-context-1 按 node scripts/build-simulation.mjs 构建、同步镜像并 tsc --noEmit 通过，unit-context-1 同套件 26/26，ui-context-1 按 FLOW_ONLY=^context 运行五项 5/5，含绕过禁用控件后写入被拒、刷新、恢复原条件。
- 16:24:36，#207，比较正在编辑的表名、条目组号和笔记与输入时基准，有冲突保留草稿，禁用提交，主动重新载入。16:24:44–16:26:06，600ca26 + a8fd9dd92e。ui-context-2 全九项通过，包括真实 storage 事件和通知前的 requestSubmit，actions-context-2 执行 node tests/voluntary-actions.cjs 30 项通过。mock-context-2 执行 node tests/mock-choice.cjs 超时失败，原因是旧测试连续污染同一份数据，首次拒绝后新视图按要求只读，下一项无法选校。16:28:02 改为逐个反例先还原同一可编辑基线并断言控件可用，再独立制造同 ID 错年、错省、变版本和替代表。16:28:14，mock-context-3 原命令通过，均未跳过。

## 入口和跨页面数量

- 16:30:21，首份本地保护提交 a57a680 未推送，先在 5d86c5a 基线上重放为 d26f696。16:30:53–16:31:22，d26f696 + 6e240630af，red-labels 执行 FLOW_ONLY=^(label|double)- node tests/voluntary-integrity.cjs。11 项中 10 败 1 过。旧错年、错批次、历史演练和计划已变更仍声称可填，武大 107 仅手填法学后说可填 4 实际只能新选 3，按法学过滤后无新增仍说 1。手填英语和法学同组，列表显示 1，弹窗及表内两条。另有 375/320 鼠标双击、375 触点二次按下跳转选岗，仅 1280 桌面双击正常。见 red-labels 文本和截图。
- 16:34:53，#204、#208。把当前清单的可选范围、变更核对和手填重复交给同一组判断，入口、无障碍名称、弹窗均区分查看和可填。已选和回执按实际志愿组统计，包括该组手填项。纠正 tests/recommend.cjs 原来在只读历史与跨省要求“可填专业”的错误预期。已变计划和专项分支也检查“查看专业”。
- 16:35:03–16:37:49，d26f696 + 1ed365f34b，build-labels 构建和类型通过，green-labels 单独执行 7 个 label- 案例全部通过。reco-labels 执行 node tests/recommend.cjs 两宽通过，actions-labels 执行 node tests/voluntary-actions.cjs 30 项通过，dialog-labels 执行 node tests/major-dialog.cjs 双标签与三宽通过。没有据此放行 #214，另在 Android OfflineJourneyTest 记录同坐标触摸两次后路由及保存条数。

## 连续输入和小屏布局

- 16:38:34 将本地 9c3c64f 与前序更正重放到 #203 的 322f1b9 上，得 2eb447e。16:38:43 发起 Android [52258453426](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52258453426)，API 35 仪器操控两次触摸相同位置。16:42:52 记录原生年级选择及 Back 取消已成功，第二次触摸后重开组时取不到坐标，OfflineJourneyTest.java:240 失败。该失败未单独证明点击目的地。16:47:55 单独推送 b326722 加强设备测试，记录原触摸命中、第二次触摸命中和默认操作是否被阻止。
- 16:39:11，#214 在成功提交后拦截 500 毫秒内原坐标附近 12px 的重复点击，键盘与不同位置可继续操作，提交失败不启用。16:39:27 build-double-1 构建及类型通过，2eb447e + 8d4f516813 的 double-1 执行 FLOW_ONLY=^double- node tests/voluntary-integrity.cjs，桌面、两组小屏鼠标、触屏模拟全 4 项通过。16:39:37 reg-double-1 执行 node tests/voluntary.cjs，1280/375 通过，320 首组按钮中心 y=584.36 已被底栏挡住。补 [#217](https://github.com/tanghongliang1024-boop/zhaopin/issues/217)。
- 16:41:25，2eb447e + 482c4bbf3c，red-217 增上沿和下沿点击命中，320 先在原中心断言失败，截图 red-217/320-failed.png。补类别后摘要多一行，收紧文字分隔和窄屏间距。16:42:26 build-217 构建类型通过，green-217 同一文件三宽通过，含三视图、展开、添加、重排、刷新及返回。
- 16:42–16:44，Codex 在 Chrome 原有[掌上高考](https://mnzy.gaokao.cn/voluntary)标签只读复核已授权模拟表，2/45，213 已填 1、107 已填 2，法学在前、大数据管理与应用在后，专业 3–6 显示添加。另一个[模拟填报](https://mnzy.gaokao.cn/)原标签开始为院校优先，按模式见院校、专业、职业优先。选择专业优先后搜索占位为“专业名称”，冲击和全部院校无结果。切回冲击与院校优先后仍无结果。未修改档案和志愿表。独立旁查 /root/flow428_reference 在原页被主会话占用时仅能打开访客页。现有高就按专业路径对空表和已建表处理不同，有回归测试，原站是否直接写入未获证实，不以本地行为作为一致性依据。

## 浏览器导航与组合回归

- 16:45:16，2eb447e + e474aa3168，red-nav 执行 FLOW_ONLY=^navigation- node tests/voluntary-integrity.cjs。4 败 4 过。后退能释放弹窗和滚动，但前进丢失未保存选择，含关闭确认、院校详情和从志愿表重置。未改、主动放弃、换身份及换版本不恢复均通过。#211 是高就防止草稿丢失的修正，掌上高考只观察到弹窗主动关闭和切组规则，浏览器历史前进未取得依据。
- 16:49:00，浏览器历史只附随机标识，标签页内存保留最后一份被导航打断的选择。回到同一历史项时检查身份、档案、整份表和资料版本、计划身份。成功保存、主动取消、跨账号和错版本不可恢复。原有切组丢弃临时选项不变，未提供跨刷新或关闭标签页的草稿恢复。
- 16:49:06–16:49:54，cb71b91 + dce8f1a07c。nav-build1 构建和 tsc --noEmit 通过。nav-ui1 同一八项全过，reg-nav-1 执行 node tests/major-dialog-regressions.cjs 20 过。16:50:09–16:51:32，flow-all1 不设分组过滤完整执行 node tests/voluntary-integrity.cjs，28/28。flow-quick1 执行 node scripts/test/architecture.mjs、node scripts/build/public-mirror.mjs --check、node node_modules/vitest/vitest.mjs run tests/unit/admissions，架构、951 文件及 21 个文件 371 项通过，flow-guest1 执行 node tests/mock-choice.cjs 通过。无跳过，原有其他受影响回归和正式独立审查另记于 PR。

## 首审发现及更正

- 16:48–16:54，Android API 35 同一触摸脚本，b326722 [52259867284](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52259867284) 失败，日志确认第二次触摸后实际进入 graduate.html。cb71b91 [52259944934](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52259944934) 通过，设备日志首击 save 正常，第二击确实命中 graduate，默认跳转被阻止。以上未代替最终 APK 验证。
- 16:51:30–16:54:01，前述 dce8f1a07c 与提交 47b4649（提交时仅续写记录，产品相同），flow-regular1 执行 node tests/voluntary.cjs 三宽，flow-actions1 执行 node tests/voluntary-actions.cjs 30 项，flow-grade1 执行 node tests/exam-changes.cjs 14 项，flow-grade2 执行 node tests/exam-grade.cjs 三宽，flow-dialog1 执行 node tests/major-dialog.cjs 三宽和双标签，flow-reco1 执行 node tests/recommend.cjs 两宽，通过。
- 16:54–17:07，/root/flow428_audit 在固定 47b4649 独立复测七项历史问题，详见 outputs/flow428-audit/review47b/README.md。含触点、分组和回显，1920、1280、375、320 逐项看三专业的代码、学费、学制、人数和已收录分年数据。探针起初 6 个等待目标和 4 个缩写口径错误均保留。/root/flow428_review 正式审查代码及测试，复跑 28/28，另有四项实测阻塞，首轮不能通过。见 outputs/flow428-review/scope-02、other-01、other-base。江西计数属本轮回归。
- 17:01:56–17:02:35，47b4649，review-red1 运行 FLOW_ONLY=^review- node tests/voluntary-integrity.cjs，3 过 5 败。#219 按学科和按专业单卡恢复后可选组扩大。#222 无组号同卡选非首项或多项少计一条。#223 跨页删目标后无旧稿出口。指定位置从首页进入仍通过，依独立复现改由高考信息往返三次，review-red2 两例均失败，#221 备选 10 提示和取消入口消失。
- 17:03:10，按原候选计划身份恢复同校范围，在导航渲染前载入位置，按弹窗实际覆盖的正式填报单位统计，已删项核验笔记允许核对后放弃。review-build1 构建及类型通过，review-green1 7 过 1 败，已删笔记重复显示两次。17:04:03–17:04:50，人工触发 ownerChanged 的聚焦控件反例，owner-red 笔记、owner-red2 高考信息两项失败。#224 重建页面使旧控件同步触发失焦变更，重新采集已清理的草稿。该试验为 UI 身份事件，未使用生产账号，不能证明真实服务的权限性质。
- 17:05:04–17:07:08，47b4649 + 94bddbb6c5，重建 DOM 时不再接收旧控件变更。review-green2 同一过滤器 10/10，flow-new-all 完整 38/38，flow-new-mock 旧清单通过，flow-new-profile 高考信息 14/14，flow-new-grade 三宽通过，均无跳过。其他回归、独立复审以及最终提交见 PR。

## 第二次独立审查和交叉条件

- 17:07–17:09，固定 05a17e3。此外 flow-new-regular 执行 node tests/major-dialog.cjs 双页及三宽，flow-new-reco 执行 node tests/recommend.cjs 两宽均通过。17:10 前后 /root/flow428_review 再审 05a17e3，原修正路径、实际缓存切换合成用户通过。完整重跑只有 37/38 通过。第一次失败的双击还会在浏览器忙时发生，弹窗与核验笔记并存时跨页删除也能丢稿。证据见 outputs/flow428-review/review-05a17e3.md、double-01、boundary-01、stale-02。#214 #223 追加反例。移动首屏超过原预算，登记 #225，[52262980528](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52262980528) 测得 654280 B，gzip 180808 B。[52262980490](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52262980490) Maven 429，未到设备测试。
- 17:14:46–17:15:10，05a17e3 + 0930aa5ec3，cross-red 执行 FLOW_ONLY='^(boundary|cross-stale)-' node tests/voluntary-integrity.cjs。5 败 2 过。320 真实指针配受控时钟，按下到抬起 450→540 ms 两种点击次数与延迟双击均进入 graduate.html，90→120 ms 拦截和 900→930 ms 新单击正常。1280 删一行仅在切表后见笔记，320 删整表笔记消失。
- 17:15:32，05a17e3 + 8b7928d1c5，lazy-red 执行 BROWSER_CHANNEL=chrome node --test --test-name-pattern 'admissions is useful|lazy simulation|provincial previews' tests/e2e/ui/instant-home.cjs。2 败 1 过。首次浏览超限，拦截完整模拟脚本使摘要也打不开。按下时间和多次点击识别补充保护，更新到达时在失效弹窗分支前转存草稿。首屏仅用学年脚本，打开高考信息和填报才取完整模拟脚本。预算、超时、原双击和触摸断言均保留。
- 17:16:09–17:16:58，05a17e3 + 15a7451e9e，fix-build3 构建和类型检查通过。cross-green1 运行原两组及 double 组 11/11。quick-cross1 架构、镜像 952、招生单测 371 通过，mock-cross1 旧清单通过。lazy-green1 降至 563000 B，gzip 150293 B，重试后关掉未保存的高考信息，没有满足显示方案管理区的前提，测试 2 过 1 败。改为在重试成功后实际选湖南、物化生和高一 2029，填 600 分并保存，再核验落盘和跳转。17:19:15–17:19:18，05a17e3 + 952bb7959e，lazy-green2 同命令 3/3 通过。附加回归、复审及设备验收见 PR。

## WebView 保存后再次触摸

- 17:19–17:23，94350d2 复核通过本地范围。完整 node tests/voluntary-integrity.cjs 45/45，node tests/exam-grade.cjs 和 node tests/major-dialog.cjs 各三宽通过，BROWSER_CHANNEL=chrome node --test tests/e2e/ui/instant-home.cjs tests/e2e/ui/major-schools.cjs 26/26。/root/flow428_review 第三轮固定 Git 字节复审，测试 45/45、冷启动 2/2、额外独立探针 22/22，含 1/3/6 倍降速、触摸及删表。测试审查和完整代码本地通过。报告 outputs/flow428-review/review-94350d2.md。
- 17:24–17:27，[Android API 35](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52264906382) WebView 实际导航到 graduate.html，#214 再次未通过。17:28:21，94350d2 + f5b85f58d0，android-frame-red 执行 FLOW_ONLY=^boundary- node tests/voluntary-integrity.cjs，延迟首帧至 400 ms，在 680 ms 按下、730 ms 释放会穿透，1 败 5 过。该反例可复现相同后果，失败设备当时尚无精确触点时钟，不能据此反推其实际间隔。2d974c1 为探针及红测版本，在测试内保存合成点击目标、按下与帧时间，跨页也可读回，收紧首击保存和第二击选岗、阻断及未导航的要求。
- 17:29:24–17:29:43，2d974c1 + b23a39fbbe，frame-build1 构建与类型检查通过。由保存回执第一帧起计算手势，保留早按晚抬与浏览器双击判断，监听器与草稿分离，在离页、导航或正常点击时释放。frame-green1 执行 FLOW_ONLY='^(double|boundary)-' node tests/voluntary-integrity.cjs，10/10，含 900 ms 正常点击进入选岗。设备结果和复审结论另见 PR。
