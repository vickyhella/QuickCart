# 1688 供应商铺货方案

文档状态：待讨论。确定前不进入实现，避免与 Product Studio 现有行为冲突。

## 背景

独立站需要快速铺货并快速测试。当前新增商品必须手工填标题、上传图片、设置价格和变体，单个商品耗时约 10–20 分钟，无法支撑批量选品。

目标：在 Product Studio 的「Add product」旁增加「从供应商导入」入口，一次导入 10–30 个供应商商品为草稿，先上架测试，再淘汰。

## 范围

- 默认所有供应商都是 **1688 店铺**，一个供应商对应一个 1688 店铺。
- 部分供应商同时有微信相册下单入口，仅作为备选下单渠道记录在备注字段，不参与导入。
- 本期不做：1688 开放平台 API、服务端直接抓取、微信相册自动读取、AI 自动改写文案。

## 现状与可复用能力

| 需求 | 现有能力 |
| --- | --- |
| 图片转 WebP 并限尺寸 | `lib/prepare-media-upload.ts`，sharp 裁到 2400，质量取 Marketing 设置 |
| 上传保留原图 | `collections/MediaOriginals.ts` + `sourceOriginal` 关联 |
| 批量上传图片 | `MediaBulkUpload` 组件、`app/api/media` |
| 创建草稿商品 | `app/api/studio/products/route.ts`、Product Studio `saveDraft` |
| 供应商关联 | `collections/Suppliers.ts`、商品级 / Variant 级 `suppliers` |
| 供应商货号与采购链接 | `supplierSKU`、`purchaseURL`（商品级 + Variant 级） |
| 中文名 | `chineseName` 字段，仅后台可见 |
| 定时任务 | `app/api/cron/*` |

缺少的只有两段：从 URL 下载图片进入现有管道；批量把导入结果写成草稿商品。

## 数据模型改动

### Suppliers

在现有字段基础上增加，作为「货源模板」：

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `platform` | select | 固定 `1688`，预留 `other` |
| `shopID` | text | 1688 店铺 ID，用于插件白名单和防重复 |
| `shopURL` | text | 店铺首页，可与现有 `purchaseURL` 合并，迁移时保留旧值 |
| `isCrossBorder` | checkbox | 是否跨境专供（无水印、可分销） |
| `authorized` | checkbox | 是否已确认可用于本站销售 |
| `defaultMarkup` | number | 默认加价系数，导入时生成售价 |
| `defaultShippingCost` | number | 默认国际运费，计入定价 |
| `defaultCategory` | text | 导入商品的默认分类 |
| `defaultLengthShapes` | json | 默认 Length + Shape 组合 |
| `defaultSizes` | json | 默认 Sizes |
| `defaultFulfillment` | select | `dropship` / `stock` |
| `wechatNote` | text | 微信相册 / 联系人备注，仅 admin 可见 |
| `note` | textarea | 其他备注 |

### Products

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `supplierOfferID` | text | 1688 offer ID，与 `suppliers` 组合唯一 |
| `supplierCost` | number | 进货成本，仅 admin 可见，不进公开接口 |
| `fulfillment` | select | `dropship` / `stock` |
| `importBatch` | relationship → `import-batches` | 所属铺货批次 |

Variant 复用现有字段，不新增。

### 新增集合 import-batches

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `name` | text | 例如 `2026-12-06 供应商A` |
| `supplier` | relationship → suppliers | 所属供应商 |
| `testEndsAt` | date | 测试截止日 |
| `status` | select | `testing` / `won` / `killed` |
| `note` | textarea | 备注 |

### MediaOriginals

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `sourceURL` | text | 原始图片地址，用于追溯与替换 |
| `sourcePlatform` | text | 默认 `1688` |

### Orders（后期，非本期）

`supplierOrderChannel`、`supplierOrderNo`、`purchasedAt`、`supplierTrackingNo`，用于人工代发对账。

## 导入流程

