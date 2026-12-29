# 模拟填报五项数据（#245）

2026-12-29 10:53–10:59 北京时间，Codex 按用户最后补充要求，只读查看 Chrome 已打开的 https://mnzy.gaokao.cn/ 湖南物理、化学、生物，本科 600 分。无需登录或购买即可查看的示例。先看冲击页，武汉大学中外合作［213组］、中南大学国家专项［319组］、华南理工大学中外合作［216组］。点武大可填专业，读 213 药学，新专业五项均空白。点 107，读取专业历年录取；关闭弹窗，不更改账号志愿和个人资料。仅作为界面与算法验收，发布数据需核对一分一段、投档或专业原表，不复制原站数据库。

|级别与示例|年|人数|最低分|最低位次|比我位次|等效分|等效分差|
|---|--:|--:|--:|--:|---|--:|---|
|武汉大学 213|2026|2|606|16047|靠前2829|606|高6|
|华南理工大学 216|2026|5|606|16047|靠前2829|606|高6|
|中南大学 319|2026|15|610|14355|靠前4521|610|高10|
|中南大学 319|2025|17|605|13804|靠前5072|611|高11|
|中南大学 319|2024|6|605|12426|靠前6450|614|高14|
|武汉大学 213 药学 078|2026|2|—|—|—|—|—|
|武汉大学 107 法学 034|2026|2|—|—|—|—|—|
|武汉大学 107 法学 034|2025|5|647|2614|靠前16262|653|高53|
|武汉大学 107 法学 034|2024|5|653|1958|靠前16918|658|高58|
|武汉大学 107 大数据管理与应用 031|2025|5|644|3097|靠前15779|650|高50|
|武汉大学 107 大数据管理与应用 031|2024|5|646|2730|靠前16146|652|高52|
|武汉大学 107 经济学 032|2025|2|647|2614|靠前16262|653|高53|
|武汉大学 107 经济学 032|2024|2|648|2511|靠前16365|654|高54|

## 验收范围与过程

时间均为 2026-12-29 北京时间，开发者 Codex，Windows 11，本地 Chromium 隔离合成用户，分省静态数据随 Git 版本。原始命令、差异摘要和各轮日志保存在工作区 outputs/metrics430。

- 10:53–11:17 对照截图和页面，登记 #245。核对远端 main 为 a7665e0，依赖 #242 修复的预估位次。从 #242 的 50f25ce 单独检出 codex/score-metrics-430，git status -sb 无本地改动。待前置合并核对主干树。
- 验收要求：院校优先、专业优先、投档线、可填专业及已保存志愿表的年份行统一显示最低分、最低位次、比我位次、等效分、等效分差。录取和计划、组线和专业、实际位次和同分末位分别核验。不得拿组线顶替专业分，有冲突、无对应分段或没有资料时明确留空。核验范围为当前随包记录，不宣称已有全国完整分专业录取资料。
- 已邀请独立数据审查 metrics430_dataqa 从原表复核。发版前另请独立 AI 审查测试、完整差异和证据。

## 功能开发首轮

首次基线 50f25ce。11:37:30 #242 squash 合入 main 4eaf5289838e1d259098fc9dc2fba943206c52e5，与 50f25ce 的整树 912740f0b37fc7436d6fefb60799e0eea87ffafd 完全相同，发布目录 9f45af08266e5b6b207b6e7753f515d588326359。下表差异标识按 outputs/metrics430/timeline 的已跟踪差异及另列的新文件摘要，直至下次提交。

