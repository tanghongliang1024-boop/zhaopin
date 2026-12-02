# 高就持续学业成长 V2 外部测试候选

新增功能位于 `#growth`，包括持久学期计划、多成果、四阶段路径、主动复评、分页历史和反馈。支持软件开发、软件测试、电气自动化，以及湘鄂赣36市和6个单列补充地区。账号、招生资料、招聘数据、收藏和投递管理继续复用原系统。需求见 `docs/PRD-持续学业成长-V2.md`。

## 本地验证

环境：Windows x64、Node 24.3或以上、Chrome。使用锁文件安装，不需要 Docker，不使用生产数据库。PostgreSQL 17.12 的二进制随固定版本开发依赖安装；PostgREST 16.6 从官方发行版下载并检查 SHA-256。

```powershell
npm.cmd ci
node scripts/test/install-postgrest.mjs
./scripts/test/auth-install.ps1 -ToolsDir .test-tools/auth
$env:AUTH_TOOLS_DIR = (Resolve-Path .test-tools/auth).Path
npx.cmd playwright install chrome
npm.cmd run build
node scripts/build/public-mirror.mjs
npm.cmd run check:release
```

发布检查包括类型、架构、单元/数据/旧行为回归、真实 PostgreSQL、真实 PostgREST HTTP、构建、静态资产与根目录镜像校验、生产入口系统流程、独立UI回归和真实Auth邮件流程。任何失败退出非零；不会自行发布。数据库端口仅绑定回环地址；常规系统页面8877，隔离真实Auth页面8882，Auth/SMTP/PostgREST/PG使用55460—55464，UI fixture使用8880。合成JWT只用于明确标注的API/系统用例；真实Auth用例使用实际签发会话与本地SMTP捕获，不连接生产。

`npm.cmd run check:fast`用于开发；数据库与API检查不能被它替代。测试日志、截图与性能测量在`test-results`和`artifacts`；前者不提交，后者仅保存不含个人数据的审核证据。

## 代码边界

新规则为严格TypeScript，`src/modules/*/domain`不读DOM、存储、网络和当前时间。应用用例通过仓储与Clock端口访问外部依赖，`src/bootstrap/web.ts`组装旧账号与公开岗位适配器。

`dist`仍包含在维护的既有JS源码。当前构建只生成`growth.js/growth.css`，绝不清空旧站点。后续先建立等价构建再迁移旧源码。个人成长数据不放入旧`gaojiu_choices`。

服务端SQL重新校验输入、执行权威诊断并生成历史快照；前端诊断仅为预览。规则或目录变更需要版本升级及TS/SQL一致性测试。V2目录为`growth-2026-12-v2.0`、`growth-2026-12-v2.1`，规则为`growth-rules-2.0.0`。V1目录与历史继续保留；读取不会自动升级。

## 发布与回滚

完整检查与独立审查通过后推送功能分支并创建PR。远端检查通过且满足合并规则后，先为该已审查版本部署兼容迁移并检查权限，再合并及发布同一源码静态产物，避免GitHub Pages先发布前端。生产冒烟默认只读公开页面/配置和匿名拒绝，不建立测试账号、不发送邮件、不投递。用户单独授权的外部邮箱验收独立记录；本地SMTP捕获不能证明互联网收件箱送达。

本次基线为Sites版本24，源码`1e363192b5ae7604dec2ebd7c99e0dc358561785`。V2用户不能交给旧写接口覆盖；出现阻断问题时关闭成长写入口并保留其他页面，保留V2数据库与历史，修复及复测后恢复。不得通过降级表结构或恢复含已删除个人载荷的旧快照回退。

当前云项目位于新加坡，账户组织为Free计划；新模块没有建立独立私人数据备份或恢复功能。不能承诺供应商底层介质即时擦除或可恢复性。用户保存前主动同意用途和位置，服务端记录同意版本及时间；删除在线档案时一并清理这些载荷，仅保留防止旧请求复活的最小版本标记。
