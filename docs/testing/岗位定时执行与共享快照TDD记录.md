# 岗位定时执行与共享快照验证记录

日期：2026-12-02，北京时间（Asia/Shanghai）。基线：GitHub `main` 的 `c6680526fcc1009aafbee81942d1dfde6e269ad8`。本次在独立工作区和功能分支开发，保留主站最新院校档案等既有功能。

## 问题与验收范围

旧聊天云任务的两次实际试跑均在源码/执行能力检查阶段停止，没有采集请求。设置已保存和任务已启用不是执行证据。另一个已独立合并的修复 PR #4 处理 Python 采集器写错发布目录、缺少逐轮回执的问题。

本次把执行入口改为 GitHub Actions：每天北京时间 00:20，00:50 在同日窗口未验证成功时补跑。人工触发共用同一入口。生产执行只写 `job-data`，两个静态站读取同一份指向不可变提交的数据 manifest。基础数据摘要不一致、来源错误、Git 并发冲突或线上读回不一致都不能记为成功。

## 前端 TDD 与离线验证

先对真实旧 `dist/updates.js` 运行 `node node_modules/vitest/vitest.mjs run tests/integration/job-feed-browser.test.ts`：1 失败 / 1 通过。失败断言显示首个网络请求仍为 `./updates-version.json`，而需求是共享 manifest 地址；离线内置快照回归通过。

对齐协议时先加 3 个正确预期的失败用例：错误的成功窗口、非北京时间 00:20 窗口、超过 60 次请求的 manifest 不得继续读取快照。旧校验在这三种情况下仍发出第二个请求，3 个用例失败；收紧统一契约后通过。

- `npm run check:fast`：严格 TypeScript、架构边界、251 项单测/数据/特征测试与构建通过。
- `node node_modules/vitest/vitest.mjs run tests/unit/shared-job-snapshot.test.ts tests/integration/job-feed-browser.test.ts`：23 / 23 通过（21 项契约行为、2 项浏览器 VM 流程）。覆盖基线与版本错配、错误 manifest、整批校验后应用、损坏缓存回退、表单编辑延后切换等。
- `node scripts/test/public-artifact.mjs`：通过；`node scripts/build/public-mirror.mjs --check`：390 项镜像一致。
- 当前仓库真实内置快照离线启动：版本 `618a70b0e6c926d8`，18,323 条岗位、2,347 条公告；原有单行 seed 保持不变。前后端基础数据 SHA256 均为 `a334e49120f3fc85030f26f9d9382ecf5f73bdb585a9aa84c45936272c4d59dd`（13,671,643 UTF-8 字节）。

这里的 VM、fixture 和本机离线验证不证明 GitHub 托管调度、真实来源可达性或生产浏览器 CORS。实际云运行和生产读回证据需单独记录。

## 后端、集成与独立审查

后端先写独立预期的失败用例，实际发现并修复：同一采集回放多次提交、数字类型版本被正则隐式转换后接受、公开 manifest 指向旧快照或错误版本却被记为已验证。随后独立审查发现失败丢失 Retry-After、PR 检查与生产任务共用并发组的问题；失败只延长冷却时间，生产互斥移至 `collect` 作业。

