/* ============================================================
   NOVA // GitHub OAuth 2.0 (Authorization Code + PKCE)
   No GitHub access token is ever stored in the browser.
   ============================================================ */
(function () {
  'use strict';

  var cfg = (window.NOVA_CONFIG || {});
  var oauth = cfg.oauth || {};
  var SESSION_KEY = 'nova_gh_session';
  var STATE_KEY = 'nova_oauth_state';
  var doc = document;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function on(el, evt, fn, opts) { if (el) el.addEventListener(evt, fn, opts); }
  function toast(msg, isError) { if (window.NOVA && window.NOVA.toast) window.NOVA.toast(msg, isError); }

  function siteRoot() {
    var root = doc.body ? (doc.body.getAttribute('data-root') || '') : '';
    return root;
  }

  function callbackUrl() {
    var path = oauth.callbackPath || 'oauth-callback.html';
    return new URL(siteRoot() + path, window.location.href).href;
  }

  function workerBase() {
    return String(oauth.workerUrl || '').replace(/\/+$/, '');
  }

  function isConfigured() {
    return !!(oauth.enabled && oauth.clientId && workerBase());
  }

  /* ---------- crypto helpers ---------- */
  function b64url(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function randomString(len) {
    var bytes = new Uint8Array(len);
    crypto.getRandomValues(bytes);
    return b64url(bytes);
  }
  async function sha256(input) {
    var data = new TextEncoder().encode(input);
    var digest = await crypto.subtle.digest('SHA-256', data);
    return b64url(new Uint8Array(digest));
  }

  /* ---------- session ---------- */
  function decodePayload(token) {
    try {
      var part = String(token).split('.')[0];
      var padded = part.replace(/-/g, '+').replace(/_/g, '/');
      padded += '='.repeat((4 - (padded.length % 4)) % 4);
      return JSON.parse(decodeURIComponent(escape(atob(padded))));
    } catch (e) {
      return null;
    }
  }

  function getSession() {
    try {
      var raw = localStorage.getItem(SESSION_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !data.session || !data.user) return null;
      var payload = decodePayload(data.session);
      if (!payload || !payload.exp || payload.exp * 1000 < Date.now()) {
        localStorage.removeItem(SESSION_KEY);
        return null;
      }
      return data;
    } catch (e) {
      return null;
    }
  }

  function setSession(data) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(data)); } catch (e) {}
  }

  function clearSession() {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }

  /* ---------- login ---------- */
  async function beginLogin() {
    if (!isConfigured()) {
      openModal();
      return;
    }
    try {
      var state = randomString(24);
      var verifier = randomString(48);
      var challenge = await sha256(verifier);
      var redirect = callbackUrl();
      sessionStorage.setItem(STATE_KEY, JSON.stringify({
        state: state,
        verifier: verifier,
        redirectUri: redirect,
        createdAt: Date.now()
      }));
      var url = new URL('https://github.com/login/oauth/authorize');
      url.searchParams.set('client_id', oauth.clientId);
      url.searchParams.set('redirect_uri', redirect);
      url.searchParams.set('scope', oauth.scope || 'read:user');
      url.searchParams.set('state', state);
      url.searchParams.set('code_challenge', challenge);
      url.searchParams.set('code_challenge_method', 'S256');
      url.searchParams.set('allow_signup', 'true');
      window.location.assign(url.href);
    } catch (e) {
      toast('无法发起 GitHub 授权，请稍后重试。', true);
    }
  }

  function logout() {
    clearSession();
    renderSlot();
    closeModal();
    toast('已退出 GitHub 登录。');
  }

  /* ---------- modal ---------- */
  var modal = $('#authModal');
  var modalBody = $('#authModalBody');

  function modalTemplateGuest() {
    if (!isConfigured()) {
      return '' +
        '<p class="auth-desc">这个站点已经预留了 GitHub 官方 OAuth 入口，但站长还没有连接 OAuth 后端。配置完成后，访客即可通过 GitHub 授权登录。</p>' +
        '<div class="auth-note"><strong>站长配置：</strong>在 <code>site.json</code> 中启用 <code>oauth</code>，部署 <code>oauth-worker</code>，然后重新构建。完整步骤见仓库中的 <code>oauth-worker/README.md</code>。</div>' +
        '<div class="auth-scopes"><span>read:user</span><span>不读取私有仓库</span><span>可随时撤销</span></div>' +
        '<a class="btn btn-outline btn-block" href="' + (cfg.site && cfg.site.repo ? cfg.site.repo : 'https://github.com/') + '" target="_blank" rel="noopener noreferrer">先看看我的 GitHub <span aria-hidden="true">↗</span></a>';
    }
    return '' +
      '<p class="auth-desc">通过 GitHub 官方 OAuth 网页授权验证身份。我们只会读取你的公开资料，不会访问你的仓库或代码。</p>' +
      '<div class="auth-scopes"><span>read:user</span><span>公开资料</span><span>随时可撤销</span></div>' +
      '<button class="btn btn-primary btn-block" type="button" data-auth-login>继续前往 GitHub</button>' +
      '<p class="auth-fine">授权后将返回本站。GitHub 访问令牌只在 OAuth 后端交换，不会进入浏览器。</p>';
  }

  function modalTemplateUser(session) {
    var u = session.user;
    return '' +
      '<div class="auth-user-preview">' +
        '<img src="' + escapeAttr(u.avatar_url || '') + '" alt="" width="52" height="52">' +
        '<div><strong>' + escapeHtml(u.name || u.login) + '</strong><span>@' + escapeHtml(u.login) + ' · GitHub verified</span></div>' +
      '</div>' +
      '<p class="auth-desc">你已通过 GitHub 官方 OAuth 登录。登录状态保存在当前浏览器，不会上传到第三方。</p>' +
      '<div class="auth-session-actions">' +
        '<a class="btn btn-outline" style="flex:1" href="' + escapeAttr(u.html_url || 'https://github.com/') + '" target="_blank" rel="noopener noreferrer">打开 GitHub <span aria-hidden="true">↗</span></a>' +
        '<button class="btn btn-outline" style="flex:1" type="button" data-auth-logout>退出登录</button>' +
      '</div>';
  }

  function renderModal() {
    if (!modalBody) return;
    var session = getSession();
    modalBody.innerHTML = session ? modalTemplateUser(session) : modalTemplateGuest();
    bindModalActions();
  }

  function bindModalActions() {
    var loginBtn = $('[data-auth-login]');
    if (loginBtn) on(loginBtn, 'click', function () { beginLogin(); });
    var logoutBtn = $('[data-auth-logout]');
    if (logoutBtn) on(logoutBtn, 'click', logout);
  }

  function openModal() {
    if (!modal) return;
    renderModal();
    modal.hidden = false;
    doc.body.style.overflow = 'hidden';
    window.setTimeout(function () {
      var focusable = modal.querySelector('button, a');
      if (focusable) focusable.focus({ preventScroll: true });
    }, 30);
  }

  function closeModal() {
    if (!modal) return;
    modal.hidden = true;
    doc.body.style.overflow = '';
  }

  on(modal, 'click', function (e) {
    if (e.target.closest('[data-auth-close]')) closeModal();
  });

  /* ---------- header slot ---------- */
  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function escapeAttr(s) { return escapeHtml(s); }

  function renderSlot() {
    var slot = $('#authSlot');
    if (!slot) return;
    var session = getSession();
    if (!session) {
      slot.innerHTML = '<button class="btn btn-login" type="button" data-auth-open aria-haspopup="dialog" aria-controls="authModal">' +
        githubIcon() + '<span>GitHub 登录</span></button>';
      bindAuthOpen();
      return;
    }
    var u = session.user;
    slot.innerHTML = '' +
      '<div class="auth-user" id="authUser">' +
        '<button type="button" class="auth-user-trigger" aria-haspopup="true" aria-expanded="false" style="display:flex;align-items:center;gap:8px;height:100%;padding:0;color:inherit">' +
          '<img src="' + escapeAttr(u.avatar_url || '') + '" alt="' + escapeAttr(u.login) + ' 的头像" width="27" height="27">' +
          '<span>' + escapeHtml(u.login) + '</span>' +
          '<span class="auth-caret" aria-hidden="true">▼</span>' +
        '</button>' +
        '<div class="auth-dropdown" role="menu">' +
          '<a role="menuitem" href="' + escapeAttr(u.html_url || 'https://github.com/') + '" target="_blank" rel="noopener noreferrer">' + githubIcon() + ' GitHub 主页</a>' +
          '<button role="menuitem" type="button" data-auth-logout>' + closeIcon() + ' 退出登录</button>' +
        '</div>' +
      '</div>';
    var user = $('#authUser');
    var trigger = user.querySelector('.auth-user-trigger');
    on(trigger, 'click', function (e) {
      e.stopPropagation();
      var open = user.classList.toggle('is-open');
      trigger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    on(doc, 'click', function () { user.classList.remove('is-open'); trigger.setAttribute('aria-expanded', 'false'); });
    on(user, 'click', function (e) { e.stopPropagation(); });
    var logoutBtn = user.querySelector('[data-auth-logout]');
    if (logoutBtn) on(logoutBtn, 'click', logout);
  }

  function githubIcon() {
    return '<svg class="btn-gh" viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"><path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.2c-3.2.7-3.88-1.36-3.88-1.36-.53-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.25.45-2.28 1.19-3.08-.12-.29-.52-1.46.11-3.05 0 0 .96-.31 3.15 1.18a10.9 10.9 0 0 1 5.74 0c2.18-1.49 3.14-1.18 3.14-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.08 0 4.41-2.7 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z"/></svg>';
  }
  function closeIcon() {
    return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>';
  }

  function bindAuthOpen() {
    var btn = $('[data-auth-open]');
    if (btn) on(btn, 'click', openModal);
  }

  /* ---------- OAuth callback ---------- */
  async function handleCallback() {
    var title = $('#callbackTitle');
    var msg = $('#callbackMessage');
    var status = $('#callbackStatus');
    var back = $('#callbackBack');
    var spinner = $('#spinner');
    if (!title) return;

    function fail(text) {
      title.textContent = '授权未能完成';
      msg.textContent = text;
      status.textContent = '[ !! ] oauth failed';
      status.style.color = 'var(--danger)';
      if (spinner) spinner.style.display = 'none';
      if (back) back.hidden = false;
    }

    var params = new URLSearchParams(window.location.search);
    var err = params.get('error');
    if (err) {
      fail('GitHub 返回错误：' + (params.get('error_description') || err) + '。你可以关闭此页重新尝试。');
      return;
    }
    var code = params.get('code');
    var state = params.get('state');
    if (!code || !state) {
      fail('回调缺少必要参数。请返回首页重新发起登录。');
      return;
    }

    var saved;
    try { saved = JSON.parse(sessionStorage.getItem(STATE_KEY) || 'null'); } catch (e) { saved = null; }
    if (!saved || !saved.state || !saved.verifier) {
      fail('登录会话已过期。请返回首页重新发起 GitHub 授权。');
      return;
    }
    if (saved.state !== state) {
      fail('授权状态校验失败。为了安全，已中止本次登录。');
      return;
    }
    if (Date.now() - saved.createdAt > 10 * 60 * 1000) {
      fail('授权请求已超时。请返回首页重新发起。');
      return;
    }

    if (!isConfigured()) {
      fail('OAuth 后端尚未配置，无法交换授权码。');
      return;
    }

    if (status) status.textContent = '[ .. ] exchanging code';
    try {
      var res = await fetch(workerBase() + '/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: code,
          code_verifier: saved.verifier,
          redirect_uri: saved.redirectUri
        })
      });
      var data = await res.json().catch(function () { return {}; });
      if (!res.ok || !data.user || !data.session) {
        throw new Error(data.error || ('HTTP ' + res.status));
      }
      setSession({ user: data.user, session: data.session, ts: Date.now() });
      sessionStorage.removeItem(STATE_KEY);
      if (status) status.textContent = '[ ok ] identity verified';
      if (spinner) spinner.style.display = 'none';
      title.textContent = '授权成功';
      msg.textContent = '正在返回你的数字花园…';
      window.setTimeout(function () {
        window.location.replace(new URL('index.html', window.location.href).href);
      }, 700);
    } catch (e) {
      fail('服务器交换授权码失败：' + (e.message || '未知错误') + '。请稍后在首页重试。');
    }
  }

  /* ---------- init ---------- */
  function init() {
    renderSlot();
    bindAuthOpen();
    if (doc.body && doc.body.classList.contains('callback-page')) return;
  }

  window.NOVAOAuth = {
    beginLogin: beginLogin,
    logout: logout,
    getSession: getSession,
    handleCallback: handleCallback,
    isConfigured: isConfigured,
    openModal: openModal
  };

  if (doc.readyState === 'loading') {
    doc.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
