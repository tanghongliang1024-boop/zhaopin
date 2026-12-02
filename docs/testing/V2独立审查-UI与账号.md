# V2 独立审查：UI、领域与账号

审查日期：2026-12-02，北京时间。审查者：独立代理 audit_data；工作树 `.growth-v2-data`，分支 `review/growth-v2-ui`。本审查者编写过 V2 SQL，因此本报告**不作为数据库实现的独立审查**。

## 范围与基线

- 从主实施分支 `98e1a2e` 开始，相对 `c94d521` 阅读新增纯领域、目录及岗位时效、应用服务、账号仓储、UI、bootstrap、PRD 和测试。后续纳入账号首笔 `3b922c2`（集成为 `4077edf`），以及作者修复 `4ef2568`、`40c7de1`、`6466564`、`eb3eedc` 和真实 Auth 可复现构建 `6244ca2`。
- 重点检查未知不得视为满足、用户主动复评、跨账号迟到请求、草稿保护、幂等响应重试、真实历史封装、任务首屏与历史分页请求失效。
- 仓库自带 SDK `dist/supabase-2.120.0.js` 和实际 `dist/account-service.js` 用于账号请求绑定反例；不以替身 `updateUser` 的行为推断真实 SDK。
- 不推远端、不调用生产数据库、不发送真实邮件、不执行投递。本次网络均为本地或合成拦截。

## 独立发现与修复验证

| 编号 | 严重度 | 触发与影响 | 红测、作者修复和独立结果 |
| --- | --- | --- | --- |
| IR-01 | P1 | V2 历史详情返回 `snapshot.workspace`，原 UI 按 V1 扁平 `snapshot.profile` 读取，真实历史专业及成果不显示；原 fixture 也扁平化，掩盖差异 | 独立红测 `6ffeef9`；作者 `4ef2568` 正确解包并保留 V1；独立复测通过 |
| IR-02 | P2 | 先按优先级排序并截断 5 项，五项已完成任务会遮住进行中的任务 | 独立红测 `6ffeef9`；作者 `40c7de1` 按 doing、todo、deferred、done/dismissed 排序后按优先级和 ID；独立复测通过 |
| IR-03 | P1 | 命令已保存但响应丢失后，同 ID 重试可返回旧 appliedRevision 和更新的 workspace；原 UI 提升基线却保留旧草稿，下一次保存会静默覆盖另一会话的改动 | 独立红测 `5368fa7`；作者 `40c7de1` 保留基线和草稿，显示冲突。复测只更新提示预期，保留远端字段不得覆盖断言，并追加 expectedRevision 仍为 7；通过 |
| IR-04 | P2 | 历史请求在途时重新读取完整档案使 generation 失效，但没有清除 historyBusy；旧请求 finally 跳过清理，后续历史请求永久被拦截 | 独立红测 `5b29a29`；作者 `6466564` 在重读后清 busy，并给详情 catch 增加 generation 校验；原样独立复测通过 |
| IR-05 | P1，已修复复验 | A 在恢复页保存密码时，真实 SDK 先等待跨标签 auth lock，再读取当前 session。锁等待期间换到 B，实际 PUT /user 会携带 B token；返回后的 owner 比较不能撤销已发出的敏感写入 | 独立红测 `4f50280` 实际记录 `Bearer synthetic-token-B`；作者 `eb3eedc` 在等待会话锁后重新校验起始 owner 和 session，再以固定的已校验 token 发出密码请求。原反例未改，独立复验通过；真实 Auth 更改密码流程亦独立通过 |

## 实际执行

1. `npx.cmd playwright test -c tests/e2e/v2-ui.config.ts v2-ui-independent.spec.ts`：纳入 `6466564` 后 **4/4 通过**。初始反例都曾按正确预期失败；不是把原错误写成正确结果。
2. `npx.cmd playwright test -c tests/e2e/v2-ui.config.ts v2-ui-auth-independent.spec.ts`：账号首笔 **1/1 失败**，失败点为确实观察到 B 的出站令牌；纳入 `eb3eedc` 后**原用例 1/1 通过**。该用例验证真实 SDK 的请求绑定，不单独证明服务端密码变更、邮件送达或真实账号身份。
3. `npx.cmd vitest run tests/unit/v2-learning.test.ts tests/unit/v2-job-quality.test.ts tests/data/v2-catalog.test.ts tests/contract/auth-v2-rpc.test.ts tests/contract/auth-v2-recovery.test.ts`：修复前 **83/83 通过**（31、14、4、20、14）。这些既有测试未覆盖 IR-05，不能以全绿抵消独立反例。修复后针对两项 Auth 套件再次独立执行 **35/35 通过**（20、15），包括新增的等待会话锁后换号阻断用例。
4. `npx.cmd tsc --noEmit`：通过。
5. `npx.cmd playwright test -c playwright.auth.config.ts`：纳入 `6244ca2`、`eb3eedc` 后，审查者在独立工作树实际执行 **4/4 通过，37.8 秒**。使用真实 GoTrue、隔离 SMTP、PostgreSQL、PostgREST 和实际浏览器 SDK；覆盖注册、重发确认、验证、密码登录、V2 授权升级及云档刷新恢复、同浏览器第二标签退出同步、找回与更换密码、原密码失效、无效/过期链接、SMTP 拒绝。所有账号与邮件均为隔离环境合成数据；执行结束释放 55460—55464 和 8882 端口。

## 结论与证明边界

四项已修 UI 缺陷已由发现者独立复验。纯领域及资料时效检查未发现额外已证实的阻断问题：未知自报/缺少贡献或验证方法保持未知；齐备材料的 met 文案保持自报材料含义且 verified=false；岗位核验时间与招聘截止分别判断；目录升级需用户主动选择。

IR-05 已由发现者完成原反例及真实 Auth 独立复验关闭；本次独立审查发现的五项缺陷均已修复并复验，未留已证实阻断问题。FR-09 的真实跨标签退出已在最后一次实际执行中验证。互联网邮箱送达仍与隔离 SMTP 协议测试分开记录，本审查没有操作生产用户的密码或资料，也不将隔离测试声称为互联网邮箱送达证明。

另已通知主实施者：PRD 的 50 计划上限应补充合法 V1 多历史学期迁移的保留例外，普通新建仍维持 50；此属规格与兼容实现对齐，不代表新增范围。本报告不替代最终完整构建、真实 DB/API/Auth 系统测试、远端 PR 检查及发布后只读冒烟。
