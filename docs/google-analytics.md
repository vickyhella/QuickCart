# Google Analytics 4 接入

## 当前实现

- 只有 Storefront 加载 GA4，`/admin`、Studio、Merchant / Pinterest Feed 不会加载。
- `NEXT_PUBLIC_GA_MEASUREMENT_ID` 为空时不注入脚本，也不发送事件。
- 页面浏览由 GA4 增强衡量自动记录：Next.js App Router 的客户端跳转使用 History API，GA4 监听 `pushState` / `replaceState` 后发送 `page_view`。没有再写手动 page_view，避免重复计数。
- 电商事件：
  - `view_item`：进入商品详情页。
  - `add_to_cart`：点击 Add to cart 或 Buy now。
  - `begin_checkout`：进入 `/checkout` 且购物车有商品。
  - `purchase`：支付成功进入 `/order-placed` 后触发，金额和商品来自已支付订单。
- `purchase` 使用订单号作为 `transaction_id`，并用浏览器 `localStorage` 避免同一订单在同一浏览器重复上报。

## 配置

### 获取衡量 ID

GA4 的层级是 **账号 → 媒体资源（Property）→ 数据流（Data stream）**。`G-` 开头的衡量 ID 属于 Web 数据流，不是媒体资源 ID，也不是数据流 ID。

1. 打开 <https://analytics.google.com/>，使用要管理数据的 Google 账号登录。
2. 没有 GA 账号时：左下角 **管理 / Admin → 创建账号 / Create account**，填写账号名并同意条款。
3. 没有媒体资源时：在管理页点 **创建媒体资源 / Create property**，填写名称（如 `Ginny Nana`）、时区和币种（`USD`），平台选择 **网站 / Web**。
4. 填写网站地址 `https://ginnynana.com`，数据流名称可填 `Ginny Nana Storefront`，点 **创建数据流 / Create stream**。
5. 在数据流详情页的 **Google 代码 / Google tag** 或 **衡量 ID / Measurement ID** 处复制 `G-XXXXXXXXXX`。也可以从 **管理 → 数据流 / Data streams** 列表进入数据流后复制。
6. 如果已经有网站数据流，不需要新建媒体资源，直接打开已有数据流复制衡量 ID。

不要把以下值填进 `NEXT_PUBLIC_GA_MEASUREMENT_ID`：

- 媒体资源 ID / Property ID：纯数字。
- 数据流 ID / Stream ID：纯数字。
- Measurement Protocol API secret：只在服务端上报时使用。
- `GTM-...`：Google Tag Manager 容器 ID，不是 GA4 衡量 ID。

### 配置部署环境

1. 在 Netlify Production 的环境变量中设置 `NEXT_PUBLIC_GA_MEASUREMENT_ID`，不需要勾选 Secret。其他环境如需测试，分别设置 `_DEVELOPMENT` 或 `_PREVIEW`；不需要统计时留空。
2. 重新部署。
3. 本地联调可在被忽略的 `.env.development.local` 中临时设置 `NEXT_PUBLIC_GA_MEASUREMENT_ID_DEVELOPMENT=G-...`，验证后删除，避免本地访问进入正式报表。
4. 在 GA4 的 Admin → Data streams → Web → Enhanced measurement 中确认已开启，并展开 Page views 的 advanced settings，确认勾选 **Page changes based on browser history events**。这是客户端跳转能被记录的前提。

## 验证

- 浏览器 Network 面板应出现 `https://www.googletagmanager.com/gtag/js?id=G-...`。
- 在 GA4 的 Realtime 或 DebugView 中点击站内链接，确认每次跳转只产生一个 `page_view`。
- 打开商品页、加入购物车、进入 Checkout、完成一笔测试支付，依次确认 `view_item`、`add_to_cart`、`begin_checkout`、`purchase`。
- `purchase` 的 `transaction_id` 应与订单号一致，`value` 与订单总额一致。

## 注意

- 不要同时启用“手动 page_view”和其他会发送 `page_view` 的脚本；当前只依赖 GA4 增强衡量，若以后改为手动上报，需先在 GA4 关闭 “Page changes based on browser history events”。
- `/api/orders/analytics` 只接受本站 POST，只对 `paymentStatus=paid` 的订单返回订单号、币种、金额和商品摘要，不返回邮箱、地址或支付信息。
- GA4 会使用 Cookie 和随机浏览器标识，并可能根据 IP 推断大致地区。隐私政策已补充说明；若面向需要事前同意的地区销售，应再增加 Cookie 同意管理后再加载 GA。
- PayPal 支付成功但用户未回到 `/order-placed` 时，`purchase` 不会上报；GA 报表中的订单数可能少于实际订单。需要更完整的服务端转化时，可改为在订单支付完成钩子中调用 GA4 Measurement Protocol。
