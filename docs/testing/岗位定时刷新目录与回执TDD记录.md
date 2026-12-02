# 岗位定时刷新目录与回执验证记录

日期：2026-12-02，北京时间。基线：GitHub `main` 的 `ccbf61e8aab8879779e85b74352dc632b94972a4`，独立 checkout `.scheduled-refresh-fix`、分支 `fix/scheduled-refresh-receipts`。初始工作区干净。

## 缺陷与范围

最新源码同时包含根目录静态镜像和 `dist`。原采集器优先选择含 `jobs.js` 的根目录，但 Sites 的 `.openai/hosting.json` 发布目录是 `dist`；脚本成功也可能不改变主站数据。原脚本只输出累计数字，没有持久化本轮回执，无法区别零变化、采集失败和未执行。

本次依据托管配置选择静态目录，配置无效时失败，兼容无配置的旧布局；新增采集回执及本轮变更数，明确采集与托管发布是两个步骤。保留 Python 现有采集器，未改变来源发现、关闭判据或请求预算。

## 红灯

先添加 `tests/refresh/test_refresh.py`，对生产 `scripts/refresh.py` 执行：

- `python -B -m unittest discover -s tests/refresh -k manifest_selects -v`：1 项失败。根目录与 `dist` 共存时，实际 `dist` 新增列表为空，预期是 fixture 的 `https://www.iguopin.com/job/detail?id=102`。
- `python -B -m unittest discover -s tests/refresh -k receipt_distinguishes -v`：1 项错误。实际缺少 `refresh/last-run.json`（`FileNotFoundError`），无法检查开始与完成记录。
- 独立审查指出：唯一来源立即失败不能用 `partial` 暗示已有部分成功。增加 `python -B -m unittest discover -s tests/refresh -k only_source_failure -v`，先观察到 `partial != failed` 的失败，再将任何来源错误统一记录为 `failed`，另以布尔字段表示快照与游标是否实际保存。

## 绿灯

实现后执行 `python -B -m unittest discover -s tests/refresh -v`：11 项全部通过，涵盖根目录与 `dist` 共存、自定义发布目录、两种无 manifest 旧布局、错误/越界/不完整目录拒绝写入、开始/结束回执、零变化仍留回执、本轮与累计数字、重新开放、唯一来源完全失败、已有部分产出后失败保留进度、快照验证失败仍记录请求和错误。

测试使用临时合成站点、固定时间、真实 Node 导出器、真实文件读写及生产 runner。来源适配器在此测试中替换为可控 fixture；所有 HTTP 连接默认拒绝，唯一请求计数案例使用内存响应。测试未调用生产 API，也未改动生产数据。

`git diff --check` 与 Python 源码语法检查用于相称的静态验证。这些检查不证明真实来源 API、云任务唤醒、云端写入身份、跨工作机互斥、托管部署或线上读回成功。它们需要单独的同入口执行验收，不能把本地离线测试报告成无人值守已恢复。

## CI 接入

新增 `.github/workflows/job-refresh-checks.yml`，在刷新 runner、Node 导出器、此回归套件或工作流自身的 PR 变更时触发，另提供手动触发。环境为 Ubuntu、Python 3.12、Node 24，仅授予 `contents: read`，执行同一条离线测试命令。该工作流没有采集定时排程，也不发布站点。当前交付阶段仅完成本地 Windows/Python 3.14 执行；远端 Ubuntu CI 尚未运行，须在 PR 中核验实际结果。

## 独立审查

独立 AI `/root/inputs` 审查生产代码、测试及证据，发现了“唯一来源失败却记录 partial”的状态表达问题。已按其意见先加失败案例，再统一失败状态并分开记录本地保存标记。其复审结论为无阻断问题，独立执行 11 项测试全部通过。此审查不替代远端 CI 或真实无人值守执行验收。
