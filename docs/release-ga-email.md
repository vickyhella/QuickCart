# GA4 与订单邮件上线记录

**日期：** 2026-11-28  
**状态：** 代码和本地验证完成；等待 Netlify 额度恢复后一次部署。  
**生产状态（2026-11-28）：** `https://ginnynana.com` 返回 `503 usage_exceeded`，响应头 `server: Netlify`，暂无法部署和线上验收。

## 本轮范围

- GA4：Storefront 按环境加载，自动 `page_view`，并上报 `view_item`、`add_to_cart`、`begin_checkout`、`purchase`。
- 订单邮件：顾客付款确认、发货通知、店主新订单通知。
- 联系表单：留言保存到 Admin 后通知店主邮箱，回复地址指向留言人。
- 邮件可靠性：Resend 临时失败自动重试一次，使用 `Idempotency-Key` 防止重复。
- 相关文档、隐私政策、环境变量模板和测试。

## 本地提交

| 提交 | 内容 |
| --- | --- |
| `8ee1076` | GA4 页面与电商事件接入 |
| `452c97f` | 店主新订单邮件通知 |
| `17e8733` | 修正 GA 引入后商品页测试 |
| `fafb966` | 更新 GA 与订单邮件验收状态 |
| `811bdf0` | 邮件重试与幂等保护 |
| `b8472e3` | 联系表单通知店主 |
| `f5f0296` | GA4 电商事件参数测试 |

本地 `main` 目前领先 `origin/main` 24 个提交，其中本轮 7 个。一次 `git push origin main` 会把这些提交一起部署；不要再分多次部署同一批代码。

## Production 环境变量

| 变量 | 当前值 | Secret |
| --- | --- | --- |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | `G-GH9JFSF8LJ` | 否 |
| `RESEND_API_KEY` | `re_...`（Resend 控制台创建） | 是 |
| `ORDER_EMAIL_FROM` | `Ginny Nana <orders@ginnynana.com>` | 否 |
| `ORDER_NOTIFICATION_EMAIL` | `ginnynana@hotmail.com`（可逗号分隔多个） | 否 |
| `NEXT_PUBLIC_SITE_URL` | `https://ginnynana.com` | 否 |

Resend 域名 `ginnynana.com` 需在控制台显示 **Verified**。`ORDER_NOTIFICATION_EMAIL` 同时接收新订单、联系表单通知，并作为顾客邮件回复地址。

## 一次部署步骤

1. 在 Netlify **Usage / Billing** 处理 `usage_exceeded`，等待额度恢复或升级。
2. 确认 Production 环境变量和作用域；变量修改后必须重新构建才会生效。
3. 确认 Resend Domains 已 Verified。
4. 运行迁移状态检查：

   ```bash
   npm run migrate:production -- status
   ```

   本轮没有新增 migration；如果显示历史待执行项，先按[数据库迁移说明](./database-migrations.md)处理，再部署。

5. 一次推送并部署：

   ```bash
   git push origin main
   ```

6. 等 Netlify 构建完成，确认生产首页恢复 200。

## 部署后验收

### GA4

1. 无痕窗口打开首页，Network 中确认加载 `gtag/js?id=G-GH9JFSF8LJ`。
2. GA4 **Realtime** 能看到 `page_view`。
3. 商品页 → `view_item`；加购 → `add_to_cart`；进入 Checkout → `begin_checkout`。
4. 完成测试付款进入 `/order-placed` → `purchase`，`transaction_id` 等于订单号。
5. 确认 Enhanced measurement 的 “Page changes based on browser history events” 已开启。

### 订单邮件

1. 用测试订单完成付款，或在 Admin 将测试订单从 Pending 改为 Paid。
2. 顾客邮箱收到付款确认；店主邮箱收到新订单通知。
3. Resend **Emails** 显示发送成功。
4. 将测试订单改为 Shipped 并填写物流信息，顾客收到发货通知。
5. 回复顾客邮件，确认进入 `ORDER_NOTIFICATION_EMAIL` 的第一个地址。

### 联系表单

1. 在 `/contact-us` 提交一条测试留言。
2. Admin → Contact forms 能看到记录。
3. 店主邮箱收到通知，直接回复会发给留言人。

### 失败排查

- `503 usage_exceeded`：Netlify 额度问题，不是代码错误。
- Resend `403 domain mismatch`：`ORDER_EMAIL_FROM` 与已验证域名不一致。
- Resend `401`：API Key 错误或已撤销。
- 函数日志显示 skipped：变量缺失、后缀或作用域不对，或没有重新构建。

## 已知限制

- `purchase` 依赖用户成功回到 `/order-placed`；未返回站点时 GA 会少记订单。
- 退款事件和需要事前同意的地区 Cookie 同意尚未实现。
- 邮件只重试一次；Resend 长时间故障仍会漏发并记录日志。
- 联系表单通知复用 `ORDER_NOTIFICATION_EMAIL`，没有独立客服邮箱配置。
