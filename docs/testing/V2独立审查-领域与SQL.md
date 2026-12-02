# V2 独立审查：领域规则与 SQL

审查时间：2026-12-02，Asia/Shanghai；最后独立复验完成于 16:59 前。本报告由账号切片负责人审查其他作者的领域规则与数据库实现，不将自己编写的账号功能列为独立审查对象。

审查分支：`feat/growth-v2-auth`。复验基线为 `535fff659ccc914d018d102f75a51d748a9afa33`，其中 SQL 修复来自数据作者提交 `349e052`；独立反例提交为 `38a9c9f`。主分支另行执行最终集成门禁；本报告不代表已合并或发布。

## 范围与结论

只读审查覆盖以下生产实现及相关已有测试：

- `supabase/migrations/20261202080608_growth_v2.sql`：私有表、owner 外键、RLS、公开 RPC、版本与迁移、并发、删除和输入验证。
- `src/modules/learning/domain/engine-v2.ts`、`src/contracts/growth-v2.ts`：四态、结构化成果、建议任务、目录版本与差异。
- V2 数据库、HTTP API 和 SQL/TS 一致性测试的检查内容；阅读已有测试不等于本人执行过这些测试。

发现并关闭一项实质缺陷 IR-06：前端拒绝的非法成果链接，可经真实 owner RPC 写入数据库。原作者修复后，本人独立复验 51 项通过、0 失败、0 跳过，并通过 TypeScript 检查。已检查范围内未确认其他阻断问题；不是完整安全认证或对所有输入的正确性证明。

## 权限、并发、删除与领域检查

| 检查面 | 实际检查到的实现与边界 |
| --- | --- |
| 身份与入口 | 公开 RPC 使用 `security invoker` 和空 `search_path`；owner 由 `require_user()` 获取，客户端不能指定他人 owner。新个人表及 URL helper 位于 `growth_private`，未增加公开表或新公开 RPC。 |
| 隔离与关联 | 子表的 owner RLS 与复合 owner 外键限制跨账号关联。Invoker RPC 需要 authenticated 对私有对象的授权；因此不能宣称该角色没有 SQL 权限。HTTP 边界仍要求私有 schema 不被 PostgREST 暴露，此部署配置须由最终门禁核验。 |
| 并发与幂等 | V1/V2 共用按 owner 的事务 advisory lock；写入校验 revision，mutation receipt 约束命令 ID 和 payload。事务包住子记录、重新诊断、revision 与快照写入。本人本轮没有重新执行全部并发屏障测试。 |
| 删除与旧接口 | 删除清理计划、任务、成果及关联、反馈、快照、receipt 与同意信息；保留最小 revision tombstone 防迟到写。V2 升级后旧 save/read 通道拒绝；旧 delete 路由到统一删除。 |
| 事实与版本 | 归档计划及其任务受触发器保护；`has_started` 保留开始过的事实，不能改回 todo 后抹除历史。已发布目录不可原地改写；任务保留目录和来源，快照保存当时结果。 |
| 四态与成果 | `met` 只表示明确自报且结构化材料齐备，结果持续为 `verified:false`；不代表能力、证书或岗位资格认证。任务 done 不直接改变能力状态；自报缺口与已有材料冲突可见，阶段不适用与 unknown 区分。 |
| 历史分页 | 固定 anchor revision 的摘要分页和指定快照读取有版本边界；分页不等于当前工作区及每个快照已改为增量存储。 |

上述表主要是实现审查证据。作者先前报告的 69 项数据库/API 结果没有被计作本人的独立执行结果。

## IR-06：成果链接校验缺口

初始 SQL 以宽松正则判断 HTTP(S) 链接；领域实现使用 `new URL`。实际隔离 PostgreSQL 中，经受限 authenticator 连接切换 authenticated、设置合成用户 claims，再调用 `public.mutate_growth_v2`，复现非法链接被持久接受。没有访问生产数据库，也没有解析 DNS 或抓取链接。

独立测试在 `tests/integration/v2-parity.test.ts` 新增 10 个案例，保留原作者原有 6 个一致性场景。原样执行结果为 **10 通过、6 失败、0 跳过**，六个失败均为 SQL 错误接受：

- `http://[`：IPv6 括号不完整。
- `http://example.test:99999`、`http://example.test:65536/project`：端口越界。
- `http://[::gg]/project`：非法 IPv6 地址。
- `http://[::1]:-1/project`：负端口。
- `http://:80/project`：主机缺失。

四个合法保护样本包括普通 HTTPS、端口 0、端口 65535，以及 `[::1]:65535`。拒绝用例还要求 revision 不变化、成果记录数仍为零，不能只返回错误而留下部分写入。

数据作者在尚未应用生产的 V2 migration 中加入私有 immutable authority 校验函数，处理 IPv6、端口范围、主机转义、非法分隔符与数字 IPv4 语法，并由服务器成果验证调用。修复没有新增公开 RPC，没有只匹配六个失败字符串，也没有放松前端校验。

## 本人实际复验

| 命令或证据 | 实际结果 | 证明范围 |
| --- | --- | --- |
| 修复前 `npx.cmd vitest run tests/integration/v2-parity.test.ts --reporter=json --outputFile=.test-artifacts/v2-url-red.json` | 10 通过、6 失败、0 跳过；退出码 1 | 独立反例在真实 owner RPC 上有意义地失败。 |
| 修复后 `npx.cmd vitest run tests/integration/v2-parity.test.ts tests/integration/v2-url-syntax.test.ts --reporter=json --outputFile=.test-artifacts/v2-url-independent-green.json` | **51/51 通过、0 跳过；退出码 0** | 原 16 项含 owner RPC；作者新增 35 项覆盖真实 SQL helper 与 TS 语法边界，以及 immutable/匿名执行权限。本人成套独立复跑，新增 35 项的预期仍标明来自作者。 |
| `npx.cmd tsc --noEmit` | 退出码 0 | 受测候选版本的类型检查。 |

测试使用隔离本地 PostgreSQL，端口 55470 与 55459；执行后均已释放。JSON 报告在本审查工作树 `.test-artifacts` 中，未作为公开站点产物发布。

## 保留的证明边界

- URL 校验仅处理输入语法，不证明链接可访问、内容可信或成果真实性；不声称完整 WHATWG/IDNA 实现。当前链接不会被服务器抓取。
- 历史列表已分页，但当前 workspace 仍携带有数量上限的任务、计划和成果；每次关键变更仍保存完整快照。长期累积的存储量、删除耗时和最大容量下的响应需持续观察。本轮 51 项不是容量或负载测试。
- 数据库私有 schema 的线上暴露配置、最终合并候选的全套业务与真实账号 E2E、发布后冒烟及回滚由最终门禁分别记录；不能用本报告替代。
- 账号实现是本报告作者负责的代码，其独立审查由其他负责人完成；本报告不把作者自测包装成独立审查。
