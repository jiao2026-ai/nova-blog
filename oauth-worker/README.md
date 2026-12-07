# NOVA OAuth Worker

一个运行在 Cloudflare Workers 上的 GitHub OAuth 2.0 授权代理。它负责把 GitHub 的授权码换成 access token，再把最小化的用户资料和一枚 HMAC 签名的会话令牌返回给博客。**GitHub access token 不会进入浏览器。**

## 为什么需要它

GitHub 的 `/login/oauth/access_token` 接口不返回 CORS 头，纯静态页面无法安全地完成授权码交换。把 `client_secret` 写进前端也会导致密钥泄露。因此需要一个很小的服务端中转。

## 1. 创建 GitHub OAuth App

打开 GitHub → Settings → Developer settings → OAuth Apps → **New OAuth App**：

| 字段 | 值 |
| --- | --- |
| Application name | `NOVA Digital Garden` |
| Homepage URL | `https://<你的用户名>.github.io/tech-blog/` |
| Authorization callback URL | `https://<你的用户名>.github.io/tech-blog/oauth-callback.html` |

创建后记下 **Client ID**，并生成 **Client secret**。

> 本地预览时可以把 callback 临时改为 `http://localhost:8080/oauth-callback.html`，但一个 OAuth App 只能有一个回调地址。更推荐先部署 Pages，再创建正式 App。

## 2. 部署 Worker

需要 Node.js 18+ 和 Cloudflare 账号（免费计划即可）。

```bash
cd oauth-worker
npx wrangler login
npx wrangler secret put GITHUB_CLIENT_ID
npx wrangler secret put GITHUB_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET   # 至少 32 位随机字符串
npx wrangler deploy
```

部署完成后会得到一个地址，例如：

```text
https://nova-oauth.<你的子域>.workers.dev
```

## 3. 配置

编辑 `oauth-worker/wrangler.toml`：

```toml
[vars]
ALLOWED_ORIGIN = "https://<你的用户名>.github.io"
REDIRECT_URI = "https://<你的用户名>.github.io/tech-blog/oauth-callback.html"
```

然后编辑根目录 `site.json`：

```json
"oauth": {
  "enabled": true,
  "clientId": "<GitHub Client ID>",
  "workerUrl": "https://nova-oauth.<你的子域>.workers.dev",
  "scope": "read:user",
  "callbackPath": "oauth-callback.html"
}
```

重新构建并推送：

```bash
python build.py
git add .
git commit -m "feat: enable GitHub OAuth"
git push
```

## 安全说明

- `GITHUB_CLIENT_SECRET` 只保存在 Worker Secret 中，不进入仓库、不进入前端。
- 使用 Authorization Code + PKCE（S256），并在服务端校验 `redirect_uri`。
- 前端只保存 `read:user` 范围得到的公开资料，以及 7 天有效的 HMAC 会话令牌。
- `ALLOWED_ORIGIN` 限制哪些站点可以调用 `/exchange`。
- 访客可以随时在 GitHub → Settings → Applications 中撤销授权。

## 本地测试

```bash
npx wrangler dev
```

把 `site.json` 的 `workerUrl` 指向 `http://localhost:8787`，用任意静态服务器预览：

```bash
python -m http.server 8080 --directory docs
```

回调地址需要与 GitHub OAuth App 中配置的完全一致。
