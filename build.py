#!/usr/bin/env python3
"""Build the NOVA static blog into ./docs for GitHub Pages."""
from __future__ import annotations

import html
import json
import re
import shutil
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent
OUT = ROOT / "docs"
CONFIG = json.loads((ROOT / "site.json").read_text(encoding="utf-8"))
SITE = CONFIG["site"]
POSTS = CONFIG["posts"]
BASE_URL = SITE["url"].rstrip("/") + "/"
SITE_NAME = SITE["name"]


def esc(value: str) -> str:
    return html.escape(value, quote=True)


def canonical(path: str) -> str:
    return BASE_URL + path.lstrip("/")


def rel_href(href: str, root: str) -> str:
    if re.match(r"^(https?:|mailto:|tel:|#|/)", href):
        return href
    return root + href


def icon(name: str, cls: str = "") -> str:
    paths = {
        "github": '<path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.2c-3.2.7-3.88-1.36-3.88-1.36-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.18-1.49 3.14-1.18 3.14-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.7 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/>',
        "mail": '<path d="M3 5.5h18v13H3z"/><path d="m3 6 9 7 9-7"/>',
        "rss": '<path d="M5 19a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z"/><path d="M4 11a9 9 0 0 1 9 9M4 5a15 15 0 0 1 15 15"/>',
        "arrow": '<path d="M4 10h11M11 5l5 5-5 5"/>',
        "sun": '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
        "moon": '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"/>',
        "search": '<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>',
        "menu": '<path d="M4 7h16M4 12h16M4 17h16"/>',
        "close": '<path d="m5 5 14 14M19 5 5 19"/>',
        "external": '<path d="M9 5H5v14h14v-4M13 3h8v8M21 3l-9 9"/>',
        "copy": '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
        "spark": '<path d="m12 2 1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2Z"/>',
        "chevron": '<path d="m8 5 7 7-7 7"/>',
    }
    return f'<svg class="{cls}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">{paths[name]}</svg>'


def header(root: str, page: str) -> str:
    def nav(label: str, index: str, href: str, key: str) -> str:
        active = " is-active" if page == key else ""
        return f'<a class="nav-link{active}" href="{root}{href}"><span class="nav-index">{index}</span>{label}</a>'

    return f"""
<header class="site-header" id="siteHeader">
  <div class="header-inner container">
    <a class="brand" href="{root}index.html" aria-label="{SITE_NAME} 首页">
      <span class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none"><path d="M20 2.5 35.5 11.5v17L20 37.5 4.5 28.5v-17L20 2.5Z" stroke="currentColor" stroke-width="1.4"/><path d="M14.5 27V13.5L26 27V13.5" stroke="currentColor" stroke-width="1.8" stroke-linejoin="bevel"/><circle cx="20" cy="20" r="17.5" stroke="currentColor" stroke-width=".5" stroke-dasharray="1 5" opacity=".5"/></svg>
      </span>
      <span class="brand-type">{SITE_NAME}<span class="brand-slash">//</span><span class="brand-sub">LOG</span></span>
    </a>

    <nav class="site-nav" aria-label="主导航">
      {nav("首页", "01", "index.html", "home")}
      {nav("文章", "02", "index.html#writing", "writing")}
      {nav("项目", "03", "index.html#projects", "projects")}
      {nav("关于", "04", "index.html#about", "about")}
    </nav>

    <div class="header-actions">
      <button class="icon-btn search-trigger" type="button" data-search-open aria-label="搜索文章（Ctrl K）" title="搜索 / Ctrl K">
        {icon("search")}
        <span class="search-key">⌘K</span>
      </button>
      <button class="icon-btn theme-toggle" type="button" data-theme-toggle aria-label="切换深色 / 浅色主题" title="切换主题">
        <span class="theme-icon theme-sun">{icon("sun")}</span>
        <span class="theme-icon theme-moon">{icon("moon")}</span>
      </button>
      <div class="auth-slot" id="authSlot">
        <button class="btn btn-login" type="button" data-auth-open aria-haspopup="dialog" aria-controls="authModal">
          {icon("github", "btn-gh")}<span>GitHub 登录</span>
        </button>
      </div>
      <button class="menu-btn" type="button" aria-label="打开菜单" aria-expanded="false" aria-controls="mobileMenu" data-menu-toggle>
        <span></span><span></span>
      </button>
    </div>
  </div>
  <div class="header-line" aria-hidden="true"><span></span></div>
</header>

<div class="mobile-menu" id="mobileMenu" aria-hidden="true">
  <div class="mobile-menu-inner">
    <p class="mobile-kicker">NAVIGATION / 2026</p>
    <nav aria-label="移动端导航">
      <a href="{root}index.html"><span>01</span>首页</a>
      <a href="{root}index.html#writing"><span>02</span>文章</a>
      <a href="{root}index.html#projects"><span>03</span>项目</a>
      <a href="{root}index.html#about"><span>04</span>关于</a>
      <a href="{root}index.html#contact"><span>05</span>联系</a>
    </nav>
    <div class="mobile-menu-foot">
      <a href="{SITE['repo']}" target="_blank" rel="noopener noreferrer">GitHub {icon("external")}</a>
      <a href="mailto:{SITE['email']}">Email {icon("external")}</a>
    </div>
  </div>
</div>
"""


