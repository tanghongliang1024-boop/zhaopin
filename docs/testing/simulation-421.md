# 模拟填报 4.1.21 · 首轮验收清单
2026-12-26 UTC+8 Codex Windows Node 24 Chrome，main e8f56f5 加本提交。数据 20261224-six-2425。依用户截图与前次 mnzy.gaokao.cn 实际操作对照。验收范围为已有数据的推荐过滤与模拟填报，不扩大招生数据完整性声明。
| 项目 | 可复现操作与结果 | 边界 |
|---|---|---|
| 模式、冲击、稳妥、保底、全部 | 院校和专业切换，按当前筛选计数。高风险与待核保留。 | 同校可跨档，默认全部。分差演练，非概率。 |
| 院校、专业、就业、类型 | 地区、学科门类、职业关键词、办学性质、招生类型即时筛选。 | 就业仅目录标签，缺目录须核对。 |
| 意向、搜索、排序 | 意向弹窗按城市、专业和排除中外合作过滤，关闭取消、应用生效。院校或专业名称输入、搜索、回车、重置。组线、位次接近度和名称排序。 | 当次筛选，未实现多选意向云同步。 |
| 可填专业、院校卡片 | 查看组线、同分末位、位次差和计划，展开专业、查看来源、历年录取并加入同年同省草稿。 | 历年只查同名专业同类别记录，未假定组号延续。无唯一目录对应时不可自动加入。招生官网链接不能替代咨询、章程解析。 |
| 志愿表、防掉档诊断 | 创建方案、加入、刷新、诊断高风险及缺保底、移除。 | 不判断投档资格、调剂、体检或退档概率。 |
| 投档线查询 | 湖南物理 2026 查询中南大学 319 国家专项 610 分，不能从该入口加入。 | 未推算专业名额。全国补录、商业等效分及概率未验收。 |

## 开发和验证
- 19:47–49 只读统计湖南 2026 物理类原始分片，3022 条计划、4726 条投档。node tests/recommend.cjs 期待武汉大学 213 冲击 1 实际 0，#125。node --test tests/recommend.test.mjs mobile/tests/release.test.mjs 三项失败，物化必选 0 非 1，位次差缺失，版本 22 非 23。
- 19:50 实现选科别名、合作分类和位次差。node --test tests/recommend.test.mjs 10 通过。node scripts/build-simulation.mjs 后 node tests/recommend.cjs 1280 和 dist 375 通过。旧空档反例改为排除合作后武大冲稳为空。湖南物化生 600 分，手填 18500 与 16047 差 2453。两尺寸截图均为冲稳保各 1 所、全部 38 所、待核 36 所，非掌上高考数量。
- 19:51 node tests/recommend.cjs 新增防掉档按钮预期，首次 5 秒找不到。补当前表逐项显示、缺保底提示。npm run audit:business 追踪 49 错误 0，招生完整性未通过 #127。274536 格有投档录取无分专业计划 27637 格，同格待核 4421 格，详见 .test-artifacts/business/admissions-gaps.json。未改数据库或生产账号，未验证全国覆盖。
- 19:53–54 node scripts/build-simulation.mjs、node tests/recommend.cjs 双尺寸，node tests/mock-choice.cjs 合成草稿、node --test tests/simulation.test.mjs tests/recommend.test.mjs 19、tsc --noEmit、node scripts/build/public-mirror.mjs --check 946、mobile 下 npm run sync:android 和 npm test 19 全通过，未跳过，撤回生成路径。记录截图 outputs/sim421-1280.png、sim421-375.png。独审、CI 与部署追加于 PR。

## 独立数据复核
19:49–51 /root/sources421 对 e8f56f5 数据，requests 代理或证书失败后改 urllib，openpyxl 无法读工作表改读 XLSX XML。实取[湖南首投表](https://www.hneeb.cn/hnxxg/741/742/2026071901.zip)第 4407/4619/4648 行分别武大213、中南319、湘大108，606/610/591 分，[物理一分段](https://www.hneeb.cn/hnxxg/741/742/content_4687.html)第92/88/107行同分末位16047/14355/23503。[湘大计划41页](https://zsb.xtu.edu.cn/lqcx/zsjh?province=&year=2026&category=&batch=&major=&jhlb=&group=&page=41)数学类97人与韶峰班10人分列。[武大官网](https://zsdata.whu.edu.cn/public/wzgl/)湖南2026药学中外合作100701H计划2人、2025校本部物理普通法学最低647分2614名，未给组号。实时位置与缓存有变化，按业务字段核对。生产 recommendationData 对应记录唯一命中。结论仅适用以上样例。
