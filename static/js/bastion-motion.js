/* Bastion // SENTRY Motion Layer
 * Uses vendored Lenis + GSAP + ScrollTrigger with clean IntersectionObserver fallback.
 * Strictly honors prefers-reduced-motion and keeps content visible if JS fails.
 */
(function () {
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduced) return;

  document.documentElement.classList.add('js-anim-ready');

  // 1. Scrubbed top scroll progress bar
  const barWrap = document.createElement('div');
  barWrap.id = 'bastion-scroll-progress';
  barWrap.setAttribute('aria-hidden', 'true');
  const barFill = document.createElement('span');
  barWrap.appendChild(barFill);
  document.body.prepend(barWrap);

  function updateProgress() {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.min(1, Math.max(0, window.scrollY / max));
    barFill.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
  }
  window.addEventListener('scroll', updateProgress, { passive: true });
  updateProgress();

  // 2. Initialize Lenis smooth scroll + GSAP ScrollTrigger sync (if vendored scripts loaded)
  let lenis = null;
  if (window.gsap && window.ScrollTrigger) {
    window.gsap.registerPlugin(window.ScrollTrigger);
  }
  if (window.Lenis) {
    lenis = new window.Lenis({
      duration: 1.05,
      easing: function (t) { return Math.min(1, 1.001 - Math.pow(2, -10 * t)); },
      smoothWheel: true,
      touchMultiplier: 1.5,
    });
    if (window.ScrollTrigger && window.gsap) {
      lenis.on('scroll', window.ScrollTrigger.update);
      window.gsap.ticker.add(function (time) { lenis.raf(time * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
      requestAnimationFrame(raf);
    }
  }

  // 3. Auto-tag sections, headings, cards, footer, and inline SVGs for smooth reveal
  document.querySelectorAll('main h1, main h2').forEach(function (h) {
    if (!h.classList.contains('bm-clip') && !h.classList.contains('rv-clip')) {
      h.classList.add('bm-clip');
    }
  });
  document.querySelectorAll('main article, main section > div, footer').forEach(function (el) {
    if (el.closest('#results') || el.id === 'results') return;
    if (!el.classList.contains('bm-up') && !el.classList.contains('rv-up')) {
      el.classList.add('bm-up');
    }
  });
  document.querySelectorAll('main svg').forEach(function (svg) {
    if (svg.getAttribute('id') === 'gauge-svg' || svg.closest('#hero-gauge-trigger')) return;
    if (!svg.classList.contains('rv-svg') && !svg.classList.contains('bm-svg')) {
      svg.classList.add('bm-svg');
    }
  });

  // 4. Reveal-on-scroll (trigger once) via IntersectionObserver
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -24px 0px' });

    document.querySelectorAll('.bm-up, .bm-clip, .bm-chip, .bm-svg').forEach(function (el, idx) {
      if (el.classList.contains('bm-chip')) {
        el.style.transitionDelay = Math.min((idx % 8) * 65, 520) + 'ms';
      }
      obs.observe(el);
    });
  } else {
    document.querySelectorAll('.bm-up, .bm-clip, .bm-chip, .bm-svg').forEach(function (el) {
      el.classList.add('is-visible');
    });
  }

  // 5. Scrubbed hero artwork parallax via GSAP ScrollTrigger (fallback: no-op)
  if (window.gsap && window.ScrollTrigger) {
    document.querySelectorAll('main section:first-of-type img').forEach(function (img) {
      if (img.closest('.step-media-frame')) return;
      window.gsap.to(img, {
        yPercent: 8,
        ease: 'none',
        scrollTrigger: {
          trigger: img.closest('section') || img,
          start: 'top top',
          end: 'bottom top',
          scrub: true,
        },
      });
    });

    // Workflow page SVG scrubbed stroke draw-in if a long path exists
    document.querySelectorAll('svg path[stroke-dasharray], #workflow-path').forEach(function (p) {
      try {
        const len = p.getTotalLength();
        if (len > 180) {
          p.style.strokeDasharray = String(len);
          p.style.strokeDashoffset = String(len);
          window.gsap.to(p, {
            strokeDashoffset: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: p.closest('section') || p,
              start: 'top 80%',
              end: 'bottom 30%',
              scrub: true,
            },
          });
        }
      } catch (e) {}
    });
  }

  // 6. Subtle magnetic pull on primary pill CTAs (desktop pointer only)
  if (window.matchMedia && window.matchMedia('(pointer: fine)').matches) {
    document.querySelectorAll('header a.rounded-full, #run-diag-btn, #run-diag-btn-adv').forEach(function (btn) {
      btn.addEventListener('mousemove', function (e) {
        const r = btn.getBoundingClientRect();
        const x = (e.clientX - r.left - r.width / 2) * 0.14;
        const y = (e.clientY - r.top - r.height / 2) * 0.18;
        btn.style.transform = 'translate3d(' + x.toFixed(1) + 'px, ' + y.toFixed(1) + 'px, 0)';
      });
      btn.addEventListener('mouseleave', function () {
        btn.style.transform = '';
      });
    });
  }
})();