def footer(root: str) -> str:
    social = "".join(
        f'<a href="{esc(rel_href(s["href"], root))}" target="_blank" rel="noopener noreferrer">{icon(s["icon"])}<span>{s["label"]}</span></a>'
        for s in CONFIG["social"]
    )
    return f"""
<footer class="site-footer">
  <div class="container footer-top">
    <div class="footer-brand">
      <a class="brand" href="{root}index.html" aria-label="{SITE_NAME} 首页">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 40 40" fill="none"><path d="M20 2.5 35.5 11.5v17L20 37.5 4.5 28.5v-17L20 2.5Z" stroke="currentColor" stroke-width="1.4"/><path d="M14.5 27V13.5L26 27V13.5" stroke="currentColor" stroke-width="1.8" stroke-linejoin="bevel"/></svg>
        </span>
        <span class="brand-type">{SITE_NAME}<span class="brand-slash">//</span><span class="brand-sub">LOG</span></span>
      </a>
      <p>{SITE['footerNote']}<br>用代码记录，用文字思考。</p>
    </div>
    <div class="footer-col">
      <p class="footer-label">EXPLORE</p>
      <a href="{root}index.html">首页</a>
      <a href="{root}index.html#writing">文章</a>
      <a href="{root}index.html#projects">项目</a>
      <a href="{root}index.html#about">关于</a>
    </div>
    <div class="footer-col">
      <p class="footer-label">ELSEWHERE</p>
      {social}
    </div>
    <div class="footer-col footer-status">
      <p class="footer-label">SYSTEM</p>
      <span class="status-line"><i></i> All systems normal</span>
      <span>Last build / {datetime.now(timezone.utc).strftime('%Y.%m.%d')}</span>
      <span>{SITE['location']} · {SITE['timezone']}</span>
    </div>
  </div>
  <div class="container footer-bottom">
    <span>© {datetime.now().year} {SITE_NAME}. CODE &amp; COURAGE.</span>
    <span class="footer-center">DESIGNED &amp; BUILT WITH CURIOSITY</span>
    <span>POWERED BY <a href="https://pages.github.com/" target="_blank" rel="noopener noreferrer">GITHUB PAGES</a></span>
  </div>
</footer>
"""


