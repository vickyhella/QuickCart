# 电商配置指南

**状态：** 本文说明当前已有功能的常用配置方法，不是验收记录。功能完成情况和待办见[文档索引](./README.md)及[PRD 首页待办](./prd.md#当前待办与开放讨论)。PayPal Card Fields 的完整变量说明以[PayPal 专项文档](./paypal-advanced-checkout.md)为准。

## PayPal 付款

Checkout 使用 PayPal Orders v2。初次集成应使用 Sandbox；本地、Preview 和 Production 使用各自环境的变量，不要把凭证写进 Git 或发到聊天中。银行卡收款还要求商户账户获批并开启 Card Fields。

部署后，在 PayPal Developer 创建订阅 `PAYMENT.CAPTURE.COMPLETED` 的 Webhook，并将地址设为 `https://你的域名/api/checkout/paypal-webhook`。Webhook ID 要与相应 Sandbox / Live 应用匹配。

中国大陆商户切换 Live 前，确认账户已开通 PayPal 中国跨境收款 / API 产品，并检查收款偏好支持商店使用的币种，否则付款可能处于 Pending。

## 配送与税费

配送规则统一维护在仓库 `config/shipping.json`，**Admin → Store settings**（`/admin/globals/store-settings`）提供只读预览和维护位置。修改后需重新部署。折后商品金额达到 USD 50 免邮；不足时按总重量收取：0.0001–0.2010 kg 为 USD 9，0.2011–0.6010 kg 为 USD 12，≥0.6011 kg 免费。全部现有配送国家使用同表；备货 5–10 个工作日，运输 7–15 个工作日，预计合计 12–25 个工作日。

重量范围使用 kg，订单总重量按商品每件重量乘购买数量计算并向上取到四位小数；没有匹配费率时，Checkout 会阻止下单。商品价格含税，Checkout 不会再次加税。政策 Markdown、Admin 查看入口及 GMC 核对步骤见[政策与运费维护](./store-policies.md)。

## 商品规格与批量编辑

在 **Admin → Product Studio → Products** 管理商品。当前变体编辑器支持明确选择 Length + Shape 配对和 Size；每个 Variant 可维护 SKU、价格覆盖、库存跟踪和启用状态。Variant 价格留空时沿用商品价格。新增 Color、Pack quantity 等通用选项与变体生成、前台选择及结账校验列在[PRD 待办](./prd.md#当前待办与开放讨论)，完成验收前不要依赖其正式售卖。

Products Payload 列表可多选文档并批量编辑共同字段；Product Studio 的 Spreadsheet 支持商品字段筛选和批量编辑。现有内置工作流不要求安装 Payload Import/Export 插件。

## Google Merchant Center Feed

商品 Feed 地址为 `/api/merchant/feed.xml`。Production 环境需设置 `NEXT_PUBLIC_SITE_URL=https://ginnynana.com`，让商品链接和图片使用正式域名。没有主图的商品不会进入 Feed。Merchant Center 配送费需单独配置，并与仓库 `config/shipping.json` 的规则保持一致；两边设置不会自动同步。商品支持选填 GTIN、MPN 和 Google 商品分类；手工商品没有真实标识时不要编造。

## 订单与折扣

顾客可从导航栏人像图标进入 `/account` 登录、查看本人订单；账户在 **Admin → Store → Customers** 管理，管理员仍使用 Users。旧站顾客与历史订单尚未导入，密码兼容及发布顺序见[顾客与订单迁移](./customer-order-migration.md)。

Paid 和 Pending 订单保存在 **Admin → Orders**。PayPal 确认后更新付款状态；履约状态、物流追踪号及可选 Tracking URL 可在订单中维护。顾客可在账户或通过订单号和结账邮箱进入 **Order status** 查看订单；填写追踪链接后可点击进入承运商页面。

订单从未付款变为 Paid 时，系统发送付款确认邮件，并同时向店主发送“新订单已付款”通知；订单设为 Shipped，或已发货订单的追踪号 / 链接更改时，系统发送发货通知。邮件使用 Resend；在 Netlify Production 环境变量中配置 `RESEND_API_KEY`、`ORDER_EMAIL_FROM`（格式如 `Ginny Nana <orders@你的已验证域名>`）和可选的 `ORDER_NOTIFICATION_EMAIL`（店主邮箱，多个地址用英文逗号分隔），并在 Resend 中完成发信域名 DNS 验证。Preview / Branch Deploy 可配置 `_PREVIEW` 后缀变量，本地开发使用 `_DEVELOPMENT` 后缀。未配置邮件服务时订单仍正常保存，但邮件会跳过；未配置 `ORDER_NOTIFICATION_EMAIL` 时只跳过店主通知。发送失败会记入函数日志，不会回滚付款或订单状态。已导入的旧订单不会补发邮件。

### 配置订单邮件（Resend）

1. 在 <https://resend.com/signup> 注册账号。免费额度通常足够小店起步，具体限制以 Resend 控制台为准。
2. 在 Resend 的 **Domains → Add Domain** 添加 `ginnynana.com`。如果不想影响根域名邮件，也可以添加子域名（例如 `mail.ginnynana.com`）；但验证子域名后，发件地址必须使用该子域名。
3. 按 Resend 给出的记录，到域名 DNS 服务商（Cloudflare、Namecheap、Netlify DNS 或注册商）添加 MX、SPF TXT、DKIM TXT 等记录。值必须完全一致；Cloudflare 的 CNAME 要用 DNS only（灰色云），不能开代理。
4. 等待 Domains 页面显示 **Verified**。通常 15 分钟内完成，DNS 传播偶尔需要更久。建议同时添加一条 DMARC TXT 记录。
5. 在 **API Keys → Create API Key** 创建密钥：名称如 `QuickCart Production`，权限选 **Sending access**，限制到已验证域名；创建后立即复制 `re_...`，页面只显示一次。
6. 发件地址必须属于已验证域名，例如 `Ginny Nana <orders@ginnynana.com>`；不能使用 Gmail、Hotmail 等公共邮箱作为 `ORDER_EMAIL_FROM`。这个地址不需要创建邮箱，Resend 只把它作为发件人。
7. 新订单和联系表单通知优先使用 **Admin → Marketing settings → Site identity → Store notification email**，可填多个地址并用英文逗号分隔；未填写时回退 `ORDER_NOTIFICATION_EMAIL`。顾客回复会转到实际使用列表的第一个地址，因此不需要为 `orders@ginnynana.com` 单独建邮箱。
8. 在 Netlify **Site configuration → Environment variables** 添加以下变量，作用域选 **Production**：`RESEND_API_KEY` 勾选 Secret；`ORDER_EMAIL_FROM`、`ORDER_NOTIFICATION_EMAIL` 不需要 Secret。保存后执行 **Clear cache and deploy site**。
9. 用一笔测试订单验证：订单需通过结账流程创建（Admin 不允许直接新建订单），可在 Admin 将一笔测试订单的付款状态改为 Paid，或完成一笔 PayPal 测试付款。检查 Resend **Emails** 日志、顾客邮箱和店主邮箱（包括垃圾邮件箱）。

发送失败会自动重试一次（网络错误、429、5xx）；每次发送使用 Resend `Idempotency-Key`，重试不会产生重复邮件。重试后仍失败会记入函数日志，不影响订单状态。联系表单提交成功后会保存到 **Admin → Contact forms**，并向 Store notification email（未设置时回退 `ORDER_NOTIFICATION_EMAIL`）发送通知；通知失败不影响表单提交。

常见错误：`403 domain mismatch` 表示发件地址和已验证域名不一致；`401` 表示 API Key 错误或已撤销；没有邮件且函数日志显示 skipped，通常是变量名、作用域或后缀不对，或部署没有重新构建。

折扣码在 **Admin → Discounts** 创建；Checkout 在服务端重新计算折扣，PayPal 确认付款后才增加使用次数。
