# Ginny Nana Pinterest 做法（2026-12）

## 现状判断
- 已有 `/api/pinterest/feed.xml`（Catalogs 商品源，已修价格币种与域名问题）和后台 OAuth + 排期发布。
- 公开发布仍需 Standard access（Trial 的 Pin 仅自己可见），需提交 OAuth + 发布演示视频。
- Netlify 定时发布函数处于移除状态，目前只有 Publish due now 或带 `CRON_SECRET` 手动调 `/api/cron/pinterest-publish`。
- 代码里没有 Pinterest Tag（`pintrk`），暂时不能用 Pinterest 端做转化归因。
- 发布 Pin 默认用商品主图，容易重复；Pinterest 现在更看重「同落地页的新图片/原创内容」，重复同图分发会衰减。

## 现在先做的 6 件事
1. **通权限**：完成 Pinterest Standard access 审核，确认 Business 账号、网站域名验证、Catalogs 抓取 0 error。
2. **装 Tag**：在 `app/layout` 或全局脚本接入 Pinterest Tag，并配置 `checkout`（GA4 已有事件可复用思路）；用 GA4 看 Pinterest 引流的 session / 转化。
3. **恢复定时发布**：配置 `CRON_SECRET` 并重新接回定时任务，保持每周稳定发布，而不是一次发很多。
4. **关键词与板子**：按核心需求建 Board（如 Press-on Nails、Short Almond Nails、Wedding Nail Ideas、Glue-on Nails Tutorial），Board 名称/描述写自然关键词；每个商品页锁定一个主关键词。
5. **Pin 内容**：标题写清款式/长度/形状/场景（25+ 字符），描述 200 字左右自然句，别堆 hashtag；主图 2:3、1000×1500，首屏有大字卖点；每条商品页准备 3–5 张不同构图的新 Pin（佩戴效果、上手对比、尺寸说明、教程视频），不要反复用同一张主图。
6. **内容比例**：每周 5–10 条 Pin = 商品图 + 佩戴/教程短视频（15–60 秒）+ 灵感/场景图；优先做高客单/高复购商品的变体 Pin。

## 30 / 60 / 90 天节奏
- 第 1–2 周：Standard 审核、Site 验证、Tag、Catalog、Board 重建、首批关键词与 10 张素材。
- 第 3–6 周：每周稳定 5–10 条 fresh Pin，短视频至少 1–2 条；记录每条 Pin 的保存/外链点击。
- 第 7–12 周：看 Pinterest Analytics 与 GA4，只放大有 save/click 的款式和构图，给爆款加新图；淘汰无效板子；考虑对已验证爆款做小额 Promote 测试。

## 怎么判断做好
- 早期只看趋势不看单条：weekly impressions / saves / outbound clicks / 站点 session 与订单。
- 新 Pin 一周没量是常态，持续 4 周以上再判断；不要频繁删改已发布 Pin。
- 所有 Pin 落地页与图片/标题一致，链接用 `https://ginnynana.com`，避免预览域名。