|时间|命令、记录名与变更|结果和更正|
|---|---|---|
|11:21、11:25|node node_modules/vitest/vitest.mjs run tests/unit/admissions/score-metrics.test.ts；node tests/score-metrics.cjs|domain-red 七个失败，缺五项、没有当年专业分、同分段缺位次、校方更名。ui-red 六个失败，三种宽度、手填、同分、跨届均未出现 213 组五项。首败见 #245、#247。|
|11:31|9c3a5645，拆出 score-metrics.ts。上述单测加 major-selection.test.ts；node --experimental-strip-types --test tests/recommend.test.mjs；npm.cmd run typecheck|18/18 通过。旧测试中普通批简称的 1 项失败，类型检查指出只读专项组尚缺 metrics，见 #251。|
|11:36–11:38|8dd59d0e、a1c39ddc，先改长理预期，重跑上述命令。node tests/major-dialog.cjs 与 node tests/voluntary.cjs 扩大至完整六格后先跑旧 bundle|批次和省属位次两处失败，长理 575 分原值 25681 对应 587，应为 25798 对应 586。兼容湖南普通类的两种批次名，仅长理 2024 采用地方加分列。类型检查、18 单测及 34 回归均通过。日志 domain-251-252-green 的外层变量未展开，命令为 undefined，**不记为通过**。修正记录器对空命令和 PowerShell 错误的处理并使用 domain-251-252-rerun。旧弹窗和已存表法学既有六格在 1280/375/320 均通过。|
|11:40–11:43|a1c39ddc，python -X utf8 ../outputs/metrics430/csu-fetch.py；node node_modules/vitest/vitest.mjs run tests/unit/admissions/csu-history.test.ts|下载官网九份响应，与独立审查者另行取得的六份 2024/25 源文件逐条一致。空适配器 3 失败 1 通过，按分段实数替代示例人数后同样 3 失败。补中南 94 条后邓迪单项仍缺 36 人。补精确项目计划关联后 4/4，见 #248、#253。|
|11:46–11:48|af15746f、4453e973。node scripts/build-simulation.mjs；Copy-Item -LiteralPath admissions.js,admissions.css,index.html -Destination dist；node -c admissions.js；npm.cmd run typecheck；node tests/score-metrics.cjs；node tests/recommend.cjs、major-dialog.cjs、voluntary.cjs|首次五项 UI 3 通过 3 失败，按专业“法学”有 12 条而首屏仅 6，见 #254。实际操作“显示更多”并核对每页项数，增加低于本人情形，三屏共 7/7 通过。类型、推荐 2 宽度、专业弹窗与保存志愿表各 3 宽度均通过。|
|11:49–11:55|4453e973、cc66ec9b、4546bc1f。node --experimental-strip-types ../outputs/metrics430/coverage.mjs；node --test mobile/tests/release.test.mjs；npm.cmd run lint:architecture；node scripts/build/public-mirror.mjs --check；npm.cmd run audit:business；npm.cmd run test:unit|组线和专业分别盘点。Android 包验收首次 31 不等于 32，改 4.1.30 与说明后 2/2。架构、952 文件镜像、122 文件 3688 项通过。业务验收有既有数据缺口，见下。|
|11:55–11:57|83a0084d、ec78ddaf。node tests/score-metrics.cjs；重建；同套件、node tests/voluntary.cjs、node tests/major-dialog-regressions.cjs|7 通过 1 失败，江西中国矿业大学多个未标组号专业被汇总为同一组 108 人，见 #255。未列组号的卡片及已存表不计算组名额，专业仍保留计划。8/8、三宽度志愿表及弹窗专项通过，无跳过。|

### 来源与分数口径

湖南组线按当年本科首投，位次取一分一段中该分数累计。等效分为演练年份同省同科类唯一包含这一位次的逐分行，比较用其最低位次减考生位次、等效分减考生分数。专业先匹配院校、专业完整名称、分省分年及科类、项目与批次，再取唯一录取行。未公布专业最低位次时按录取年同分末位换算。计算结果为练习参考。缺少专业线时不补组线，缺表、合并分段和反查冲突不插值；计划数不取录取人数。2026 武大 107 法学在 2025 校方内部为 06 组。020101 跨年全名变更须在同年计划中验证唯一，不能把同码其他班型视作同一专业。

