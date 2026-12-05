# GA4、邮件与 Pinterest 上线记录

**日期：** 2026-12-05

**状态：** 代码和本地验证完成；等待 Netlify 额度恢复后一次部署。

**生产状态（2026-12-05）：** `https://ginnynana.com` 返回 `503 usage_exceeded`，响应头 `server: Netlify`，暂无法部署和线上验收。

## 本轮范围

- GA4：Storefront 按环境加载，自动 `page_view`，并上报 `view_item`、`add_to_cart`、`begin_checkout`、`purchase`。
- 订单邮件：顾客付款确认、发货通知、店主新订单通知；店主通知邮箱可在 Admin 配置，环境变量作为回退。
- 联系表单：留言保存到 Admin 后通知店主邮箱，回复地址指向留言人。
- Newsletter：新订阅同步到 Resend Contacts / Segment；退订通过 Resend Webhook 回写 Payload；历史名单可在 Admin 分批同步，也保留脚本。
- Pinterest：Admin 内 OAuth 连接、Board 选择、Token 加密保存与自动刷新；定时发布使用已连接账号。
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
| `b15b5e9` | Newsletter 同步 Resend 与退订回写 |
| `7aad60b` | 更新 Newsletter 上线记录 |
| `226c76b` | 精简环境变量模板 |
| `77a1fbf` | Pinterest OAuth 连接与 Token 自动刷新 |

本地 `main` 目前包含本轮提交和之前积压的提交。一次 `git push origin main` 会把这些提交一起部署；不要再分多次部署同一批代码。

## Production 环境变量

| 变量 | 当前值 | Secret |
| --- | --- | --- |
| `NEXT_PUBLIC_GA_MEASUREMENT_ID` | `G-GH9JFSF8LJ` | 否 |
| `RESEND_API_KEY` | `re_...`（Resend 控制台创建） | 是 |
| `ORDER_EMAIL_FROM` | `Ginny Nana <orders@ginnynana.com>` | 否 |
| `ORDER_NOTIFICATION_EMAIL` | `ginnynana@hotmail.com`（可逗号分隔多个） | 否 |
| `RESEND_SEGMENT_ID` | Resend Newsletter Segment ID | 否 |
| `RESEND_WEBHOOK_SECRET` | `whsec_...`（创建 Webhook 时生成） | 是 |
| `PINTEREST_APP_ID` | Pinterest 开发者 App ID | 否 |
| `PINTEREST_APP_SECRET` | Pinterest 开发者 App Secret | 是 |
| `PINTEREST_REDIRECT_URI` | 可选，默认 `https://ginnynana.com/auth/pinterest/callback` | 否 |
| `CRON_SECRET` | 已配置，用于手动调用发布 / 清理接口 | 是 |
| `NEXT_PUBLIC_SITE_URL` | `https://ginnynana.com` | 否 |

Resend 域名 `ginnynana.com` 需在控制台显示 **Verified**。订单和联系表单通知优先使用 Admin → Marketing settings → Site identity → Store notification email，未填写时回退 `ORDER_NOTIFICATION_EMAIL`。Newsletter 联系人必须加入 `RESEND_SEGMENT_ID` 对应的 Segment 才能收到 Broadcast。Pinterest 在 Admin 内连接后选择 Board，不再依赖固定的 Access Token。

## 一次部署步骤

1. 在 Netlify **Usage / Billing** 处理 `usage_exceeded`，等待额度恢复或升级。
2. 确认 Production 环境变量和作用域；变量修改后必须重新构建才会生效。
3. 确认 Resend Domains 已 Verified。
4. 在 Resend Contacts → Segments 创建 Newsletter Segment，把 Segment ID 写入 `RESEND_SEGMENT_ID`。
5. 在 Resend Webhooks 创建 `https://ginnynana.com/api/webhooks/resend`，选择 `contact.updated` 和 `contact.deleted`，把签名密钥写入 `RESEND_WEBHOOK_SECRET`。端点尚未部署时投递会失败，部署后可在 Resend 重放。
6. 确认 Pinterest App 已登记 Redirect URI `https://ginnynana.com/auth/pinterest/callback`，并在 Netlify 配置 `PINTEREST_APP_ID`、`PINTEREST_APP_SECRET`、`PINTEREST_REDIRECT_URI`。Standard access 不阻塞部署，但公开发布 Pin 前必须完成审核。
7. 本轮新增 Pinterest connection 和 Store notification email 两项 migration。确认 Production 环境变量后，先执行：

   ```bash
   npm run migrate:production -- status
   npm run migrate:production -- apply
   ```

   新增字段为 `20261129_200000_add_pinterest_connection` 和 `20261205_130000_add_store_notification_email`；如果状态里还有更早的待执行项，一并按[数据库迁移说明](./database-migrations.md)处理，再部署代码。

