# Ginny Nana 电商项目

这是 Ginny Nana 的电商网站和运营后台。网站使用 Next.js，Payload CMS 管理商品、媒体、订单和运营内容；生产数据存储在 Neon PostgreSQL，媒体存储在 Cloudflare R2。

## 本地启动

需要 Node.js 和 npm。首次在本地运行：

1. 安装依赖：`npm install`
2. 复制环境变量模板：`cp .env.example .env.development.local`
3. 设置本地 `PAYLOAD_SECRET_DEVELOPMENT`。如需连接独立开发数据库，设置 `DATABASE_URL_DEVELOPMENT`；未设置时使用本地 SQLite。开发环境的 R2 配置可选。
4. 启动：`npm run dev`
5. 打开网站 `http://localhost:3000`，后台为 `http://localhost:3000/admin`。Product Studio 在 `/admin/collections/products/studio`。

不要把密钥提交到 Git。开发环境变量放在被忽略的 `.env.development.local`；Preview 使用 `*_PREVIEW` 变量，Production 使用无后缀变量。Netlify 现在只部署 `main`（Branch deploys 仅 production、Deploy Previews 关闭），避免预览地址消耗请求与函数额度；需要临时预览时按 [Netlify 部署与预览环境](./docs/netlify-previews.md) 操作。必需变量、用途及 Secret 勾选建议见 [.env.example](./.env.example)；不要用 `netlify env:import` 导入模板。Netlify 只在提交仅改动 `README.md`、`AGENTS.md`、`docs/`、`.env.example` 或 `.env.netlify-dev.example` 时跳过构建；应用、依赖及部署配置改动仍会构建，见 [netlify.toml](./netlify.toml)。环境选择逻辑见 [环境配置实现](./lib/environment-config.ts)。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动本地开发服务 |
| `npm run build` | 构建生产版本 |
| `npm run start` | 启动已构建的网站 |
| `npm run typecheck` | TypeScript 类型检查 |
| `npm run lint` | ESLint 检查 |
| `npm run test` | 运行 `tests/` 下的测试 |
| `npm run migrate` | 对当前环境配置的数据库应用 Payload migrations；运行前先确认目标环境 |
| `npm run migrate:preview -- status` / `-- apply` | 使用 `.env.netlify-dev` 检查 / 执行 dev 数据库 migration；省略参数只检查 |
| `npm run migrate:production -- status` / `-- apply` | 使用 `.env.local` 检查 / 执行正式库 migration；该文件按项目约定连接 Production，缺少时停止，不会从 shell 环境补齐变量 |
| `npm run migrate:woocommerce-data -- --source-only <备份.wpress>` | 只读盘点 WooCommerce 备份中的顾客和订单，不连接数据库 |
| `npm run migrate:woocommerce-data -- <备份.wpress>` | 对当前 `.env.local` 数据库做导入预览，不写入 |
| `npm run migrate:woocommerce-data -- --apply <备份.wpress>` | 将预览确认的数据通过 Payload API 导入当前 `.env.local` 数据库；可重复运行 |

## 目录与关键文件

