# 模拟填报首轮
2026-12-24 UTC+8 Codex Windows Node 24.3 Chrome，main 45bd70c + codex/mock-choice 本记录同提交。
18:33 核对首页模拟入口。18:34 NODE_PATH 指向 ../.apk415/node_modules，node tests/mock-choice.cjs 合成两校两专业、Map 存储，首次建档预期 1 表单实测 0。首次脚本 GBK 读取失败未写入，改 UTF8。
18:35 plans 直接嵌入档案，增加进度、搜索和未选专业提示。空结果用可选项数量断言。原命令 UI mock 1 通过，追加搜索失配清空、未选专业阻止添加后重跑 1 通过，含两次添加、移动、移除。git diff --check 通过。无跳过。仅手工意向演练，未改数据与服务，未运行单测、数据库、API、同步及系统 E2E，不证明招生资格、覆盖或录取概率。
