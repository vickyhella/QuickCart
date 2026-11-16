# Netlify 部署与预览环境

## 当前配置

| 设置 | 值 | 含义 |
| --- | --- | --- |
| Production branch | `main` | 只有 `main` 的提交会部署 |
| Branch deploys | Deploy only the production branch | 其他分支不再生成部署 |
| Deploy Previews | Don't deploy pull requests | PR 不再生成 `deploy-preview-*` 地址 |

这样配置是为了控制额度：每个分支部署和预览地址都是可公开访问的独立站点，访问会计入同一账号的 web requests、bandwidth 和 Functions compute。Netlify 会给预览加 `X-Robots-Tag: noindex`，但这只影响收录，不阻止扫描器和爬虫访问。

## 现在如何验证预览环境

不依赖 Netlify 构建，本地即可使用预览配置：

1. 准备 `.env.netlify-dev`（保存 `*_PREVIEW` 值，已被 Git 忽略）。
2. 启动时指定预览环境：`QUICKCART_ENVIRONMENT=preview npm run dev`。
3. 检查 / 执行预览库 migration：`npm run migrate:preview -- status`，确认后 `npm run migrate:preview -- apply`。

预览用的 Neon / R2 和 `*_PREVIEW` 变量保留在 Netlify 环境变量中，不需要删除；关闭的只是自动部署。

## 临时恢复预览部署

确实需要在线预览时：

1. Netlify → 项目 `ginnynana` → **Project configuration → Build & deploy → Branches and deploy contexts**。
2. **Branch deploys** 改为 `Let me add individual branches`，只勾选 `dev`，不要选 All branches。
3. **Deploy Previews** 保持 `Don't deploy pull requests`；只有确实需要 PR 预览时才临时改为 `Any pull request…`。
4. 保存后推送 `dev` 分支生成预览地址。用完把 Branch deploys 改回 `Deploy only the production branch`，并在 **Deploys** 列表删除不再需要的预览部署。

界面文案可能随 Netlify 改版调整，入口关键词是 **Branches and deploy contexts**。

## 注意

- 已存在的预览部署不会因关闭设置自动下线，需要在 Deploys 列表手动删除。
- 关闭预览后，[数据库迁移](./database-migrations.md) 的 Preview 步骤只能在本地执行，不能再靠部署 `dev` 触发。
- 预览部署与生产部署共用同一账号额度；只部署 `main` 时，构建分钟数也只来自生产分支。
