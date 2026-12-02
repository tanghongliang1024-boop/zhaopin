# V2真实账号测试与TDD记录

2026-12-02，北京时间。独立分支 `feat/growth-v2-auth`，基线 `c94d521`；首笔实现提交 `3b922c2`。本记录仅覆盖账号切片，不代替V2合并后的整体发布门禁。

## 实际实现和证明范围

- 账号页面新增重发验证邮件、找回密码、恢复链接后的新密码确认；恢复状态来自SDK的 `PASSWORD_RECOVERY` 事件，URL参数不授予账号身份。
- 返回地址仍是 `location.origin + location.pathname`，不带查询参数或hash，不新建需要加入白名单的恢复路径。
- `growthV2Rpc(name,args)`仅允许四个约定RPC和精确顶层参数；请求绑定发起账号、丢弃切号迟到响应、限制15秒总等待，仅显示安全错误枚举，不回显数据库message/details。
- 真实链路为实际站点与Supabase SDK → 官方Auth源码构建的服务 → 本地SMTP捕获器/真实PostgreSQL →实际PostgREST。账号由产品注册入口创建，邮件链接由Auth生成；没有用合成JWT、管理员自动确认或认证stub替代账号流程。
- PostgreSQL测试栈中兼容 `request.jwt.claims` 的 `auth.uid()`/`auth.jwt()`用于接入PostgREST；真实Auth负责用户、密码、验证token与会话发行。邮件接收器是协议捕获工具，不是邮件认证接口的mock。

## 固定来源与Windows适配

| 项目 | 固定值 |
| --- | --- |
| Go | `go1.27.4.windows-amd64.zip`，官方SHA-256 `178ab98950ac69ab25069307dc6ade79f3816e414cce95b4da166a115cde1e7e` |
| Supabase Auth | 官方tag `v2.199.0`，commit `0725a1d90cd9fbbb2a26f3baf18afd400a436f66` |
| 编译参数 | `CGO_ENABLED=0`、`GOTOOLCHAIN=local`、`-buildvcs=false`、`-trimpath`、`-tags purego`、`-buildid= -s -w`、固定Version；`go mod verify`实际通过 |
| Windows overlay | 仅移除HTTP listener的Unix `SO_REUSEPORT`选项及未用import；不改认证、密码、JWT、邮件、数据库迁移逻辑 |
| overlay文件SHA-256 | `bad55e906390e4d6065231b3d7e8f5fdde7ab234b5e9b1d2c1b87ebf9a6e9792` |
| 可复现binary SHA-256 | `6f22b3a5eb40d0337fc9ab645b6ef0bc921ccbeb4d4434fa0973640f68a45f81`；installer与启动helper均强制核对，不匹配即失败 |
| PostgREST / PostgreSQL | 复用项目已固定的PostgREST16.6、embedded-postgres17.12包 |

