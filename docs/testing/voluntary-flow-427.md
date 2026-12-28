# 可填专业、加入、保存与志愿表的连续交互

执行者 Codex。日期 2026-12-28，时间 UTC+8。Windows、Node 24.3、Chrome 159，静态资料 20261227-hn-425。下列工作区证据位于 outputs/flow427，独立黑盒位于 outputs/flow427-qa。开发、自动化和公开站复测使用合成资料，湖南 2026 本科批普通类、物理化学生物、600 分。无正式填报。

## 基线与独立对照

- 11:04 用户要求覆盖从“可填专业”到“志愿表”的全过程及相关 UI。独立测试员 /root/flow427_qa 从 184ab48 的 git show 固定镜像启动隔离 Chrome，见独立目录 README.md。11:11 git fetch origin main、git status 核验本地为 #175 测试分支、远端目标 184ab48。11:22:18 再次 git fetch、git diff --exit-code、git status，确认 #175 合并后主线 f7ebf65aa8e246d1b998d16695f78fb83821a224 与受审测试版本相同，运行程序与 184ab48 无差异，dist Git 树 072263c1ebe9e3df0d166b19514974f64e674598。工作区干净后从 origin/main 新开 codex/voluntary-flow-427。
- 11:04–11:21，开发者在已登录的 Chrome 使用[掌上高考](https://mnzy.gaokao.cn/voluntary)的模拟志愿表，视口 1920×889。只记录界面行为。横向导航有模拟填报与志愿表（数量），志愿表是独立视图。精简模式默认按组编号，按钮“已填专业N”可展开并收起专业位，余位“添加专业”。组卡片的代码、选科和人数与专业卡片的专业代码、招生人数和费用学制分开。志愿组和专业有各自的移动及删除入口。45 个主位和 10 个备选位，每组 6 个专业位。表头含新建、切换、复制、导出，已填 / 可填、风险分布、提醒。切到详细模式显示分年、组分及位次、专业分及位次、等效分与调剂。切到表格模式按 13 列、每组 6 行合并序号与院校字段，含分年最低分/排位。核查后恢复原精简模式和折叠状态，未更改原表。没有以公开页面上的预测概率代替已核数据。
- 对照弹窗部分另见 major-dialog-426.md 的实测记录。先前在参考站只观察至关闭确认，保存后中间状态需要另行核对。未将点击旧版“查看志愿表”后定位到清单视为流程一致。
- #177、#178、#179。首轮 observe01 的定位匹配两个按钮而中止，observe02 限定卡内入口后记录真实状态。journey02 从无表依次加入、直接保存、查看、修改、移除和刷新，三宽均能保存，但清单把两个组的三个专业排成三条，编辑反馈在可见区上方。move02 上移后原组被拆成 107、213、107，刷新后仍拆组。ref01 的 1280、375、320 三宽按可独立确认的 22 个检查点各有 9 项具备相应状态、13 项不符，退出 1。见独立目录中的日志、截图、trace.jsonl 和 audit-base.log。

## 首轮红灯

- 11:27:39，node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts，初版新模块尚未创建，red-domain.log 记录加载失败，旧 11 项通过，新套件未运行。
- 11:27:51，将旧版“一专业一行”投影为最小适配器，移动等新操作留空。相同命令执行，新 12 项全部失败、旧 11 项通过，无跳过。red-flat.log 明确记录三项误计三组与 200 项旧限制。未实现的行为不独立统计为 12 个缺陷。
- 11:28:45–11:28:51，设置 SHEET_EVIDENCE=../outputs/flow427/red-journey，node tests/voluntary.cjs。1280×820、375×812、320×640 均从武汉大学 213 点击药学、核实暂存后直接点击“保存志愿”。原始三宽都已写入 1 条，但导航“志愿表(1)”为 0，三宽在同一断言失败。后续未执行。见 red-journey.log 与三宽步骤原图。新文件 Git 摘要和全部执行时间在 timeline。


## 授权后的参考站实测

- 11:29:35 测试基线 f7ebf65+ca76f1de，分组、稳定位置、主备区、移动互换、组内排序、容量及原有选择逻辑，domain-first.log 为 23/23。举例，三个专业计两组，选择 107 组整体前移后 107 两个专业相邻，移动专业只改当前组。未据此判 UI 通过。
- 11:29–11:36 获准只新建一份独立模拟表，保留供用户核对。Chrome 进入参考站志愿表，点击新建，弹窗询问是否按当前信息创建空表并切换。确认后导航“志愿表”不带 0，概览 0/45。表名旁编辑按钮打开“修改表名称”，最多 12 字，取消或确定。完成独立测试表命名。没有改动原表、付费或向正式平台提交。记录不附参考账号资料。
- 11:37–11:42，#181。从模拟填报武大 213 点击“可填专业(1)”，药学中外合作，院校代码 4201，专业代码 078，计划 2 人，80000/4。初始重置、保存都禁用。点“加入志愿表”变“专业1”，两个操作启用。直接点击“保存志愿”关闭弹窗，留在列表。原位 130×40 橙底白字“志愿1·已选1”，上方 168×48 的“志愿表(1)”入口。点击后独立页面为 1/45，213 组折叠，下一位“志愿2”有添加入口。没有将暂态提示是否出现纳入参考事实。
- 11:42–11:47，#182。志愿2 的“添加”返回模拟填报，点击“志愿1·已选1”回显 213 组，已选专业1，重置可点、保存禁用。重置临时清空，原项按钮改回加入，重置和保存均启用。选回同项保存仍可用。切 107 组清空临时选择，未填组重置保存禁用。
- 11:47–11:55，依次选法学、大数据管理与应用，编号 1、2。撤下法学保留 2。选择经济学类补 1，再撤下换回法学为 1，真实证实补位。直接保存留在推荐列表，已选 213 按钮仍为“志愿1·已选1”，导航“志愿表(2)”。进表为 2/45，志愿1 的 213 组已填1，志愿2 的 107 组已填2。展开后专业1 法学 034、计划2、5850/4，专业2 大数据管理与应用 031、计划8、4500/4，专业3–6 可添加。
- 11:56–12:00，在 107 组点击“添加专业”，重新打开该组。已选项排在未选项之前，列表先大数据再法学，但按钮分别显示专业2、专业1。重置可点，保存禁用。取消第1项再补回，保存可用。点击保存后留在原表且 107 仍展开，原两专业顺序与代码正确。测试表留给用户。与 #180 的早期证据区分，该处为后来授权后首次直接观察补位。没有对参考站进行删除、移动、付费分析或正式志愿操作。

- 12:01:52–12:01:58，f7ebf65+ca76f1de，更新 tests/voluntary.cjs，SHEET_EVIDENCE=../outputs/flow427/red-reference node tests/voluntary.cjs。1280、375、320 三宽均得到“可填专业（1）”未变化且重置禁用，三宽失败，后续未执行。见 red-reference.log 及原始 PNG。

## 表单与分组行为

- 12:07:36，types-first，4d331848，弹窗重置、已选重排、选中按钮文案与目录接口后执行 node node_modules/typescript/bin/tsc --noEmit，通过。使用只在当前挂载有效的资料接口，按原计划 ID、学校及组唯一匹配。
- 12:08:07–12:08:42，f7ebf65 + 变更摘要见 timeline。red-manage 因应用模块不存在未加载新套件，旧 11 通过。red-management-legacy 用旧箭头交换相邻行、空表操作返回原值，明确 4 失败、23 通过。新建、切换、独立复制、改名及原清单跨组交换实现后，domain-actions 27 项通过，tsc 报测试夹具 id 类型可选。对合成条目显式传 id 后，domain-management-green 重跑相同两套单测和 tsc，27 通过、0 跳过、类型通过。无数据库变更。

## 第一版集成与缺陷纠正

以下全部为本地合成访客、正式静态分片与生产浏览器代码，网络请求本地替代，未使用生产服务写入。构建命令 node scripts/build-simulation.mjs，手工维护 index.html、site-shell.js、admissions.js 与 dist 对应镜像同步，node node_modules/typescript/bin/tsc --noEmit。UI 使用 node tests/voluntary.cjs、node tests/voluntary-actions.cjs，SHEET_EVIDENCE 为同名目录。每轮完整命令、基线 f7ebf65、跟踪差异和新文件摘要见 timeline，首次失败未覆盖。

- 12:11:49 types-view 因选择器返回 Element 没有 focus，改为 HTMLElement。12:14:05 built-first 通过。12:14:10–12:14:21 journey-v1 三宽均在 #178 表内反馈中心点击命中失败，悬浮反馈可穿透，截图还发现 #183 的图标文字裁切和“未标注”。12:14:43 red-badge 三宽失败，桌面占位内容、两个窄屏文字换行均复现。反馈移入目标组，图标不换行并移除无效占位。
- 12:15:02–12:15:25 compile-journey-v2 通过，journey-v2 三宽经过前述检查及组内移动、重载、修改和删除，在返回后关键词丢失处失败 #184。仅恢复同一历史条目、相同账号及方案的筛选字段。12:18:09–12:18:44 journey-v3 三宽完整通过，10 个步骤各一张原图。07-detail 的法学 25 年 5 人 647/2614 和 24 年 5 人 653/1958，08-grid 无 213 组线 606/16047 串入专业列。
- 12:16:08 red-changed-major 2 失败、27 通过。独立资料复核员 /root/source427 取校方原表后发现同内容、不同顺序，旧 ID 仅含行号。基线实际反例见 flow427-source/row-conflict-f7ebf65aa8.json。12:17:02 actions-red 以 107 法学 ID 与原专业“经济学类”组合，错误显示 034、5850 和 4 年，#185，另 3 个用例通过。增加标识、学校、组别和名称冲突检查，冲突项禁止覆盖、保留旧记录，详情不填入其它专业资料。
- 12:17:45 domain-identity 28 通过、1 失败，跨学校正例要求保留服从，却传入空调剂并复用了行主键。测试改成独立主键和明确选择服从。12:18:03 domain-identity2 29 通过，tsc 通过。compile-v3 通过。12:18:09 actions-v3 与其它浏览器并发，失败截图超时覆盖首错，未判通过。改成先记录断言错误再截图。12:20:36–12:20:45 actions-v4 四场景均独立通过，含 375 复制/新建/切换/导出/诊断、320 备选互换与第 45 位、拒绝外部更新覆盖和 185 冲突。
- 12:18:23–12:19:32 旧测试 old-dialog 在旧“志愿意向清单”定位处失败，old-regress 17 通过、三横屏均在旧 .ad-entry 的编辑按钮超时。依据参考站改查独立表内实际可见的修改按钮，保留视口命中断言。按 #181、#182 实测修正保存后文案与重置预期。旧箭头拆组的准备步骤改为先验证整组移动，再人为还原历史交错组快照，继续验证修改服从和删除不能重排无关专业。

## 首次候选

- 12:21:17 dialog-return 中，node tests/major-dialog.cjs 新增的原卡片可见检查失败 #184。12:21:54 compile-v5 恢复触发卡片，dialog-v5 通过返回断言后在旧清单操作恢复处失败 #186。查明误调用转去独立表的 review。拆开旧编辑和查看按钮回调。12:22:40–12:23:35 compile-v6 与 dialog-v6 三宽通过，含两标签页真实 storage、历史阻塞与错序返回、写入失败、不覆盖旧表、交错行调剂、按钮复位、横向裁切和 CSV。12:23:44–12:25:31 regress-v6（node tests/major-dialog-regressions.cjs）20 通过、recommend-v6（node tests/recommend.cjs）两宽通过、manual-v6（node tests/mock-choice.cjs）通过。cold-v6（SITE_ROOT=dist BROWSER_CHANNEL=chrome node tests/e2e/ui/instant-home.cjs）24 通过，志愿首页 642177 字节 / gzip 176734。
- 12:23:02 red-android，node --test mobile/tests/release.test.mjs，28 不等于 29，1 失败 1 通过。12:23:19 android-version，改 4.1.27 版本及下载说明后 2 通过。Android 新增实际触摸独立表、修改、重置保存、三模式、返回。此时未运行设备。
- 12:25:26 red-position，node tests/voluntary-actions.cjs，4 通过、2 失败 #187。指定备选10却提示志愿2；在旧表取消首组使次组顶替。统一按实际主备区和位置提示，保持其他组原位和旧交错的物理存储顺序。12:26:02 red-reference-entry，node tests/voluntary.cjs，三宽在原按钮全角括号失败。按用户截图统一原入口、合作名称、计划人数、院校代码、选科。原专业组简写上增加完整首选与再选说明。调整旧 UI 测试为对应新名称，验证按钮宽高、三宽可见、选中和返回状态。
- 12:27:44–12:28:42 compile-v7、actions-v7 六个场景、journey-v7 三宽各 11 张原图全部通过，mirror-v7（node scripts/build/public-mirror.mjs --check）951 项通过。无范围内跳过。暂未做全量 CI、设备和合并后验证。

## PR #188 首轮独立审查与纠正

2026-12-28，UTC+8，执行者 Codex，首次提交 857b9881de485abd19cdfcd3e89570712808cef2，dist 树 a8ed3ac6853ff02c8ba1e08a003807a74e1fd9c6，12:29:35 推送，12:29:50 开[草稿 PR](https://github.com/tanghongliang1024-boop/zhaopin/pull/188)。未发布。以下增量版本见逐轮执行索引，原始运行按同名 log 和截图目录留存。

- 12:30:01–12:30:36，android-assets-v7 经移动端同步、19 项 Node 测试通过，quick-candidate 静态类型、架构和 359 项招生单测通过。同步工具自动生成的两条本机依赖路径不进提交。首次记录脚本受 Set-Location 影响，已补录实际输出和时间，改用绝对记录路径。CI [API 35](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52224550917) 4/4 通过，含武大 213 保存、重开、6 个专业位、表内编辑、详细和表格模式以及返回。该版设备场景未覆盖草表文件保存。Daily job refresh 52224550810 成功，外部采集按触发条件跳过。
- #189。[院校全目录](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52224550954) 与 [常规质量](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52224550966) 均在虚拟 DOM 缺 classList.toggle 处中断。12:32:44 red-mock-dom 复现。补齐测试替身并断言状态。mock-dom-green 12:32:54–12:33:27 覆盖 2952 校、2033 专业及真实浏览器。随后 recommend-candidate 两宽、dialog-candidate 三宽、regress-candidate 20 场景至 12:35:46 通过。CI 当轮仍按失败记录。
- 独立黑盒 /root/flow427_qa，12:31–12:42，固定 857b988 的 Git 文件。对照最初的 22 项，旧版每宽 9 符合、13 不符，本版三宽各 22 项和追加 49 项符合。走志愿2 添加、重开 213、重选、换到 107、撤 1 留 2、补回 1、再保存、表内编辑原位保持。另做 63 项表格、156 项移动、81 项管理、12 个 CSV 共 36 行核对及方向筛选。短屏 boundary857b 8 种尺寸 142 符合、18 不符，保存反馈顶部遮挡和移动两按钮超界 #197。结论暂缓。首轮定位条件、被遮挡的 span、未展开的详细模式及两种宽 640 的证据名冲突均保留在 flow427-qa/README.md，排除重名图片后重测。
- 独立资料 /root/source427，12:31–12:36，flow427-source/review-857b9881de.md，按官网原表、湖南考试院及辅助代号分别核查。三宽药学、法学和大数据的计划、费用、历史和未核隔离通过。2025 同号 107 并非本年普通组，不串入 680 分。另从数据行序对照发现 #185 按专业仍能重复加经济学类，及 #194 混合组摘要与卡片矛盾。第一版脚本在表格模式找展开按钮中止，改为核表格再核精简复现。数据行为暂缓。
- 独立测试证据与整体代码 /root/review427，12:31:27–12:42，flow427-review/README.md，审查 f7ebf65..857b988，独立重建、7 项镜像和 108 个冻结文件通过，15 个反例与对照，见 verify-857.json。测试及代码均要求修改。9 项依次为 #190 与 #194 主备和未知分档、#191 按专业填指定位置、#192 切视图反馈、#193 同账号跨页、#178 个人笔记、#195 未编号项误删、#196 旧手填超限、#198 误报导出成功、#185 同名异 ID。首轮开发截图漏拍触发按钮，已补滚动、可见性和命中，查看 journey-r1/1280-00-trigger.png。

## 反例与第二轮

- 12:35:41 red-review。tests/voluntary-actions.cjs 9 失败、6 通过。混合及主备分档、分区续加、未清除填入位置、切模式后通知脱离页面、含分隔符的笔记、空闲页切表、按专业绕过失配保护均复现。12:36:48 red-196-limits 1 失败、29 通过，red-195-196 另加长沙理工两条未编号专业重置、已有 45 个含手填的主位再选或手填，共 12 失败、6 通过。12:39:02 red-review-short 四横屏复现，合计 16 失败、6 通过。
- 12:39:48 unit-limits 30/30。统一按实际主备占位及组内容量约束，旧测试把 45 个有组号加未编号 1 项视为合法，与表中 46/45 冲突。增加 44 加 1 正例和 45 加 1 反例。未编号专业表内仅编辑本项。以整组可核事实统一风险，诊断不将备选计入主表。按专业保存共用位置检查和提交，消费指定空位后清理，已有组留原区。备注按来源全文判定，空闲标签页响应切换。页面重绘重新放回反馈，缩短横屏弹窗并保持操作可见。
- 12:40:16 compile-r1 通过。actions-r1 21 通过、1 失败，#191 的期望按主备显示顺序，测试取了对象键插入顺序。改为按实际持久化 order 排序，仍逐项断言组号、区域和位置。journey-r1 三宽通过。12:41:18 red-android-result 22 通过，3 失败，使用真实 mobile/web/documents.js 和 Blob，只替代原生文件选择结果，待决即误报已导出。加入 API 35 系统选择器取消和成功两条分支，写入使用真实 FileProvider，未随本地模拟通过而判设备通过。
- 12:45:09 red-conflict-names 缺新接口，30 通过、1 失败。12:45:28 red-old-id-only 保留原仅按编号核对的逻辑，仍 1 失败。red-185-shifted 22 通过、4 失败，旧药学 75 换号 74 可再次加入及前述 3 个导出场景。完整目录先核对组内仍有效的编号和名称，旧号不再有效且同名仍在时保护原行，两个仍有效同名方向不互相误锁。原生桥区分取消、写入成功与失败，网页仅提示发起操作，过期回调不覆盖新表。
- 12:46:41 compile-r2，12:46:42 unit-r2，31/31 及类型通过。12:46:44–12:47:23 actions-r2 26/26，包括 480×320、568×320、640×360、740×360 顶底边命中及 3 种文件结果。journey-r2 三宽均通过，无跳过。

- 12:47:43–12:48:35 dialog-r2 的 1280、375、320 三宽通过，含乱序加载两年专业历史、异常处理与 CSV。12:47:51–12:48:20 mirror-r2 核验 951 个镜像，quick-r2 架构、类型及招生单测 361/361，android-assets-r2 同步后移动端 Node 19/19。未跳过。Android 原生回调、完整质量工作流与第二次独立复核待执行，结果追加在 PR #188。

## 第二次独立复核与旧清单修正

- 12:48:35–12:49:13 regress-r2 原弹窗 20 场景通过。12:49:14–12:49:51 recommend-r2 两宽通过。12:49:07–12:49:15 提交并推送 4c6f3f8839dc29665633cc9230c1d651749705b2，dist 为 00e4a562ba5dc2f22945fd0c0be09c94db0cdaa4。12:49:30 起进入第二轮独立复审。
- /root/flow427_qa 对同版复跑 7 个未改动探针，原路径 3 宽各 22+49、移动互换、历史表格、方向筛选、导出等通过。8 尺寸 160/160，旧 18 个遮挡全部转绿。568×320 反馈顶边 117.53，移动按钮底边 290.48。29 个上下文、262 张图，见 flow427-qa/review-4c6f3f8.md。/root/source427 的 flow427-source/review-4c6f3f8839.md 核对 11 组原件、1 个领域反例和 21 个浏览器组合。#185 的两种 ID 变化、#194 两种顺序及主备均通过。口径限前述院校、计划和资料，不推论全国覆盖。
- [Android 52226938328](https://github.com/tanghongliang1024-boop/zhaopin/actions/runs/52226938328) 在 API 35 模拟器上 4 项通过。12:52:15 的检查点确认系统选择意图替代后的取消、原生写入及读回 213。12:52:16 确认展开、保存、切换模式与返回。12:53:53 apk-all-4c6 对仅供验证的签名候选核对 961 个资源和 56 项核心文件，离线样本通过。未发布该包。另有 School profile 52226938382、Daily job refresh 52226938568 成功。常规及全量工作流结果另附 PR。
- 12:49–12:56，/root/review427 对 f7ebf65..4c6f3f8 复核。原 9 项及 6 项可控异步下载结果通过。追加探针从旧清单和模拟表交界发现 #199 组号合并、追加后移除和删除旧行时串位，以及 #200 手填排在前面时调剂回显错误。第二轮测试与代码两项仍要求修改，见 flow427-review/review-4c6f3f8.md。
- 12:55:20–12:56:48 red-199 3 失败、26 通过。red-200 同三项加手填首项回显，4 失败、26 通过。已在同一份资料看到表内修改前后均“未选择”，而弹窗显示不服从、服从。12:56:01 red-199-domain 缺编辑接口，12:56:17 red-199-legacy 用旧版直接追加、改号和删除投影，两轮均 4 失败、31 通过。
- 12:56:41 unit-legacy-r3 35/35。旧清单和表内使用同样的组及位置规则。改入已有组跟随目标位置，拆组保留其他专业原位，删除保留空位，原顺序、笔记和手填数据不由计划替换。组内按有调剂的计划专业读取，弹窗、志愿表和按专业入口共享规则。
- 12:58:46–12:59:42 compile-r3、actions-r3 30/30、manual-r3 均通过。#199 刷新、CSV 位置和改组、#200 不服从改服从后刷新均复核。12:59:09–12:59:39 mirror-r3 951、quick-r3 类型和架构及招生单测 365/365、android-assets-r3 19/19 均通过。使用本地合成用户，未用真实云端账号及数据库。新一轮完整 CI、安卓、三宽和独立复核结果按提交记录在 PR。

## 逐轮执行索引

2026-12-28 UTC+8，执行者 Codex。每行给出开始、结束、证据名、基线与已跟踪差异的 Git 对象摘要前缀、未跟踪文件清单摘要前缀、实际退出码和命令。未跟踪清单的每项为文件 Git 对象与相对路径，按 git ls-files 输出排序。完整差异标识、清单、命令和同名日志留在交付包 flow427/timeline 及相邻目录。0 表示该命令成功，非零包含测试或脚本自身的失败。证据名作为环境变量的末级目录。数据、预期、失败纠正和证明范围见上。

|起止|证据|基线和差异|新文件|退出|命令|
|---|---|---|---|---|---|
|11:27:39–11:27:43|red-domain|`f7ebf65+e69de29bb2`|12a79e04c0|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|11:27:51–11:27:52|red-flat|`f7ebf65+e69de29bb2`|aa2d80ad88|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|11:28:45–11:28:51|red-journey|`f7ebf65+e69de29bb2`|4b86e101b2|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-journey';node tests/voluntary.cjs`|
|11:29:35–11:29:36|domain-first|`f7ebf65+ca76f1de90`|e560903371|0|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:01:52–12:01:58|red-reference|`f7ebf65+ca76f1de90`|4b20dcc6b5|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-reference';node tests/voluntary.cjs`|
|12:07:36–12:07:37|types-first|`f7ebf65+4d3318488c`|529be7f0d1|0|`node node_modules/typescript/bin/tsc --noEmit`|
|12:08:07–12:08:08|red-manage|`f7ebf65+4d3318488c`|c3bdf47f57|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:08:17–12:08:18|red-management-legacy|`f7ebf65+4d3318488c`|09bc85546c|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:08:34–12:08:35|domain-actions|`f7ebf65+7adcb44387`|417686760c|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts; if(!$LASTEXITCODE){node node_modules/typescript/bin/tsc --noEmit}`|
|12:08:40–12:08:42|domain-management-green|`f7ebf65+7adcb44387`|8a2ddfae3e|0|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts; if(!$LASTEXITCODE){node node_modules/typescript/bin/tsc --noEmit}`|
|12:11:49–12:11:50|types-view|`f7ebf65+0d1dea89cf`|01ce7b0f7a|1|`node node_modules/typescript/bin/tsc --noEmit`|
|12:14:05–12:14:07|built-first|`f7ebf65+8476c2a696`|f398966629|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:14:10–12:14:21|journey-v1|`f7ebf65+a3b69e1c1f`|2f330e4398|1|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-v1';node tests/voluntary.cjs`|
|12:14:43–12:14:54|red-badge|`f7ebf65+a3b69e1c1f`|6b74c71da6|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-badge';node tests/voluntary.cjs`|
|12:15:02–12:15:03|compile-journey-v2|`f7ebf65+a3b69e1c1f`|355bc9079c|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:15:04–12:15:25|journey-v2|`f7ebf65+a3b69e1c1f`|17a467b0de|1|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-v2';node tests/voluntary.cjs`|
|12:16:08–12:16:09|red-changed-major|`f7ebf65+a3b69e1c1f`|fcbf1b066e|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:17:02–12:17:19|actions-red|`f7ebf65+a3b69e1c1f`|64a38dcc1f|1|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-red';node tests/voluntary-actions.cjs`|
|12:17:45–12:17:51|domain-identity|`f7ebf65+453ebe7d52`|92f85908f5|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts; if(!$LASTEXITCODE){node node_modules/typescript/bin/tsc --noEmit}`|
|12:18:03–12:18:06|domain-identity2|`f7ebf65+453ebe7d52`|8f19fb6c24|0|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts; if(!$LASTEXITCODE){node node_modules/typescript/bin/tsc --noEmit}`|
|12:18:06–12:18:09|compile-v3|`f7ebf65+453ebe7d52`|8f19fb6c24|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:18:09–12:18:38|actions-v3|`f7ebf65+d177d1a8c1`|2a2e0d678c|1|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-v3';node tests/voluntary-actions.cjs`|
|12:18:09–12:18:44|journey-v3|`f7ebf65+d177d1a8c1`|2a2e0d678c|0|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-v3';node tests/voluntary.cjs`|
|12:18:23–12:19:32|old-regress|`f7ebf65+d177d1a8c1`|2a2e0d678c|1|`$env:DIALOG_EVIDENCE='../outputs/flow427/old-regress';node tests/major-dialog-regressions.cjs`|
|12:18:23–12:18:47|old-dialog|`f7ebf65+d177d1a8c1`|2a2e0d678c|1|`$env:DIALOG_EVIDENCE='../outputs/flow427/old-dialog'; node tests/major-dialog.cjs`|
|12:20:36–12:20:45|actions-v4|`f7ebf65+d177d1a8c1`|ab6fd8bff8|0|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-v4';node tests/voluntary-actions.cjs`|
|12:21:17–12:21:34|dialog-return|`f7ebf65+e5c3a8010c`|ab6fd8bff8|1|`$env:DIALOG_EVIDENCE='../outputs/flow427/dialog-return'; node tests/major-dialog.cjs`|
|12:21:54–12:21:55|compile-v5|`f7ebf65+4df24efc48`|575232dc70|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:21:56–12:22:23|dialog-v5|`f7ebf65+591415fa4b`|1f6e928cc9|1|`$env:DIALOG_EVIDENCE='../outputs/flow427/dialog-v5'; node tests/major-dialog.cjs`|
|12:22:40–12:22:42|compile-v6|`f7ebf65+43eb62802c`|1f6e928cc9|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:22:42–12:23:35|dialog-v6|`f7ebf65+1f8456c837`|1f6e928cc9|0|`$env:DIALOG_EVIDENCE='../outputs/flow427/dialog-v6'; node tests/major-dialog.cjs`|
|12:23:02–12:23:03|red-android|`f7ebf65+e6fd402c9b`|1f6e928cc9|1|`node --test mobile/tests/release.test.mjs`|
|12:23:19–12:23:20|android-version|`f7ebf65+01157cb385`|1f6e928cc9|0|`node --test mobile/tests/release.test.mjs`|
|12:23:44–12:24:24|regress-v6|`f7ebf65+01157cb385`|1f6e928cc9|0|`$env:DIALOG_EVIDENCE='../outputs/flow427/regress-v6';node tests/major-dialog-regressions.cjs`|
|12:24:24–12:25:01|recommend-v6|`f7ebf65+01157cb385`|1f6e928cc9|0|`node tests/recommend.cjs`|
|12:25:02–12:25:05|manual-v6|`f7ebf65+01157cb385`|7a51553fea|0|`node tests/mock-choice.cjs`|
|12:25:05–12:25:31|cold-v6|`f7ebf65+01157cb385`|7a51553fea|0|`$env:SITE_ROOT='dist';$env:BROWSER_CHANNEL='chrome';node tests/e2e/ui/instant-home.cjs`|
|12:25:26–12:25:39|red-position|`f7ebf65+01157cb385`|7a51553fea|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-position';node tests/voluntary-actions.cjs`|
|12:26:02–12:26:06|red-reference-entry|`f7ebf65+01157cb385`|8c1358ab50|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-reference-entry';node tests/voluntary.cjs`|
|12:27:44–12:27:45|compile-v7|`f7ebf65+d2bc435de0`|6721023751|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:27:45–12:27:58|actions-v7|`f7ebf65+3715e4975e`|3071c3a7ad|0|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-v7';node tests/voluntary-actions.cjs`|
|12:27:59–12:28:19|journey-v7|`f7ebf65+3715e4975e`|3071c3a7ad|0|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-v7';node tests/voluntary.cjs`|
|12:28:29–12:28:42|mirror-v7|`f7ebf65+3715e4975e`|3071c3a7ad|0|`node scripts/build/public-mirror.mjs --check`|
|12:30:01–12:30:25|android-assets-v7|`857b988+e69de29bb2`|1dee17ac2b|0|`Set-Location -LiteralPath mobile; npm.cmd run sync:android; if(!$LASTEXITCODE){npm.cmd test}`|
|12:30:25–12:30:36|quick-candidate|`857b988+d31c0334fd`|—|0|`node node_modules/typescript/bin/tsc --noEmit; if(!$LASTEXITCODE){node scripts/test/architecture.mjs}; if(!$LASTEXITCODE){node node_modules/vitest/vitest.mjs run tests/unit/admissions}`|
|12:32:44–12:32:45|red-mock-dom|`857b988+e69de29bb2`|—|1|`$env:SITE_ROOT='dist';$env:BROWSER_CHANNEL='chrome';node tests/e2e/ui/major-schools.cjs`|
|12:32:54–12:33:27|mock-dom-green|`857b988+2b5ac21268`|—|0|`$env:SITE_ROOT='dist';$env:BROWSER_CHANNEL='chrome';node tests/e2e/ui/major-schools.cjs`|
|12:33:27–12:34:06|recommend-candidate|`857b988+2b5ac21268`|—|0|`node tests/recommend.cjs`|
|12:34:07–12:35:03|dialog-candidate|`857b988+2b5ac21268`|—|0|`$env:DIALOG_EVIDENCE='../outputs/flow427/dialog-candidate';node tests/major-dialog.cjs`|
|12:35:04–12:35:46|regress-candidate|`857b988+6441388252`|—|0|`$env:DIALOG_EVIDENCE='../outputs/flow427/regress-candidate';node tests/major-dialog-regressions.cjs`|
|12:35:41–12:36:13|red-review|`857b988+f351fd8b5a`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-review';node tests/voluntary-actions.cjs`|
|12:36:48–12:36:48|red-196-limits|`857b988+4f09d486f7`|—|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:36:49–12:37:24|red-195-196|`857b988+4f09d486f7`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-195-196';node tests/voluntary-actions.cjs`|
|12:39:02–12:39:47|red-review-short|`857b988+bf7005b9cb`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-review-short';node tests/voluntary-actions.cjs`|
|12:39:48–12:39:48|unit-limits|`857b988+6466624924`|—|0|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:40:16–12:40:17|compile-r1|`857b988+30bde9d436`|—|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:40:18–12:40:54|actions-r1|`857b988+3388d6ff57`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-r1';node tests/voluntary-actions.cjs`|
|12:40:54–12:41:15|journey-r1|`857b988+3388d6ff57`|—|0|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-r1';node tests/voluntary.cjs`|
|12:41:18–12:41:56|red-android-result|`857b988+1ced1c77b4`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-android-result';node tests/voluntary-actions.cjs`|
|12:45:09–12:45:09|red-conflict-names|`857b988+5c0295c486`|—|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:45:10–12:45:48|red-185-shifted|`857b988+5c0295c486`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-185-shifted';node tests/voluntary-actions.cjs`|
|12:45:28–12:45:28|red-old-id-only|`857b988+6fbdba4e28`|—|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:46:41–12:46:42|compile-r2|`857b988+73b4ea7fa4`|—|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:46:42–12:46:43|unit-r2|`857b988+30fcd270ab`|—|0|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts; if(!$LASTEXITCODE){node node_modules/typescript/bin/tsc --noEmit}`|
|12:46:44–12:47:23|actions-r2|`857b988+30fcd270ab`|—|0|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-r2';node tests/voluntary-actions.cjs`|
|12:47:23–12:47:42|journey-r2|`857b988+30fcd270ab`|—|0|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-r2';node tests/voluntary.cjs`|
|12:47:43–12:48:35|dialog-r2|`857b988+30fcd270ab`|—|0|`$env:DIALOG_EVIDENCE='../outputs/flow427/dialog-r2';node tests/major-dialog.cjs`|
|12:47:51–12:47:53|mirror-r2|`857b988+30fcd270ab`|—|0|`node scripts/build/public-mirror.mjs --check`|
|12:47:53–12:48:03|quick-r2|`857b988+30fcd270ab`|—|0|`node node_modules/typescript/bin/tsc --noEmit; if(!$LASTEXITCODE){node scripts/test/architecture.mjs}; if(!$LASTEXITCODE){node node_modules/vitest/vitest.mjs run tests/unit/admissions}`|
|12:48:03–12:48:20|android-assets-r2|`857b988+30fcd270ab`|—|0|`Set-Location -LiteralPath mobile; npm.cmd run sync:android; if(!$LASTEXITCODE){npm.cmd test}`|
|12:48:35–12:49:13|regress-r2|`857b988+e684aff5b3`|—|0|`$env:DIALOG_EVIDENCE='../outputs/flow427/regress-r2';node tests/major-dialog-regressions.cjs`|
|12:49:14–12:49:51|recommend-r2|`4c6f3f8+e69de29bb2`|—|0|`node tests/recommend.cjs`|
|12:53:53–12:53:54|apk-all-4c6|`4c6f3f8+e69de29bb2`|—|0|`python ../outputs/flow427/all-apk.py; if(!$LASTEXITCODE){python ../outputs/flow427/apk-module.py ../outputs/gaojiu-v4.1.27.apk}; if(!$LASTEXITCODE){node ../outputs/flow427/offline-check.mjs}`|
|12:55:20–12:56:06|red-199|`4c6f3f8+42102dfbb6`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-199';node tests/voluntary-actions.cjs`|
|12:56:01–12:56:02|red-199-domain|`4c6f3f8+4b54c3bc7b`|—|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:56:03–12:56:48|red-200|`4c6f3f8+4b54c3bc7b`|—|1|`$env:SHEET_EVIDENCE='../outputs/flow427/red-200';node tests/voluntary-actions.cjs`|
|12:56:17–12:56:18|red-199-legacy|`4c6f3f8+12388119e2`|—|1|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts`|
|12:56:41–12:56:42|unit-legacy-r3|`4c6f3f8+f422656706`|—|0|`node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts tests/unit/admissions/major-selection.test.ts; if(!$LASTEXITCODE){node node_modules/typescript/bin/tsc --noEmit}`|
|12:58:46–12:58:47|compile-r3|`4c6f3f8+78ff9ed475`|—|0|`node scripts/build-simulation.mjs; if(!$LASTEXITCODE){foreach($f in @('site-shell.js','index.html','admissions.js')){Copy-Item -LiteralPath $f -Destination ('dist/'+$f)};node node_modules/typescript/bin/tsc --noEmit}`|
|12:58:48–12:59:39|actions-r3|`4c6f3f8+1322399ea6`|—|0|`$env:SHEET_EVIDENCE='../outputs/flow427/actions-r3';node tests/voluntary-actions.cjs`|
|12:59:09–12:59:11|mirror-r3|`4c6f3f8+1322399ea6`|—|0|`node scripts/build/public-mirror.mjs --check`|
|12:59:12–12:59:22|quick-r3|`4c6f3f8+1322399ea6`|—|0|`node node_modules/typescript/bin/tsc --noEmit; if(!$LASTEXITCODE){node scripts/test/architecture.mjs}; if(!$LASTEXITCODE){node node_modules/vitest/vitest.mjs run tests/unit/admissions}`|
|12:59:22–12:59:39|android-assets-r3|`4c6f3f8+1322399ea6`|—|0|`Set-Location -LiteralPath mobile; npm.cmd run sync:android; if(!$LASTEXITCODE){npm.cmd test}`|
|12:59:39–12:59:42|manual-r3|`4c6f3f8+1072d78bb1`|—|0|`node tests/mock-choice.cjs`|
|12:59:43–13:00:02|journey-r3|`4c6f3f8+1072d78bb1`|—|0|`$env:SHEET_EVIDENCE='../outputs/flow427/journey-r3';node tests/voluntary.cjs`|