1. 后台「Add product」出现两个 tab：`Manual` / `From supplier`。
2. 选择供应商，读取该供应商默认值，显示本次将使用的加价系数、分类、变体和履约方式。
3. 输入 offer 链接（一行一个），或由插件直接推送。
4. 服务端 preview：去重、检查图片分辨率、校验必填字段，返回问题清单。
5. 确认后 commit：下载图片 → 转 WebP → 建 media 与 media-originals → 创建草稿商品与变体 → 关联供应商与批次。
6. 结果页显示成功 / 跳过 / 失败行，失败行可重试。

导入的商品一律为 Draft，发布仍需人工确认。

## 接口契约

统一入口，插件与手动粘贴共用：

```http
POST /api/studio/import
Content-Type: application/json
```

```json
{
  "mode": "preview",
  "supplierID": 12,
  "batchName": "2026-12-06 供应商A",
  "items": [
    {
      "offerID": "680123456789",
      "title": "中文标题",
      "titleEn": "可选英文标题",
      "purchaseURL": "https://detail.1688.com/offer/680123456789.html",
      "cost": 12.5,
      "images": [{ "url": "https://cbu01.alicdn.com/..." }],
      "isCrossBorder": true
    }
  ]
}
```

- `mode: "preview"` 只做归一化和校验，返回 `duplicates`、`lowResolution`、`missing`、`estimatedPrice`。
- `mode: "commit"` 建图建商品，返回 `created[]`、`skipped[]`、`failed[]`。
- `images` 支持 `url` 或 `mediaID`；微信 / 手动来源用 `mediaID`，走同一接口。
- 仅 admin 可调用，复用 `isAdminUser`。

### 下载防护

仅用于「插件传图失败、改按 URL 下载」的降级路径：

- 只允许 `https`。
- 拒绝内网与保留地址（127/8、10/8、172.16/12、192.168/16、169.254/16、::1）。
- 单图上限 5MB，超时 10s，单商品最多 20 张，并发 3。
- `content-type` 必须为 `image/*`，否则跳过并记录原因。
- 失败不阻断整批，写入 `failed[]`。

## 获取稳定性

当前系统没有任何自动获取通道：图片只能手动上传，标题、价格、货号、供应商全部手填。

四条通道的稳定性差异很大：

| 通道 | 稳定性 | 主要风险 | 定位 |
| --- | --- | --- | --- |
| 服务端抓详情页 | 低 | 登录态、x5sec / 滑块风控、IP 限流、页面改版 | 不做 |
| 浏览器插件（登录态） | 中高 | DOM 选择器改版、批量过快触发风控 | 主路径 |
| 1688 开放平台 API | 高 | 企业认证、类目权限、按调用计费、接入周期长 | 后期 |
| 手动粘贴 / 手动上传 | 最高 | 人力成本 | 兜底 |

稳定性的关键判断：

- **图片比信息稳定**。alicdn 图片是公开 CDN，多数情况无需登录即可下载；页面文字反而受登录和风控影响。
- **价格和库存最不稳定**（实时变动），标题、货号、图片相对稳定。定价不要依赖实时抓价，导入时取一个基准价并允许人工核对。
- 不能承诺全自动 100% 成功，只能做到**失败可降级、数据不丢**：preview 阶段暴露失败原因，失败行保留并可单条重试或改手动。

## 插件抓取规则

Chrome MV3 插件，`host_permissions` 仅限 `https://detail.1688.com/*` 与已配置店铺。页面注入「导入 QuickCart」按钮，通过后台 token 调用导入接口。

插件在登录态下运行，最大价值不只是读 DOM，而是**能直接读到图片二进制**：抓取时把图片转成 blob / base64 一并提交，服务端只接收文件、不再回源请求 alicdn。这样同时绕开登录墙、防盗链和 Referer 校验，把「图片下载失败」这个最大不稳定因素消掉。仅在插件传图失败时，服务端才降级为按 URL 下载。

| 字段 | 来源 |
| --- | --- |
| `offerID` | URL `/offer/(\d+)\.html` |
| `title` | `h1` 或 `og:title` |
| `purchaseURL` | 当前页面 URL，去掉追踪参数 |
| `cost` | 阶梯价最低档 |
| `images` | 主图区 `img` + `og:image`，去重 |
| `skuImages` | 颜色分类对应图片，作为 gallery 补充 |
| `supplierSKU` | 商品属性表货号，缺失留空 |
| `isCrossBorder` | 页面「跨境专供」标识 |

