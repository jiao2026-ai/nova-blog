# NOVA // Digital Garden

一个手写的科技风个人博客：深空黑、电光青、终端美学，没有前端框架，没有构建依赖，构建产物直接发布到 GitHub Pages。

![NOVA homepage](docs/assets/img/og-cover.png)

## 特性

- **纯静态**：HTML + CSS + 原生 JavaScript，零运行时依赖。
- **终端式首页**：粒子星场、轨道动画、终端自我介绍、滚动进度、自定义光标。
- **完整博客系统**：文章列表、分类筛选、全文搜索（`⌘K` / `Ctrl K`）、目录、阅读进度、代码复制、上一篇 / 下一篇、RSS、Sitemap。
- **深色 / 浅色主题**：跟随系统或手动切换，状态保存在本地。
- **GitHub 官方 OAuth**：Authorization Code + PKCE，配套 Cloudflare Worker 交换授权码；GitHub access token 不进入浏览器。
- **响应式**：桌面、平板、手机；尊重 `prefers-reduced-motion`。
- **SEO**：每篇文章的 JSON-LD、Open Graph、Twitter Card、canonical。

## 本地预览

需要 Python 3.9+（无第三方依赖）：

```bash
python build.py
python -m http.server 8080 --directory docs
```

打开 <http://localhost:8080>。

## 部署到 GitHub Pages

1. 在 GitHub 创建一个公开仓库，例如 `nova-blog`。
2. 推送代码：

```bash
git init
git add .
git commit -m "feat: launch NOVA digital garden"
git branch -M main
git remote add origin https://github.com/<你的用户名>/nova-blog.git
git push -u origin main
```

3. 打开仓库 **Settings → Pages**，Source 选择 **Deploy from a branch**，Branch 选择 `main`，目录选择 `/docs`，保存。
4. 等待 1–2 分钟，访问 `https://<你的用户名>.github.io/nova-blog/`。

如果仓库名是 `<你的用户名>.github.io`，站点会发布在根路径 `https://<你的用户名>.github.io/`。

## 配置

所有站点信息都在 `site.json`：

```json
{
  "site": {
    "name": "NOVA",
    "fullName": "NOVA",
    "role": "Creative Developer · AI Explorer",
    "url": "https://<你的用户名>.github.io/nova-blog/",
    "repo": "https://github.com/<你的用户名>",
    "email": "hello@example.com"
  }
}
```

修改后运行 `python build.py`，提交 `docs/` 的变更即可。

文章正文在 `content/posts/`，元数据在 `site.json` 的 `posts` 数组里。新增文章时复制一条元数据，并确保 `file` 与正文文件名一致。

## GitHub OAuth 登录

博客默认显示 GitHub 登录入口，但需要先部署 OAuth 代理才能完成真实授权。步骤见 [`oauth-worker/README.md`](oauth-worker/README.md)：

1. 创建 GitHub OAuth App，拿到 Client ID / Secret。
2. 部署 Cloudflare Worker，配置三个 Secret。
3. 在 `site.json` 中启用 `oauth`，填入 `clientId` 和 `workerUrl`。
4. 重新构建并推送。

登录后，访客的公开资料会显示在右上角；GitHub access token 只存在于 Worker 与 GitHub 之间。

## 目录结构

```text
.
├── site.json          # 站点、文章、项目、OAuth 配置
├── build.py           # 静态站点生成器（Python 标准库）
├── templates/         # base / home / post 模板
├── content/posts/     # 文章正文 HTML 片段
├── assets/            # CSS / JS / SVG
├── oauth-worker/      # Cloudflare Worker OAuth 代理
└── docs/              # 构建产物（GitHub Pages 发布目录）
```

## 设计说明

- 颜色：`#05070d` 深空黑、`#42f5ff` 电光青、`#a78bfa` 紫罗兰、`#b8ff5a` 荧光绿。
- 字体：系统无衬线 + `Cascadia Code`，不加载外部字体。
- 所有装饰性动画都可通过系统「减少动态效果」关闭。

## License

代码以 MIT License 发布；文章内容版权归作者所有。