def overlays(root: str) -> str:
    return f"""
<div class="search-overlay" id="searchOverlay" role="dialog" aria-modal="true" aria-labelledby="searchTitle" hidden>
  <div class="search-panel">
    <div class="search-head">
      <span id="searchTitle">SEARCH // 索引</span>
      <button type="button" class="search-close" data-search-close>ESC</button>
    </div>
    <div class="search-input-wrap">
      {icon("search")}
      <input id="searchInput" type="search" placeholder="搜索文章、标签或关键词…" autocomplete="off" spellcheck="false" aria-label="搜索关键词">
    </div>
    <div class="search-results" id="searchResults">
      <p class="search-empty">输入关键词开始检索。试试「Agent」「WebGPU」「设计系统」。</p>
    </div>
    <div class="search-foot">
      <span><kbd>↑</kbd><kbd>↓</kbd> 选择</span>
      <span><kbd>↵</kbd> 打开</span>
      <span><kbd>esc</kbd> 关闭</span>
      <span class="search-count" id="searchCount"></span>
    </div>
  </div>
</div>

<div class="modal" id="authModal" role="dialog" aria-modal="true" aria-labelledby="authTitle" hidden>
  <div class="modal-backdrop" data-auth-close></div>
  <div class="modal-card auth-card">
    <button class="modal-close" type="button" data-auth-close aria-label="关闭">{icon("close")}</button>
    <div class="auth-card-head">
      <span class="auth-mark">{icon("github")}</span>
      <div>
        <p class="section-kicker">IDENTITY LAYER / OAUTH 2.0</p>
        <h2 id="authTitle">使用 GitHub 登录</h2>
      </div>
    </div>
    <div id="authModalBody">
      <p class="auth-desc">通过 GitHub 官方 OAuth 网页授权验证身份。我们只会读取你的公开资料，不会访问你的仓库或代码。</p>
      <div class="auth-scopes">
        <span>{icon("spark")} read:user</span>
        <span>公开资料</span>
        <span>随时可撤销</span>
      </div>
      <button class="btn btn-primary btn-block" type="button" data-auth-login>
        {icon("github")} 继续前往 GitHub
      </button>
      <p class="auth-fine">授权后将返回本站。登录状态仅保存在当前浏览器。</p>
    </div>
  </div>
</div>
"""


def post_card(post: dict, root: str, featured: bool = False) -> str:
    tags = "".join(f"<span>{esc(t)}</span>" for t in post["tags"])
    cls = "post-card is-featured" if featured else "post-card"
    return f"""
<article class="{cls}" data-group="{post_group(post)}">
  <a class="post-card-media cover-{post['cover']}" href="{root}posts/{post['file']}" aria-label="阅读：{esc(post['title'])}">
    <span class="cover-grid" aria-hidden="true"></span>
    <span class="cover-orb" aria-hidden="true"></span>
    <span class="cover-index" aria-hidden="true">{post['number']}</span>
    <span class="cover-label">{esc(post['category'])}</span>
    <span class="cover-arrow" aria-hidden="true">{icon("external")}</span>
  </a>
  <div class="post-card-body">
    <div class="post-card-meta"><span>{post['displayDate']}</span><span>{post['readTime']}</span></div>
    <h3><a href="{root}posts/{post['file']}">{esc(post['title'])}</a></h3>
    <p>{esc(post['excerpt'])}</p>
    <div class="post-card-foot">
      <div class="post-tags">{tags}</div>
      <a class="read-link" href="{root}posts/{post['file']}" aria-label="阅读全文">阅读 <span aria-hidden="true">↗</span></a>
    </div>
  </div>
</article>
"""


def post_row(post: dict, root: str) -> str:
    tags = " · ".join(post["tags"])
    return f"""
<a class="post-row" href="{root}posts/{post['file']}" data-group="{post_group(post)}" data-search="{esc((post['title'] + ' ' + post['excerpt'] + ' ' + ' '.join(post['tags'])).lower())}">
  <span class="post-row-index">{post['number']}</span>
  <span class="post-row-main">
    <span class="post-row-category">{esc(post['category'])}</span>
    <strong>{esc(post['title'])}</strong>
    <span class="post-row-excerpt">{esc(post['excerpt'])}</span>
  </span>
  <span class="post-row-meta"><span>{post['displayDate']}</span><span>{post['readTime']}</span><span class="post-row-tags">{esc(tags)}</span></span>
  <span class="post-row-arrow" aria-hidden="true">↗</span>
</a>
"""