注意：

- 选择器需多套兜底（主选择器 + `og:image` + 结构化数据），页面改版时降级而不是报错。
- 抓取结果必须经过 preview，不允许跳过确认直接入库。
- 支持店铺 offer 列表页批量勾选，一次推送多条。

## 图片处理

- alicdn 图片常带尺寸后缀（`_400x400.jpg`、`_.webp`），导入前去掉后缀取原图，再交给 `prepareMediaUpload`。
- 不热链：全部下载入库，避免供应商删图导致商品空图。
- 宽或高小于 1000px 标记 `needsReview`，不自动作为主图。
- 非跨境专供的图片默认标记待检查：可能有 1688 水印或供应商水印。
- 文件名沿用现有模板规则，不得包含供应商 SKU 或原始供应商信息（见 PRD 相关约束）。

## 定价与库存

- 售价 = `(supplierCost + defaultShippingCost) × defaultMarkup`，四舍五入到分；导入后可在商品表单微调。
- `supplierCost` 只在后台，公开商品 API、Feed、订单数据均不得返回。
- 中文标题存入 `chineseName`；英文标题优先取跨境专供自带文案，缺失时标 `needsReview` 人工补写，不自动上中文标题。
- `fulfillment: dropship` 的商品不参与低库存告警；库存实现沿用现有字段，具体处理方式待确认（见待确认第 2 条）。

## 防重复

`suppliers + supplierOfferID` 组合唯一：

- preview 阶段查询命中，返回 `duplicates`，默认跳过。
- 用户可选择「更新价格与图片」而不是新建。
- Payload 无内置复合唯一，需在 `beforeValidate` 钩子或 migration 中加唯一索引。

## 批次与淘汰

- 一次导入生成一个 `import-batch`，默认 `testEndsAt = 导入日 + 14 天`。
- 新增 cron：批次到期且 `status = testing` 且无订单的商品自动改为 Draft。
- Product Studio 列表增加按批次、供应商、`status` 筛选，支持整批发布 / 下架 / 删除。
- 出单的商品由人工标记 `won`，避免被自动下架。

## 安全与合规

- `wechatNote`、`supplierCost`、`supplierSKU`、`purchaseURL` 仅 admin 可读，不得出现在公开接口、Feed、订单邮件、顾客端。
- 图片来源与授权状态记录在 `Suppliers.authorized` 与 `MediaOriginals.sourceURL`，便于追溯。
- 普通 1688 货源图片版权归供应商，只有跨境专供明确支持分销；`authorized` 未勾选的供应商不允许批量导入。
- 日志中不打印完整采购链接和联系方式。

## 分阶段

| 阶段 | 内容 | 预估 |
| --- | --- | --- |
| P0 | 统一导入接口（preview / commit）+ 图片下载进现有管道 + 手动粘贴 offer 链接 | 2 天 |
| P1 | Suppliers 货源模板字段 + 防重复 + 批次集合 + 列表筛选 | 2 天 |
| P2 | Chrome 插件：单商品抓取 + 批量列表页 + 白名单 | 3 天 |
| P3 | 到期自动下架 cron + 整批操作 | 1 天 |
| P4 | 订单采购回填（渠道 / 单号 / 运单） | 2 天 |

P0 完成即可开始铺货，插件只是加速手段。

## 待确认

1. `defaultMarkup` 与运费的默认值，以及是否按分类区分配置。
2. `dropship` 商品的库存展示方式：沿用库存 10 并屏蔽低库存提示，还是单独标记为「按需供货」。
3. 英文标题如何处理：人工补写，还是接入翻译服务自动生成草稿后人工确认。
4. 一张 1688 图被多个商品复用时，是否允许共用 media（当前删除逻辑会检查引用），还是强制每商品单独一份。
5. 批次到期自动下架后，图片与原图是否保留（涉及 R2 存储成本）。
