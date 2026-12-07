/* ============================================================
   NOVA // main interactions
   ============================================================ */
(function () {
  'use strict';

  var doc = document;
  var root = doc.documentElement;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function $(sel, ctx) { return (ctx || doc).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function on(el, evt, fn, opts) { if (el) el.addEventListener(evt, fn, opts); }

  /* ---------- Header ---------- */
  var header = $('#siteHeader');
  var lastScroll = 0;
  function onScrollHeader() {
    var y = window.scrollY || window.pageYOffset;
    if (header) header.classList.toggle('is-scrolled', y > 24);
    lastScroll = y;
  }
  on(window, 'scroll', onScrollHeader, { passive: true });
  onScrollHeader();

  /* ---------- Theme ---------- */
  var themeMeta = doc.querySelector('meta[name="theme-color"]');
  function currentTheme() { return root.getAttribute('data-theme') || 'dark'; }
  function syncGiscusTheme(theme) {
    var iframe = doc.querySelector('iframe.giscus-frame');
    if (!iframe || !iframe.contentWindow) return;
    iframe.contentWindow.postMessage({
      giscus: { setConfig: { theme: theme === 'light' ? 'light' : 'transparent_dark' } }
    }, 'https://giscus.app');
  }
  function applyTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    if (persist) {
      try { localStorage.setItem('nova-theme', theme); } catch (e) {}
    }
    if (themeMeta) themeMeta.setAttribute('content', theme === 'light' ? '#f2f5fa' : '#05070d');
    syncGiscusTheme(theme);
    doc.dispatchEvent(new CustomEvent('nova:theme', { detail: { theme: theme } }));
  }
  $$('[data-theme-toggle]').forEach(function (btn) {
    on(btn, 'click', function () {
      applyTheme(currentTheme() === 'light' ? 'dark' : 'light', true);
    });
  });
  applyTheme(currentTheme(), false);

  /* ---------- Mobile menu ---------- */
  var menuBtn = $('[data-menu-toggle]');
  var mobileMenu = $('#mobileMenu');
  function setMenu(open) {
    if (!mobileMenu || !menuBtn) return;
    mobileMenu.classList.toggle('is-open', open);
    mobileMenu.setAttribute('aria-hidden', open ? 'false' : 'true');
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
    doc.body.style.overflow = open ? 'hidden' : '';
    if (open) {
      var first = mobileMenu.querySelector('a');
      if (first) first.focus({ preventScroll: true });
    }
  }
  on(menuBtn, 'click', function () {
    setMenu(!mobileMenu.classList.contains('is-open'));
  });
  $$('#mobileMenu a').forEach(function (a) {
    on(a, 'click', function () { setMenu(false); });
  });
  on(doc, 'keydown', function (e) {
    if (e.key === 'Escape' && mobileMenu && mobileMenu.classList.contains('is-open')) setMenu(false);
  });

  /* ---------- Search ---------- */
  var overlay = $('#searchOverlay');
  var input = $('#searchInput');
  var results = $('#searchResults');
  var countEl = $('#searchCount');
  var selectedIndex = -1;
  var hits = [];
  var posts = window.NOVA_POSTS || [];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function renderResults(query) {
    if (!results) return;
    var q = query.trim().toLowerCase();
    var list;
    if (!q) {
      list = posts.slice(0, 5);
    } else {
      list = posts.filter(function (p) {
        var hay = [p.title, p.excerpt, p.category, p.tags.join(' '), p.displayDate].join(' ').toLowerCase();
        return hay.indexOf(q) !== -1;
      });
    }
    hits = list;
    selectedIndex = -1;
    var rootPrefix = doc.body.getAttribute('data-root') || '';
    if (!list.length) {
      results.innerHTML = '<p class="search-empty">没有找到匹配内容。试试更短的关键词，或浏览 <a href="' + rootPrefix + 'index.html#writing" style="color:var(--cyan)">全部文章</a>。</p>';
      if (countEl) countEl.textContent = '0 results';
      return;
    }
    results.innerHTML = list.map(function (p, i) {
      return '<a class="search-hit" href="' + rootPrefix + p.url + '" data-index="' + i + '">' +
        '<span class="search-hit-index">' + String(i + 1).padStart(2, '0') + '</span>' +
        '<span class="search-hit-main"><strong>' + esc(p.title) + '</strong><span>' + esc(p.category) + ' · ' + esc(p.readTime) + '</span></span>' +
        '<span class="search-hit-arrow">↗</span></a>';
    }).join('');
    hits = $$('.search-hit', results);
    if (countEl) countEl.textContent = list.length + ' results';
    if (q && hits.length === 1) {
      selectedIndex = 0;
      hits[0].classList.add('is-selected');
    }
  }

  function openSearch() {
    if (!overlay) return;
    overlay.hidden = false;
    requestAnimationFrame(function () {
      overlay.classList.add('is-open');
      doc.body.style.overflow = 'hidden';
      if (input) {
        input.value = '';
        renderResults('');
        input.focus();
      }
    });
  }
  function closeSearch() {
    if (!overlay) return;
    overlay.classList.remove('is-open');
    doc.body.style.overflow = '';
    window.setTimeout(function () { overlay.hidden = true; }, 220);
  }
  $$('[data-search-open]').forEach(function (b) { on(b, 'click', openSearch); });
  $$('[data-search-close]').forEach(function (b) { on(b, 'click', closeSearch); });
  on(input, 'input', function () { renderResults(input.value); });

  on(doc, 'keydown', function (e) {
    var tag = (e.target.tagName || '').toLowerCase();
    var typing = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      openSearch();
      return;
    }
    if (e.key === '/' && !typing && (!overlay || overlay.hidden)) {
      e.preventDefault();
      openSearch();
      return;
    }
    if (!overlay || overlay.hidden) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!hits.length) return;
      e.preventDefault();
      selectedIndex += e.key === 'ArrowDown' ? 1 : -1;
      if (selectedIndex < 0) selectedIndex = hits.length - 1;
      if (selectedIndex >= hits.length) selectedIndex = 0;
      hits.forEach(function (h, i) { h.classList.toggle('is-selected', i === selectedIndex); });
      hits[selectedIndex].scrollIntoView({ block: 'nearest' });
      return;
    }
    if (e.key === 'Enter' && selectedIndex >= 0 && hits[selectedIndex]) {
      e.preventDefault();
      hits[selectedIndex].click();
    }
  });

  /* ---------- Filters ---------- */
  var filterButtons = $$('[data-filter]');
  var rows = $$('.post-row');
  var postCount = $('#postCount');
  filterButtons.forEach(function (btn) {
    on(btn, 'click', function () {
      var filter = btn.getAttribute('data-filter');
      filterButtons.forEach(function (b) {
        var active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      var visible = 0;
      rows.forEach(function (row) {
        var show = filter === 'all' || row.getAttribute('data-group') === filter;
        row.classList.toggle('is-hidden', !show);
        if (show) visible++;
      });
      if (postCount) postCount.textContent = String(visible);
    });
  });

  /* ---------- Reveal ---------- */
  var revealEls = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -40px 0px' });
    revealEls.forEach(function (el) { io.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* ---------- Scroll progress ---------- */
  var progress = $('#scrollProgress');
  function updateProgress() {
    if (!progress) return;
    var h = doc.documentElement.scrollHeight - window.innerHeight;
    var pct = h > 0 ? (window.scrollY / h) * 100 : 0;
    progress.style.width = Math.min(100, Math.max(0, pct)) + '%';
  }
  on(window, 'scroll', updateProgress, { passive: true });
  on(window, 'resize', updateProgress);
  updateProgress();

  /* ---------- Custom cursor ---------- */
  if (finePointer && !reduceMotion) {
    var dot = $('#cursorDot');
    var ring = $('#cursorRing');
    var mx = window.innerWidth / 2, my = window.innerHeight / 2;
    var rx = mx, ry = my;
    var cursorRaf = null;
    root.classList.add('has-cursor');

    function moveCursor(e) {
      mx = e.clientX;
      my = e.clientY;
      if (dot) dot.style.transform = 'translate(' + mx + 'px,' + my + 'px) translate(-50%,-50%)';
      if (!cursorRaf) cursorRaf = requestAnimationFrame(tickCursor);
    }
    function tickCursor() {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      if (ring) ring.style.transform = 'translate(' + rx + 'px,' + ry + 'px) translate(-50%,-50%)';
      if (Math.abs(mx - rx) > 0.2 || Math.abs(my - ry) > 0.2) {
        cursorRaf = requestAnimationFrame(tickCursor);
      } else {
        cursorRaf = null;
      }
    }
    on(doc, 'mousemove', moveCursor, { passive: true });
    on(doc, 'mouseleave', function () { root.classList.remove('cursor-hover'); });
    $$('a, button, [role="button"], input, textarea').forEach(function (el) {
      on(el, 'mouseenter', function () { root.classList.add('cursor-hover'); });
      on(el, 'mouseleave', function () { root.classList.remove('cursor-hover'); });
    });
  }

  /* ---------- Starfield ---------- */
  var canvas = $('#fx');
  if (canvas && !reduceMotion) {
    var ctx = canvas.getContext('2d');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var particles = [];
    var w = 0, h = 0, raf = null;
    var pointer = { x: -1000, y: -1000 };

    function resizeCanvas() {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var target = Math.min(82, Math.max(28, Math.floor((w * h) / 22000)));
      particles = [];
      for (var i = 0; i < target; i++) {
        particles.push({
          x: Math.random() * w,
          y: Math.random() * h,
          vx: (Math.random() - 0.5) * 0.22,
          vy: (Math.random() - 0.5) * 0.22,
          r: Math.random() * 1.25 + 0.35,
          a: Math.random() * 0.5 + 0.18
        });
      }
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -20) p.x = w + 20;
        if (p.x > w + 20) p.x = -20;
        if (p.y < -20) p.y = h + 20;
        if (p.y > h + 20) p.y = -20;

        var dx = p.x - pointer.x;
        var dy = p.y - pointer.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 150) {
          p.x += (dx / dist) * 0.35;
          p.y += (dy / dist) * 0.35;
        }

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(120, 230, 255, ' + p.a + ')';
        ctx.fill();

        for (var j = i + 1; j < particles.length; j++) {
          var q = particles[j];
          var ddx = p.x - q.x;
          var ddy = p.y - q.y;
          var d2 = ddx * ddx + ddy * ddy;
          if (d2 < 13000) {
            var alpha = (1 - d2 / 13000) * 0.12;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(q.x, q.y);
            ctx.strokeStyle = 'rgba(90, 210, 255, ' + alpha + ')';
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    }

    on(window, 'mousemove', function (e) { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
    on(window, 'mouseleave', function () { pointer.x = -1000; pointer.y = -1000; });
    on(window, 'resize', resizeCanvas);
    resizeCanvas();
    draw();
    doc.addEventListener('visibilitychange', function () {
      if (doc.hidden) {
        if (raf) cancelAnimationFrame(raf);
        raf = null;
      } else if (!raf) {
        draw();
      }
    });
  }

  /* ---------- GitHub activity (deterministic illustration) ---------- */
  var graph = $('#activityGraph');
  if (graph) {
    var monthsEl = $('#activityMonths');
    var weeks = 53;
    var days = 7;
    var now = new Date();
    var start = new Date(now.getTime() - (weeks * 7 - 1) * 86400000);
    var startDay = start.getDay();
    start.setDate(start.getDate() - startDay);

    function seeded(x, y) {
      var n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      return n - Math.floor(n);
    }

    var frag = doc.createDocumentFragment();
    var monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    var lastMonth = -1;
    for (var wk = 0; wk < weeks; wk++) {
      for (var dy = 0; dy < days; dy++) {
        var cell = doc.createElement('i');
        var r = seeded(wk, dy);
        var level = r > 0.82 ? 4 : r > 0.62 ? 3 : r > 0.42 ? 2 : r > 0.2 ? 1 : 0;
        if ((wk + dy) % 17 === 0) level = 0;
        cell.className = 'l' + level;
        var date = new Date(start.getTime() + (wk * 7 + dy) * 86400000);
        cell.title = date.toISOString().slice(0, 10) + ' · ' + (level === 0 ? 'no activity' : (level * 3 + ' contributions'));
        frag.appendChild(cell);
      }
      var month = new Date(start.getTime() + wk * 7 * 86400000).getMonth();
      if (monthsEl && month !== lastMonth && wk % 4 === 0) {
        var s = doc.createElement('span');
        s.textContent = monthNames[month];
        monthsEl.appendChild(s);
        lastMonth = month;
      }
    }
    graph.appendChild(frag);
  }

  /* ---------- Code copy buttons ---------- */
  $$('.post-body pre').forEach(function (pre) {
    var code = pre.querySelector('code');
    if (!code) return;
    var btn = doc.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg><span>COPY</span>';
    on(btn, 'click', function () {
      var text = code.innerText;
      var done = function () {
        btn.querySelector('span').textContent = 'COPIED';
        window.setTimeout(function () { btn.querySelector('span').textContent = 'COPY'; }, 1600);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text); done(); });
      } else {
        fallbackCopy(text);
        done();
      }
    });
    pre.appendChild(btn);
  });

  function fallbackCopy(text) {
    var ta = doc.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    doc.body.appendChild(ta);
    ta.select();
    try { doc.execCommand('copy'); } catch (e) {}
    ta.remove();
  }

  /* ---------- TOC active state & reading percent ---------- */
  var postBody = $('#postBody');
  var tocLinks = $$('#toc a');
  if (postBody && tocLinks.length) {
    var headings = tocLinks.map(function (a) {
      return doc.getElementById(a.getAttribute('href').slice(1));
    }).filter(Boolean);
    var tocPercent = $('#tocPercent');

    function updateToc() {
      var scrollPos = window.scrollY + 140;
      var active = headings[0];
      headings.forEach(function (h) {
        if (h.offsetTop <= scrollPos) active = h;
      });
      tocLinks.forEach(function (a) {
        a.classList.toggle('is-active', active && a.getAttribute('href') === '#' + active.id);
      });
      if (tocPercent) {
        var rect = postBody.getBoundingClientRect();
        var total = postBody.offsetHeight - window.innerHeight * 0.4;
        var read = Math.min(1, Math.max(0, (-rect.top + window.innerHeight * 0.25) / total));
        tocPercent.textContent = Math.round(read * 100) + '%';
      }
    }
    on(window, 'scroll', updateToc, { passive: true });
    on(window, 'resize', updateToc);
    updateToc();
  }

  /* ---------- Giscus theme sync on load ---------- */
  window.addEventListener('message', function (event) {
    if (event.origin !== 'https://giscus.app') return;
    if (event.data && event.data.giscus) {
      var iframe = doc.querySelector('iframe.giscus-frame');
      if (iframe && event.data.giscus.discussion) {
        syncGiscusTheme(currentTheme());
      }
    }
  });

  /* ---------- Tiny public helpers ---------- */
  window.NOVA = window.NOVA || {};
  window.NOVA.toast = function (message, isError) {
    var stack = $('#toastStack');
    if (!stack) return;
    var el = doc.createElement('div');
    el.className = 'toast' + (isError ? ' is-error' : '');
    el.textContent = message;
    stack.appendChild(el);
    window.setTimeout(function () {
      el.classList.add('is-out');
      window.setTimeout(function () { el.remove(); }, 260);
    }, 3400);
  };
})();
