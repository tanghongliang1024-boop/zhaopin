# V2 现有 SMTP 配置核对

核对时间：2026-12-02 16:14（北京时间）。用户补充已配置 SMTP，要求检查。通过 Supabase 控制台现有登录会话只读查看，未改配置、未读取口令、未发送生产邮件。

| 检查项 | 观察结果 |
| --- | --- |
| 项目 | gaojiu，`xaklxubzlqzxnaropcnt`，ACTIVE_HEALTHY |
| 自定义 SMTP | 已启用 |
| 服务地址与端口 | `smtp.gmail.com:465` |
| 发件名称 | 高就 |
| 已存密码 | 控制台显示密码已隐藏；未查看或复制内容 |
| 默认站点 URL | `https://tanghongliang1024-boop.github.io/zhaopin/` |
| 回调白名单 | 上述 GitHub 站点根路径，以及 `https://xiangqi-careers-board.tanghongliang1024.chatgpt.site/` |
| 同一用户最小发信间隔 | 60 秒 |

控制台提示所用服务偏向个人邮件，送达可能受影响。这是已有配置的提示，不能据此判定发信失败。本次没有互联网收件箱送达证据；隔离真实 Auth/SMTP 测试只证明认证协议与邮件生成消费闭环。应用使用精确站点根 URL 回调，不新增生产白名单或更改用户已有 SMTP。

## 用户授权后的外部邮件验收

2026-12-02 16:42，用户提供了获准接收本次注册/找回测试邮件的邮箱。只读检查发现该地址已经注册且已验证，因此未重复注册、未替换现有账号密码。候选版本账号界面经真实 Supabase Auth `/auth/v1/recover` 发起一次找回请求，返回 HTTP 200，并显示通用发送提示。用户随后确认“已收到找回邮件”，外部找回邮件送达通过。

证据只包含操作、时间、HTTP状态及用户确认；仓库不保存收件地址、邮件正文、验证链接、密码或会话。没有创建生产职业档案、修改SMTP配置或执行投递。本次未实测全新外部邮箱从注册到确认的完整链路；真实注册/重发/确认/密码登录由隔离的官方Auth与SMTP捕获测试证明，不能将其写成互联网新注册验收通过。外部到达证据为这一次授权收件，不代表供应商送达率或配额保证。

核对入口：[SMTP](https://supabase.com/dashboard/project/xaklxubzlqzxnaropcnt/auth/smtp)、[回调 URL](https://supabase.com/dashboard/project/xaklxubzlqzxnaropcnt/auth/url-configuration)、[频率限制](https://supabase.com/dashboard/project/xaklxubzlqzxnaropcnt/auth/rate-limits)。
