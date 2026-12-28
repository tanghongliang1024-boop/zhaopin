# 模拟志愿历史数据到达顺序与公网验收

2026-12-28 UTC+8。执行者 Codex。Windows、Node 24.3.0、Chrome 159，数据包 20261227-hn-425。合成湖南 2026 物化生 600 分，本机隔离存储。前置变更为 [PR #156](https://github.com/tanghongliang1024-boop/zhaopin/pull/156)，测试修正见 [#174](https://github.com/tanghongliang1024-boop/zhaopin/issues/174)。

## 首次失败

- 10:33 合并为 184ab48ebda7b3bbab187d08e422cb28a68ac17a。部署前将该版本与受审版本 882ed07 完整 Git 根树对照，完全相同。独立站与 GitHub Pages 的公网静态资源按合并后的 Git 文件比对。首次独立站 67/67，Pages 66/67，admissions.css 携带版本参数时 TLS 连接中断。相同命令完整重验后两站各 67/67，包含首页、未带参数的入口、主要脚本、样式、下载页、数据清单及 46 个湖南分片。见工作区 outputs/dialog426 下 public-check7.log、public-recheck7.log 和 verify7.py。
- 10:36:43 在隔离 Chrome 运行 node tests/major-dialog.cjs，分别设置 DIALOG_SITE=https://139.199.78.12/zhaopin/ 和 https://tanghongliang1024-boop.github.io/zhaopin/，只允许本站 GET 与 HEAD。Pages 1280/375/320 三宽通过（public-pages.log）。独立站首个桌面场景未通过（public-standalone.log），后两宽未执行。武大 107 法学 2025 年 2614 名已在页面，立即查两年明细仍缺 2024 年。初判需要区分页面缺记录与测试过早读数，未将此轮标为通过。
- 10:37 git fetch origin main、git status 核实工作区干净后从 184ab48 开 codex/major-history-test-174。测试独立依据为武大原表记录 root-whu-admission，2025 年物理类法学记录 whu-whu-admission-18-2025-50c854-32 最低 647 分 2614 名，2024 年 whu-whu-admission-18-2024-da39a3-20 最低 653 分 1958 名。2026 只列计划 2 人。同名专业历史仅供参考。
- 10:38:39 工作区差异 308fbe24。先在本地测试为 375 宽延后 2024、320 宽延后 2025，使用可控 Promise 保留实际静态分片。DIALOG_EVIDENCE=../outputs/dialog426/red-history174，node tests/major-dialog.cjs。双标签和 1280 通过，375 显示历史加载中、已有一行历史且仍缺 2024 年，旧测试立即断言两年资料而失败，后续中止。见 red-history174.log 及 375-pending-2024.png。没有改动产品行为。

## 修正与回归

- 10:39:35–10:40:45，184ab48+92bc8e14，命令仍为 node tests/major-dialog.cjs，DIALOG_EVIDENCE 分别为同名日志旁的截图目录。控制分片返回时，先核实只出现当前年和先返回的年份、显示查询中，随后释放另一个年份。正常和受控流程都要等到明确的完成或失败状态。失败、缺行、错年、错分和错位次均不得通过。逐行检验 2026、2025 与 2024，保留原完整文本和跨年反例，未加固定延时、重试或放宽超时。公网没有替换接口或人工控制分片。
- green-history174.log 本地双标签、四个短屏和三宽全部通过。1280 自然顺序，375 延后 2024，320 延后 2025。live174-standalone.log 和 live174-pages.log 两站各 3/3，均实测到 2026 年仅计划 2 人、2025 年最低 647 分 2614 名、2024 年最低 653 分 1958 名。武大 213、107，华工 216，切组、搜索、撤回、重置、确认、保存、重开、修改、移除均通过。无跳过。未访问生产 API、提交真实志愿或以此验证正式账号和全国招生数据。
- 此变更限于测试和记录，dist、根镜像、移动安装包和业务数据均未修改。安卓触控与签名升级证据仍属 [#156](https://github.com/tanghongliang1024-boop/zhaopin/pull/156#issuecomment-8136818967)，本测试切片不声称重新运行安卓设备套件。独立审查与 CI 结果随本测试 PR 记录。

## 首审退回与补测

- 10:45–10:50，独立审查者 /root/history174_review 在 1c47009 本地重跑，复现最初误报并核对两站日志。首轮 public-check7.log 原始输出中两行被并发写到了一起，经路径、长度和双方完整摘要复核。第二轮 public-recheck7.log 无此问题。另以 node ../outputs/review174/probes.cjs 1c47009ad8ff586c14e8a2cca29d33501336df9e 运行 12 个反例，拒绝 9 项，错误地接受 3 项。见 [#176](https://github.com/tanghongliang1024-boop/zhaopin/issues/176)、outputs/review174/initial-review.md 和 probes.jsonl。测试与整体差异首审均暂缓。
- R1，删除 2025 年法学计划或者把 2024 年计划误作实录都能通过。R2，查询尚未完成期间，把 2025 年的“25年招生”换成“23年招生”，终态恢复正确，原脚本仍通过。预期来自武汉大学湖南物理类法学原始计划 whu-plan-18-2024-626356.json 第 11 项、whu-plan-18-2025-626356.json 第 14 项、whu-plan-18-2026-da39a3.json 第 15 项，计划人数依次为 5、5、2。2024 年录取原表第 20 项实录 8 人，不能替代计划 5 人。年份组号有变化，同名专业历史仅供参考。
- 10:46:56–10:47:55，开发者使用 1c47009 设置 NODE_PATH 为仓库 node_modules，node --require ../outputs/dialog426/fixture174.cjs tests/major-dialog.cjs，在本地静态响应中仅将法学 2024 计划由 5 改成 8。预期拒绝，实际 1280/375/320 全部接受，退出 0，见 seats-injection174.log。10:51:07–10:51:26，1c47009+9299f468，加入加载中两行及终态三行逐格核查和加载中法学截图、日志。相同注入由 1280 精确拒绝，报 8 人与 5 人不符，退出 1，后两宽因预期失败未执行，见 reject-seats174.log。公网及原数据未作修改。
- 10:51:07–10:51:58，同一差异、本地原始分片，DIALOG_EVIDENCE=../outputs/dialog426/seats-green174，node tests/major-dialog.cjs。双标签、四个短屏、三宽全部通过。375 延后 2024 时，查询中只见 2026 和 2025。320 延后 2025 时，查询中只见 2026 和 2024。释放后均完整显示三年，见 seats-green174.log 与 375-pending-law-2024.png、320-pending-law-2025.png。查询状态与行值以同一时点的日志为准，截图可见范围受视口高度限制。
- 10:51:24–10:52:40，相同差异与命令，分别设置前述两个 DIALOG_SITE，BROWSER_CHANNEL=chrome，证据目录为 final174-standalone、final174-pages。两端原始公网资源三宽均通过，计划数分别为 2、5、5，分数与位次均与上述来源一致。见同名 .log，无跳过。未在公网注入负例。独立复审及最终 CI 结论跟随 [PR #175](https://github.com/tanghongliang1024-boop/zhaopin/pull/175)。
