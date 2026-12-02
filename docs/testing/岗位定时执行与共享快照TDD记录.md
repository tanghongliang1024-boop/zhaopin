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

本节在相关检查完成后记录实际结果，不将尚未完成的检查计为通过。

## 运维验收边界

通过 `workflow_dispatch` 跑完整生产入口并检查源码提交、请求数、来源错误、数据提交、线上 manifest/快照及验证回执；再重复触发同一窗口，确认采集请求为零。主站与 GitHub Pages 需在真实浏览器采用同一新版。切换验收通过后才暂停原聊天云任务。

成功试跑证明该版本能跑通完整链路，不保证 GitHub 在未来精确到分钟触发。00:50 与主任务共用 GitHub 平台，是补跑而非跨平台灾备。Actions 日志和失败产物可供检查，本次未配置站外告警。
