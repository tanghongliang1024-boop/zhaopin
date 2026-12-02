# V2 前端 TDD 记录

日期：2026-12-02（北京时间）。分支：`feat/growth-v2-ui`。基线：`c94d521`。使用独立 worktree；UI fixture origin 为 `127.0.0.1:8880`，不启动旧 8877 系统服务。

## 首个可集成切片

先定义保存门槛、按需读取与换号迟到、冲突草稿、反馈显式提交、V1 主动升级、建议确认、多个成果和游标历史的浏览器行为，再实现 V2 挂载。

- 启动探针：fixture/生产模块尚未建立时构建失败。此项只证明脚手架未完成，不计为业务失败案例。
- 有意义失败：最小 V2 挂载只显示主标题时，`saves require authentication` 用例找不到“我的档案”入口，无法完成实际表单与保存流程；同一用例在实现后通过。
- 仓储先定义四 RPC 参数映射、匿名和换号迟到拒绝、畸形成功响应拒绝，再实现公开桥适配器。
- `npx.cmd playwright test --config tests/e2e/v2-ui.config.ts --reporter=line`：11/11 通过（8 个浏览器 UI fixture + 3 个仓储契约案例），6.7 秒。
- `npm.cmd run typecheck`：通过。

证明边界：fixture 只提供已知服务响应，用于验证 UI 显式命令、展示与请求隔离；不证明数据库事务、RLS、幂等、真实注册或邮件送达。真实 V2 系统与 Auth 验收由独立测试环境执行。本记录后续追加复测，不把未执行计划写为通过。

## 反馈与未升级用户的权利

独立审查提出反馈 route/长度不符合 RPC 契约，以及升级页面阻止旧用户查看、删除历史。先加入两个反例，实际分别得到“2001 字仍发起保存”和“历史列表为 0，预期 20”的失败；修复后同两项通过（2.6 秒）。

- 反馈页面标识使用 `#growth`；最多 2000 个 Unicode 码点，2001 字在 UI 阻止请求，2000 字允许提交。fixture 对路由与长度也拒绝非法请求。
- 网络失败后重试沿用原 commandId，成功显示实际回执；失败不再遗留“正在保存”状态。
- 未升级用户仍可读取、删除旧历史，不需为删除先同意升级；公开岗位页面也不强制升级。

命令：`npx.cmd playwright test --config tests/e2e/v2-ui.config.ts --grep 'feedback enforces|V1 users can read' --reporter=line`。

## 并发、草稿和真实历史封装

新增反例并实际观察失败后修复：

1. 删除发生在历史读取尚未返回时，旧 loading 状态阻止重新读取空历史。删除现在重置历史加载状态与代次，旧响应丢弃。
2. 刷新反馈若替换整个 workspace，会把未保存档案的基线版本推进至另一标签页的新版本。现在只更新 feedback，不推进档案 revision；后续旧草稿保存仍正确冲突。
3. 成果编辑未标记 dirty，网络失败后“重新读取”会直接清空。现在按档案、成果、计划、任务、反馈分别记录未保存状态；保存档案不清空其他编辑区，重读须明确确认。
4. fixture 原先把 V2 历史正文直接写为 workspace，掩盖实际 API 的 `snapshot.workspace` 封装。fixture 改为真实结构后，既有历史正文断言失败；UI 现在兼容 V1 扁平与 V2 封装，并分别断言原文。

另覆盖顺延来源、归档只读、主动复评不重建已确认任务、真实学习日期、迟到保存换号清空。全量命令 `npx.cmd playwright test --config tests/e2e/v2-ui.config.ts --reporter=line`：19/19 通过（16 UI fixture + 3 仓储），11.7 秒；`npm.cmd run typecheck` 通过。
