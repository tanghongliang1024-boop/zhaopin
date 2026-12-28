# 双端保存与同步冲突验收

2026-12-28，时间均为 UTC+8。Codex 在 Windows、Node 24.3、TypeScript 7、Playwright 1.65.2、Chrome 159 执行。基于 4.1.28 高考信息分支 322f1b9。16:50–16:51 核对本地工作区及 GitHub main 5ef185b、codex/grade-exam-year-428 322f1b9。远端仅跟踪 main，直接读取本地 origin 下的功能分支引用未命中，改用 git ls-remote --heads origin 查询。客户端原样本为 20261227-hn-425 收录的湖南 2026 武大 213 组。全部使用合成资料。

## 验收依据和限制

- #212 一份高考信息的省份、年份、选科、分数和位次要能完整追溯到用户保存的一版。两台设备从湖南 2026、600 分、18876 位出发，分别改为 601 分、18383 位和 2027、600 分、空位次。遇版本冲突不允许生成 2027、601 分、18383 位。
- #213 同表两端各保存同一组的同一招生计划且仅行标识不同，表中仍然只有一条。不同专业、方向、位置、笔记、组次和计划不能据名称自动折叠。互不影响的修改保留。主流程样本为武汉大学 213 组药学（中外合作办学）。
- #220 #226 同组竞争、同一手工条目换组、删除与修改、占同一位置、表名或激活表分歧、同标识换批次或创建版本、合并超限时保留本机版本，并显示已同步版本。表级核对覆盖账号下全部志愿表，选择前明确提醒，确认时要求账号、资料键、版本和两份值均未变化。选择本机版继续走版本校验，选择已同步版不重复写回。访客导入没有公共版本，只补不存在的表，不覆盖原信息和已删记录。
- #227 核对页显示适用的完整年级、年份及分数、位次。专业摘要不直接显示长标识，可手动展开。核对、返回、取消、切换身份、远端再次更新均不得代替用户确认。两版待处理时，高考信息表单暂不可改，处理后恢复。
- 上述冲突交互属于高就数据保护。未从掌上高考账号采集两台设备同时写入的结果，不据此声称交互与原站一致。此切片不改线上存储协议、数据库权限或招生数据。选择结果按高考信息、全部志愿表分别处理，不能只选取冲突版本中的个别字段。未核验实体手机、外网故障恢复时长或生产账号，官网及 Android 发布另验。

## 开发测试轨迹

逐轮原始记录见本机 outputs/sync428/timeline，附命令、时间、Git 基线、工作区差异摘要、未跟踪文件逐个哈希和退出码。日志同名 .log，浏览器图像在对应同名目录。下列简称对应固定入口。

- 客户端检查为 `node node_modules/vitest/vitest.mjs run tests/characterization/choices.test.ts tests/contract/account-bridge.test.ts`。测试生产 choices.js 和账号接口，内存存储与传输替身。
- 构建为 `node scripts/build/choices.mjs`，同步页面和样式后执行 `node node_modules/typescript/bin/tsc --noEmit`。原 choices.js 的可维护实现放在 src/bootstrap/choices.js，冲突规则与核对弹窗分别在招生域和 Web 层。根目录及 dist 使用同一构建结果。
- 界面检查为 `node tests/admissions-conflict.cjs`，从 dist 读取页面，Chrome 使用真实本机存储，账号修订服务采用内存替身。SYNC_EVIDENCE 指向各轮输出目录。
- 16:56:56，322f1b9 + 3ba0a0bccd，red-sync 客户端 12 败 36 过，包括错误拼接、同专业重复、删改冲突静默写回、访客数据混入及缺少核对接口。16:57:48–16:58:17，ui-sync-red 两种记录各两个分支均失败，页面无核对入口。原始反例另见 outputs/flow428-integrity/README.md。
- 17:11:20–17:11:23，build-sync-1、unit-sync-1，88a5941fe6。按完整成绩和同一志愿组核对，保留冲突与版本信息，客户端 48/48。17:22:07–17:22:30，build-ui-1、ui-1、unit-2、check-1，a26b8f9bc3。接入核对弹窗，界面 4/4、客户端 48/48。node scripts/build/choices.mjs --check、node scripts/build/public-mirror.mjs --check、node scripts/test/architecture.mjs 通过，此基线镜像 951 文件。
- 17:26:23，red-moves，29afe40bc4。按组核对遗漏同时改成不同组、改组与删除、两端切至不同活动表和各加一项后超 200 项，客户端 4 败 49 过。17:30:14–17:30:22，moves-build、moves-green1、ui-2，0d4034e577。先比同一行身份和激活表，再按现有 unitKey 和 planLimit 校验组合后的方案。客户端 53/53、界面 4/4。
- 17:33:48，ui-details-red，4 项均失败。核对期间仍可编辑第三份成绩，摘要只列年份，专业摘要含长标识。17:34:56–17:35:08，ui-details-build、ui-details-green1、unit-3，38fb5f8dfc。沿用高考信息的学年选项，核对后恢复编辑，详细标识按需展开。界面 4/4，含 Esc、两次确认、失效旧按钮和换身份，客户端 53/53。未跳过所列测试。