def post_group(post: dict) -> str:
    category = post["category"]
    if "AI" in category:
        return "ai"
    if "前端" in category:
        return "frontend"
    if "工程" in category:
        return "engineering"
    if "设计" in category:
        return "design"
    if "开源" in category:
        return "opensource"
    return "life"


def build_stats() -> str:
    return "".join(
        f'<div class="stat"><span class="stat-value">{esc(s["value"])}</span><span class="stat-label">{esc(s["label"])}</span><span class="stat-en">{esc(s["en"])}</span></div>'
        for s in CONFIG["stats"]
    )


def build_marquee() -> str:
    items = "".join(f'<span>{esc(s)}</span><i aria-hidden="true">✦</i>' for s in CONFIG["stack"])
    return f'<div class="marquee-item">{items}</div>'


def build_projects() -> str:
    cards = []
    for i, p in enumerate(CONFIG["projects"], 1):
        meta = "".join(f"<li>{esc(m)}</li>" for m in p["meta"])
        cards.append(f"""
<article class="project-card accent-{p['accent']}">
  <div class="project-top"><span class="project-tag">{esc(p['tag'])}</span><span class="project-num">P.0{i}</span></div>
  <div class="project-visual" aria-hidden="true"><span class="pv-grid"></span><span class="pv-orb"></span><span class="pv-code">{'◈' if i == 1 else ('⌘' if i == 2 else '⬡')}</span><span class="pv-value">{'42' if i == 1 else ('300' if i == 2 else '8ms')}</span></div>
  <h3>{esc(p['name'])}</h3>
  <p>{esc(p['description'])}</p>
  <ul class="project-meta">{meta}</ul>
  <a class="project-link" href="{esc(p['link'])}" target="_blank" rel="noopener noreferrer">查看项目 <span aria-hidden="true">↗</span></a>
</article>""")
    return "".join(cards)


def build_now() -> str:
    return "".join(
        f'<div class="now-item"><span class="now-label">{esc(n["label"])}</span><p>{esc(n["value"])}</p><span class="now-line" aria-hidden="true"></span></div>'
        for n in CONFIG["now"]
    )


def build_skill_chips() -> str:
    skills = ["TypeScript", "React / Next.js", "WebGPU / Three.js", "Python", "LLM Agent", "Design Systems", "Edge Runtime", "Rust"]
    return "".join(f'<span>{esc(s)}</span>' for s in skills)


def build_contact_socials() -> str:
    return "".join(
        f'<a href="{esc(s["href"])}" target="_blank" rel="noopener noreferrer">{icon(s["icon"])}{esc(s["label"])}</a>'
        for s in CONFIG["social"]
    )


def build_filters() -> str:
    filters = [
        ("all", "全部"),
        ("ai", "AI / Agent"),
        ("frontend", "前端"),
        ("engineering", "工程"),
        ("design", "设计"),
        ("opensource", "开源"),
        ("life", "随笔"),
    ]
    out = []
    for i, (key, label) in enumerate(filters):
        active = " is-active" if i == 0 else ""
        out.append(f'<button class="filter{active}" type="button" data-filter="{key}" aria-pressed="{"true" if i == 0 else "false"}">{label}<span>{len(POSTS) if key == "all" else sum(1 for p in POSTS if post_group(p) == key)}</span></button>')
    return "".join(out)


def build_toc(body: str) -> str:
    headings = re.findall(r'<h2 id="([^"]+)">(.*?)</h2>', body, flags=re.S)
    if not headings:
        return '<p class="toc-empty">暂无目录</p>'
    return "".join(
        f'<a href="#{hid}"><span>{i:02d}</span>{re.sub(r"<[^>]+>", "", label).strip()}</a>'
        for i, (hid, label) in enumerate(headings, 1)
    )


