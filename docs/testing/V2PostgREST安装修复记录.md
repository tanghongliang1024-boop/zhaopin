# PostgREST 安装成功判定修复

2026-12-02；独立工作区 `.growth-postgrest-review`，基线 `5343ada`。仅修改安装器及此记录，没有业务变化。

CI4 原始失败由主代理提供：Windows PowerShell 加载 `C:\program files\powershell\7\Modules\Microsoft.PowerShell.Archive\Microsoft.PowerShell.Archive.psm1:1162`，`ExtractToDirectory` 三参数重载不存在，但解压进程返回 0；旧安装器未验证 exe，随后实际 API 启动报 ENOENT。本机 Archive 1.2.6 的正常空目录旧安装成功，未冒称本机重现了相同模块错误。

独立负例：隔离目录保留校验正确的固定 ZIP，把 exe 缓存换成不可执行的合成文本。旧安装器仍打印成功并返回 0，实际 `--version` 无法执行；修复后同一缓存明确返回 1，不再报告成功。

安装器改用 Windows `tar.exe`；检查子进程 error/status、目标 exe 存在性、实际 `--version` 为 16.6、exe SHA-256。固定下载地址和 ZIP SHA-256 未改。版本子进程使用与真实 API 相同的 PostgreSQL DLL 目录，仅调整该子进程 PATH。

另建全空 `.test-artifacts/install-green` 目录真实执行安装器，下载、解压和最终验证通过：

- 实际版本：`PostgREST 16.6`。
- exe 大小：65,338,368 字节。
- exe SHA-256：`d5ed992d11573fcd3154e2f6114dec65fe436cfcd9623d8b4e23364788aac43b`，与主代理已完成 405 项本地门槛所用程序相同。
- ZIP SHA-256 仍为 `77c9e51d7c177a8e1a1e7399f1c43ebecd4c0a895c231b58a3e524a87df115ea`。

使用该新安装程序实际启动隔离 PostgreSQL 55534、PostgREST 55540，应用真实迁移后，以合成 JWT 调用 `read_growth_v2`，得到 HTTP 200 和空用户工作区；关闭后两端口均空闲。没有使用主代理端口或生产服务。

`node --check scripts/test/install-postgrest.mjs` 与 `git diff --check` 通过。未新增单元测试数，未因相同依赖重跑整套业务；最终 CI 仍需对提交后的真实安装与完整门槛执行验收。