## 隔离服务验证

- 17:39:46–17:39:59，iso-build、iso-existing。由 esbuild 根据 scripts/build/journey.mjs 的 Worker 入口构建 hosting/journey-api/worker.ts。运行 `node scripts/test/journey-workerd-smoke.mjs`。本地使用 V4_WORKERD_TOOLS 指向 .v4-release 下已有的 Miniflare 4.20260730.0，PostgREST 可执行文件通过 .test-tools 链接到既有测试环境。隔离端口为 55948、55949，临时 PostgreSQL 实例、迁移、签名桥、workerd、D1、分域与物理清除原有验证通过。无生产网络调用。
- scripts/test/choices-workerd.mjs 在同一服务后接入两个独立 Chrome 用户目录，实际页面点击 213 组加入与保存。用 Promise 屏障先拦 A 的保存请求，B 落盘后放行 A。两端均通过生产账号适配器，志愿请求在本机交给构建的 Worker。身份会话、Worker 的认证用户查询及无关的普通记录列表为合成替身，服务端数据路径实际进入 D1、PostgREST 和 PostgreSQL。该场景未证明生产登录或 RLS 配置。
- 17:41:46，iso-base1，231093f3b9。夹具假设版本 0，实际 domain.clear 已将删除版本增至 1，建表返回 409，未到产品测试。对照迁移 20261203153811_journey_workspace_v4.sql，显式检查删除版本 1 且空，写入版本 2。
- 17:42:31–17:42:43，iso-base2。仅将请求的 choices.js 改用 git show 322f1b9:dist/choices.js。B 版本 2 保存 200，A 版本 2 返回 409，A 再自动提交版本 3。数据库读回 2 项，预期 1，失败。17:43:05–17:43:17，iso-profile-old，先运行高考信息。相同 HTTP 顺序，应该保持版本 3，实际版本 4 写入拼接的成绩，失败。旧版测试探针保存在本机 client-iso-base2.mjs、client-iso-base3.mjs。
- 17:43:18–17:43:31，iso-green1。恢复使用 dist 并完全去除测试路径替换。相同命令，两种冲突均出现真实 409，213 组两个浏览器都只显示一个药学专业。高考信息在确认前保持版本 3，确认采用本机版后以版本 3 提交成功，读回版本 4。两边重载后信息和表一致。原 Worker 验证也通过，无跳过。合入志愿交互分支后的回归、审查及问题处置见对应 PR。

## 独立黑盒发现与修正

