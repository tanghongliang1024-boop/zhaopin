# 志愿流程漏测复查和纠正

执行者 Codex。时间为 2026-12-28 UTC+8，Windows，Node 24.3，Playwright 1.65.2，Chrome 159。浏览器用合成访客和资料 20261227-hn-425，未提交正式志愿。命令、返回值、起止、本机 Git 基线、改动哈希和新增文件哈希逐轮记录在 outputs/flow428/timeline，各标签同名日志和图片目录。功能回归不作全国数据完整性证明。

## 复核起点

- 16:01 起对 #188 已发布 main 5ef185ba7b091623c67702242e70940a9983e989 做独立反查。#188 的 22 项兼容和 49 个比较点不能表述成 71 个独立参考场景。49 项中有 22 次重复的横向溢出检查。上次测试在武大 213 和 107 等常用路径可拦截选择、补位、落盘和回表问题。部分断言只看是否出现某段文案、能否点到或是否解锁页面，漏了相邻页面的数字、原值和可写范围。
- /root/flow428_audit 依据 426、427 原站观察、上轮代码和既有证据另测路径，见 outputs/flow428-audit/README.md、verification.json。/root/flow428_integrity 对同源双页、客户侧同步和连续点击独立复现，见 outputs/flow428-integrity/README.md。两份都是旧版不通过结论。外部切换/删除锁定原专业弹窗、专项和历史不写入等有正例。未把本地合成路径、假服务、Android WebView 互相替代。旧表在掌上高考已有授权模拟记录，本轮未改其资料。
- 16:09:54 干净独立 worktree flow428 从 #203 草稿 9601e21 建分支。16:20 快进 600ca26，工作区仍干净。与上一版本共用的修正见 exam-grade-428.md。按不同问题登记 #204–#208、#211–#214。高考信息问题另见 #201、#202、#209、#210、#215。

## 旧表保护和并发笔记

- 16:22:39，600ca26 + b6a9327c5e。red-context 执行 node node_modules/vitest/vitest.mjs run tests/unit/admissions/voluntary.test.ts，创建时类别与批次丢失，1 败 24 过。16:23:26，red-ui-context 执行 node tests/voluntary-integrity.cjs，8 败 1 过。换年份/省份仍可改名，专科和艺术条件使原备选 10 消失，新表丢两字段，两标签旧笔记/表名覆盖新值，通知前同样能覆盖，不同行笔记各自保存通过。另有固定旧版反例证明原清单移除和备选错位写回。
- 16:24:09，#205、#206，以建表省年、批次、类别定位，复制继承来源。老表没有后两字段，按旧版默认的普通类本科批呈现，不重写存量，不推断具备录取资格。条件不符时保留查看和导出，停用表内和旧清单的编辑，持久化再检查。增加显式空值和同为专科的断言。16:24:14–16:24:28，build-context-1 按 node scripts/build-simulation.mjs 构建、同步镜像并 tsc --noEmit 通过，unit-context-1 同套件 26/26，ui-context-1 按 FLOW_ONLY=^context 运行五项 5/5，含绕过禁用控件后写入被拒、刷新、恢复原条件。
- 16:24:36，#207，比较正在编辑的表名、条目组号和笔记与输入时基准，有冲突保留草稿，禁用提交，主动重新载入。16:24:44–16:26:06，600ca26 + a8fd9dd92e。ui-context-2 全九项通过，包括真实 storage 事件和通知前的 requestSubmit，actions-context-2 执行 node tests/voluntary-actions.cjs 30 项通过。mock-context-2 执行 node tests/mock-choice.cjs 超时失败，原因是旧测试连续污染同一份数据，首次拒绝后新视图按要求只读，下一项无法选校。16:28:02 改为逐个反例先还原同一可编辑基线并断言控件可用，再独立制造同 ID 错年、错省、变版本和替代表。16:28:14，mock-context-3 原命令通过，均未跳过。

## 入口和跨页面数量

- 16:30:21，首份本地保护提交 a57a680 未推送，先在 5d86c5a 基线上重放为 d26f696。16:30:53–16:31:22，d26f696 + 6e240630af，red-labels 执行 FLOW_ONLY=^(label|double)- node tests/voluntary-integrity.cjs。11 项中 10 败 1 过。旧错年、错批次、历史演练和计划已变更仍声称可填，武大 107 仅手填法学后说可填 4 实际只能新选 3，按法学过滤后无新增仍说 1。手填英语和法学同组，列表显示 1，弹窗及表内两条。另有 375/320 鼠标双击、375 触点二次按下跳转选岗，仅 1280 桌面双击正常。见 red-labels 文本和截图。
- 16:34:53，#204、#208。把当前清单的可选范围、变更核对和手填重复交给同一组判断，入口、无障碍名称、弹窗均区分查看和可填。已选和回执按实际志愿组统计，包括该组手填项。纠正 tests/recommend.cjs 原来在只读历史与跨省要求“可填专业”的错误预期。已变计划和专项分支也检查“查看专业”。
- 16:35:03–16:37:49，d26f696 + 1ed365f34b，build-labels 构建和类型通过，green-labels 单独执行 7 个 label- 案例全部通过。reco-labels 执行 node tests/recommend.cjs 两宽通过，actions-labels 执行 node tests/voluntary-actions.cjs 30 项通过，dialog-labels 执行 node tests/major-dialog.cjs 双标签与三宽通过。没有据此放行 #214，另在 Android OfflineJourneyTest 记录同坐标触摸两次后路由及保存条数。