def build_pagination(index: int) -> str:
    prev_post = POSTS[index - 1] if index > 0 else None
    next_post = POSTS[index + 1] if index + 1 < len(POSTS) else None
    parts = []
    if prev_post:
        parts.append(f'<a class="pagination-link prev" href="{prev_post["file"]}"><span class="pagination-dir">← PREV</span><strong>{esc(prev_post["title"])}</strong></a>')
    else:
        parts.append('<span class="pagination-empty"></span>')
    if next_post:
        parts.append(f'<a class="pagination-link next" href="{next_post["file"]}"><span class="pagination-dir">NEXT →</span><strong>{esc(next_post["title"])}</strong></a>')
    else:
        parts.append('<span class="pagination-empty"></span>')
    return "".join(parts)


def build_comments() -> str:
    g = SITE.get("giscus", {})
    if g.get("enabled") and g.get("repo") and g.get("repoId"):
        attrs = {
            "src": "https://giscus.app/client.js",
            "data-repo": g["repo"],
            "data-repo-id": g["repoId"],
            "data-category": g.get("category", "Announcements"),
            "data-category-id": g.get("categoryId", ""),
            "data-mapping": g.get("mapping", "pathname"),
            "data-strict": "0",
            "data-reactions-enabled": g.get("reactionsEnabled", "1"),
            "data-emit-metadata": "0",
            "data-input-position": g.get("inputPosition", "top"),
            "data-theme": "transparent_dark",
            "data-lang": g.get("lang", "zh-CN"),
            "crossorigin": "anonymous",
            "async": "",
        }
        attr_str = " ".join(f'{k}="{esc(str(v))}"' for k, v in attrs.items())
        return f'<div class="giscus-wrap"><script {attr_str}></script></div>'
    return f"""
<div class="comments-placeholder">
  <div class="comments-terminal">
    <div class="comments-terminal-bar"><span>guestbook.log</span><span>● ● ●</span></div>
    <p><span class="prompt">$</span> connect --via github</p>
    <p class="dim">// GitHub Discussions 评论区正在接入</p>
    <p class="dim">// 你也可以直接到 GitHub 继续交流</p>
    <a class="btn btn-outline" href="{esc(SITE['repo'])}" target="_blank" rel="noopener noreferrer">{icon("github")} 打开 GitHub <span aria-hidden="true">↗</span></a>
  </div>
  <p class="comments-note">评论由 GitHub 官方 OAuth 授权提供身份。你的公开用户名与头像会显示在评论区。</p>
</div>
"""


def json_ld_home() -> str:
    data = {
        "@context": "https://schema.org",
        "@type": "WebSite",
        "name": f"{SITE_NAME} // Digital Garden",
        "url": BASE_URL,
        "description": SITE["description"],
        "author": {
            "@type": "Person",
            "name": SITE["fullName"],
            "url": SITE["repo"],
            "jobTitle": SITE["role"],
        },
    }
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False) + "</script>"


def json_ld_post(post: dict) -> str:
    data = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": post["title"],
        "description": post["excerpt"],
        "datePublished": post["date"],
        "dateModified": post["date"],
        "author": {"@type": "Person", "name": SITE["fullName"], "url": SITE["repo"]},
        "publisher": {"@type": "Person", "name": SITE["fullName"]},
        "mainEntityOfPage": canonical(f"posts/{post['file']}"),
        "image": canonical("assets/img/og-cover.png"),
        "keywords": ", ".join(post["tags"]),
        "inLanguage": "zh-CN",
    }
    return '<script type="application/ld+json">' + json.dumps(data, ensure_ascii=False) + "</script>"