- 17:47–17:58，/root/sync428_qa 对固定 ef43e32 实测。7 轮共 28 次执行，17 过 11 败，含三轮重复。明确三类遗漏，登记 #228 #229 #230。第一志愿自动撞位四次，先后顺序变化。断网重连也会触发。同专业去重、年级隔离、显式位置和容量对照通过。依据见 outputs/sync428-qa/README.md、integrity-ef43e32.json、offline01、spots01–04、edges01。17:53:29 以 #218 合回的 b8f7854 更新本地分支，核验树与 c96a162 相同，将本切片变基至 9640b1f，无冲突。
- 17:55:29–17:55:45，qa-ui-red，9640b1f + b9d8bb9dab。4 过 4 败，双标签通过实际 storage 事件复现编辑成绩期间另一页已确认、旧核对框和入口仍显示。首次从高考信息进入时校名、专业、排位和自动来源未正确显示，首次加载失败也不能重试。17:55:54，implicit-red，9a54b803c2。客户端 54 过 2 败，两条都是无显式志愿位时的同位抢占。
- 17:55:55，iso-slot-red 初版直接写客户端存储以切活动表，未同步当前视图的选择，等待新表保存请求失败。改为实际在志愿表点击新建和确定，并在两端验证活动表。17:57:05–17:57:19，iso-slot-red2，b3de380a42。两端都收到志愿1回执，真实服务拒绝 A 旧写，版本应停在 B 的 5，实际被 A 静默改成 6。
- 17:59:40–18:00:10，qa-build、qa-client、qa-ui-green1、iso-slot-green1、qa-budget，9640b1f + c822705f19。复用表的正式和备选位置计算，对两端新增或改动的位置核对合并结果。摘要按需读目录，来源可展开。发生跨标签变化时单独刷新核对入口，保留 607 分草稿。类型和构建、客户端 56/56、界面 8/8、真实隔离服务三个 HTTP 409 均通过，含不同组争同一位置时不自作主张改排位，以及放弃本机版后无多余写入。Chrome 运行 node --test --test-name-pattern 'admissions is useful|lazy simulation|provincial previews' tests/e2e/ui/instant-home.cjs，3/3，入口 573228 B、gzip 155573 B，预算不变。所列无跳过。

## 首次送审后修正

- 18:01–18:08，固定 4e611f0。/root/sync428_review 首审阻塞，复跑 56 客户端与账号契约、8 Chrome 及真实隔离服务均通过，又用独立探针在 55968/55969 复现账号清空被离线首次写入覆盖。证据 outputs/sync428-review/delete1/trace.jsonl、audit-db1.log。/root/sync428_qa 的 review-4e611f0.md 和 integrity-4e611f0.json 确认 #228–230 原反例通过。原 spots05 3 项预期无冲突，但两边实际竞争同一个自动位置。保留原始结果，另以 capacity01 的显式分位、自动撞位、正式与备选、198+2 与 199+2 共 11 项对照确认。times01 捕获两条同专业更新时间回退。登记 #232、#233。作者组合回归见 outputs/sync428/timeline 的 combo-*，427 个模块及契约用例和页面套件先前均通过，仍漏了这两类跨版本问题。
- 18:09:51，4e611f0 + 05d267eb4e。review-red-232-233，新增空值连续清空、本机已知清空后重建和设备时钟先后差。65 项 58 过 7 败。db-red-232 把一次真实 domain.clear 放在本地两键离线变更后，重连后本应为零条成功写入，实际两条都以修订 1 写成功。
- 18:10:18–18:10:32，01b9cf01f2。只在收到更高修订后，把空值辨认为明确清空。partial-232 剩 3 个时间用例失败。db-red-233 在两个核对框选择保留已同步空值，无自动回写，随后实际用相差 56 分钟的合成时钟提交同专业，服务端多写修订 4，预期 3。
- 18:10:43–18:11:21，ee6dd126de。等价的合并内容保留服务端表和时间，有真实本机修改的同时合并取两端较新标准 UTC 时间。review-unit-232-233 65/65、review-ui-232-233 8/8、db-green-232-233 清空保护和 3 次 409、review-check-232-233 严格类型、架构、构建和镜像、436/436 均通过，无跳过。命令、环境和完整差异标识详见 timeline。