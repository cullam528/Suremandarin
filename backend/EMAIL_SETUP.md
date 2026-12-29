# SureMandarin 邮件服务配置

## 已完成

- Strapi 已接入 SureMandarin 的 Resend HTTPS API 提供器。
- 默认通过 HTTPS 443 端口发送，支持 Render 免费实例。
- 支持邮箱确认、找回密码、注册提醒以及后台联系用户。

## 正式环境需要填写

```text
RESEND_API_KEY=
EMAIL_FROM=SureMandarin <hello@suremandarin.com>
EMAIL_FROM_ADDRESS=hello@suremandarin.com
EMAIL_REPLY_TO=qingniaobird@163.com
ADMIN_NOTIFICATION_EMAIL=qingniaobird@163.com
```

`RESEND_API_KEY` 填 Resend API Key。不要把密钥提交到 GitHub，也不要写进
`.env.example`；请只在 Strapi Cloud、Railway 或其他线上主机的环境变量页面填写。

部署过渡期间，如果 Render 里仍只有旧的 `SMTP_PASSWORD`，系统会临时把它当作
Resend API Key 使用。如果新的 `RESEND_API_KEY` 认证失败，系统也会自动尝试旧密钥。
添加 `RESEND_API_KEY` 并确认邮件正常后，可以删除全部旧 SMTP 变量。

用户注册后，系统会将姓名、邮箱、注册渠道、平台、时区、电话和推荐人信息发送到
`ADMIN_NOTIFICATION_EMAIL`。邮件使用 `EMAIL_FROM` 作为发件人，并将新用户邮箱设置为
`Reply-To`，因此在 163 邮箱中直接点击“回复”即可联系该用户。

## Resend 域名设置

在 Resend 中添加 `suremandarin.com`，再按其提示在域名 DNS 中添加验证记录。域名
验证成功后才能稳定使用 `hello@suremandarin.com` 发信。

## 验证清单

1. 注册新用户，确认收到邮箱确认邮件。
2. 使用“忘记密码”，确认收到重置密码邮件。
3. 在 Strapi 后台邮件配置页点击连接测试；该测试只验证 API 认证，不会实际发送邮件。
4. 在 Email Templates 中检查发件人和回复地址。
5. 检查垃圾邮件、退信和 Resend 日志。

## 仅转发 Receiving 收件到 163

独立接口：`POST https://api.suremandarin.com/api/v1/webhooks/resend-receiving`。
不改变现有发信、不添加 BCC、不转发 Sent/Delivered/Opened 等事件。

1. 部署后，在 Resend → Webhooks 添加上述接口，**仅勾选 `email.received`**。
2. 将该 Webhook 的 Signing Secret 填入 Render 的
   `RESEND_RECEIVING_WEBHOOK_SECRET`（不要提交密钥到 Git）。
3. 配置 `RESEND_RECEIVING_FORWARD_ENABLED=true`；目标默认是
   `qingniaobird@163.com`。发件地址使用已验证域名上的 `EMAIL_FROM`，也可用
   `RESEND_RECEIVING_FORWARD_FROM` 单独指定。原始发件人、正文和附件保留在转发内容中。
4. 接收邮件读取需要 Full Access API Key。现有发信 Key 若只有 Sending Access，
   使用独立的 `RESEND_RECEIVING_API_KEY`，不要改动现有网站发信 Key。
5. 发一封不含私人信息的测试邮件到域名收件地址，确认 Resend 接收、Webhook
   返回 200、163 收件箱或垃圾箱收到正文和附件。再重放同一事件，应不重复发送。

仅处理 `RESEND_RECEIVING_DOMAINS`（默认 `suremandarin.com`）的收件；不补发历史邮件。
不要在 163 中再设置自动转发回 SureMandarin，避免循环。
收到 1 封再转发到 163 共占 2 封 Resend 额度。

接口校验原始正文签名，使用现有 Webhook 日志表持久去重，并向 Resend 传递固定
幂等键。日志不存邮件正文和附件。失败返回 503 供 Resend 重试；超过 23 小时仍未
确认的记录转为人工检查，避免超过提供商去重窗口后重复发信。
达到免费额度时转发可能失败，原邮件仍需去 Resend Receiving 检查。额度恢复后
请先确认是否已转发，再人工处理失败记录，不要盲目清空日志重试。

暂停：将 `RESEND_RECEIVING_FORWARD_ENABLED=false` 并停用 Resend 中该 Webhook。
以上不会删除已接收邮件，也不会影响网站原来的发信功能。