def render_base(
    *,
    title: str,
    description: str,
    content: str,
    root: str,
    page: str,
    path: str,
    body_class: str = "",
    og_type: str = "website",
    seo: str = "",
) -> str:
    base = (ROOT / "templates" / "base.html").read_text(encoding="utf-8")
    replacements = {
        "{{TITLE}}": esc(title),
        "{{DESCRIPTION}}": esc(description),
        "{{NAME}}": esc(SITE["fullName"]),
        "{{CANONICAL}}": canonical(path),
        "{{OG_TYPE}}": og_type,
        "{{SITE_NAME}}": esc(SITE_NAME),
        "{{OG_IMAGE}}": canonical("assets/img/og-cover.png"),
        "{{ROOT}}": root,
        "{{BODY_CLASS}}": body_class,
        "{{PAGE}}": page,
        "{{SEO}}": seo,
        "{{HEADER}}": header(root, page),
        "{{CONTENT}}": content,
        "{{FOOTER}}": footer(root),
        "{{OVERLAYS}}": overlays(root),
    }
    for key, value in replacements.items():
        base = base.replace(key, value)
    return base


def build_home() -> str:
    template = (ROOT / "templates" / "home.html").read_text(encoding="utf-8")
    featured = "".join(post_card(p, "", True) for p in POSTS if p["featured"])
    rows = "".join(post_row(p, "") for p in POSTS)
    replacements = {
        "{{NAME}}": esc(SITE["fullName"]),
        "{{ROLE}}": esc(SITE["role"]),
        "{{GITHUB_URL}}": esc(SITE["repo"]),
        "{{LOCATION}}": esc(SITE["location"]),
        "{{TIMEZONE}}": esc(SITE["timezone"]),
        "{{EMAIL}}": esc(SITE["email"]),
        "{{STATS}}": build_stats(),
        "{{MARQUEE}}": build_marquee(),
        "{{FEATURED}}": featured,
        "{{FILTERS}}": build_filters(),
        "{{POST_ROWS}}": rows,
        "{{POST_COUNT}}": str(len(POSTS)),
        "{{PROJECTS}}": build_projects(),
        "{{AVATAR}}": esc(SITE["avatar"]),
        "{{SKILL_CHIPS}}": build_skill_chips(),
        "{{NOW}}": build_now(),
        "{{CONTACT_SOCIALS}}": build_contact_socials(),
    }
    for key, value in replacements.items():
        template = template.replace(key, value)
    return render_base(
        title=f"{SITE_NAME} // {SITE['tagline']}",
        description=SITE["description"],
        content=template,
        root="",
        page="home",
        path="",
        body_class="home",
        seo=json_ld_home(),
    )


def build_post(post: dict, index: int) -> str:
    template = (ROOT / "templates" / "post.html").read_text(encoding="utf-8")
    body = (ROOT / "content" / "posts" / post["file"]).read_text(encoding="utf-8")
    cover_words = {
        "agent": "AGENT",
        "webgpu": "GPU",
        "edge": "EDGE",
        "design": "SYSTEM",
        "opensource": "OPEN",
        "garden": "GARDEN",
    }
    tags = "".join(f"<span>{esc(t)}</span>" for t in post["tags"])
    replacements = {
        "{{ROOT}}": "../",
        "{{AVATAR}}": esc(SITE["avatar"]),
        "{{NAME}}": esc(SITE["fullName"]),
        "{{ROLE}}": esc(SITE["role"]),
        "{{CATEGORY}}": esc(post["category"]),
        "{{DISPLAY_DATE}}": post["displayDate"],
        "{{READ_TIME}}": post["readTime"],
        "{{TITLE}}": esc(post["title"]),
        "{{EXCERPT}}": esc(post["excerpt"]),
        "{{TAGS}}": tags,
        "{{COVER}}": post["cover"],
        "{{NUMBER}}": post["number"],
        "{{COVER_WORD}}": cover_words.get(post["cover"], "JOURNAL"),
        "{{TOC}}": build_toc(body),
        "{{BODY}}": body,
        "{{GITHUB_URL}}": esc(SITE["repo"]),
        "{{PAGINATION}}": build_pagination(index),
        "{{COMMENTS}}": build_comments(),
    }
    for key, value in replacements.items():
        template = template.replace(key, value)
    return render_base(
        title=f"{post['title']} // {SITE_NAME}",
        description=post["excerpt"],
        content=template,
        root="../",
        page="writing",
        path=f"posts/{post['file']}",
        body_class="post",
        og_type="article",
        seo=json_ld_post(post),
    )


