# 模拟推荐（二期）与 Android 4.1.17

Codex，2026-12-24 UTC+8，Windows Node 24，Chrome，main f02608c + codex/simulation-2 本记录所在提交。数据 20261224-six-2425。参考已查看的掌上高考普通类选科、同分位次、冲稳保交互。只按同省同年普通类本科演练，分档是本产品显式阈值，不预测录取。仅匹配明确选科和计划数。仅在专业、院校目录唯一对应且方案一致时可快捷添加。
- 20:58 node tests/mock-choice.cjs 旧表被替换后本应不写入，实测 false !== true，#99。node --test tests/recommend.test.mjs 初次三项失败（recommend 未实现）。湖南物理类 2026 年表 hn-2026-rank-4687 HTML 98 行，600 分 493 人、累计 18876，首位 18384。武大校表 root-whu-plan 湖南 list[15] 大数据管理与应用 107 组 8 人，省首次投档第 4401 行 642 分。预期依据直接读表，另用合成反例限定科类、批次、组号和未知。
- 20:59 位次、筛选与分档纯函数实现后 3 通过。node tests/recommend.cjs 初跑建表后推荐区 0 != 1。21:00 旧表加目标检查，接入按省年加载与推荐面板。node scripts/build-simulation.mjs 后旧 Chrome 合成 1、新真实分片隔离页面 1280 和 375 均通过。追加保留查询反例失败（实际空，#100）。node --test mobile/tests/release.test.mjs 预期 19 实际 18，1 通过 1 失败。
- 21:01 按目标保存筛选，版本升 19，Chrome 两尺寸及版本 2 通过。tsc --noEmit 严格索引检查 6 处 TS2532（#101），改为固定元组与唯一记录判空。21:02 重跑 tsc --noEmit 与构建通过。node --test tests/simulation.test.mjs tests/recommend.test.mjs 10 通过，旧 Chrome 1 通过，node tests/recommend.cjs 双尺寸重跑通过含筛选、加入恢复及改年不替代。mobile 下 npm run sync:android 后 npm test 19 通过，撤回本机依赖路径。无跳过。
- 21:04 node scripts/build/public-mirror.mjs --check 946 一致；git diff --check 提示构建脚本末尾多空行，已去除。未修改数据库、API 和招生资料，不验证真实账号或数据完整性。独立审查、CI、设备测试与发布证据续记 PR。
- 21:05–21:09 UTC+8 首审 /root/review417 对 f02608c..707b90d 复跑 10 单测、合成及双尺寸页面、严格编译、镜像、差异检查通过，核对库内原表定位，未独立上官网。整体和测试审查发现 #103 同 ID 变年漏测，Codex node tests/mock-choice.cjs 添加同 ID 省年和版本变更反例，false !== true。改为核对页面所见的完整方案后，重跑通过。node tests/recommend.cjs 两尺寸重跑通过含可控 Promise 旧请求最后返回。BROWSER_CHANNEL=chrome node tests/e2e/ui/major-schools.cjs 首轮通过。
- 21:08 #104 CI 51590970110 npm run test:unit 因压缩表测试期望旧脚本标记失败。vitest run tests/unit/site-tables.test.ts 本机复现 8 通过 1 失败，按入口准确更新期望版本后 9 通过。npm run lint:architecture 通过。
