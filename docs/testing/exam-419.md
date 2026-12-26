# 高考信息与模拟填报 4.1.19
2026-12-26 UTC+8 Codex Windows Node 24 Chrome，基线 a2fdb70 加本提交差异。数据沿用 20261224-six-2425。17:15 只读对照 mnzy.gaokao.cn 编辑框和用户截图。按湘鄂赣新高考普通本科范围验证，批次只读。对照首选互斥、再选满两门、区间与手填、模拟入口、分档与筛选。未复制商业概率、数量或会员定制方案。
- 17:16 node tests/recommend.cjs 预期高考信息实际我的高考档案。node tests/mock-choice.cjs 切换历史后物理仍选中 #113。node --test mobile/tests/release.test.mjs 预期 21 实际 20。
- 17:17 替换旧表单，保留原路由与存储，添加联动和异步位次，升级版本。node scripts/build-simulation.mjs 后以上两项 Chrome 流程通过。湖南 2026 物化生 600 分预期 18384–18876，取自掌上高考同条件区间。改分清空手填，恢复后可手填。武大 107 组 4 专业与 4630 同分末位依据 profile-418.md。
- 17:18 增加模拟按钮和保存位次断言，node tests/recommend.cjs 1280 和 dist 375 本地分片通过。node tests/mock-choice.cjs 合成草稿通过。node --test tests/simulation.test.mjs tests/recommend.test.mjs 12 通过，tsc --noEmit、node scripts/build/public-mirror.mjs --check 946、git diff --check 通过。mobile 下 npm run sync:android、npm test 19 通过，还原本机路径。17:19 补四档切换后 node tests/recommend.cjs 双尺寸、node --test mobile/tests/release.test.mjs 2 通过。以上无跳过。未改数据库或数据源，未做全国完整性或生产账号写入验证。设备、独审与发布证据见 PR。