| 路径 | 作用；通常什么时候修改 |
| --- | --- |
| `app/(storefront)/` | 顾客访问的页面：主页、商品详情、分类筛选、购物车、结账、订单状态。调整页面或路由时从这里开始。 |
| `components/` | Storefront 共用组件，如导航栏、商品卡、购物车和支付按钮；Length / Shape 分类入口使用后台配置的图片和分类名称。 |
| `app/studio/product-studio.tsx` | Product Studio 的商品列表和编辑界面；当前变体支持 Length + Shape + Size 及 Mystery Box Size-only；商品级 Color 分类筛选已实现，复用现有字段和规格配置，无需 migration。Pack quantity 等自定义组合待补齐（见 PRD）。 |
| `app/marketing-studio/` | Marketing Studio 的路由入口。 |
| `app/(payload)/components/` | Payload 后台自定义界面，包括 Marketing Studio（`MarketingHub.tsx`：按需加载配置、商品和媒体列表），以及 Product Studio、Categories、Spreadsheet、Suppliers 和媒体工具。 |
| `app/(payload)/admin/[[...segments]]/` | Payload Admin 路由；`importMap.js` 把 Payload 配置中的组件路径连接到实际组件。 |
| `app/api/` | Next.js 服务端 API：商品后台、媒体、Checkout / PayPal、Merchant / Pinterest Feed 和定时任务。改 API 时同时检查调用它的页面与测试。 |
| `app/api/inventory-sync/products/route.ts` | 商品工作台专用分页快照和确认后状态更新接口；快照查询只读同步所需字段。令牌配置及部署验收见[连接说明](./docs/inventory-sync.md)。 |
| `collections/` | Payload 集合的数据结构、字段、权限和 Hook。商品、Variant、Supplier、Media、Order、Discounts 和带展示位置的 Pages schema 在这里。 |
| `globals/` | Payload 单例配置数据，如配送设置、营销设置和商品规格维度。 |
| `payload.config.ts` | 注册 Payload collections / globals、数据库、R2 文件存储、Admin 组件和类型输出位置。 |
| `payload-types.ts` | Payload 根据 schema 生成的 TypeScript 类型；修改 schema 后重新生成，不要手工维护。 |
| `migrations/` | Payload 数据库迁移文件及注册表。只有数据库结构或需要迁移的数据变化时才新增。 |
| `lib/` | 可复用业务逻辑：价格、Variant 校验、库存、配送、PayPal、媒体命名和清理等。复杂逻辑优先放在这里，并由 API / 页面调用。 |
| `context/AppContext.jsx` | Storefront 购物车状态、商品加载状态及失败重试逻辑；导航聚焦刷新限制为每 5 分钟一次。 |
| `app/api/storefront/navigation/route.ts` | Storefront 导航数据 API；只查分类所需商品字段，并将公开导航数据缓存 15 分钟，降低 Neon 数据库出站流量。 |
| `lib/storefront-catalog.ts`、`lib/storefront-cache.ts` | 首页、商品列表、搜索、商品 SEO 与 Merchant / Pinterest Feed 共用公开目录缓存，服务端缓存 15 分钟，CMS 保存后失效；商品和图片只读取必要字段。 |
| `scripts/` | 手动运行的数据导入或迁移脚本；运行前确认当前环境和目标数据库。 |
| `tests/` | 业务逻辑和 API 行为测试；功能变更时补充对应的聚焦测试。 |
| `assets/`、`public/` | 项目图标、品牌素材和公开静态文件。 |
| `docs/` | 产品要求、配置说明、上线验收和已知风险；从 [文档索引](./docs/README.md) 开始。 |
| `AGENTS.md` | 项目开发约定，包括架构边界、测试和文档更新规则。 |

## PayPal 当前状态（2026-10-23）

