# V2 数据库 TDD 记录

环境：2026-12-02，Windows，本地合成用户，embedded PostgreSQL 17.12、真实 PostgREST。没有调用生产数据库、发送邮件或真实投递。工作分支 `feat/growth-v2-data`；本文件不代表已合并或已发布。

## 契约与实现

契约提交 `29865fa`、`de9313c`。新增 migration 由实际命令 `npx.cmd supabase migration new growth_v2` 创建为 `20261202080608_growth_v2.sql`；V1 已发布 migration 未修改。

- 沿用 profiles、versions、catalog，新增 semester_plans、plan_tasks、evidence_items、evidence_links、mutation_receipts、feedback_reports。
- 读取不触发升级；显式 upgrade 加同意保存后迁移本人 V1 成长数据。旧 has 仅迁为自报材料，贡献与验证方法留空；只迁旧 taskStates/taskNotes，派生建议不当作确认任务。
- 新旧公开接口均检查服务端 schema_version，升级后旧写入口拒绝覆盖；旧删除入口统一清理新旧数据。
- 持久任务按用户、计划、职业、能力和稳定 templateKey 唯一，目录版本仅记录来源。顺延保留原记录和来源关系；归档只读；已经开始过的任务不能通过恢复 todo 后删除来消除事实。
- 所有新表启用本人 RLS，组合外键限制跨账号关联；反馈客户端只能 received，处理状态留给受控运维；发布目录不可原地更新。
- 所有写入使用账号事务锁、expectedRevision、commandId；重试返回 appliedRevision 和最新 workspace，异内容复用命令 ID 拒绝。
- 手动延期仍可顺延；同一来源最多产生一个顺延子任务。目标已有独立确认任务时明确冲突且不改原状态。原 V1 合法历史计划保留为内部 legacy 来源，不占普通新建的 50 计划额度；V1 两个任务映射各自最多 500 项，并集还受原 128 KiB 限制。
- 历史列表采用固定 anchorRevision、beforeRevision 和 1—50 条分页，详情按账号和 revision 单独读取。
- 模块删除清除新旧载荷与回执，保留 schema 2 tombstone；迟到的旧版本命令不能恢复资料。

## 有意义的失败与修复

1. 实现前运行 `npx.cmd vitest run tests/integration/v2-growth.test.ts`，11/11 失败，原因是 read_growth_v2/mutate_growth_v2 不存在。随后实现表与真实 RPC；先发现 plan_id 局部变量歧义，修复后 11/11 通过。
2. 引入独立 `v2-parity.test.ts` 与两版公开来源目录，6/6 通过。该测试同时有独立四态真值，不只比较两个实现。
3. 增加私有 SQL 权限及发布目录不可变案例，17 项中 2 项失败：authenticated 可插入 resolved 反馈，目录可被原地更新。加 RLS 写约束、归档/任务事实触发器、发布目录不可变触发器后通过。
4. 增加已经开始的任务恢复 todo 后删除、空 host URL、反斜杠 URL 反例，3 个定向案例中 2 个失败，100 任务上限案例已通过。增加不可回退 has_started 事实位并收紧 URL 后通过。没有放宽预期。
5. 独立审查后补手动延期顺延、目标已有独立任务、超过 50 个合法 V1 历史学期三项，先 3/3 失败；改为来源关系去重、冲突不变更和 legacy 迁移额度后，完整数据库套件 23/23 通过。

## 实际执行结果

- 最终执行 `npx.cmd vitest run tests/integration/v2-growth.test.ts tests/integration/v2-parity.test.ts tests/contract/v2-api.test.ts tests/integration/growth-db.test.ts tests/integration/growth-security.test.ts tests/integration/growth-parity.test.ts tests/contract/growth-api.test.ts`：69/69 通过（V2 数据库 24、独立 parity 6、真实 HTTP 5；V1 数据库/安全/parity 29、真实 HTTP 5）；随后 `npx.cmd tsc --noEmit` 通过。
- 排队删除用两个独立 authenticated 连接，删除事务持有账号锁，确认第二连接已进入 PostgreSQL Lock 等待后提交删除，再断言迟到写入返回 40001 且所有载荷与回执为空；不靠延时猜测顺序。
- 上一轮同时运行 V2 与原 `growth-db/growth-security/growth-parity`：57/57 通过，其中 V1 29 项保持原行为预期。为完整迁移链新增外键，仅把两个 V1 fixture 的 TRUNCATE 改为 CASCADE；没有把 V1 测试改为只执行旧 migration。
- PostgreSQL 使用端口 55450，HTTP 测试使用 PostgreSQL 55452 和 PostgREST 55453，独立 parity 使用 55470，不占用原默认测试端口。
- 覆盖容量边界：50 计划、每计划 100 任务、200 成果、每成果最多 9 关联、200 反馈；使用本地管理员种入合成容量数据，再通过真实 authenticated RPC 验证拒绝与事务回滚，未把这些夹具当用户上传数据。

API 错误约定：40001 为并发冲突；22023/22007/22008 为输入校验；P0001 的 hint 只使用 consent、upgrade_required、limit、not_found、validation、conflict 等安全枚举。客户端不得回显服务器内部错误正文。显式同意未勾选不作为登录失效处理。

## 验证边界与后续门禁

这些测试证明本地真实数据库/API 行为，不证明生产部署、外部访问或浏览器完整流程。独立审查指出的顺延和历史迁移问题已保留红测并修复；仍需主工作区的最终集成门禁、独立复审与实际发布后的冒烟。

历史分页避免每次读取历史正文；当前 workspace 与事件快照仍返回/记录有界成长实体集合，未实现历史增量压缩、超长期存档或外部文件存储。容量边界通过不等于最大档案规模的生产性能承诺。
# IR-06：成果链接 authority 校验修复（2026-12-02）

独立审查者提交 `38a9c9f` 的 URL 矩阵：客户端拒绝缺括号、超范围端口、无效 IPv6、负端口和空主机，原 SQL 却接受写入。实现作者原样重跑得到 **10 绿、6 红**，随后仅修改尚未应用生产的 V2 migration；V1 migration、客户端预期和独立用例均未修改。

新增私有不可变 `growth_private.v2_http_url`，解析 authority、IPv6、端口与数字结尾 IPv4 主机；主机 percent 解码后再检查非法分隔符。显式端口采用十进制 0—65535，支持空端口和前导零；IPv6 由 PostgreSQL `inet` 检查并要求 family 6。禁止凭据、反斜杠、空主机、Unicode 空白和非法端口。helper 受原私有函数权限规则保护，anon 无执行权限，未新增公开 RPC。

这属于链接语法校验，不执行 DNS 查询或抓取学生链接，不是完整 WHATWG/IDNA 实现或链接内容安全认证。范围依据：[URL Standard 主机与端口解析](https://url.spec.whatwg.org/#host-parsing)、[PostgreSQL 网络地址函数](https://www.postgresql.org/docs/current/functions-net.html)。

实际执行 `npx.cmd vitest run tests/integration/v2-url-syntax.test.ts tests/integration/v2-parity.test.ts`：**51/51 通过**（追加语法与 helper 权限 35 项，原独立矩阵及语义对照 16 项）；两套都创建真实 PostgreSQL 并执行完整迁移链，端口为 55459、55470。独立矩阵还检查非法请求不增加 revision、不写入成果。作者追加测试不冒充独立审查，修复仍须由原审查者复验。