- [2026 湖南首投](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202607/t20260719_34029635.html) F4407、F4619、F5119。2026 物理分段第 92、98 行。2025 首投 H3917 及 2024 H3614。依照 [省教育考试院 2024 说明](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202406/t20240624_33335278.html)、[长沙理工大学当年章程第十四条](https://www.csust.edu.cn/zsw/info/1055/1786.htm)及省表 A2 项 5，长沙理工的 2024 组 211/210/212 用含全国性及地方性加分列，575/543/510 对应 25798/46758/77495 名，等效 586/556/523。修订 hn424.md 当时的统一口径，#252。武大、中南、宁夏大学继续使用全国性加分列。
- [中南国家专项录取](https://zhaosheng.csu.edu.cn/lnfs/gjzx.htm) 2617 F，[专项计划](https://zhaosheng.csu.edu.cn/a26jhyl/jh_gjzx.htm) 3607 F，[邓迪国际学院](https://zhaosheng.csu.edu.cn/lnfs/zndxddgjxy.htm) 2619 H，校方公开筛选湖南及各年，行序从 1 起。2024 专项 C 列为选科组合，单独取首选科目。邓迪 2025 计划采用另列明确科类与项目全名的中南本科普通类计划原行。2026 两个分专业录取查询无行，不能推断未招生。

|校方表|年|行数|下载 SHA256|
|---|---|---|---|
|2617|2024|23|d6010ccb34ae798c917bbb94ace892fe7a0564f0cc5798d5ec023d996e5226bd|
|2617|2025|19|512627e3913a960ac95400b1edfc022d8c74880e9b835cf8b2ce72bdf35ac6e1|
|3607|2024|23|9b0d691ef4dcd015cee8d521c3781ff10e423cb5c8fb895fc176e1492d773008|
|3607|2025|19|e16294a258cee30d8d86b31f1c322cae3fc9e9c473f5a76342fe0150b0e1a4ad|
|2619|2024|5|bb296dc3f0532414d705b98a2e342c808af599967b433a375493c60a9939f7a6|
|2619|2025|5|95241c7849cf0ffa725a5082ed38dc2afc2ad4c2cfe06c4f284e30d9a9dde50d|

### 阶段范围

本轮是模拟填报展示与资料核验，未尝试正式志愿投递或访问真实用户。全站业务验收第一次由 scripts/test/business-acceptance.ts 生成 .test-artifacts/business/admissions-gaps.json，274536 格中有投档或录取但无专业计划 27631 格，同格需要对照 4427 格。功能和资料覆盖分开判定，不能宣布全国计划验收完成。独立数据审查者 metrics430_dataqa 从原件反查 17405 条湖南首投、4524 条省分段，武大 332 行和中南 160 行，以及参考页面 13 例共 65 格。按实时行序比对武大第一轮有 206 行移位，按同一归档定位并核对完整记录多重集合后，无值差异。详见 outputs/metrics430-dataqa/source-audit.md。补充资料的验收另列。

### 2026-12-29 第一轮审查与湖北补表（UTC+8，Codex，Windows，Node 24.3）

首版 026afcd7 的独立测试与整体审查暂不通过。metrics430_review 对照完整差异，在 17 种宽度逐格核验 13 例、94 行中南录取或计划。12:13 起按 outputs/metrics430-review/review-026afcd.md 中的反例逐项录入 #261–264。未经复审不合并。以下时间和差异标识对应 outputs/metrics430/timeline，标签对应同名日志，Chrome 使用隔离本机静态站，非线上账号。

- #259 的设备构建 [52446143290](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52446143290) 在同一 Java 方法重名，未执行界面。12:13 提交 51a389c 仅重命名指标选择器，[52447007135](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52447007135) Android 校验通过，含武大 213 组与药学不借用组线。该包仅作先期校验。
- 12:14 的 51a389c+f729917f，node node_modules/vitest/vitest.mjs run tests/unit/admissions/score-metrics.test.ts，review-01-red 4 败 7 过。明确位次被别的分数覆盖、同年异码或异校区、普通与中外同号、固定趋势覆盖显式位次。改为原年双向唯一、核验明示身份、按招生类型或专业标注核验组用途、显式不同位次停用预设。00d133d9 复跑 11 过，node --experimental-strip-types --test tests/recommend.test.mjs 34 过，重建后 node tests/score-metrics.cjs 8 过。首次 typecheck 因两个合成测试显式使用 undefined 失败，改为省略未赋值字段，12:21 hb-types-01 通过。
- #265 的 [52447007018](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52447007018) 与 12:21 choices-stale-red 的 node scripts/build/choices.mjs --check 均发现共用领域代码的旧包。随 simulation.js 联动执行 node scripts/build/choices.mjs，再 --check 通过。两份入口 choices.js?v=430。首次改版时文件读取锁冲突，复核 16249 字节原件后重试并校验。
- #256 的独立审查 hb_rank_source_review（026afcd7，outputs/hb-rank-source-review/source-audit.md）6008 次估分中 4316 次缺位次，5330 组有分段却未显示四项。12:16–12:19，51a389c+cd58ad5d，node tests/score-metrics.cjs 湖北两例失败（仅 618 和 628 显示），node tests/score-rank.cjs 的 1280、375、320 三例均未取到 23608。新增 tests/data/hubei-ranks.test.ts 首次编译有非空断言空格错误（0 测试，不计红测），改正后 hb-data-red2 两例失败，0 对 1079、5331 对 1。
- 12:08 下载[省教育厅 2026-06-25 原图](https://jyt.hubei.gov.cn/bmdt/ztzl/gxzs/zkyw/202606/t20260625_5964816.shtml) w1–5、l1–5。12:15 以表格横线分栏逐格识别，分数、人数、累计均独立读数，校验相邻累计差，5 处不连续分数均为原表高分跳行。见 outputs/metrics430/hb-source-01.log、hb-extract.py、hb-ocr-01.log。各图片 URL、SHA256 在 manifest 的 hb-2026-rank-*，行号从各栏第一条数据算起。原顺序 [图名,栏,行,分,人数,累计] 分科 JSON 摘要 db567576c1e00874d7fae6d67ee0bcbcc83a8ce516a180821e7069349f7f7764。
- 12:19 以 python -X utf8 ../outputs/metrics430/hb-databuild.py 校验旧摘要再只增物理 553、历史 526 行。10 图总共 1079，数据合计 719106、来源 9276，计划与投档原分片未改。数据版本 20261229-hb-430，切换同版专业索引并更新入口预览。[省本科普通批平行志愿](https://jyt.hubei.gov.cn/bmdt/ztzl/gxzs/zszy/zsfw/202607/t20260727_5983787.shtml) 27 组无最低分，历史 672 缺省分段，不能插值，其余 5330 组可反查。湖北 600 物理 23608、历史 3275，武大 15 组 618/14518/靠前9090/618/高18，05 组 628/849/靠前2426/628/高28。
- 12:20 380fcb74 的业务快照先得两项失败（旧版可用、新版未核），发布前须另据原表复核新版。hb-data-01 2 过，hb-ui-01 10 过，hb-profile-01 12 过（保留模拟无表和异步测试）。12:21–12:22，51a389c+9d679237，更新固定摘要后 node node_modules/vitest/vitest.mjs run tests/data/business-admissions.test.ts tests/data/hubei-ranks.test.ts tests/unit/admissions/score-metrics.test.ts 16 过，0 跳过。node scripts/build/public-mirror.mjs --check 953 文件一致。此时未执行签名升级或公网验证。

### 12:22–12:35 湖北复审及分专业实录第一批（12-29 UTC+8，Codex，Chrome 隔离本地，Node 24.3）

0aa9595。独立审查 hb_rank_source_review 从省原件复取 10 张图与 2 份 PDF，10 个来源、1079 分段行、5358 投档行、895 个库镜像和快照摘要均一致。四届 6008 次（4316 位次、1692 空值）、5331 可见投档组、55 关联计划、3 宽度 15993 行逐项通过。其临时副本首次遗漏多点文件，重新核对 2095 份 Git 字节后复跑，16 个 Vitest、10 个指标场景、12 个位次场景通过。见 outputs/hb-rank-source-review/review-0aa9595/review.md。#256 通过，该轮另发现 #268 有备注的 1205 组均漏展示行级说明，修正后需复验。

12:07–12:09 以独立无账号浏览器访问 44 所学校公开分省计划页，点击同源历年录取查询，按省、科类、年份、类型保存可见的分专业结果（outputs/metrics430/portal-visible.cjs、college-visible/requests.jsonl 保存 158 个非空切片的入口与摘要）。不取录取人数作计划数，不拿组分推专业分。12:30 python -X utf8 ../outputs/metrics430/compile-college.py，按全名（仅统一全半角括号）、同校、省、科、类型、校区、批次、年度唯一核对。两位报考代号不与六位专业目录码混用。海大普通常规批对应普通类、长理/矿大/山农在普通表中明确全名标注的中外项目、山大普通本科批对本科批、北理统招、西昌学院旧本科二批保留校方原始定位。每条原表定位和校方原名在 college-observations.json。临时映射交叉索引 observations-trace.json 仅供审查。该表只补模拟填报展示，不用作全站推荐准入、计划数量或其他模块的资格依据。
- 第一批 40 校 1767 项计划、实录 2026 年 1332、2025 年 1299、2024 年 988。首批 JSON SHA256 d602cde14bf3d7fdbb9f8cd7be779b1ec383aca2827c1e9fa94be1990526e8cc。原表 [地大北京](https://zhsh.cugb.edu.cn/zsw/lnfs.html) 湖南物理中外第 2 条数字经济 561/43122，第 1 条大数据 562/42398，保留校内标签与省组号区别（#257）。[青岛农大](https://zsw.qau.edu.cn/zsw/lnfs.html) 湖南园艺录取第 6 条 472 分，省表末位 138685；组 101 为 468/143760。[中国矿大](https://zs.cumt.edu.cn/zsw/lnfs.html) 江西物理地球物理学 605/12748 为校方给出的同分区间首位。江西 2026 组线不公开汇总（[江西省教育考试院说明报道](https://www.eol.cn/kaoshi/gaokao/gkzx/202606/t20260608_2742443.shtml)），专业实录不替代省组。[湖南 2024 政策](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202406/t20240624_33335278.html) 地方性加分仅省属适用，海大 587 用 19611 名。长理专业录取明确 25681 位于 575 分区间，和首投组线末位 25798 分别保留。
- #266 #267 #268。12:27 0aa9595+b9e426e7 的 node tests/score-metrics.cjs 4 例缺实录；12:30 +5fd33e 增加山东理工 517/509 与湖北北京科技大学第 10 组，6 例红测。12:28 college-anchor-red 孤立同名串取一败，12:33 college-24-red 含海大两败。修改为计划完整身份校验、只读关联、当前与过往统一计算；按用户的当前页面及计划和年份缓存；校方来源可点开；分开标明首投及未列轮次的最低录取；湖北按组显示表内备注。12:33 +7c1700f0，node node_modules/vitest/vitest.mjs run tests/unit/admissions/{score-metrics,college-observations}.test.ts 共 16 通过。12:34 +de476780，重建 simulation 与 choices，node tests/score-metrics.cjs（college-ui-01）14 例通过，含 320/1280 两次青岛农大园艺加入、保存、志愿表、刷新后六格核验；npm.cmd run typecheck、npm.cmd run lint:architecture 通过。无跳过。还需独立复审、补查其他校、重跑设备和双站。

### 12:35–13:13 校方原表复审、分段与校区纠正

2026-12-29 UTC+8，执行 Codex，基线 45cb312，Windows 本地 Node 24、Chrome 隔离数据、Python 3、Vitest。逐次起止时间、差异标识、命令、日志摘要见 [执行索引](score-metrics-430-runs.tsv)。原始记录在工作区 outputs/metrics430/timeline，带未跟踪文件 Git 摘要，单次同名 log 和目录保留失败截图。数据见仓内源表定位和分段清单。此节取代上一轮未经复核的 40 校数量推断。

- 独立 hb_rank_source_review 在 45cb312 复核 501 组校方查询和全部 3619 行，确认 #268 湖北 1205 条备注、5331 组有分行三宽度与 6008 次档案。原来 18 个单测与 14 个场景通过仍漏查可见列和跨年校区，第一批分专业未通过。详见工作区 outputs/hb-rank-source-review/review-45cb312/review.md，SHA256 a0b65c74fc27c0e770ea5f1cfd0964845d37ce2b21752301cbbd1ead01508b71。#272 撤去矿大只展示平均分的 269 项，7 校另有 648 条没有公开精确位次，仅保留最低分或首投分。南昌大学按区间说明，云南大学标明首投值 20 行。移除中国地大北京详情未列出的校方代码。college-columns-red 2 项及 not-visible-code-red 1 项先失败，修正公开字段后 19/19。co-match-01 临时变量遮蔽导致失败，02 发现浙理工计划跨行，03 逐行复核，04 调整定位，05–07 追加新原表及方向匹配。
- #260、#267、#269、#271。hn-originals-01/02 因源压缩包路径及严格版 XML 表格识别失败，03 核对教育考试院[艺术相关普通专业](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202607/t20260719_34029633.html)和[本科批第一次征集](https://jyt.hunan.gov.cn/jyt/sjyt/hnsjyksy/web/ksyzkzx/202607/t20260725_34033565.html)。山东师大 Y02 与 101 分开，山西大学、东北林业、山东理工首投与征集并列说明。独立 metrics430_dataqa 从校方计划、湖南首投和 555edu 分组逐行核对 136 条 52 组 838 人，详见 outputs/metrics430-dataqa/extended/history/supplement.md。辅助组只用于展示，保留原计划、推荐分档与保存键。college-more-red 5 个场景失败，hn-hist-first 1/20 失败，hn-hist-ui-01 余 2 个，college-conflict-red 复现桂电 2024 省外高校位次口径冲突。太原理工 110 普通与 107 试验班分开。桂电 27 条保留最低分和冲突说明，暂停换算。co-ui-03 18/18，co-unit-03 22/22。
- #256。湖北 [2024 物理](https://www.hbea.edu.cn/html/2024-06/14293.html)、[历史](https://www.hbea.edu.cn/html/2024-06/14291.html)使用考试院完整图，缺图的转载不用。图片数字初查 112 处累计差异，核准字宽后所有上下行衔接。湖北 2025 和江西 [2024](http://www.jxeea.cn/jxsjyksy/gsgg91/content/content_1856091555406221312.html)、[2025](http://www.jxeea.cn/jxsjyksy/gsgg91/content/content_1938096334352519168.html)共 101 页 PDF，原件与摘要在 outputs/hb-rank-source-review/historical-ranks 和 outputs/metrics430-dataqa/jx-past。regional-red 8/8 缺表，录入四个文件共 4658 条含区间行后 8/8 通过。regional-snapshot-red 两项失败，更新业务快照后 01 仍有把三年总数当年度数的旧断言。补验三年 3454 且 2026 保持 1079 后 02 共 13/13。数据版本 20261229-xeg-430。regional-gap-01 生成全量清单，274536 格中 27631 格无计划，4427 格需对照，未验收全国数据完整性。
- #266 和 #269。在各学校公开查询中逐条绑定同省、科类、年度、类型、专业与招生方向。江西 2026 校方补表 398 条中 303 条公布位次，95 条需用分段。本轮补入吉林建筑、中国传媒和海南热带海洋 56 条。另核[广西大学 2026](https://zs.gxu.edu.cn/info/1277/2274.htm)、[2025](https://zs.gxu.edu.cn/info/1277/2163.htm)、[2024](https://zs.gxu.edu.cn/info/1277/1974.htm)普通类，六份北师大分校区分专业 PDF 由单元格边界识别最右侧最低分。按教育部高校名录主管部门区分湖南 2024 [地方性加分](https://jyt.hunan.gov.cn/jyt/sjyt/xxgk/tzgg/202405/t20240531_33317217.html)。college-extended-red 4 个失败，修正后 23/23。college-direction-red 1 个失败，补齐烟台大学 2024、2025 交流项目与武汉理工历史中外项目，首轮仍错用未补批次的原始武汉理工计划，改用生产 recommend 真实返回值后 24/24。比对独立 hn_more_source_430 的 outputs/metrics430-hn-more/reviewed-matches.jsonl 的 1257 个年度条目，分数、原表位次无差异，另有郑大第五临床学院两年、太原理工中外合办一项待复核。
- #273。prior-campus-red 校区提示与方向隔离 2 个失败，prior-campus-ui-red 320 宽仍显示海南大学园林 570 分且无校区提示。将招考方向纳入关联、核对同名历史计划的目录代码和校区差异，在当年旁提示，不借变动前人数。01 仍缺南昌大学补批次的生产返回值，类型检查遗漏湖北 42，均修复。02 通过 29/29，类型、架构与 957 文件镜像通过，prior-campus-ui-01 19/19。校方关联表此版 SHA256 d272a0f38126cfa1362d6de15ffb6fc4b4bcca9317e86eefbbd86b4f1a41ecc8，96 个入口、2223 个计划关联 4666 个年度记录，2026/25/24 各 1680/1677/1309。年度记录数不代表已覆盖全部专业。

未执行生产写入、真实账号、正式志愿提交或数据库验证。当前为候选版，待独立复审及发布套件。

### 13:14–13:32 独立审查与修正（2026-12-29 UTC+8）

Codex，0f67ffc，环境和数据同上，命令、失败及复测在执行索引。下列独立结论限于该候选，需按修正版本复验。

- hb_rank_source_review 核对旧年鄂赣 16 份官方原件、4658 行分段，6008 处查分、9240 个首尾边界及 4666 个专业年度复算一致。#272 北理工 4 条仍有网页未列的“统招”筛选项，#273 山西大学、海南大学及宁夏大学的校区文字也可能藏在备注。官网复核证据在 outputs/hb-rank-source-review/review-0f67ffc/。hn_more_source_430 从原表核 1260 条含 3 条简称，320、360、1280 宽度及按专业模式核数值。发现 #276 10 校 255 个历史详情同时写有批次和“批次未提供”，见 outputs/metrics430-hn-more/review-0f67ffc/review.md。metrics430_dataqa 核湖南历史 136 关联、江西当年 398 条校方数据、333 个空值及分段，另核 1199 可见年度行。浙江理工同分行次序两次不同，行内容一致。保存山东师大 3 组后在 3 种模式遗失辅助组号，且同一 ID 换来源或校区仍可套用辅助记录，见 outputs/metrics430-dataqa/candidate-0f67/review.md。功能与测试未通过。
- #272、#274。further-scope-red 首次 2 项失败，独立拆分同分次序后 3 项失败。来源按专业定位，删去北理工隐藏条件。湖南物理计划新增 [北京语言大学](http://www.555edu.com/school-1418-1-140/1280824.html) 16、17 行与 [吉林建筑大学](http://www.555edu.com/school-1898-1-140/1281106.html) 35 行的参考关系，省首投 2056 行 572、3008 行 447，均不改变分档、名额及志愿键。专业数据另加郑大第五临床学院不能借用第二临床、太理机械中外简称、广西大学组线 599 与专业 610 双重断言。
- #273。sxu-campus-red 复现山西大学化学类 2025 错带 8 人，核实际就读地和本届办学地点，更新地大北京测试输入的校方备注后 34/34。multicampus-red 复现海南大学分年级安排缺失。补原文后 refs-01 有一处错误预期，物流 2025 和 2026 同为观澜湖，只有 2024 发生变化，已核改为明确检验 2025 无变动、2 人。multi-year-red 复现宁夏大学只写银川，改为包含中卫首年。复核 [山西大学迁入说明](https://bkzs.sxu.edu.cn/sdzl/213aee75a31c41f2b61500ecfc2ad1e2.htm)、[海南大学计划](https://zsfw.hainanu.edu.cn/static/front/hainanu/basic/html_web/zsjh.html)、[宁夏大学计划](https://zscx.nxu.edu.cn/zsw/zsjh.html)。
- #276、#277、#278。further-ui-red 3 个场景未通过（兰大需加载后续页）。补足翻页及保存后检查，further-ui-red-02 复现批次矛盾和志愿表丢参考标注。group-origin-red 2 例确认同 ID 换校区仍匹配。补全 139 条绑定，保留来源定位并去除与之冲突的兜底。志愿表的标题、行说明与表格均区分辅助组、Y02 与专业计划，保存、重开后复验同值。refs-ui-01/02 23/23，refs-02 36/36，类型和 957 文件镜像通过。refs-cov-02 实际读取三省 36 种选科共 3069 个不重复计划，逐一确认 4666 年度绑定可达。湖南 1621 条计划中 1615 条能直接或按公开辅助表关联省组，未列分数的 3 组和未核省组号的地大北京保留空值。

### 13:32–13:45 校方分类成绩与专业组分开（2026-12-29 UTC+8）

- Codex，d92efd6，环境、数据同上。独立 hb_rank_source_review 复验 #272、#273，211 个证据文件、36 单测、23 浏览器场景及另外 18 项、34 对年度行，校区变化不再借用旧名额，复查通过。报告 outputs/hb-rank-source-review/review-d92efd6/review.md。metrics430_dataqa 复跑 44 单测、23 场景与 573 个专业，#277 与 #278 反例已解决。hn_more_source_430 再开 255 个历史详情原文与链接仍在，批次矛盾从 255 降到 0，浙理工首轮最低分 126 条不依赖同分行序。复核证明范围未延伸到本段新增界面。
- #275。在独立公开浏览器复访 33 所学校的历年录取，原始可见表、已选条件和哈希在 outputs/metrics430/public-groups、public-groups-past。校方汇总有“最低分”才使用，矿大的平均分不计。沈阳农业 2025 湖北和长理 2026 物理汇总有中外混列，不用于普通类。长理普通类取[2026](https://www.csust.edu.cn/zsw/info/1095/2674.htm)、[2025](https://www.csust.edu.cn/zsw/info/1095/2512.htm)、[2024](https://www.csust.edu.cn/zsw/info/1095/2317.htm)录取信息原表。鄂赣 2026 普通类计划 71+63、排除 4+2 条中外，2024 物理无化学细分。独立审核已按校方原表核六项。地大北京海南校区有校方物理 2/3 的组别与专业列对应，不等同省级分组。#257 省代号对照关系未确认，#279 三省 99 条普通考生未入列表，单列为后续准入任务。本次没有借用同分倒认省组号。
- public-groups-01 和 public-groups-past-01，scope-reference-01 解析原表，只作展示校方统计。school-sources.json 为查证清单，学校补表 SHA256 f42cc6a51cd914127d06ee28debde401ae5beb276ab662f93bac2c26b309cf29。28 校共 251 条年度参照，含 2026 年 83、2025 年 93、2024 年 75，当前选科查询可对应 943 项不同计划。学校录取不参与专业组分档、投档或保存。
- school-ui-red 29 例中 6 例失败，空补表 school-empty-red 4/4 失败，接表后 school-unit-01 40/40 通过。school-ui-01 仍遗漏吉林建筑大学 209 组首投未列分数。empty-first-red 证实校方计划缺原行 ID，改为核验学校、科类、类型、轮次、年份和唯一真实组号。该校 381 分仅属于专业录取。名额未知不合计。空省组和校方成绩分开显示，校方原表可以点击。empty-first-01 41/41、school-ui-02 29/29、推荐桌面及手机两组、类型检查、架构、957 镜像均通过。未修改正式志愿或账号。

## 2026-12-29 13:46–14:04 UTC+8，7334c9a 基线复审和纠正

执行者 Codex，Windows，Node、Chrome 与同一 2026 年公开计划数据。逐轮命令、开始结束、退出码、受测差异、日志摘要见同目录 score-metrics-430-runs.tsv。覆盖清单、原表、截图与原始日志在本地 outputs/metrics430。均为合成成绩，未连接生产用户接口。

- 独立 hn_more_source_430 在 d92efd6 逐项反查发现 31 条大类或培养方向可复核。#280 的 curriculum-red 失败 1/42、curriculum-ui-red 失败 1/30。按计划、年份、专业类和方向逐项核准，对历史名称不同的情形明确标出专业类参考与原名，未把大类分赋给细分专业，未复制名额。co-match-10、curriculum-01、curriculum-ui-01、curriculum-cov-01 分别核查 4697 条、42/42、30/30、36 个查询组合。
- 独立 metrics430_dataqa 及 hb_rank_source_review 对 7334c9a 复审未通过，分别记录于 outputs/metrics430-dataqa/candidate-7334/review.md 与 outputs/hb-rank-source-review/review-7334c9a/review.md。校方原表与分段反查确认东北林大组 E 为同组 591/29231，计算机校本部、化学、生物技术对应三专业各有录取线。#281 的 nefu-unit-red 和 nefu-ui-red 分别失败 1/43、2/32。改为同年同范围同来源同数值显示一次，列出当前命中专业，有冲突时隐藏该行。单筛生物技术不连带另两项。
- #282 北京农学院原表“最低分录取位次”118056 显式入表。#283 限制河北农业大学保定校区、东林物化、北语不限组，撤回 3 项误关联。#284 北语江西物理 2025 原表不限 559/28888、思政 558/29536、物化 552/33664，13 项同名同选科才显示，余 6 项不推断。scope-unit-red 失败 5/47。scope-ui-red 和 red2 的北语断言受异步加载和空格影响，改判可见数值后 red3 明确复现 2 例跨组选错及 2 例重复。blcu-unit-red 失败 6/48、blcu-ui-red 失败 5/36。修正后 scope-01 48/48、scope-ui-01 36/36。单测校验专业、校区与选科变化，UI 走意向筛选及各年可见指标。
- #285 吉林建筑 209 卡片与弹窗选科文案保留首选科目上下文，区分再选且或。#286 海南热带海洋学院 2024 江西历史中外，复查原始空响应，独立三次及 hainan-live-01 从校方重新筛出市场营销 496/33842 和旅游管理 502/30593，合计 496。单测 hntou-unit-red 失败 7/58，UI hntou-ui-red 失败 2/37。补原表两专业及一行校方统计，选科仅改摘要及完整提示。hntou-unit-01 58/58、hntou-ui-01 37/37、推荐回归 2/2、构建和镜像、类型及架构通过。本轮无跳过，完整发布检查、签名包、双站和独立复审待记录至 PR。
- 36 次合成查询去重得 3069 项计划，2026 组线湖南 1615、湖北 56、江西 0。校方单列关联 265 条覆盖 953 项计划，包括 693 项本年匹配，校方同组按年去重。2026 有专业录取分 1680 项，2025 有 1827 项，2024 有 1407 项。三年至少一年有专业分 2376 项，693 项暂无，#271 的 27 条往年位次冲突保留原分并停止换算。覆盖为这批合成查询的结果，不代表三省或全国全部计划。数据来源缺口和准入别名继续单列追踪。
- co-match-11 生成专业补表 4699 条，53 校，96 来源，SHA256 57c26229cb333ebed949e715a2ca78983d7b2cc097a3895d8c20f648e47d39ca。scope-reference-03 校方补表 28 校，SHA256 9309dd79c7e0458c98c7cde1a5075d2b1611417f815405ec4d4f7fd65b705092。公开定位随单条关联保留。原表以录取概况或分专业表列出的省份、年份、类型、科类及限制条件为准。

## 2026-12-29 14:05–14:23 UTC+8，1a90d65 独立审查后的修正

- 本地 Windows 受测 1a90d65 在 127 文件 3749 项单测、12 项档案位次浏览器、2 项推荐、专业弹窗、12 项弹窗回归、3 项志愿表、移动资源同步后 19 项移动测试通过。Android CI 52461366632 通过，签名候选隔离留存，没有对外发布。audit:business 已执行，274536 格初筛有 27631 格缺计划及 4427 格同格待核，仍不能判为全国数据完整。其他模块验收范围不变。
- 独立 final_metrics430_review 在 1a90d65 复跑 491 项及 36 个合成档案后不通过。#287 在投档线查询中辅助线计入了已匹配专业人数。lookup-red 4/37 失败，山东师大 101 组 8 人和北语 111、吉建 110 的 2 人均不应视为整组名额。先按计划是否有真实组号、是否辅助关联过滤，保留有依据的武大 213 与中南专项人数。#291 三省专业排序原本以院校组线比较。现按视图切换当前专业或组线的实际位次差与最低分，跨分页保留，缺值排在末尾。
- 独立 hn_more_source_430 对 1260 + 31 个年度原表结果无差异，另有 294 个计划身份反例通过。但 #288 保存、刷新后表格里专业类和冲突提示 58 条 × 两宽度 × 两轮均缺失。现在表格与卡片共用五项格式和说明，保留紧凑分数位次对，冲突不泄漏错误位次。#292 更新首页志愿表样式版本，table-css-red 首次失败、table-css-02 通过。实站缓存验证待发布。
- 独立 metrics430_dataqa 复查 265 项校方关联，发现 #289 海南热带海洋 2025 江西历史中外 2 个专业 492/43622 均未展示。#290 对同页专业明细复查。首次本地扫描脚本遗漏 json 导入，reference-program-scan-01 失败，不计为业务失败。02 得到 98 条候选，program-98-red 1/59 失败。独立核对 23 个校方结果页、33 个计划条件，98 个年度同行成绩与省分段一致，71 项不同计划，无已知校区冲突。47 条旧年资料未逐专业列出校区，不据此证明校区一直相同。吉林建筑 2025 江西物理 18 项补录实录分，未用其推算人数。co-match-12 复核并关联共 4797 条校方年度专业记录，2251 项计划，53 校，96 来源。专业补表 SHA256 ba3efbadc759145a0594dd839a4d225869f6657ed6bab98eb9d61dd2eb483883。
- table-ui-red 共 11/41 失败。覆盖人数、表格、排序与专业线，修复后 table-unit-01 59/59、table-ui-01 41/41，table-sheet-01 三种宽度全流程、table-rec-01 两宽度通过。增加三省有缺失值的真实专业混排断言后复跑 table-ui-02 41/41 通过，架构和 957 文件镜像通过。table-cov-01 合成 36 次查询，3069 项计划中 1687 项有 2026 专业分，1895 项有 2025 专业分，1430 项有 2024 专业分，至少一年有分 2383 项。其中 27 项 2024 原表位次冲突仍暂停换算，686 项无专业录取分。此覆盖来自查询结果逐计划核对，不能和全库招生计划完整性混用。
- 本轮 Windows、Node 24.3、Chrome 合成档案及公开分段数据版本 20261229-xeg-430，执行 Codex。记录本地 outputs/metrics430 及同目录 TSV。独立证据另存于 outputs/metrics430-dataqa/candidate-1a90 和本机临时目录 final-metrics430-review 与 hn-430-verify-1a90d65/evidence，复审关键数据及发布回执留在 PR。未连接真实用户服务，未提交正式志愿。冻结版本的重新构建、模拟器、签名验证和独立复审通过前不发版。
