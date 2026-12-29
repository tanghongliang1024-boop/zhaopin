# 哈尔滨工程大学兴海领军班专业历史参考

2026-12-29 21:09 起 UTC+8，Codex，Windows Node 24.3。开发基线 e7ea404，依赖 PR 333。

从校方 https://zsb.hrbeu.edu.cn/static/front/hrbeu/basic/html_web/lnfs.html 选择 2025 年物理类普通类，读取湖南、湖北、江西的分专业录取表。首次湖南筛选返回黑龙江，改为先选年份并核对每一行的省名。tests/data/hrbeu-475.json 保存选中官方行、掌上原始 ID、来源和采集时间。
- 仅将 2026 兴海领军班对应 2025 同专业兴海领军。限 23 个计划，校本部、科类、批次、计划来源、名称和专业代码须一致。排除未来领军、基础拔尖等不同项目。未使用 2025 录取人数填充计划。
- 湖南 7 项、湖北 8 项、江西 8 项。校方与掌上最低分逐条相同，江西校方列同分末位，按掌上位次比较并保留两者。audit482 独立复核原文、考试院组线和位次。
- node --test tests/hrbeu-475.test.mjs 添加适配器前缺模块，补入后 3 项通过。node scripts/build-simulation.mjs 及 node scripts/build/choices.mjs，npm run typecheck、node scripts/build/public-mirror.mjs --check 通过。
- node --test tests/hrbeu-475.test.mjs tests/whu-482.test.mjs tests/eol-*.test.mjs tests/recommend.test.mjs tests/simulation.test.mjs 51 项通过。node tests/eol-browser.cjs 本地 Chrome 350 条核对，node tests/score-metrics.cjs 41 个场景通过。review475 独立复跑三省测试，核对原文、日志及镜像后复审通过。公网另验。