官方来源：[Auth release](https://github.com/supabase/auth/releases/tag/v2.199.0)、[固定源码](https://github.com/supabase/auth/tree/0725a1d90cd9fbbb2a26f3baf18afd400a436f66)、[Go下载索引](https://go.dev/dl/?mode=json)。原样Windows构建实际因 `unix.SetsockoptInt/SOL_SOCKET/SO_REUSEPORT` 不存在失败；overlay后编译成功。因此本环境不是“官方原样发布的Windows二进制”，也不证明生产Linux运行时的全部特性。

源码仍保持干净；overlay和二进制位于独立工具目录，不提交供应商源码、工具链或二进制进业务仓库。首次curl遇到Windows吊销查询离线，改用保留服务器证书校验的 `--ssl-revoke-best-effort`，完整压缩包仍必须通过固定官方SHA-256。

## 隔离环境和复现

端口仅监听127.0.0.1：PG55460、Auth55461、PostgREST55462、SMTP55463、邮件捕获HTTP55464、浏览器8882。1025已有其他进程使用，因此未触碰该进程，使用已分配的55463。捕获器只接受 `@example.test` 保留测试地址，不具备邮件转发能力。

```powershell
./scripts/test/auth-install.ps1 -ToolsDir 'D:/isolated-tools/gaojiu-auth'
$env:AUTH_TOOLS_DIR='D:/isolated-tools/gaojiu-auth'
node scripts/test/install-postgrest.mjs
npx.cmd vitest run tests/contract/auth-v2-recovery.test.ts tests/contract/auth-v2-rpc.test.ts tests/contract/account-bridge.test.ts
npx.cmd playwright test --config playwright.auth.config.ts --reporter=line
```

CI不得省略真实栈；缺少binary、校验不一致、端口冲突、数据库迁移失败均应直接失败。Playwright globalSetup 每次显式新建并拥有独立服务，返回的异步 teardown 等待全部资源关闭；本地和 CI 都不复用旧服务，`AUTH_REUSE_SERVER` 不再生效。真实Auth迁移先于产品迁移；产品SQL按文件名顺序全量应用。

测试专用SMTP最小间隔设为1ms、额度提高，只为快速验证重发；生产配置不由此脚本读取或改变。0s会触发Auth默认一分钟，曾导致真实重发被限流；依据固定源码修正环境后复测。曾遇到数据库search_path及邮件回跳路径接线错误，修正测试栈后继续，未将这些环境失败计成业务测试通过。

## 红绿记录

| 测试或发现 | 实际红阶段 | 修复及复测 |
| --- | --- | --- |
| 找回、重发、恢复事件、账号绑定与等待上限 | 16:04新adapter12项全失败：方法不存在 | 实现后12项通过 |
| V2公开RPC白名单 | 新11项全失败：桥不存在 | 实现后11项通过；进一步严格拒绝数组伪装endpoint、安全映射未知错误时再发现2红，修复后通过 |
| 真实注册重发UI | 真实注册与未验证拒绝已运行，但“重发验证邮件”按钮不存在，系统案例失败 | 增加实际按钮与SDK调用，最终完整流程通过 |
| 坏/过期链接 | provider拒绝登录，但页面状态为空，真实E2E失败 | 只保留安全错误码提示；篡改、过期、已使用链接均拒绝会话并显示重新申请提示 |
| 真实SMTP451拒绝 | 实际SDK对HTTP500抛出不带code的retryable错误，原逻辑额外要求 `unexpected_failure`，专用邮件失败提示未出现 | 真实失败后补adapter反例：1红1绿；改为HTTP500且精确邮件错误文本识别，不把其他500当邮件故障。最终真实SMTP拒绝案例通过 |
| 跨标签SDK锁导致改密错账号（独立审查IR-05） | 数据负责人用实际发布SDK、合成会话和可控锁复现：A恢复请求排队，另一标签切B后SDK发出Bearer B的改密请求；本人复跑原独立反例同样红 | 发起时捕获A身份，等待SDK读会话后再次核对，再以固定A token发送Auth PUT /user；不调用会再次读取可变session的SDK updateUser。原独立反例1/1转绿；新增出站前校验和迟到响应测试通过；真实找回链路复测通过 |

有选择的 `-t` 红阶段只执行指定案例，未执行案例不算通过。最终下面的完整文件执行无skip。

## 已执行证据

| 层次和命令 | 实际结果 | 边界 |
| --- | --- | --- |
| 三份adapter测试：`auth-v2-recovery`14、`auth-v2-rpc`20、旧`account-bridge`19 | 16:20:12，53/53通过，无skip | SDK/fetch注入，只证明适配器逻辑，不单独证明真实认证或邮件 |
| `playwright --config playwright.auth.config.ts` | 16:20后完整4/4通过，32.7秒，无skip | 实际Auth/SDK/邮件/数据库/HTTP，不覆盖互联网邮箱送达 |
| `playwright --project=system tests/e2e/legacy-system.spec.ts` | 4/4通过，19.0秒 | 本分支的V1旧流程回归；上游切换V2入口后需再验证新的读取断言 |
| `tsc --noEmit` | 通过 | 类型检查 |
| `node scripts/test/architecture.mjs` | 通过 | 架构静态约束 |

最后补充（16:44后，替代前表对应旧计数）：adapter **54/54**（新恢复15、V2桥20、旧桥19）完整通过；独立实际SDK出站反例 **1/1**通过；新纯Go固定binary加真实V2 RPC/跨标签退出的Auth系统 **4/4**通过（29.5秒）；`tsc --noEmit`通过。截图 `.test-artifacts/auth-recovery-390.png` 已实际查看，390px新密码窗口无横向溢出，键盘焦点清晰。

真实系统4项具体覆盖：

1. 注册后尚无登录会话，未验证密码登录被拒；实际SMTP重发、打开链接、密码登录；真实 `growthV2Rpc` 读取→显式upgrade→刷新读取V2档案；同浏览器第二标签恢复同一会话，第一标签退出后两标签用户均为空；已使用验证链接不能再次创建会话。
2. 第二真实账号无法读到第一账号档案；实际恢复邮件进入新密码界面；Tab焦点经过密码、确认及提交；确认不一致被拒；更新后旧密码失败、新密码成功。
3. 篡改及过期验证链接不产生会话。过期通过仅修改隔离库中真实已发行token的时间制造，无sleep，无手造登录态。
4. SMTP服务器真实返回451，应用显示发送失败，无虚假成功会话，捕获器未收到该邮件。

## 已知边界与后续门禁

- root已通过现有控制台只读核实线上**已配置自定义SMTP**，包括启用状态、发送服务、发送者及60秒间隔；本切片没有访问生产或读取SMTP密码。不能再将“SMTP未配置”当作既定阻断事实。
- 未发送外部真实邮件，不宣称互联网收件箱送达、垃圾邮件表现、供应商配额或整体送达率已验证。当前证据证明真实认证与本地SMTP协议闭环。
- 没有改生产认证配置、关闭邮箱验证、创建生产测试用户或更换付费计划。
- 四个V2 RPC的账号桥契约已经验证；最终真实账号E2E已使用V2 read→upgrade→read验证身份到RLS的接线。完整任务、成果、历史等V2业务UI系统E2E仍由root在最终候选版本执行，不把账号切片当作全部业务完成。
- 独立SDK锁反例使用合成会话/HTTP，仅证明出站账号绑定；真实Auth4项才证明本地完整认证。两类证据分开报告。
- 提交不等于PR合并或发布；本切片只提交自己的分支，未推远端、未发布。
- 不声称全站WCAG认证、渗透测试、生产负载能力或所有Auth提供商兼容。

## 构建可复现性补充

已在两个不同绝对工具路径、独立源码克隆、独立Go编译缓存重建；复用的仅是经 `go mod verify` 校验的依赖下载缓存。初始构建分别得到 `b2af6e89…` 与 `140f4e1a…`，未通过可复现校验。实际定位到gnark-crypto汇编include将GOMODCACHE绝对路径写入程序，单独 `-trimpath` 无法消除；显式asmflags又将路径写进buildinfo，仍不通过。

最终采用依赖自带的 `purego` 构建标签、固定空buildid与关闭调试符号，两目录均得到上表完整SHA-256；没有改密码/签名业务规则，没有通过放宽校验掩盖差异。该标签使用依赖提供的Go实现，测试栈性能不作为生产优化版本性能证据。最终安装脚本和运行helper同时检查同一固定哈希。