Sandbox 已完成一笔端到端付款测试，订单显示 Paid；Production Live 环境变量已配置并完成 Netlify 部署，`/api/checkout/paypal-config` 返回 `environment: production`，银行卡字段保持关闭。Live Webhook 尚未用真实付款验证；后续待核对 Live `PAYMENT.CAPTURE.COMPLETED` 投递和订单状态。订单付款、折扣使用次数与库存更新仍存在非原子事务风险。配置和已知风险见[PayPal 专项文档](./docs/paypal-advanced-checkout.md)，待办见[PRD](./docs/prd.md#当前待办与开放讨论)。

## 政策与运费（仓库维护）

顾客指南也在 `content/pages/*.md` 维护：`how-to-apply.md`、`size-guide.md` 和 `what-you-will-get.md`；对应原创示意图位于 `public/site/guides/*.svg`。页面标题和 How to Use 导航入口配置在 `lib/repository-pages.ts`，无需数据库 migration。

每个商品页的 How to choose your size 折叠区直接展示尺码表，已选尺码会高亮，手机端可横向滚动。普通访问默认选中已有的 S 尺码，没有 S 时回退为商品首个启用规格；带 `?variant=ID` 的链接仍优先保留指定规格。切换形状或长度后同步选中匹配的有效尺码，避免购买按钮因尺码空白置灰；缺货规格仍不可购买。尺码数值统一编辑 `config/nail-size-chart.json`；商品页组件 `components/NailSizeChart.jsx` 与独立尺码指南共用这份数据，指南 Markdown 中保留 `{{sizeChart}}` 占位符即可，无需 migration。

贴戴与测量指南使用生成的操作特写配可编辑 SVG 文字；原始图片图层在 `public/site/guides/photos/`。修改文案或版式可编辑 `scripts/build-nail-guides.mjs`，运行 `node scripts/build-nail-guides.mjs` 重新生成两张 SVG；图层、直接编辑及重生成规则见[指南图片维护](./docs/guide-images.md)。无需新增依赖或环境变量。

六个核心页面在 `content/pages/*.md` 编辑，前台沿用原网址；标题、SEO 简介与固定页脚链接在 `lib/repository-pages.ts`。当前配送说明从 `config/shipping.json` 生成，结账共用同份配置。折后满 USD 50 免邮，否则 0.0001–0.2010 kg 收 USD 9、0.2011–0.6010 kg 收 USD 12、≥0.6011 kg 免费；备货 5–10、运输 7–15 个工作日，合计预计 12–25 个工作日。

Admin → Pages 提供页面预览链接和 Markdown 路径；Store settings 提供运费预览与当前维护位置。`config/content-sources.json` 可逐组切换 `repository` / `admin`，切换前要分别应用数据库 migration、检查并按需补建 Pages 内容，再核对后台数据；migration 不会同步 Pages 正文，只有部署后来源切换才会生效。具体命令和覆盖说明见[政策与运费维护](./docs/store-policies.md)。GMC 配送规则仍需手动同步；仓库来源不依赖数据库，Admin 来源需要数据库可用。

## 仓库维护的品牌与首页配置

首页新增带实物图的长度入口、新客指南、实物细节区和四项 FAQ，手机首屏压缩文案并提前展示购物按钮。维护入口为 `config/homepage.json`：`discovery.lengths` 设置分类，图片沿用 `config/category-images.json`；`craft` 设置品牌细节图文；`featured.productKeys` 按顺序填写 4–6 个已发布商品的 slug 或 ID，去重后最多展示 6 款。未配置有效精选时展示普通目录，不标为手动精选。正式选品待 Neon 恢复后补齐。精选来源跟随 `config/content-sources.json` 的 `homepage` 开关，默认 `repository`；切为 `admin` 后在 Marketing Studio → Homepage → Featured products 维护。统一读取入口 `lib/homepage-settings.ts`，公开接口 `/api/storefront/homepage/settings`；Admin 设置缓存读取失败回退仓库。新增 `20261108_120000_add_homepage_featured` 迁移，需在部署新版本前按数据库迁移说明执行 `npm run migrate:production`；11 号前未连接 Neon 执行。无需新环境变量。

订阅区已缩小，保存订阅同意名单并同步到 Resend Contacts / Segment；营销邮件在 Resend Broadcasts 中发送，退订状态通过 Webhook 回写。详细维护与验收说明见 [首页说明](./docs/storefront-homepage.md)。

品牌名称、客服邮箱、默认 SEO 在 `config/site.json`；首页主视觉、文案和 Mystery Box 开关在 `config/homepage.json`，图片放 `public/site/`；Length / Shape 固定入口图片在 `config/category-images.json`。Admin → Store settings 展示预览和维护位置；Marketing Studio 与 Categories 会按来源显示维护说明。首页图片不跳转商品。切换来源和 Admin 编辑步骤见[政策与运费维护](./docs/store-policies.md#配置文件使用与来源切换)。

`config/content-sources.json` 当前各项均为 `repository`。各组来源切换已连接到对应 Admin 数据，但切换前仍须应用 `20261029_120000_add_site_identity_settings` migration 并核对旧数据。具体步骤见[配置文件使用与来源切换](./docs/store-policies.md#配置文件使用与来源切换)。

## 商品变体

线上规则暂时保持不变：普通商品使用已选定的 Length + Shape 组合及尺码；Mystery Box 仅使用尺码。通用商品仅尺码变体暂缓开发。变体按 `Length + Shape + Size` 组合匹配；编辑时组合键不变会保留原 Variant ID。若以后改变组合键（例如把普通商品改成仅尺码），旧变体会停用，新组合可能获得新 ID。历史订单保留原 Variant ID 和规格快照；实施这类改动前需评估购物车及外部变体链接，并明确旧变体 ID 的映射和库存处理。详见 [Product Studio PRD](./docs/prd.md)。

URL 当前仍使用 `?variant=ID`；改用可读规格参数及保留旧链接兼容的方案列为待讨论，暂不改动。可读 URL 不能替代 Variant ID 保留和规格变更映射。

## 顾客登录与迁移
## Storefront 页面与分类

Storefront 与 Admin 的界面字族、标题字族、字号层级和字重集中在 `app/theme-tokens.css`，用途映射在 `app/brand-theme.css`：标题、商品名及分类名使用编辑感衬线字，导航、footer、按钮、下拉框、正文和 Admin 操作界面使用清晰的无衬线字。商品列表筛选和商品详情规格共用 `components/StorefrontSelect.jsx` 自定义下拉菜单，控件字号、圆角、高度及颜色由主题变量管理；By Shape / By Length 分类标题复用商品名称的衬线字体和字号。窄屏筛选自动改为两列、极窄屏改为单列。商品卡片副标题展示启用 Variant 的 Shape 与 Length；New 仅在新品上显示于图片左上角，On sale 固定显示在图片右上角。Navbar 品牌图标保持响应式宽度时显式锁定高度比例；By Shape / By Length 首张分类图片优先加载，其余图片延迟加载。Storefront 全局平滑滚动限定在 html，并通过 `data-scroll-behavior="smooth"` 声明与 Next.js 路由滚动兼容。

Admin 的 `app/(payload)/admin/icon.svg` 使用 Next.js 文件图标约定生成后台图标 URL，根 `app/favicon.ico` 与之使用同一品牌图标。Admin 单选下拉框由 `app/brand-theme.css` 统一高度、边框和箭头；商品、首页营销、分类图片等选择器使用带名称搜索和缩略图的弹出菜单。Products、Product Studio 和 Spreadsheet 商品列表统一提供每页 10、25、50 或 100 条选项；Products 与 Product Studio 列表显示创建日期；Spreadsheet 的可见列偏好按浏览器保存，Visible columns 可按列名即时搜索，并提供只读的创建日期、发布日期及店铺 New 状态；Featured image 可在带名称搜索的缩略图选择器中挑选，筛选和工具栏控件会随窄屏换行并保持完整标签。工具栏、缩略图/序号固定列和行操作列由 `app/(payload)/components/ProductBulkEditor.tsx` 实现。Marketing Studio 的 Homepage 设置可配置自动 New 标记期限；商品店铺 New 状态以首次发布时间为准（缺失时回退创建时间），也可由手动 New 标记启用；管理员会话下店铺预览使用相同规则。实际发布时间由 `collections/Products.ts` 记录，新增 migration `20261024_001000_add_new_arrival_window` 为已发布商品回填发布时间，部署前按[数据库迁移说明](./docs/database-migrations.md)执行。

Storefront 使用共享 CSS 变量管理颜色、内容最大宽度、页面留白、卡片圆角和阴影；入口在 `app/theme-tokens.css` 与 `app/brand-theme.css`，首页各区块容器和商品卡片复用统一宽度及圆角规范。首页包含按颜色筛选的入口、横向精选商品展示、分别使用深莓紫与亮莓紫的形状 / 长度入口、无渐变遮罩的 Mystery Box 横幅、订阅表单及手工与复用卖点；首页代码在 `app/(storefront)/page.jsx`。Admin → Marketing Studio 默认打开第一个 Homepage 标签，Product Studio 标签页的路径回退也使用首个标签。Marketing Studio 可设置主视觉和 Mystery Box 图片、文案及已发布商品跳转目标；两个点击商品选择器均支持名称搜索和商品缩略图，保存时只提交当前标签字段，避免 Homepage 设置触发 SEO 模板刷新商品。图片先上传到 Media，媒体候选项由 `/api/media` 提供。Newsletter 订阅会保存邮箱、同意时间和来源到 Newsletter subscribers 列表；配置 `RESEND_SEGMENT_ID` 后同步到 Resend Contacts / Segment，退订通过 Resend Webhook 回写 `RESEND_WEBHOOK_SECRET` 对应的接口。历史订阅可在 Marketing Studio → Site 点 **Sync newsletter subscribers to Resend**，也可先运行 `npm run newsletter:sync` 预览，再用 `-- --apply` 同步；详细步骤见[首页主视觉与订阅说明](./docs/storefront-homepage.md)。品牌字标位于 `public/ginny-nana-logo.svg`，页脚反白字标为 `public/ginny-nana-logo-light.svg`，浏览器图标为 `app/icon.svg`；Admin 页面另有 `app/(payload)/admin/icon.svg`，避免浏览器复用旧标签图标。导航持续标出当前页面，移动端导航保持单行横向滚动。新增首页配置使用 migration `20261023_235200_add_homepage_hero`，订阅名单使用 `20261024_000100_add_newsletter_subscribers`；部署前须按[数据库迁移说明](./docs/database-migrations.md)应用 migration。

主视觉图片和 Mystery Box 的后台配置、点击目标、Newsletter 订阅记录与首页代码备用图说明见[首页主视觉与订阅说明](./docs/storefront-homepage.md)。Newsletter 表单由 `components/NewsletterSignup.jsx` 提交到 `app/api/newsletter/subscribe/route.js`，名单由 `collections/NewsletterSubscribers.ts` 管理。

前后台基础色板统一在 `app/theme-tokens.css`，`app/brand-theme.css` 分别映射 Admin 与 storefront 的用途变量；后台使用白色操作面板、莓紫按钮与清晰的禁用态。主要、次要和危险操作分别复用 `ui-button--primary`、`ui-button--secondary`、`ui-button--danger`，共用尺寸、圆角与交互状态；筛选控件和操作面板使用 `ui-filter`、`ui-panel`。改色入口、组件约定和对比度检查见[主题维护说明](./docs/visual-theme.md)，不需要新增环境变量或 migration。

导航配置加载时会保留 `How to Use` 入口，数据返回后再显示页面链接，避免刷新时入口闪烁；加载状态由 `context/AppContext.jsx` 提供，`components/Navbar.jsx` 呈现。公开导航数据在 `app/api/storefront/navigation/route.ts` 缓存 15 分钟，窗口聚焦刷新仍有 5 分钟间隔。

数据库流量优化与上线观察见[数据库流量维护说明](./docs/database-traffic.md)。公开目录按 100 件分批读取并在服务器共享，搜索不再按不同关键词重复查询 Neon；首页配置与普通 CMS 页面同样缓存 15 分钟；仓库来源的政策页静态生成。商品工作台远程同步为用户手动触发，只从 Neon 读取工作台需要的字段，不进行后台轮询。后台商品发布、下架、库存更新、页面 / 分类 / 首页设置保存及图片替换会清除相关缓存；浏览器 API 响应保留 `no-store`。站点身份和配送工作日新增字段需部署前应用 migration `20261029_120000_add_site_identity_settings`，步骤见[数据库迁移说明](./docs/database-migrations.md)。

`/by-length` 和 `/by-shape` 先展示正方形分类图卡片，再进入对应商品；分类预览图按来源从仓库或 Product Dimensions Admin 读取。By Shape 分类按在售商品数量从多到少排列，数量相同按默认甲型顺序；By Length 保持长度顺序不变。Pages 的 slug 默认由标题生成，手动指定时保留自定义值；展示位置可将已发布内容加入 How to Use 下拉菜单或页脚两栏。核心政策、About Us 和 Contact Us 默认仓库维护；`npm run seed:pages` 预览 Admin 页面初始化，`--apply` 补建缺失页，`--overwrite` 更新现有正文。Merchant Center feed 会把商品 Markdown 转为基础 HTML 格式输出。


导航栏人像图标进入 `/account`，支持邮箱密码登录、退出及查看本人邮箱下的订单。顾客由 `collections/Customers.ts` 管理，`Users` 仍为管理员账户。`components/CustomerAccount.jsx` 是顾客界面，`app/api/customer/` 负责独立的 HTTP-only Cookie 和订单查询；`lib/admin-access.ts` 保证顾客没有后台管理权限。

迁移顾客的旧密码哈希仅服务端可读，首次正确登录时由 `lib/legacy-customer-password.ts` 验证 WordPress bcrypt，并自动升级为 Payload 密码、删除旧哈希。使用轻量依赖 `bcryptjs`，不保存明文密码。迁移顾客可直接使用旧站密码登录，无需强制重设密码；用户已确认备份之后无需补迁移顾客或订单。当前不开放自助注册，登录问题可通过联系页面处理。备份内 1 个顾客和 10 笔订单已导入，详见 [顾客与订单迁移](./docs/customer-order-migration.md)。

订单复用原有字段，不保留旧站 ID、重复日期、付款方式原文、账单地址、客户保存地址或明细总额字段。订单号使用新站 `GN-…` 格式，日期使用 `createdAt`，商品和变体仅在准确匹配时关联；缺失商品保留名称 / 规格快照，`items.product` 允许为空。Customers 只保留登录资料及首次登录后清除的旧密码哈希。订单付款确认和发货通知由 `collections/Orders.ts` 调用 `lib/order-email.js` 经 Resend 发送；店主通知邮箱优先读取 **Admin → Marketing settings → Site identity → Store notification email**，未填写时回退 `ORDER_NOTIFICATION_EMAIL`，多个地址用英文逗号分隔，顾客回复会转到第一个地址。联系表单新留言也会通知同一邮箱。发送失败会自动重试一次，并使用 Resend 幂等键避免重复。在订单中填写物流单号和可选 Tracking URL 后，顾客可以在账户或订单查询页查看并点击追踪。需要配置 `RESEND_API_KEY` 和已验证发件地址 `ORDER_EMAIL_FROM`；具体步骤见[电商配置指南](./docs/commerce-setup.md)。

导入命令默认只预览；只有 `--apply` 才写入当前 `.env.local`，不会触发付款、库存扣减或邮件。已执行 `20261020_132125_simplify_order_fields` 清理 migration；连接同一数据库时无需重跑。其他环境有旧版导入数据时，先按专项文档转换、部署精简后的兼容代码，再清理数据库字段。

### Payload schema 变更

新增或修改 collection / global 字段时：

1. 修改对应的 `collections/*.ts` 或 `globals/*.ts`。
2. 创建并检查数据库 migration；更新 `migrations/index.ts`。
3. 运行 `npx payload generate:types && npx payload generate:importmap` 更新生成文件。
4. 在独立的开发或测试数据库应用 migration，并验证旧数据和后台功能。
5. 按下面的兼容规则决定部署顺序，再部署代码。

只新增或编辑商品内容不需要数据库 migration。Payload Admin 的自定义组件若新增或改名，也要更新生成的 `importMap.js`。

本地开发库可以使用自动 schema push；已部署的 dev Preview 和 Production 使用正式 migration，同一数据库不混用两种方式。dev 只放测试数据，不导入正式客户或订单。`payload.config.ts` 明确只允许 development 自动 push。

## 生产数据库迁移与部署顺序

部署顺序取决于代码和数据库是否兼容；**每次有 schema migration 时，先在目标环境检查 migration 状态**。

- 新增字段或表，旧代码可以在迁移后继续运行，而新代码依赖新结构：先运行 migration，再部署代码。
- 新代码能同时兼容迁移前后的结构：先部署兼容代码，再运行 migration。
- 删除、重命名或改变字段含义：分阶段发布，先部署兼容新旧结构的代码，再迁移数据，最后部署依赖新结构的代码。

判断两个问题：迁移前新代码能否运行？迁移后旧代码能否运行？不确定时先查对应 PRD 和 migration，不能兼容就分阶段发布。

同一份 migration 文件只生成一次，随代码提交；先在 dev 执行并测试，再在 Production 执行。合并 Git 分支不会自动修改数据库。本次待上线的两项是订单 Tracking URL（`20261020_150000`）和允许变体 Length / Shape 为空（`20261020_170400`）；后者补齐现有仅尺码商品规则的数据库约束，不改已有规格、SKU 或库存。

查看 dev 状态并执行：

```bash
npm run migrate:preview -- status
npm run migrate:preview -- apply
```

Production migration 使用被 Git 忽略的 `.env.local` 中的无后缀变量。确认 `DATABASE_URL` 指向 Netlify Production、检查目标和待执行 migration 后：

```bash
npm run migrate:production -- status
npm run migrate:production -- apply
```

两个新命令会显示环境和数据库主机，强制使用迁移模式；缺少配置文件或必要变量就停止，也不会使用继承的 shell 变量补齐。遇到历史 schema push / 数据丢失提示时不要直接确认，要先核对结构和迁移记录。dev 的一次性基线整理及验证范围见 [数据库迁移说明](./docs/database-migrations.md)。单独运行 `npm run migrate` 仍会读取当前本地配置，不建议用于环境切换。

## 修改代码时

商品名称搜索入口位于全站导航，结果页为 `/search?q=商品名`；`components/ProductSearch.jsx` 通过 `/api/storefront/search` 在共享的已发布商品目录中分页搜索，`lib/product-search.js` 统一查询参数。搜索忽略大小写、支持名称片段，每页 24 件；无需数据库 migration。

先读 [AGENTS.md](./AGENTS.md) 和相关 PRD，再沿用现有 API、组件与业务逻辑。功能行为、重要目录、命令、环境变量或部署方式有变化时，同时用简短中文更新本 README；详细操作步骤和待办放在相应的 `docs/` 文件里，避免重复粘贴。

导航与页脚 Logo 在 `components/Navbar.jsx`、`components/Footer.jsx` 使用 SVG 的原始尺寸 390×92，CSS 按比例缩放，避免图片宽高警告；无需迁移或新增配置。

前台提速：`SafeImage` 为本地和已配置的 R2 图片启用响应式尺寸；R2 白名单从现有 `R2_PUBLIC_URL` 环境配置生成，未知外链继续直接加载。新增图片超过 2400px 时缩小展示版本，原图保留。商品页服务端提供当前商品，列表 / 搜索只返回摘要，保留购物车所需变体；`lib/storefront-request.js` 合并并发请求，商品与导航接口使用 30 秒浏览器私有缓存，手动重试跳过该缓存。无新环境变量或迁移，修改 `next.config.mjs` 后需重启开发服务；部署后生效。结账仍由原服务端校验实际价格和库存。

Marketing Studio → SEO 改为左右对照编辑与实时预览，可选择商品预览描述和搜索结果；变量说明折叠展示，保存入口吸底，已保存 SEO 表格支持名称筛选。入口为 `app/(payload)/components/MarketingSeoEditor.tsx` 与共享 `MarketingTemplateEditor.module.css`，沿用现有保存逻辑，无新增迁移或配置。

Categories 的 Color 为商品级筛选，当前本地未配置选项；需先增加颜色，再在 Product Studio 为商品指定颜色。Quantity 显示为 Pack quantity，存储 key 仍为 `quantity`；Categories 页面明确提示它是套装件数，当前不能生成同一 Length + Shape + Size 的多个件数规格。检查说明见 `docs/categories-variants-review.md`，无数据或 Variant ID 迁移。

后台工作区布局：Products、Media、Media Originals 的原生列表共用标题 → 标签 → 工具 → 列表顺序及对应工作区边距；修复 `beforeList` 内容贴边问题，原生筛选、分页和操作保留。Spreadsheet 对齐 Product Studio 的宽度和留白，媒体工具页补齐标题；标签窄屏可换行。样式在 `app/(payload)/studio-utilities.css`，导航组件为 `ProductWorkspaceTabs.tsx` / `MediaWorkspaceTabs.tsx`。无需配置、依赖或数据库迁移。

Media → Image names & metadata 使用与 SEO 相同的编辑 / 预览布局；可选择商品和图片，实时预览新上传图片的文件名、标题、Alt 和 Caption，已保存元数据单独展示并支持搜索。组件为 `MarketingMetadataEditor.tsx`，预览规则在 `lib/media-template-preview.ts`；沿用原保存和上传逻辑，不批量改写现有图片，无新增迁移或配置。

## Pinterest 定时发布

Pinterest 已支持在 Admin 内连接账号：Marketing Studio → Pinterest publishing → **Connect Pinterest**，完成 Pinterest OAuth 后选择并保存 Board。Access / Refresh Token 加密保存在 Marketing settings 中，发布前自动刷新；Refresh Token 过期后需要重新连接。OAuth 使用 `PINTEREST_APP_ID` 和 `PINTEREST_APP_SECRET`，回调地址默认 `{NEXT_PUBLIC_SITE_URL}/auth/pinterest/callback`，可用 `PINTEREST_REDIRECT_URI` 覆盖。新增迁移 `20261129_200000_add_pinterest_connection`，部署前必须执行 `npm run migrate:production -- apply`。

原 `netlify/functions/pinterest-publish.ts` 仍处于移除状态，部署后不会自动定时发布；Admin 的 Pinterest publishing 提供 **Publish due now**，也可以配置 `CRON_SECRET` 后手动调用 `/api/cron/pinterest-publish`，或从 Git 历史取回定时函数后重新部署。旧的 `PINTEREST_ACCESS_TOKEN` / `PINTEREST_BOARD_ID` 仍可作为回退值，但正常使用 OAuth 连接后不需要设置。

公开发布需要 Pinterest Standard access；Trial access 创建的 Pins 只对创建者可见。申请 Standard 需要在 Upgrade 页面提交视频 demo，展示 OAuth 连接和实际发布流程。

在 Marketing Studio 中选择已上架且有公开主图的商品并设定时间后，发布接口按到期顺序每次最多处理 5 条。单条请求最多等待 5 秒，批次预留写入状态的时间，未开始的任务留待下次执行。请求超时时先检查 Pinterest 是否已生成 Pin，再决定是否手动重试。请在 Pinterest Posts 查看发布状态、Pin ID 或失败原因。

## Product Studio 商品缩略图

商品列表通过 `/api/studio/products` 读取主图关联，由 Payload 根据媒体文件信息生成图片地址。首页和分类选择后台图片时，也由 Payload 读取完整媒体记录生成 R2 地址。现有图片无需重新上传或数据库迁移。

## 商城 SEO 与 Google 商品 Feed

- `/robots.txt` 声明 `/sitemap.xml`。站点地图包含公开入口和符合索引条件的已发布商品，商品详情默认使用正式域名下的 slug 作为 canonical，并保留后台手工设置。
- 首页按 X-Short、Short、Medium、Long、X-Long 展示五档长度，卡片进入对应的长度筛选。首页精选、`/all-products/` 和 `/collections/short/`、`/collections/oval/` 在服务端输出商品链接。商品列表每页 24 款，筛选状态保存在 URL。商品详情支持 `?variant=ID` 分享链接：页面本身由 ISR 缓存，规格在浏览器挂载后按参数恢复；同时输出商品与变体结构化数据。
- `/api/merchant/feed.xml` 统一使用 `https://ginnynana.com` 生成商品落地链接，保留变体参数 `?variant=ID`；`robots.txt` 不得屏蔽该参数，否则 Googlebot 无法抓取变体落地页。部署后在 Search Console 提交站点地图，并在 Merchant Center 重新获取 Feed。无需数据库 migration。验收步骤见 [SEO 上线验收](./docs/storefront-seo.md)。
- `/api/pinterest/feed.xml`（Pinterest Catalogs 商品源）同样固定用 `https://ginnynana.com` 生成 `g:link`，不再读取 `NEXT_PUBLIC_SITE_URL`，避免把部署预览域名 `*.netlify.app` 提交成商品链接（Pinterest Error 139：链接域名与已验证域名不符）。`g:price`、`g:sale_price` 会把 `NEXT_PUBLIC_CURRENCY` 规范成 ISO-4217 三字母代码（`$` → `USD`），修复 Error 113 价格格式错误及由此连带的 Warning 125（sale_price 高于原价）。改动后需重新部署再在 Pinterest Catalogs 抓取 Feed；Netlify Production 的 `NEXT_PUBLIC_SITE_URL` 仍建议改为 `https://ginnynana.com`，订单邮件等外链在用它。

## Google Analytics

Storefront 通过 `components/GoogleAnalytics.jsx` 加载 GA4，并使用 `NEXT_PUBLIC_GA_MEASUREMENT_ID`（本地 `_DEVELOPMENT`、Preview `_PREVIEW`）控制启用；留空不加载。页面浏览依赖 GA4 增强衡量的 “Page changes based on browser history events”，不要再写手动 `page_view`。已接入 `view_item`、`add_to_cart`、`begin_checkout` 和已完成支付的 `purchase` 上报；购买数据由 `/api/orders/analytics` 从已支付订单读取，不发送邮箱或地址。上线后需在 GA4 确认增强衡量已开启，并按 [GA4 接入说明](./docs/google-analytics.md) 完成一次 DebugView 验证。

本轮 GA4、订单邮件、联系表单通知、Newsletter 和 Pinterest OAuth 的环境变量、一次部署步骤和验收清单见 [GA4、邮件与 Pinterest 上线记录](./docs/release-ga-email.md)。

## 缓存与 Netlify 用量

按“内容很少变更”的前提设计，目标是让重复访问尽量不进入函数：

- 首页 `/`、商品页 `/product/[id]`、CMS 内容页 `/[slug]` 使用 ISR（`revalidate = 3600`）。`generateStaticParams` 在构建时预渲染全部已发布商品和 Pages 页面（默认构建共 179 个静态页），新增内容仍可按需渲染；预渲染名单读取失败时只退回按需渲染，不阻塞部署。
- Payload 保存后由 `invalidateStorefront` 调用 `revalidateTag` 与 `revalidatePath` 立即刷新，内容是“改完即生效”，不依赖 TTL。
- 客户端商品目录改为按需下载：变体压成 `[id, price, compareAtPrice, length, shape]` 元组，再由 `toStorefrontProduct` 还原，体积从 313 KB 降到 125 KB；只有购物车有内容、加入购物车或访问 `/by-length`、`/by-shape` 时才请求。
- Payload 保存后只失效公开页面（`/`、`/all-products/`、`/sitemap.xml` 与商品、分类、内容页路由），不再清空整棵路由树，避免后台保存引发全站重渲染。
- `/api/storefront/products`、`/navigation`、`/homepage`、`/homepage/settings` 使用公开 CDN 缓存（`s-maxage=900`），`/api/storefront/search` 为 `s-maxage=300`；这些接口对所有访客返回同一份数据。
- 路由处理器响应交给 Next.js 的服务端压缩（`compress` 默认开启）：商品接口实测 125 KB → 12 KB，Merchant / Pinterest Feed 2.6 MB → 38 KB。
  - 不要在路由里自己 gzip 并设置 `Content-Encoding`：Next 会把处理器设置的该响应头去掉，浏览器拿到未解码的 gzip 字节，`response.json()` 抛 `Unexpected token ... is not valid JSON`（前端表现为 `Product loading failed`）。`lib/compressed-response.ts` 只负责拼装纯文本响应。
- Merchant / Pinterest Feed 改为 CDN 缓存 15 分钟（原为 `no-store`，每次抓取都完整渲染目录）。
- `robots.txt` 禁止抓取 `/search` 以及带 `page=`、`length=`、`shape=`、`color=`、`sale=`、`isNew=` 的 URL，避免筛选组合产生海量重复页面。`?variant=` 必须保持可抓取：Merchant / Pinterest Feed 的变体商品落地链接都带该参数，屏蔽会导致 Google Merchant Center 报 “Unable to check product pages” 并使变体商品无法通过审核。
- `netlify.toml` 对 `*.php`、`/wp-*`、`/.env*`、`/.git/*`、`/phpmyadmin*`、`/vendor/*`、`/cgi-bin/*` 以及 `/api/` 下的同名探测在边缘直接返回 404，扫描流量不进入函数或 Payload REST。
- `/all-products`、`/collections/*` 需要读取分页与筛选参数，仍按请求渲染，但通过 `next.config.mjs` 的 `headers()` 设置 `s-maxage=300`，由 CDN 缓存同一 URL 的重复请求。
- `images` 限定 WebP、`minimumCacheTTL` 7 天并收紧 `deviceSizes` / `imageSizes`；Netlify Image CDN 会接管 `/_next/image`，不计入函数计算。
- `robots.txt` 禁止训练类与高频抓取类爬虫（GPTBot、ClaudeBot、CCBot、Bytespider 等），需要恢复时从 `app/robots.js` 的 `heavyCrawlers` 移除即可。
- `netlify.toml` 对 `*.php`、`/wp-*`、`/.env*`、`/.git/*`、`/phpmyadmin*`、`/vendor/*`、`/cgi-bin/*` 在边缘直接返回 404，扫描流量不再进入函数。
- 构建时会预渲染首页与商品页，Netlify 构建环境需可用的 `DATABASE_URL` 与 `PAYLOAD_SECRET`；数据库不可达会导致部署失败，而不是上线一个空首页。

### 工作台导入独立站草稿
Mac 商品工作台可通过 `POST /api/inventory-sync/products/` 将已核对的主档规格和图组照片保存为 QuickCart 草稿。图片沿用 WebP 转换和原图存储；同一主档编号重复提交会返回已创建的商品。继续使用各环境已有的同步令牌，部署 QuickCart 新版后启用，无需数据库迁移。发布通过已有的独立站状态操作单独确认。