def build_404() -> str:
    content = """
<section class="not-found container">
  <div class="nf-terminal">
    <div class="terminal-bar"><span class="dots"><i></i><i></i><i></i></span><span class="terminal-title">404.sys</span><span class="terminal-badge">ERR</span></div>
    <div class="nf-body">
      <p class="nf-code">404</p>
      <p class="nf-line"><span class="prompt">$</span> locate requested_page</p>
      <p class="nf-line out error">[err] signal lost — page not found</p>
      <p class="nf-line"><span class="prompt">$</span> cd /home</p>
      <a class="btn btn-primary" href="{BASE_URL}">返回首页 <span aria-hidden="true">↗</span></a>
    </div>
  </div>
</section>
"""
    return render_base(
        title=f"404 // {SITE_NAME}",
        description="信号丢失，页面未找到。",
        content=content,
        root=BASE_URL,
        page="404",
        path="404.html",
        body_class="error-page",
    )


def build_callback() -> str:
    return f"""<!doctype html>
<html lang="zh-CN" data-theme="dark">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex">
  <title>GitHub 授权中 // {esc(SITE_NAME)}</title>
  <link rel="stylesheet" href="assets/css/main.css">
  <style>
    .callback-page {{ min-height: 100vh; display: grid; place-items: center; padding: 24px; }}
    .callback-card {{ width: min(560px, 100%); border: 1px solid var(--line); background: var(--surface); padding: 36px; position: relative; }}
    .callback-card h1 {{ font-size: clamp(1.6rem, 4vw, 2.2rem); margin: 18px 0 12px; }}
    .callback-card p {{ color: var(--muted); line-height: 1.8; }}
    .callback-status {{ margin-top: 24px; font-family: var(--mono); font-size: .8rem; color: var(--cyan); }}
    .callback-card .btn {{ margin-top: 26px; }}
    .callback-spinner {{ width: 42px; height: 42px; border: 2px solid var(--line); border-top-color: var(--cyan); border-radius: 50%; animation: spin 1s linear infinite; }}
    @keyframes spin {{ to {{ transform: rotate(360deg); }} }}
  </style>
</head>
<body class="callback-page">
  <main class="callback-card">
    <div class="callback-spinner" id="spinner" aria-hidden="true"></div>
    <p class="section-kicker">OAUTH 2.0 / CALLBACK</p>
    <h1 id="callbackTitle">正在验证 GitHub 授权…</h1>
    <p id="callbackMessage">请不要关闭这个窗口。授权码只会在服务器之间交换，不会暴露在浏览器中。</p>
    <p class="callback-status" id="callbackStatus">[ .. ] waiting for github</p>
    <a class="btn btn-outline" id="callbackBack" href="index.html" hidden>返回首页 <span aria-hidden="true">↗</span></a>
  </main>
  <script src="assets/js/config.js"></script>
  <script src="assets/js/oauth.js"></script>
  <script>
    window.addEventListener('DOMContentLoaded', function () {{
      if (window.NOVAOAuth) window.NOVAOAuth.handleCallback();
    }});
  </script>
</body>
</html>
"""


def write_assets() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for child in OUT.iterdir():
        if child.is_dir():
            shutil.rmtree(child, ignore_errors=True)
        else:
            try:
                child.unlink()
            except PermissionError:
                pass
    shutil.copytree(ROOT / "assets", OUT / "assets", dirs_exist_ok=True)


