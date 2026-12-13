# Sites 招生资料发布包复验

2026 年 12 月 13 日，北京时间。Codex，Windows、Node 24.3、Chrome 158。基线 main c7b698e，招生清单 20261213-official-6。只处理 Sites 的静态交付，原始 dist、GitHub Pages 与已签名的 Android 4.1.4 保持原样。使用已有发布账号，未写入生产身份或投递信息。

## 失败及预期

- 17:21–17:24 原始归档含配置 305,471,282 字节。平台存档接口拒绝超过 256 MiB 的展开体积，改用已推送版本的远端构建仍因相同限制失败。GitHub Pages 的 57 个浏览器响应与已合并版本相符，APK 及摘要均从公网下载校验通过。不得从第二个网页入口删省份或年度来适配容量。
- 17:25:53，tests/unit/site-tables.test.ts 用独立的表头和行固定样例明确转码契约。以透传占位实现执行 node node_modules/vitest/vitest.mjs run tests/unit/site-tables.test.ts，4 红 1 绿。编解码未发生，重复表头及坏行未被拒绝，原始格式透传的测试通过。17:26:05 在 scripts/release/site-tables.ts 用逐表键列表与原值序列编码，保留空值、缺失、零、false、顺序及嵌套。重跑 5/5 通过。

## 构建与校核

- 17:26:40–46，node --import tsx scripts/release/build-sites.mjs 生成 .test-artifacts/site/dist。新目录不得覆盖已有文件。核对 Git 树中每个文件，345 份分片各自压缩，JSON 编解码后逐行按字段顺序精确还原。399 文件 201,082,487 字节，461,594 条记录。只在编译时对招生数据两处读取点接入解码，manifest、专业索引、来源和产品其他代码保持标准格式，无第三方接口或全局请求替换。两个读取脚本使用新缓存标识。升级后直接读取 Sites 分片的工具需按 schema 处理，标准 JSON 可从同版 GitHub Pages 读取。
- 17:26–17:27，npm.cmd run typecheck、node scripts/test/architecture.mjs、node scripts/build/public-mirror.mjs --check、node scripts/test/public-artifact.mjs 均通过，后两项核对标准产物。node node_modules/vitest/vitest.mjs run tests/unit/site-tables.test.ts tests/unit/admissions tests/characterization/admissions-shards.test.ts tests/unit/journey-admission-source-codes-v4.test.ts tests/unit/v4-admission-options.test.ts 共 118/118，无跳过。SITE_ROOT=.test-artifacts/site/dist、BROWSER_CHANNEL=chrome，node tests/e2e/ui/szu-admissions.cjs 与 node tests/e2e/ui/major-schools.cjs 均通过。涵盖两类校名、两种计划、跨地区与 883 入口。node --check scripts/release/journey-smoke.mjs 通过，使用 siteReader 重新编译两个读取器，与交付包逐字节相同。
- 上述测试不操作生产账号、数据库或设备。线上需在第二个入口发布后核对两个主机，用 node scripts/release/journey-smoke.mjs 分别比对 Sites 的编译版和 Pages 的标准版。回退应恢复完整上一版归档，避免只替换分片或脚本。审查与额外复验见 PR。
