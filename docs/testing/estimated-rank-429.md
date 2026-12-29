# 2027 届高考信息预估分与参考位次

[问题 #240](https://github.com/tanghongliang1024-boop/zhaopin/issues/240) · 分支 `codex/estimated-rank-429` · 基线 `a7665e01645fedecb190767533865100a484c15a` · 以下时间均为北京时间（UTC+8）。

2026-12-29 10:21 开始，Codex 在 Windows PowerShell 核对 main、工作区、4.1.28 和数据清单 `20261227-hn-425`。最初复现 2027 届估分未显示 2026 年位次。10:24 读码定位：表单只查高考所属年，历史年级测试还接受空位次。10:27 登记缺陷。以下记录区分界面自动参考、个人保存的实际值和同年分档，均使用合成考生。

## 最终验收口径

10:28 用户澄清后同步修改 #240。任何所属届都应使用最近已经公布的高考一分一段。当前样例中 2026、2027、2028 和 2029 届均应查 2026 年。正式成绩按所选高考年核对。省份、首选科目和精确整数分数共同确定同分累计人数，跨年参考值不得污染本届正式数据、批次线及志愿表。

10:29–10:30 原表复核。Windows PowerShell 7.7、Python 3.14.6、BeautifulSoup、pypdf 与 Poppler。首次 requests 未能验证湖南证书，改用系统 curl.exe 验证 HTTPS 抓取。第二次并行 PDF 渲染进程异常退出，改为串行 pdftoppm，逐源 SHA-256 与清单一致，HTML 档分列及两页 PDF 核对如下。独立期望为累计人数，同分起点按前一分的累计人数加一。

|2026 年普通类原表|分数|本段人数|累计人数|同分区间|
|---|---:|---:|---:|---|
|[湖南物理](https://www.hneeb.cn/hnxxg/741/742/content_4687.html)|600|493|18876|18384–18876|
|[湖南历史](https://www.hneeb.cn/hnxxg/741/742/content_4686.html)|600|75|2139|2065–2139|
|[江西物理第 4 页](http://www.jxeea.cn/jxsjyksy/gsgg91/2070077118825013248/lKCJfQem.pdf)|600|393|15022|14630–15022|
|[江西历史第 3 页](http://www.jxeea.cn/jxsjyksy/gsgg91/2070077118825013248/xkO8FFcL.pdf)|600|91|2100|2010–2100|

湖南物理 601、599、560 分分别累计 18383、19372、43928。首轮测试环境为 Node 24.3.0、Playwright、隔离 Chrome 访客，固定北京时间 2026 年 12 月，根目录及 dist 均为本地静态文件，未调用生产账户。

## 开发与测试

以下版本指基线加差异摘要，未跟踪文件也按 Git blob 单独记录。下表和 PR 追加记录共同构成执行证据。执行者为 Codex，除另标外没有跳过用例。

- 10:31–10:34，先改 `tests/exam-grade.cjs` 检查输入框、参考年及保存再编辑。实际 1280、375、320 三个宽度全部返回空字符串，期望 18876。把旧表单查询原样接入可注入的数据端口，`tests/unit/admissions/score-rank.test.ts` 8 失败、1 通过（正式成绩）。`tests/score-rank.cjs` 在先打分、后选物理时等不到 2026 年结果。
- 10:34–10:35，抽取严格 TypeScript 精确档分匹配，按所选省份已收录、非空、截至北京时间当年的一分一段选最新年。单测 9/9。正式成绩仍按报考年查，推荐和批次线按原有规则。共享模块改动导致 choices 构建校验检测到旧包，重生成镜像后通过。首轮网页估分 5 场景和年级 3 场景通过。
- 10:35–10:38，[问题 #241](https://github.com/tanghongliang1024-boop/zhaopin/issues/241)。多页场景 10 通过、5 失败，4 个仍把跨年估算的显示值与空的持久化位次混为一谈或读取未完成，另 1 个横屏按钮遮挡。改为等待结果，分别断言存储、重绘、手填及展示，14 通过、横屏仍失败。另补三个反例，确认 600 改成 600.5 保存后仍保留 18876，冷启动志愿首页不显示位次，新访客误显示待查。改为根据当前输入保存，未命中清除旧值，自动位次带来源，同年估分留存，跨年只展示，手动输入独立保留。位次查询放入共用高考信息包，恢复空白资料提示，修正横屏遮挡。复跑 8/8、15/15、3/3，单测含换届 13/13，类型、架构、选择流程通过。
- 10:41–10:43，安卓版本断言先见 30 而期望 31，升级 4.1.29 后版本 2/2、离线资源等 19/19。录取单测和特征回归 466/466，镜像 952 份通过。可填专业与保存志愿表的三种宽度、同步冲突 17 场景均通过。补查正式成绩时分数字段标签和未收录地区提示，5 场景失败。修正为“高考分数”和明确告知手填，8 场景均通过。仅 prepare:web 后原生目录的 admissions.js 仍旧，离线校验 18/19，继续执行完整 sync:android。Capacitor 同步自动写入的本地依赖路径不进入提交。

## 判定范围

浏览器界面取自根目录和 dist 的应用与公开原表。2027 年表上线模拟只在本地构造，实际站点不含这张合成表。快速改分使用可控 Promise，并保留手填、清空、重载与旧请求晚到的断言。两页编辑使用同一隔离访客的真实 storage 事件。静态测试不证明线上账号数据库、真实录取结果或全国招生计划完整性。招生库没有更改，未据此验收全国数据。Android WebView、独立审查、PR 状态与双站发布须以对应提交后的追加证据为准。

## 本地运行索引

10:43–10:44 重新同步后 19/19，年级、参考位次、冲突及推荐复测全部通过。独立数据验收 Agent `rank429_dataqa` 重新下载原表并逐行核对 2,297 行。首个验收脚本未重置 375 分，保留其失败日志并修正脚本。10:43:26–10:43:40 对 admissions.js 的 a59dd1f0 版使用隔离 Chrome 执行 4 年级 × 4 张表 × 751 个整分。9,172 次命中、2,844 次无精确档分、零错配。这是程序触发表单输入事件，页面控件切换使用 Playwright，不将其计为人工键盘或设备测试。

时间为 2026-12-29 UTC+8。原始日志在工作区 outputs/rank429/ 对应同名 log，截图在各场景目录。下表为本次命令和结果的仓内副本。差异列是工作树 diff 摘要与未跟踪业务文件清单的 Git 摘要前缀，基线同页首。所有命令都从仓库根目录启动，退出码 0 为通过，其他值保留失败。

|时间|运行|差异|命令|退出码|
|---|---|---|---|---:|
|10:29:34–10:29:35|source-01|e69de29b+e69de29b|`python -X utf8 ../outputs/rank429/source-check.py`|1|
|10:30:15–10:30:16|source-02|e69de29b+e69de29b|`python -X utf8 ../outputs/rank429/source-check.py`|-2147483645|
|10:30:23–10:30:24|source-03|e69de29b+e69de29b|`python -X utf8 -u ../outputs/rank429/source-check.py`|0|
|10:31:37–10:31:40|red-grade|f375220d+e69de29b|`$env:GRADE_EVIDENCE='../outputs/rank429/red-grade';node tests/exam-grade.cjs`|1|
|10:32:43–10:32:43|red-domain|f375220d+f9302197|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/score-rank.test.ts`|1|
|10:34:17–10:34:26|red-input|8ae8a0a0+fa51b626|`$env:RANK_EVIDENCE='../outputs/rank429/red-input';node tests/score-rank.cjs`|1|
|10:34:49–10:34:50|green-domain|886ca5a2+faee2796|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/score-rank.test.ts`|0|
|10:35:25–10:35:26|build-01|4fffc407+faee2796|`Copy-Item admissions.js,admissions-facts.js -Destination dist;node scripts/build-simulation.mjs;if(!$LASTEXITCODE){node scripts/build/choices.mjs --check}`|1|
|10:35:32–10:35:32|build-02|8e7f6554+faee2796|`Copy-Item admissions.js,admissions-facts.js -Destination dist;node scripts/build-simulation.mjs;if(!$LASTEXITCODE){node scripts/build/choices.mjs;if(!$LASTEXITCODE){node scripts/build/choices.mjs --check}}`|0|
|10:35:33–10:35:34|type-01|cfe1af6b+faee2796|`npm.cmd run typecheck`|0|
|10:35:34–10:35:43|ui-01|cfe1af6b+faee2796|`$env:RANK_EVIDENCE='../outputs/rank429/ui-01';node tests/score-rank.cjs`|0|
|10:35:44–10:35:57|grade-01|cfe1af6b+faee2796|`$env:GRADE_EVIDENCE='../outputs/rank429/grade-01';node tests/exam-grade.cjs`|0|
|10:35:57–10:36:10|changes-01|cfe1af6b+faee2796|`node tests/exam-changes.cjs`|1|
|10:36:10–10:36:34|recommend-01|cfe1af6b+faee2796|`node tests/recommend.cjs`|0|
|10:37:24–10:37:36|changes-02|854574fc+92e53d7b|`$env:EXAM_EVIDENCE='../outputs/rank429/changes-02';node tests/exam-changes.cjs`|1|
|10:37:24–10:37:45|red-241|854574fc+92e53d7b|`$env:RANK_EVIDENCE='../outputs/rank429/red-241';node tests/score-rank.cjs`|1|
|10:38:10–10:38:11|build-03|fe074e93+8156fe4e|`Copy-Item admissions.js,admissions-facts.js -Destination dist;node scripts/build-simulation.mjs;if(!$LASTEXITCODE){node scripts/build/choices.mjs;if(!$LASTEXITCODE){node scripts/build/choices.mjs --check}}`|0|
|10:38:19–10:38:31|changes-03|d3e01590+8156fe4e|`$env:EXAM_EVIDENCE='../outputs/rank429/changes-03';node tests/exam-changes.cjs`|0|
|10:38:19–10:38:32|ui-02|d3e01590+8156fe4e|`$env:RANK_EVIDENCE='../outputs/rank429/ui-02';node tests/score-rank.cjs`|0|
|10:38:31–10:38:33|type-02|d3e01590+8156fe4e|`npm.cmd run typecheck`|0|
|10:38:33–10:38:34|unit-02|d3e01590+8156fe4e|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/score-rank.test.ts tests/unit/admissions/exam-years.test.ts`|0|
|10:38:34–10:38:35|arch-01|d3e01590+8156fe4e|`npm.cmd run lint:architecture`|0|
|10:38:35–10:38:38|mock-01|d3e01590+8156fe4e|`node tests/mock-choice.cjs`|0|
|10:38:32–10:38:45|grade-02|d3e01590+8156fe4e|`$env:GRADE_EVIDENCE='../outputs/rank429/grade-02';node tests/exam-grade.cjs`|0|
|10:41:07–10:41:07|red-version|91963a86+8156fe4e|`node --test mobile/tests/release.test.mjs`|1|
|10:41:22–10:41:23|green-version|fc7b822b+8156fe4e|`node --test mobile/tests/release.test.mjs`|0|
|10:41:24–10:41:28|mirror-01|fc7b822b+8156fe4e|`node scripts/build/public-mirror.mjs --check`|0|
|10:41:22–10:41:29|unit-admissions-01|fc7b822b+8156fe4e|`node node_modules/vitest/vitest.mjs run tests/unit/admissions tests/characterization`|0|
|10:41:29–10:41:31|public-01|fc7b822b+8156fe4e|`node scripts/test/public-artifact.mjs`|0|
|10:41:29–10:41:41|ui-03|fc7b822b+8156fe4e|`$env:RANK_EVIDENCE='../outputs/rank429/ui-03';node tests/score-rank.cjs`|0|
|10:41:31–10:41:44|mobile-01|fc7b822b+8156fe4e|`Set-Location -LiteralPath mobile; npm.cmd run sync:android; if(!$LASTEXITCODE){npm.cmd test}`|0|
|10:41:42–10:42:21|major-01|ae8bac28+8156fe4e|`node tests/major-dialog.cjs`|0|
|10:42:21–10:42:34|voluntary-01|fc7b822b+8156fe4e|`node tests/voluntary.cjs`|0|
|10:42:32–10:42:43|red-label|fc7b822b+244b35c5|`$env:RANK_EVIDENCE='../outputs/rank429/red-label';node tests/score-rank.cjs`|1|
|10:42:34–10:42:55|conflict-01|fc7b822b+244b35c5|`node tests/admissions-conflict.cjs`|0|
|10:43:13–10:43:14|type-03|dfe54128+00c7db26|`npm.cmd run typecheck`|0|
|10:43:15–10:43:15|choices-01|dfe54128+00c7db26|`node scripts/build/choices.mjs --check`|0|
|10:43:15–10:43:18|mirror-02|dfe54128+00c7db26|`node scripts/build/public-mirror.mjs --check`|0|
|10:43:18–10:43:24|android-02|dfe54128+00c7db26|`Set-Location mobile; npm.cmd run prepare:web; if(!$LASTEXITCODE){npm.cmd test}`|1|
|10:43:13–10:43:26|ui-04|dfe54128+00c7db26|`$env:RANK_EVIDENCE='../outputs/rank429/ui-04';node tests/score-rank.cjs`|0|
|10:43:26–10:43:40|grade-03|dfe54128+00c7db26|`$env:GRADE_EVIDENCE='../outputs/rank429/grade-03';node tests/exam-grade.cjs`|0|
|10:43:40–10:43:53|changes-04|dfe54128+00c7db26|`$env:EXAM_EVIDENCE='../outputs/rank429/changes-04';node tests/exam-changes.cjs`|0|
|10:43:46–10:43:59|mobile-03|dfe54128+00c7db26|`Set-Location -LiteralPath mobile; npm.cmd run sync:android; if(!$LASTEXITCODE){npm.cmd test}`|0|
|10:43:53–10:44:17|recommend-02|180b57a8+00c7db26|`node tests/recommend.cjs`|0|

## 首次送审与发布检查

2026-12-29 10:45（UTC+8），PR [#242](https://github.com/tanghongliang1024-boop/zhaopin/pull/242) 首个提交 `7cefab077f159aae9a51177529d5479ee0f8debc`，发布树 `a50bdcb31d20119a314744096d8696c7f813f610`。独立验收人 rank429_dataqa 在干净提交重新验证四表 2,297 个条目及全部 12,016 次输入，又用 6 组 33 个检查验证数字年份旧数据、空位次、手填、正式成绩、新年与换表。独立测试与整体审查人 rank429_review 已复跑 8 个查询、3 个年级、15 个冲突场景，另重建三份包、核对 8 个镜像文件、4 份官网表和 25 个首页流程。终审证据附 PR。

10:47–10:51，[学校检查](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52435536939)、[常规发布](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52435536820)、[完整发布](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52435567701) 均在旧缓存标记断言失败，后续步骤未执行。[Android API 35](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52435536835) 原生选 2029 届，WebView 注入合成选科和分数，确认 2026 年同分区间和 18876 在保存前后正确，表内实际位次为空。设备流程通过不替代签名安装包升级检查。

[问题 #243](https://github.com/tanghongliang1024-boop/zhaopin/issues/243) 10:50:00 Codex 执行 `node node_modules/vitest/vitest.mjs run tests/unit/site-tables.test.ts`，首轮 8 通过、1 失败。旧读表脚本标记 hn425-1 已更新到 429，测试仍期待旧标记。仅更新该精确期望，保持 HTML 还原等值和错误输入的断言。差异 f722d5f6，10:50:01–02 同命令 9/9。10:50:06–48 `npm.cmd run test:unit` 完整 120 文件、3,677 项通过。运行生成的本机性能计时留在本地，无产品行为变更。本次修正不改变任何网页或 APK 源码，仍在新提交重跑 CI。

## 独立复查发现手填提示问题

2026-12-29 10:54 UTC+8，独立审查人 rank429_review 针对 `430f0007ec8c` 复跑 51 个浏览器场景、22 个相关单测，并独立核对原表与代码。另构造 2029 届江西历史 599 分，自动 2203 名，用户填入 2188 或清空，页面仍提示按末位估算。测试只核对区间，未核对来源，整体暂缓。审查证据保留在 outputs/rank429-review/review-430f.md、430f/manual.png、430f/races.log，登记 [#244](https://github.com/tanghongliang1024-boop/zhaopin/issues/244)。

11:01:39–51 Codex 在相同浏览器环境执行 `node tests/score-rank.cjs`（e60e38e1），9 场景中 7 通过，手填即时及等待中改值 2 失败。修正为依据当前控件状态重绘来源，保留区间。增加手填相同值、手动清空重绘、重开、跨请求、更改分数恢复自动对照。11:02:33–11:03:14 复跑差异 c6c15615，9/9、`node tests/exam-grade.cjs` 3/3、`node tests/exam-changes.cjs` 15/15、`node tests/recommend.cjs` 2/2、`node scripts/build/public-mirror.mjs --check` 952 文件、mobile 下 `npm.cmd run sync:android` 及 `npm.cmd test` 19/19；后两项浏览器回归运行时差异 299b545a 含 Capacitor 本地生成的依赖路径，已还原。无跳过。独立测试和整体审查须按新提交复审，旧 CI 不用作新提交发布资格。

## 正式成绩及历史存档复审

2026-12-29 11:04–11:08 UTC+8，rank429_review、rank429_dataqa 在 `9796b734124e` 复审 #244。原手填反例已修正，另发现重开正式成绩或 4.1.28 自动保存的估分位次时，因来源缺省被误判手动。两人分别用湖南物理 600 与江西历史 599 复现，并用旧提交的实际表单保存后升级重开。保留 outputs/rank429-review/review-9796.md 和 outputs/rank429-dataqa/audit-9796b734124e.md，另登记 [#246](https://github.com/tanghongliang1024-boop/zhaopin/issues/246)，再次暂缓。

Codex 于 11:08:31–46 执行 `node tests/score-rank.cjs`，419bb80a 的正式与旧档两个反例失败，其余 9 场景通过。只对实际手填操作保留 manualRank，未标记的非空值显示“已保存位次”，保留原数值。11:09:05–46 的 e52d574a 和带本机临时同步路径的 f19775de，以上年级、跨页、推荐、镜像和 Android 同步检查均通过，位次套件 10 通过，1 个后续改分动作尝试在正式成绩中定位“预估分数”超时。校正为分别按“高考分数”“预估分数”的可访问名称精确定位，97e36fde 于 11:09:43–11:10:01 复测 11/11。上述命令和首次失败保留在 outputs/rank429/timeline、red-246、green-246、green-246b 日志。无跳过。
