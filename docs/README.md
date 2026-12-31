# QuickCart 文档索引

**最后整理：2026-12-05**

## 先看这里

- 当前项目待办、已决定的实现方案、待讨论事项和待核验上线事项，统一维护在 [PRD 开头](./prd.md#当前待办与开放讨论)。
- 准备手动验收功能或正式上线时，使用[电商上线检查清单](./ecommerce-readiness-checklist.md)。未勾选代表尚无验收记录；“代码已实现”不等于“生产流程已验证”。
- 查找后台和店铺配置方法，使用[Commerce 配置指南](./commerce-setup.md)。它是操作说明，不记录验收结果。
- 查找 PayPal/Card Fields 配置、支付流程和联调要求，使用[PayPal 高级银行卡收款](./paypal-advanced-checkout.md)。其中记录了一项尚未解决的订单完成事务风险。

## 文档状态

| 文档 | 用途 | 当前状态 |
| --- | --- | --- |
| [PRD](./prd.md) | 产品行为和架构的长期依据，首页维护唯一的未完成事项清单 | 通用变体组合和完整交易链路待补齐；商品级 Color 筛选已实现、待端到端验收；上线验收包括 Netlify HTTPS、R2、Feeds、PayPal、订单邮件和商城 E2E；其他讨论项已暂缓 |
| [电商上线检查清单](./ecommerce-readiness-checklist.md) | 生产前人工走查与运营验收 | 多数功能已有代码；端到端验收、外部账号配置和运营决策仍需逐项记录 |
| [Commerce 配置指南](./commerce-setup.md) | 配置支付、配送、商品、Feed、订单和折扣 | 操作说明；PayPal 变量和 Card Fields 的细节以专项文档为准 |
| [政策与运费维护](./store-policies.md) | Markdown 政策、JSON 运费、Admin 只读预览、GMC 配置核对 | 核心页面与配送规则随仓库部署；旧条款适用法律、退货安排和发货地仍待运营核对 |
| [数据库迁移说明](./database-migrations.md) | Preview / Production 命令、dev 基线、本次两项 schema 升级与上线顺序 | Production 只读状态核对显示登记的 16 项 migration 均已执行；业务 E2E 仍按 PRD 验收，不导入正式客户或订单到 dev |
| [数据库流量维护](./database-traffic.md) | 公开缓存、后台精简查询、部署后观察 Neon 用量与缓存命中 | 已增加共享目录缓存和保存失效；生产实际用量需在 Neon 额度恢复及部署后观察 |
| [额度耗尽自动切换评估](./quota-failover-assessment.md) | Neon / Netlify 额度不足时的备份、预警、降级与切换方案对比 | 评估完成，结论为不做全自动 failover；备份、预警、一键切库尚未实施 |
| [顾客与订单迁移](./customer-order-migration.md) | 顾客登录、旧密码兼容、历史数据导入及部署顺序 | 备份内 1 个顾客和 10 笔订单已导入；用户确认无需补迁移。顾客可直接用旧密码登录并自动升级哈希，无需强制重设密码 |
| [1688 供应商铺货](./supplier-import-1688.md) | 供应商货源模板、批量导入接口、插件抓取、批次淘汰与代发回填 | 方案待确认，未实现；默认所有供应商为 1688 店铺，微信相册仅作备注 |
| [商品工作台连接](./inventory-sync.md) | 本地商品工作台读取商品快照并经确认后同步商品／SKU 状态 | 接口代码已加入；密钥配置与各部署环境的端到端验收尚未执行 |
| [PayPal 高级银行卡收款](./paypal-advanced-checkout.md) | Card Fields 部署配置、支付流程、联调测试和风险 | Sandbox 单笔端到端付款通过；Production Live 配置和部署完成，Card Fields 关闭；Live Webhook 与订单链路尚待真实付款验证，订单、优惠次数与库存更新仍有非原子事务风险 |
| [Google Analytics 4 接入](./google-analytics.md) | GA4 环境变量、自动 page_view、电商事件和验证步骤 | 代码与衡量 ID 已配置；待 Netlify 额度恢复后部署，并完成 Realtime / DebugView 验证 |
| [GA4、邮件与 Pinterest 上线记录](./release-ga-email.md) | 本轮范围、环境变量、一次部署步骤和验收清单 | 代码与本地验证完成；生产 503 待额度恢复，尚未部署和线上验收 |

## 标记说明

- **已实现**：代码或配置已具备；不代表已通过生产验收。
- **待实现**：缺少代码或流程，尚不能按预期使用。
- **待端到端验证**：主要代码已具备，需要在指定环境完整操作并记录结果。
- **待讨论**：产品或运营规则尚未决定。
- **待核验**：文档里仍是未完成项，但当前环境状态还没有证据。

验收记录写入对应文档；长期未完成事项继续保留在 PRD 首页，避免在多份文档维护重复的待办清单。
