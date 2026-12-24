# 模拟填报与 Android 4.1.16
2026-12-24 +08:00，Codex，Windows Node 24.3，Chrome 375px，f17b42c + codex/simulation-v2 同提交。沿用 415 数据。仅演练，不提供报考资格、概率或数据完整性结论。
- 19:33 tests/mock-choice.cjs 合成 Map 两校两专业，node tests/mock-choice.cjs 双首选应停留表单，0 != 1 (#93)。临时 EDIT_ONLY=1 独立复现清空 101 造成重复，保存条数 0 != 1 (#94)，最终串行无跳过。参照掌上高考普通类首选二选一再选四选二，采用湘鄂赣新高考模式。重复键依据原新增规则。node --test mobile/tests/release.test.mjs 旧 code 17 对期望 18，1 失败 1 通过。
- 19:34 tsc --module none 版本不支持，改 node scripts/build-simulation.mjs 并 tsc --ignoreConfig --strict --target es2020 --noEmit src/modules/admissions/domain/simulation.ts 通过。抽离 TS 校验及统计，新增编辑共享查重，版本升 18。Chrome 重跑 1 通过，含成绩摘要、待核对统计及移动移除。
- 19:35 node --test tests/simulation.test.mjs 5 通过，含三省、其他模式和重复键边界。mobile 下仅 node prepare.mjs 后 npm test 因未同步原生 assets ENOENT 失败，npm run sync:android 后 npm test 19 通过，无跳过。复用 .apk415 依赖，撤回同步自动生成的本机路径。未改服务及数据，未跑 DB、API 和真实账号同步系统 E2E。独立审查、设备和发布证据续记于 PR。
