/* 卢嘉伟 · 作品集 — 零依赖前端脚本
   功能：自适应导航（原生 popover）、滚动状态与目录高亮、进入视口出现、
   数字滚动、TSUKIMI 视频懒加载/自动静音播放、路演幻灯片切换、
   图片灯箱（原生 dialog）。全部在 prefers-reduced-motion 下降级。 */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ------------------------------------------------------------------
     1. 自适应导航：宽屏内联，窄屏原生 popover
     ------------------------------------------------------------------ */
  var header = document.querySelector('[data-header]');
  var inner = header ? header.querySelector('.header-inner') : null;
  var menu = document.getElementById('site-menu');
  var menuBtn = header ? header.querySelector('.menu-btn') : null;

  function syncNav() {
    if (!header || !inner || !menu) return;
    var wasOpen = false;
    try { wasOpen = menu.matches(':popover-open'); } catch (e) { wasOpen = false; }
    header.classList.add('is-measuring');
    // 临时按宽屏布局量一遍：所有项目都不收缩时，一行是否放得下
    header.classList.add('is-wide');
    var fits = inner.scrollWidth <= inner.clientWidth + 1;
    if (fits) {
      header.classList.add('is-wide');
      if (menu.hasAttribute('popover')) menu.removeAttribute('popover');
    } else {
      header.classList.remove('is-wide');
      if (!menu.hasAttribute('popover')) menu.setAttribute('popover', 'auto');
      if (wasOpen) {
        requestAnimationFrame(function () {
          try { menu.showPopover(); } catch (e) {}
        });
      }
    }
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
    requestAnimationFrame(function () {
      header.classList.remove('is-measuring');
    });
  }

  if (header && inner && menu) {
    syncNav();
    window.addEventListener('load', syncNav);
    if ('ResizeObserver' in window) {
      var lastWidth = inner.clientWidth;
      var ro = new ResizeObserver(function () {
        var w = inner.clientWidth;
        if (w !== lastWidth) {
          lastWidth = w;
          syncNav();
        }
      });
      ro.observe(header);
      if (menu.parentElement) ro.observe(menu.parentElement);
    } else {
      window.addEventListener('resize', syncNav);
    }
    if (menuBtn) {
      menu.addEventListener('toggle', function (e) {
        menuBtn.setAttribute('aria-expanded', e.newState === 'open' ? 'true' : 'false');
      });
    }
    // 点菜单里的链接后收起 popover（随后浏览器按锚点滚动）
    menu.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (!a) return;
      try {
        if (menu.matches(':popover-open')) menu.hidePopover();
      } catch (err) {}
    });
    // 桌面内联时，点击当前链接也清掉焦点，避免焦点环停留
    menu.addEventListener('click', function (e) {
      var a = e.target && e.target.closest ? e.target.closest('a') : null;
      if (a && header.classList.contains('is-wide')) a.blur();
    });
  }

  /* ------------------------------------------------------------------
     2. 顶栏滚动状态 + 当前章节高亮
     ------------------------------------------------------------------ */
  var sections = ['about', 'aau', 'tsukimi', 'birthday', 'roadshow'].map(function (id) {
    return document.getElementById(id);
  }).filter(Boolean);
  var navLinks = Array.prototype.slice.call(document.querySelectorAll('.nav-list a[href^="#"]'));
  var ticking = false;

  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var y = window.scrollY || window.pageYOffset || 0;
      if (header) header.classList.toggle('is-scrolled', y > 24);
      var probe = window.innerHeight * 0.42;
      var activeId = null;
      for (var i = 0; i < sections.length; i++) {
        var r = sections[i].getBoundingClientRect();
        if (r.top <= probe && r.bottom > probe) { activeId = sections[i].id; break; }
      }
      navLinks.forEach(function (a) {
        var href = a.getAttribute('href') || '';
        var isActive = activeId && href === '#' + activeId;
        a.classList.toggle('is-active', !!isActive);
        if (isActive) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    });
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  onScroll();

  /* ------------------------------------------------------------------
     3. 进入视口出现动画（只播一次；无 IO / 减少动态时直接显示）
     ------------------------------------------------------------------ */
  var revealEls = Array.prototype.slice.call(document.querySelectorAll('[data-reveal]'));
  if (!('IntersectionObserver' in window) || reduceMotion.matches) {
    revealEls.forEach(function (el) { el.classList.add('is-revealed'); });
  } else {
    var revealIO = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-revealed');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    revealEls.forEach(function (el) { revealIO.observe(el); });
    // 兜底：如果某元素高度很大或在极特殊环境下未触发，2.5 秒后仍要保证可见
    window.setTimeout(function () {
      revealEls.forEach(function (el) {
        if (!el.classList.contains('is-revealed')) {
          var r = el.getBoundingClientRect();
          if (r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-revealed');
        }
      });
    }, 2500);
  }

  /* ------------------------------------------------------------------
     4. 数字滚动（只对首页上的大数字；保留原始文本作为回退）
     ------------------------------------------------------------------ */
  var counters = Array.prototype.slice.call(document.querySelectorAll('[data-count]'));
  function animateCount(el) {
    if (el.dataset.counted) return;
    el.dataset.counted = '1';
    var target = parseInt(el.dataset.count, 10);
    if (!isFinite(target) || reduceMotion.matches) return;
    var start = null;
    var duration = target >= 1000 ? 1500 : 1100;
    function frame(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (p < 1) requestAnimationFrame(frame);
      else el.textContent = target.toLocaleString('en-US');
    }
    requestAnimationFrame(frame);
  }
  if (counters.length && 'IntersectionObserver' in window) {
    var countIO = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { animateCount(entry.target); obs.unobserve(entry.target); }
      });
    }, { threshold: 0.45 });
    counters.forEach(function (el) { countIO.observe(el); });
  }

  /* ------------------------------------------------------------------
     5. TSUKIMI 视频：懒加载 + 接近视口后自动静音播放；
        用户可随时点中央按钮或原生控件暂停/继续；减少动态不自动播。
     ------------------------------------------------------------------ */
  var video = document.getElementById('tsukimiVideo');
  var playBtn = document.getElementById('tsukimiPlay');
  if (video && playBtn) {
    var filmFrame = video.closest('.film-frame');
    var userPaused = false;
    var inView = false;
    var armed = false;
    var toggleLabel = playBtn.querySelector('.film-toggle-text');

    function updateVideoUI() {
      var playing = !video.paused && !video.ended;
      if (filmFrame) filmFrame.classList.toggle('is-playing', playing);
      if (toggleLabel) toggleLabel.textContent = playing ? '暂停' : '播放入场动画';
      playBtn.setAttribute('aria-label', playing ? '暂停入场动画' : '播放入场动画');
    }
    function tryAutoPlay() {
      if (!inView || userPaused || reduceMotion.matches) return;
      if (navigator.connection && navigator.connection.saveData) return;
      if (video.paused) {
        var p = video.play();
        if (p && p.catch) p.catch(function () { updateVideoUI(); });
      }
    }
    playBtn.addEventListener('click', function () {
      if (video.paused) {
        userPaused = false;
        var p = video.play();
        if (p && p.catch) p.catch(function () { updateVideoUI(); });
      } else {
        userPaused = true;
        video.pause();
      }
    });
    video.addEventListener('play', function () { userPaused = false; updateVideoUI(); });
    video.addEventListener('pause', function () { if (!video.ended) userPaused = true; updateVideoUI(); });
    video.addEventListener('ended', function () { updateVideoUI(); });
    reduceMotion.addEventListener && reduceMotion.addEventListener('change', function () {
      if (reduceMotion.matches && !video.paused) { video.pause(); userPaused = true; }
      updateVideoUI();
    });

    if ('IntersectionObserver' in window) {
      var videoIO = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          inView = entry.isIntersecting;
          if (inView && !armed) {
            armed = true;
            // 接近视口才允许网络加载，避免首屏为视频付流量
            try { video.preload = 'auto'; } catch (e) {}
          }
          if (inView) tryAutoPlay();
        });
      }, { threshold: 0.32, rootMargin: '80px 0px' });
      videoIO.observe(video);
    }
    updateVideoUI();
  }

  /* ------------------------------------------------------------------
     6. 路演幻灯片：主图 + 缩略图目录 + 上下页 + 键盘
     ------------------------------------------------------------------ */
  var slideButtons = Array.prototype.slice.call(document.querySelectorAll('.deck-item'));
  var deckMain = document.getElementById('deckMain');
  var deckCur = document.getElementById('deckCur');
  var deckTitle = document.getElementById('deckTitle');
  var deckDesc = document.getElementById('deckDesc');
  var deckPrev = document.getElementById('deckPrev');
  var deckNext = document.getElementById('deckNext');
  var deckOpen = document.getElementById('deckOpen');
  var deckList = document.getElementById('deckList');
  var slideIndex = 0;

  function showSlide(i, moveFocus) {
    if (!slideButtons.length || !deckMain) return;
    i = Math.max(0, Math.min(slideButtons.length - 1, i));
    slideIndex = i;
    var b = slideButtons[i];
    // 主图：用同一张 1600w 资源；已缓存时切换即时
    deckMain.src = b.dataset.src;
    deckMain.alt = b.dataset.alt || b.dataset.title || '';
    if (deckCur) deckCur.textContent = ('0' + (i + 1)).slice(-2);
    if (deckTitle) deckTitle.textContent = b.dataset.title || '';
    if (deckDesc) deckDesc.textContent = b.dataset.desc || '';
    slideButtons.forEach(function (btn, j) {
      var on = j === i;
      btn.classList.toggle('is-active', on);
      btn.setAttribute('aria-selected', on ? 'true' : 'false');
      btn.tabIndex = on ? 0 : -1;
    });
    if (deckPrev) deckPrev.disabled = i === 0;
    if (deckNext) deckNext.disabled = i === slideButtons.length - 1;
    if (moveFocus && b.focus) b.focus();
  }
  if (slideButtons.length && deckMain) {
    slideButtons.forEach(function (b, i) {
      b.addEventListener('click', function () { showSlide(i); });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
          e.preventDefault();
          if (i < slideButtons.length - 1) showSlide(i + 1, true);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
          e.preventDefault();
          if (i > 0) showSlide(i - 1, true);
        } else if (e.key === 'Home') {
          e.preventDefault(); showSlide(0, true);
        } else if (e.key === 'End') {
          e.preventDefault(); showSlide(slideButtons.length - 1, true);
        }
      });
    });
    if (deckPrev) deckPrev.addEventListener('click', function () { showSlide(slideIndex - 1); });
    if (deckNext) deckNext.addEventListener('click', function () { showSlide(slideIndex + 1); });
    showSlide(0);
  }

  /* ------------------------------------------------------------------
     7. 灯箱：原生 <dialog>，支持左右切换 / Esc / 点空白关闭 / 键盘
     ------------------------------------------------------------------ */
  var lightbox = document.getElementById('lightbox');
  var lbImg = document.getElementById('lbImg');
  var lbCaption = document.getElementById('lightboxCaption');
  var lbDesc = document.getElementById('lbDesc');
  var lbCounter = document.getElementById('lbCounter');
  var lbPrev = document.getElementById('lbPrev');
  var lbNext = document.getElementById('lbNext');
  var lbClose = document.getElementById('lbClose');
  var lbItems = [];
  var lbIndex = 0;

  function getDeckItems() {
    return slideButtons.map(function (b) {
      return {
        src: b.dataset.src,
        title: b.dataset.title || '',
        desc: b.dataset.desc || '',
        alt: b.dataset.alt || b.dataset.title || ''
      };
    });
  }
  function getGalleryItems(groupName) {
    var wrap = document.querySelector('[data-gallery="' + groupName + '"]');
    if (!wrap) return [];
    return Array.prototype.slice.call(wrap.querySelectorAll('[data-lightbox]')).map(function (b) {
      var im = b.querySelector('img');
      return {
        src: b.dataset.src || (im ? im.currentSrc || im.src : ''),
        title: b.dataset.title || '',
        desc: b.dataset.desc || '',
        alt: (im && im.alt) || b.dataset.title || ''
      };
    });
  }
  function renderLightbox() {
    if (!lightbox || !lbImg || !lbItems.length) return;
    lbIndex = Math.max(0, Math.min(lbItems.length - 1, lbIndex));
    var it = lbItems[lbIndex];
    lbImg.src = it.src;
    lbImg.alt = it.alt || it.title || '';
    if (lbCaption) lbCaption.textContent = it.title || '';
    if (lbDesc) lbDesc.textContent = it.desc || '';
    if (lbCounter) lbCounter.textContent = lbItems.length > 1 ? ('0' + (lbIndex + 1)).slice(-2) + ' / ' + ('0' + lbItems.length).slice(-2) : '';
    var multi = lbItems.length > 1;
    if (lbPrev) lbPrev.hidden = !multi;
    if (lbNext) lbNext.hidden = !multi;
  }
  function openLightbox(items, index) {
    if (!lightbox || !lbImg || !items || !items.length) return;
    lbItems = items;
    lbIndex = index || 0;
    renderLightbox();
    if (typeof lightbox.showModal === 'function') {
      if (!lightbox.open) lightbox.showModal();
    } else {
      lightbox.setAttribute('open', '');
    }
    document.documentElement.classList.add('lb-open');
    if (lbClose) lbClose.focus();
  }
  function closeLightbox() {
    if (!lightbox) return;
    if (typeof lightbox.close === 'function') {
      if (lightbox.open) lightbox.close();
    } else {
      lightbox.removeAttribute('open');
    }
    document.documentElement.classList.remove('lb-open');
  }
  function stepLightbox(delta) {
    if (lbItems.length < 2) return;
    lbIndex = (lbIndex + delta + lbItems.length) % lbItems.length;
    renderLightbox();
  }
  if (lightbox && lbImg) {
    // 图集
    Array.prototype.slice.call(document.querySelectorAll('[data-gallery] [data-lightbox]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wrap = btn.closest('[data-gallery]');
        var groupName = wrap ? wrap.dataset.gallery : '';
        var all = Array.prototype.slice.call(wrap ? wrap.querySelectorAll('[data-lightbox]') : [btn]);
        openLightbox(getGalleryItems(groupName), all.indexOf(btn));
      });
    });
    // 幻灯片放大
    if (deckOpen) {
      deckOpen.addEventListener('click', function () { openLightbox(getDeckItems(), slideIndex); });
    }
    if (lbClose) lbClose.addEventListener('click', function (e) { e.stopPropagation(); closeLightbox(); });
    if (lbPrev) lbPrev.addEventListener('click', function (e) { e.stopPropagation(); stepLightbox(-1); });
    if (lbNext) lbNext.addEventListener('click', function (e) { e.stopPropagation(); stepLightbox(1); });
    // 点击空白区域关闭（点图片或文字不关）
    lightbox.addEventListener('click', function (e) {
      var t = e.target;
      if (t === lightbox || (t && t.classList && t.classList.contains('lb-figure'))) closeLightbox();
    });
    lightbox.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
    });
    lightbox.addEventListener('close', function () {
      document.documentElement.classList.remove('lb-open');
      lbItems = [];
    });
    lightbox.addEventListener('cancel', function () {
      document.documentElement.classList.remove('lb-open');
    });
  }

  /* ------------------------------------------------------------------
     8. 给首屏 CTA 一个细小的按压即时反馈（可选）
     ------------------------------------------------------------------ */
  Array.prototype.slice.call(document.querySelectorAll('a[href^="#"]')).forEach(function (a) {
    a.addEventListener('click', function () {
      // 仅用于关闭移动菜单后的焦点处理；滚动交给浏览器原生锚点
    });
  });
})();