def write_generated_js() -> None:
    config = {
        "site": {
            "name": SITE["name"],
            "fullName": SITE["fullName"],
            "role": SITE["role"],
            "url": BASE_URL,
            "repo": SITE["repo"],
            "email": SITE["email"],
        },
        "oauth": SITE.get("oauth", {}),
        "giscus": SITE.get("giscus", {}),
    }
    (OUT / "assets" / "js" / "config.js").write_text(
        "window.NOVA_CONFIG = " + json.dumps(config, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )
    posts_js = [
        {
            "slug": p["slug"],
            "title": p["title"],
            "excerpt": p["excerpt"],
            "category": p["category"],
            "tags": p["tags"],
            "date": p["date"],
            "displayDate": p["displayDate"],
            "readTime": p["readTime"],
            "cover": p["cover"],
            "url": f"posts/{p['file']}",
        }
        for p in POSTS
    ]
    (OUT / "assets" / "js" / "posts.js").write_text(
        "window.NOVA_POSTS = " + json.dumps(posts_js, ensure_ascii=False, indent=2) + ";\n",
        encoding="utf-8",
    )


def write_feed() -> None:
    items = []
    for p in POSTS:
        items.append(f"""
    <item>
      <title>{esc(p['title'])}</title>
      <link>{canonical(f"posts/{p['file']}")}</link>
      <guid isPermaLink="true">{canonical(f"posts/{p['file']}")}</guid>
      <pubDate>{datetime.strptime(p['date'], '%Y-%m-%d').strftime('%a, %d %b %Y 00:00:00 +0800')}</pubDate>
      <category>{esc(p['category'])}</category>
      <description>{esc(p['excerpt'])}</description>
    </item>""")
    feed = f"""<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>{esc(SITE_NAME)} // Digital Garden</title>
    <link>{BASE_URL}</link>
    <description>{esc(SITE['description'])}</description>
    <language>zh-CN</language>
    <lastBuildDate>{datetime.now(timezone.utc).strftime('%a, %d %b %Y %H:%M:%S +0000')}</lastBuildDate>
    <atom:link href="{canonical('feed.xml')}" rel="self" type="application/rss+xml"/>
    {''.join(items)}
  </channel>
</rss>
"""
    (OUT / "feed.xml").write_text(feed, encoding="utf-8")


def write_sitemap() -> None:
    urls = [BASE_URL] + [canonical(f"posts/{p['file']}") for p in POSTS]
    body = "".join(f"  <url><loc>{u}</loc><lastmod>{datetime.now().strftime('%Y-%m-%d')}</lastmod></url>\n" for u in urls)
    (OUT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + "</urlset>\n",
        encoding="utf-8",
    )


def write_misc() -> None:
    (OUT / ".nojekyll").write_text("", encoding="utf-8")
    (OUT / "robots.txt").write_text(f"User-agent: *\nAllow: /\nSitemap: {canonical('sitemap.xml')}\n", encoding="utf-8")
    manifest = {
        "name": f"{SITE_NAME} // Digital Garden",
        "short_name": SITE_NAME,
        "description": SITE["description"],
        "start_url": "./",
        "display": "standalone",
        "background_color": "#05070d",
        "theme_color": "#05070d",
        "icons": [{"src": "assets/img/favicon.svg", "sizes": "any", "type": "image/svg+xml", "purpose": "any"}],
    }
    (OUT / "manifest.webmanifest").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    (OUT / "404.html").write_text(build_404(), encoding="utf-8")
    (OUT / "oauth-callback.html").write_text(build_callback(), encoding="utf-8")


def main() -> None:
    write_assets()
    (OUT / "posts").mkdir(parents=True, exist_ok=True)
    (OUT / "index.html").write_text(build_home(), encoding="utf-8")
    for i, post in enumerate(POSTS):
        (OUT / "posts" / post["file"]).write_text(build_post(post, i), encoding="utf-8")
    write_generated_js()
    write_feed()
    write_sitemap()
    write_misc()
    print(f"Built {len(POSTS) + 1} pages into {OUT}")


if __name__ == "__main__":
    main()