- 集成后的 `npm run check:fast`：严格 TypeScript、架构边界、259 / 259 单测/数据/特征测试、三个模块构建通过。
- `node node_modules/vitest/vitest.mjs run tests/integration/job-feed-browser.test.ts tests/integration/job-refresh-git.test.ts`：12 / 12 通过（2 个浏览器 VM、10 个真实本地 bare Git/入口适配器案例）。涵盖同日跳过、幂等提交、读回错配、真实非快进写入冲突、失败游标、首轮失败恢复、冷却跨轮保留和基线错配。
- 后端相关 TypeScript 合计 18 / 18（8 个纯规则/用例、10 个真实 Git/入口），前端相关合计 23 / 23（21 个纯规则/契约、2 个 VM）。以上与 259 项集合存在包含关系，不累加成新的测试总数。
- `python -B -m unittest discover -s tests/refresh -v`：11 / 11；发布目录/采集回执回归使用合成来源并禁止外部来源请求。
- `node scripts/test/public-artifact.mjs`、`node scripts/build/public-mirror.mjs --check`、`git diff --check` 通过，390 项镜像一致。测试生成的性能时间戳未提交。
- 真实本机 Chrome 流程使用整份 `dist` 与原生 fetch/localStorage，浏览器路由禁止全部外连并提供合成 manifest、不可变快照。脏表单阻止导航；reset 后切换；断网后恢复缓存版本 `bbbbbbbbbbbbbbbb`。实际观察 2 次 manifest、1 次快照请求。这仍是模拟远端的浏览器流程。
- 另外用 Chrome 复现全页系统测试旧断言的失败：启动新增 manifest 请求使 `external=[]` 不成立。五个全页 spec 改用共同的离线网络 fixture：精确 manifest 本地返回 503，只放行 loopback，其他外部请求拦截并使测试失败。类型检查和系统/Auth 测试清单加载通过；完整系统执行由后续本机或 GitHub CI 记录。

全页离线 fixture 接入后，本机 `node node_modules/@playwright/test/cli.js test --project=system` 为 9 / 9、`node node_modules/@playwright/test/cli.js test --config playwright.auth.config.ts` 为 4 / 4。使用真实 Chrome 与隔离 PostgreSQL/PostgREST/GoTrue/SMTP capture；旧 V1 `growth-system.spec.ts` 未列入当前系统配置，不计入通过数。

首次 Linux CI（Actions 46890329733）在镜像检查失败：`app.js`、`eligibility.js`、`jobs.js`、`paper-catalog.js`、`positions.js`、`workbook.js` 的根镜像 Git 对象为 CRLF，`dist` 为 LF。六对文件仅归一化行尾后完全相同；Windows 工作区的自动行尾转换曾掩盖这个历史差异。为这六对文件声明 `text eol=lf` 并仅重新规范化对应 Git 对象；逐对验证暂存 Git blob 一致，忽略行尾空白的 diff 为空，基础数据指纹及 13,671,643 字节均保持不变。CI 随新提交重新执行，不把原失败记录写成通过。

独立交叉审查已经复核冷却跨失败保留、业务游标不推进及生产互斥；完整集成 diff 另交独立审查。生产运行结果不包含在上述本机与离线 CI 结论中。

完整独立审查另发现 P2：仅比较内容版本不同，会把 CDN 返回的较早开放快照当成新数据，重新上架已关闭岗位。先新增正确预期用例，旧实现的“旧指针仍下载 payload”和“同版本不推进记录时间”两项实际失败；修复后保存并比较 `generatedAt`，同版本的新时间也持久保存。增量验证为 29 / 29（22 个纯契约、7 个 VM），新增跨刷新、本地存储失败时 history 恢复、已验证 pending 断网切换、另一标签在下载过程中保存较新缓存等场景。构建入口升级为 `job-snapshot-client.js?v=2`。

独立 AI 对 `c668052..a24aa4f` 完整 diff 和后续 `5988805`、`890fde4`、`71a2be3` 增量复核，结论无剩余阻断项；独立执行最终前端 29 项、后端 18 项、架构、镜像、diff 检查通过。需等最新集成提交的 GitHub 必要检查通过后合并，审查不替代生产执行验收。

## 运维验收边界

通过 `workflow_dispatch` 跑完整生产入口并检查源码提交、请求数、来源错误、数据提交、线上 manifest/快照及验证回执；再重复触发同一窗口，确认采集请求为零。主站与 GitHub Pages 需在真实浏览器采用同一新版。切换验收通过后才暂停原聊天云任务。

成功试跑证明该版本能跑通完整链路，不保证 GitHub 在未来精确到分钟触发。00:50 与主任务共用 GitHub 平台，是补跑而非跨平台灾备。Actions 日志和失败产物可供检查，本次未配置站外告警。
