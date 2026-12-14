# 高就移动端

Android 安装 [公网下载页](https://tanghongliang1024-boop.github.io/zhaopin/android.html)。应用 ID 为 `com.gaojiu.career`，4.1.10 外测包（versionCode 12）可覆盖升级 4.1.9 及之前的外测版。本版纠正宁夏投档科类和黑龙江专业组选科，补回宁夏 3 条投档记录、上海平行志愿标记和山东“前50名”原文。投档记录不代表分专业招生计划。此前已补录萍乡学院、宜春学院面向江西和湖南的 2024 至 2026 年分专业计划。全国仍有缺项，查询时请核对生源地、年份和招生类别。新增“按招生原名查计划”，可独立核对旧校名、校区及其他招生单位的原始记录。补充马鞍山职业技术学院、浙江理工大学等院校的分省专业计划。“高考与录取”支持按学校名称查找已核验的综合评价、中外合作等计划，原表招生条件保留。专业查询涵盖普通本科、职业本科和高职专科共 2,033 个专业，可按层次区分同名专业。新增北京外国语大学、洛阳职业技术学院等分省计划。此前已补录渭南职业技术学院、陕西青年职业学院、许昌职业技术学院和常州工业职业技术学院的部分分省计划，单招和艺术类需另核条件。已收录深圳大学 2024 至 2026 年面向湖南、广东等 31 个生源地的分专业计划。在“人工智能教育”等专业详情页点击“查询目标院校”，可查看单列招生计划，并切换生源地或年份。未收录不等于不招生，请以省级考试院和院校公告为准。院校资料页可离线查看已核验的省级建设信息。包内生涯规划和毕业选岗共用 80 个职业，毕业选岗可按所选职业跳转到招聘列表。个人档案仍由 V4 服务鉴权和保存。首次使用 App 需先在浏览器注册并验证邮箱，再回 App 用邮箱密码登录。已有账号可直接登录。三个业务入口均须有有效凭据，退出或凭据到期后需恢复登录。有效凭据可离线验签后浏览随包内容，个人档案同步和凭据续期需要联网。网页保留访客入口。

移动端通过账号 SDK 校验访问令牌，再检查签发方、账号、邮箱、受众、密码认证方式和有效期。随包的 `web/auth-keys.json` 来自该项目的公开 JWKS 端点；密钥轮换后 SDK 可联网获取新公钥，发布下一版时应更新随包公钥以支持离线冷启动。

## 构建与验收

在 Git checkout 的 `mobile` 目录使用 Node 24、JDK 21、Android SDK 36。运行以下命令。Windows 使用 `gradlew.bat`。

```sh
npm ci
npm run sync:android
npm test
cd android
./gradlew assembleDebug
```

调试包位于 `android/app/build/outputs/apk/debug/app-debug.apk`。打包读取当前 checkout 中 Git 跟踪的 `dist` 文件，在生成的 `www` 中加入移动端入口。每次修改 V4 或移动适配代码后重新同步。仓库根目录的 Android V4 acceptance 工作流还会构建 release APK，并在断网模拟器上执行设备测试。

对外分发时，对通过设备测试的 unsigned APK 使用既有发布密钥签名，并运行 Android build-tools 的 `apksigner verify --verbose --print-certs`。升级包应提高 versionCode，并沿用包名和签名证书。只将已签名 APK 和 SHA-256 发布到 GitHub Releases。私钥保存在发布机的用户账户下，需要单独安全备份。

## 后续 iOS

`prepare:web`、网页资源、业务规则和账号服务可同时供 iOS 使用。安卓 Activity 处理系统返回和 WebView 历史记录，页面可先关闭当前弹窗。安卓以主站自有 HTTPS 域名提供包内资源，可沿用档案服务已有的跨域白名单。未配置远程启动页。

在 macOS 上添加与 core 同版本的 `@capacitor/ios`，再执行 `npm run prepare:web`、`npx cap add ios` 和 `npx cap open ios`。发布 iOS 前应单独配置 WKWebView 自定义 scheme 对应的精确 API 来源，验证登录、邮件回调、文件导出、安全区与返回手势，再完成 Apple 签名和设备验收。
