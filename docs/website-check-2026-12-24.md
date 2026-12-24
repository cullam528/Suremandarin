# SureMandarin 网站检查 | 2026-12-24

## 范围与结果

- 线上只读检查：www.suremandarin.com 原站点地图的 70 个公开页、robots.txt、canonical、hreflang、结构化数据是否能解析、真实 404；无错误和警告。Strapi 健康检查返回 204。
- 本地生产构建：另外检查 125 个不同的站内链接（含锚点）、21 个图片地址、中英文身份验证页和未登录时 12 个会员子页的跳转。未修改线上数据、收付款配置，未真实注册、调用外部授权登录或发邮件。
- 测试：前台 188 项，后台选定 48 项。使用模拟会话、模拟验证事件测试，不对线上用户尝试登录。
- 英文首页本地移动模拟，Lighthouse 12.8.2，单次基线与两次复测：性能 62 → 97 / 93，无障碍 91 → 100 / 100，SEO 92 → 100 / 100。传输量约 587 → 551 KB。最大内容绘制 4.4 → 2.6 / 3.2 秒。存在波动，非真实用户数据，不可推断排名或 AI 引用。登录页保持 noindex。
- 内容：每种语言 8 篇完整内置指南，另有 40 个旧示例选题。示例不进入收录目录，按旧链接访问时保留。发布新的中英文正式文章可优先替换示例，建议写真实课堂场景、例句、纠错原因及练习答案。
- 参考：[Google 生成式搜索优化指南](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)。以可见正文、准确实体关系及可抓取链接为主，llms.txt 仅为补充导航。

## 上线前与复查

所有前端实例应使用同一非空、非示例值的 CAPTCHA_SECRET。已移除仓库固定签名密钥；未配置时仅使用进程临时密钥，不能保证跨实例校验。生产环境变量未在本次读取或更改。工作区已有其他未发布修改，发布时需一并核对依赖和变更范围。上线后在 frontend 执行：

```sh
npm run seo:audit -- https://www.suremandarin.com --all
```

此命令会同时检查 llms.txt 及 12 条身份验证和账户路由。建议再用专用测试账户检查真实登录、找回密码、预约和表单通知；通过 Search Console 观察抓取及索引变化。

## 验证码图像

内置图像生成工具生成，等比例输出 WebP，800 × 320。原始提示词：

- [江南水乡](../frontend/public/images/captcha/jiangnan-v3.webp)：Use case: illustration-story. Premium Chinese travel illustration for a wide image-matching puzzle. A white stone moon bridge crossing a shimmering teal canal in a Jiangnan water town, whitewashed houses with charcoal tiled roofs, persimmon red lanterns along the waterfront, graceful willow branches. Soft luminous gouache, elegant clean silhouettes, rich layered details, subtle paper grain and crisp edges. Panoramic landscape, 2.5:1 ratio, 1600x640. Distinct landmarks and varied midtone shapes across the whole horizontal center line. Full bleed. No text, seals, borders, UI, puzzle pieces or cutouts.
- [长城](../frontend/public/images/captcha/great-wall-v3.webp)：Use case: illustration-story. Premium Chinese travel illustration for a wide image-matching puzzle. The Great Wall winding in graceful curves across jade and blue mountain ridges; a single iconic watchtower in the right third, apricot sunlight, cloud wisps in the valley, vermilion maples. Soft luminous gouache, elegant clean silhouettes, rich layered details, subtle paper grain and crisp edges. Panoramic landscape, 2.5:1 ratio, 1600x640. Distinct landmarks and varied midtone shapes across the whole horizontal center line. Full bleed. No text, seals, borders, UI, puzzle pieces or cutouts.