8. 一次推送并部署：

   ```bash
   git push origin main
   ```

9. 等 Netlify 构建完成，确认生产首页恢复 200。
10. 部署后同步历史订阅名单：

   ```bash
   npm run newsletter:sync
   npm run newsletter:sync -- --apply
   ```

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

### Newsletter / Resend Marketing

1. 在 Footer 提交一个测试邮箱。
2. Admin → Newsletter subscribers 有记录，Resend Contacts 有同一邮箱且已加入指定 Segment。
3. Resend Broadcast 使用带退订链接的模板发送，确认能收到。
4. 点击退订后，Resend Contact 变为 unsubscribed，Payload 状态也变为 unsubscribed（Webhook 正常时）。
5. 历史名单可在 Marketing Studio → Site 点 **Sync newsletter subscribers to Resend**，或执行 `npm run newsletter:sync -- --apply`；完成后 Resend Contacts 数量应接近 Payload active 订阅数。

### Pinterest

1. Admin → Marketing Studio → Pinterest publishing → **Connect Pinterest**。
2. 完成 Pinterest OAuth，回到页面显示 Connected。
3. 点 **Load boards**，选择并保存 Board。
4. 选择商品和发布时间，创建 publishing post。
5. 在 Pinterest publishing 点 **Publish due now**，或调用发布接口，确认 Pinterest 上出现 Pin、后台显示 `published` 和 Pin ID：
   ```bash
   curl -H "Authorization: Bearer $CRON_SECRET" \
     https://ginnynana.com/api/cron/pinterest-publish
   ```
6. 撤销 / 过期后重新连接，确认自动刷新或提示重新授权。

### Video demo 录制顺序

1. 登录 QuickCart Admin，进入 Marketing Studio → Pinterest publishing。
2. 点 Connect Pinterest，展示 Pinterest 授权页并完成授权。
3. 回到页面，Load boards，选择并保存一个 Board。
4. 选择一个有图片的商品，设置发布时间，创建 publishing post。
5. 在 Admin 点 **Publish due now**，展示成功状态和 Pin ID。
6. 打开 Pinterest 对应 Board，展示刚发布的 Pin。

视频用 MP4、20–60 fps、小于 2GB；无需剪辑，屏幕录制即可。提交 Standard access 时在 Upgrade 页面拖入视频。

### 失败排查

- `503 usage_exceeded`：Netlify 额度问题，不是代码错误。
- Resend `403 domain mismatch`：`ORDER_EMAIL_FROM` 与已验证域名不一致。
- Resend `401`：API Key 错误或已撤销。
- 函数日志显示 skipped：变量缺失、后缀或作用域不对，或没有重新构建。
- Newsletter 显示 skipped：缺少 `RESEND_SEGMENT_ID` 或 `RESEND_API_KEY`。
- Webhook 返回 503：缺少 `RESEND_WEBHOOK_SECRET`；返回 400：签名或时间戳不匹配。
- Pinterest 显示 `Connect Pinterest` 失败：检查 `PINTEREST_APP_ID`、`PINTEREST_APP_SECRET` 和 Redirect URI 是否与 App 完全一致。
- Pinterest 返回 401 / 空 Board：重新连接；Trial access 下创建的 Pin 只有创建者可见。

## 已知限制

- `purchase` 依赖用户成功回到 `/order-placed`；未返回站点时 GA 会少记订单。
- 退款事件和需要事前同意的地区 Cookie 同意尚未实现。
- 邮件只重试一次；Resend 长时间故障仍会漏发并记录日志。
- 联系表单通知复用 `ORDER_NOTIFICATION_EMAIL`，没有独立客服邮箱配置。
- Newsletter 同步需要 Resend Segment；未配置时只保存到 Payload。
- 退订状态回写依赖 Resend Webhook；未配置时 Resend 仍会阻止发送，但 Payload 状态可能滞后。
- 营销邮件使用 Resend Broadcasts，按联系人数量计费；网站当前不发送欢迎邮件或自动营销序列。
- Pinterest 只有 Trial access，发布的 Pins 仅创建者可见；公开发布需要 Standard access 和视频审核。
- Pinterest 定时 Netlify Function 仍处于移除状态；当前可在 Admin 点 **Publish due now** 手动发布，或调用保护接口，恢复自动定时需从 Git 历史取回函数。
- 缺货变体仍保留在 Pinterest Feed 中并标记 `out of stock`；Pinterest 不展示，补货后自动恢复，不需要重新部署。
- Pinterest Error 100 / “Product information is 7 days out of date” 通常是生产 503 导致 Feed 抓取失败；站点恢复后重新抓取即可，不是 Feed XML 格式问题。
