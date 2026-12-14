/* GSAP + ScrollTrigger choreography. All motion lives here. */
(function () {
  const S = (window.Popolo = window.Popolo || {});
  const reduce = document.documentElement.classList.contains('reduce');
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* Wrap each word so it can slide up out of a clipped mask */
  function split(el) {
    el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="w"><span class="wi">${w}</span></span>`).join(' ');
    return $$('.wi', el);
  }

  /* Set the hero's hidden start state while the preloader covers the page */
  function prepare() {
    if (reduce) return;
    S.heroWords = split($('.hero-title'));
    const box = $('[data-hero-box]');
    if (box) box.classList.add('is-boxed');
    gsap.set('[data-hero-box]', { '--box': 1, autoAlpha: 0 });
    gsap.set('[data-hero-media] img', { scale: 1.14 });
    gsap.set(S.heroWords, { yPercent: 110 });
    gsap.set('.hero-side > *, .hero-loc, .hero-scroll', { autoAlpha: 0, y: 18 });
    gsap.set('.hero-portal-bg', { autoAlpha: 0 });
    gsap.set('[data-nav]', { autoAlpha: 0, y: -20 });
  }

  /* A. Preloader: count up, then the cream panel wipes upward */
  function preloader(done) {
    const pre = $('.preloader'), num = $('.pre-num');
    if (reduce) { pre.remove(); done(); return; }
    S.smooth.stop();
    const o = { v: 0 };
    const loaded = new Promise((res) => (document.readyState === 'complete' ? res() : window.addEventListener('load', res)));
    const cap = new Promise((res) => setTimeout(res, 4500));
    const show = () => (num.textContent = Math.round(o.v));
    gsap.to(o, { v: 90, duration: 1.6, ease: 'power2.out', onUpdate: show, onComplete() {
      Promise.race([loaded, cap]).then(() => {
        gsap.timeline({ onComplete() { pre.remove(); S.smooth.start(); } })
          .to(o, { v: 100, duration: 0.5, ease: 'power1.out', onUpdate: show })
          .to('.pre-logo,.pre-count', { yPercent: -40, autoAlpha: 0, duration: 0.7, ease: 'power3.in' }, '+=0.15')
          .to(pre, { clipPath: 'inset(0 0 100% 0)', duration: 1.1, ease: 'power4.inOut' }, '-=0.25')
          .add(done, '-=0.7');
      });
    } });
  }

  /* C. Hero entrance: reveal the framed portal box with the full-scale hero alive inside */
  function heroIn() {
    if (reduce) return;
    gsap.timeline({ onComplete: armPortalTilt })
      .to('.hero-portal-bg', { autoAlpha: 1, duration: 0.9, ease: 'power2.out' }, 0)
      .to('[data-hero-box]', { autoAlpha: 1, duration: 1.1, ease: 'power3.out' }, 0.05)
      .to(S.heroWords, { yPercent: 0, duration: 1.15, stagger: 0.06, ease: 'power4.out' }, 0.25)
      .to('.hero-side > *, .hero-loc, .hero-scroll', { autoAlpha: 1, y: 0, duration: 0.9, stagger: 0.08, ease: 'power3.out' }, 0.55)
      .to('[data-nav]', { autoAlpha: 1, y: 0, duration: 0.9, ease: 'power3.out' }, 0.65);
  }

  let portalScroll = null;

  /* Subtle mouse depth on the hero photo while boxed (without shrinking box edges) */
  function armPortalTilt() {
    const hero = $('.hero');
    const img = $('[data-hero-media] img');
    if (!hero || !img || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    const tx = gsap.quickTo(img, 'xPercent', { duration: 0.5, ease: 'power3.out' });
    hero.addEventListener('pointermove', (e) => {
      if (portalScroll && portalScroll.progress > 0.3) { tx(0); return; }
      tx((e.clientX / window.innerWidth - 0.5) * -1.4);
    }, { passive: true });
    hero.addEventListener('pointerleave', () => tx(0));
  }

  /* Post-hero exit parallax once the user has entered the box and scrolls down */
  function heroExitParallax() {
    $$('.hero-title .w').forEach((w, i) => {
      gsap.to(w, { y: -12 * (i + 1), ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'top 30%', scrub: true } });
    });
    gsap.to('.hero-inner', { yPercent: -18, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'top 35%', scrub: true } });
    gsap.to('.hero-loc', { y: -40, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'top 45%', scrub: true } });
    gsap.to('.hero-scroll', { y: 20, autoAlpha: 0, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'top 65%', scrub: true } });
  }

  function scrollFx() {
    const nav = $('[data-nav]');
    // Keep navbar full-width across the entire hero section; transform to pill only once past hero
    ScrollTrigger.create({ trigger: '.marquee', start: 'top 90%', end: 'max', toggleClass: { targets: nav, className: 'scrolled' } });

    const light = $$('.story, .sig, .phil, .gallery, .visit');
    ScrollTrigger.create({
      start: 0,
      end: 'max',
      onUpdate() {
        const y = 28;
        nav.classList.toggle('on-light', light.some((el) => {
          const r = el.getBoundingClientRect();
          return r.top <= y && r.bottom >= y;
        }));
      },
    });

    gsap.set('.progress', { scaleX: 0, transformOrigin: 'left center' });
    gsap.to('.progress', { scaleX: 1, ease: 'none', scrollTrigger: { start: 0, end: 'max', scrub: 0.35 } });

    const navLinks = $$('.nav-links a[href^="#"], .menu a[href^="#"]');
    const navSections = [
      ['#home', $('.hero')],
      ['#story', $('.story')],
      ['#coffee', $('.sig')],
      ['#visit', $('.visit')],
      ['#contact', $('.footer')],
    ].filter(([, el]) => el);

    function syncActiveNav() {
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 48;
      let activeHref = navSections[0] ? navSections[0][0] : '';
      if (atBottom) {
        activeHref = '#contact';
      } else {
        const probe = window.innerHeight * 0.42;
        for (const [href, el] of navSections) {
          if (el.getBoundingClientRect().top <= probe) activeHref = href;
        }
      }
      navLinks.forEach((link) => link.classList.toggle('is-active', link.getAttribute('href') === activeHref));
    }

    ScrollTrigger.create({ start: 0, end: 'max', onUpdate: syncActiveNav });
    syncActiveNav();

    if (reduce) return;

    // Portal Box -> true 100% full-bleed Hero (0px left/right padding before unpin)
    const box = $('[data-hero-box]');
    if (box) {
      const portalTl = gsap.timeline({
        defaults: { ease: 'none', immediateRender: false },
        scrollTrigger: {
          trigger: '.hero',
          start: 'top top',
          end: '+=90%',
          pin: true,
          scrub: 0.35,
          onUpdate(self) {
            box.classList.toggle('is-boxed', self.progress < 0.78);
            if (self.progress >= 0.82) box.style.setProperty('--box', '0');
          },
          onLeave() { box.style.setProperty('--box', '0'); },
        },
      });
      portalScroll = portalTl.scrollTrigger;
      portalTl
        .fromTo(box, { '--box': 1 }, { '--box': 0, duration: 0.8, immediateRender: false }, 0)
        .fromTo('.hero-box-frame', { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.65, immediateRender: false }, 0.08)
        .fromTo('.hero-portal-bg', { scale: 1, autoAlpha: 1 }, { scale: 1.08, autoAlpha: 0, duration: 0.6, immediateRender: false }, 0)
        .fromTo('[data-hero-media] img', { scale: 1.14 }, { scale: 1.04, duration: 0.85, immediateRender: false }, 0)
        .to({}, { duration: 0.2 }, 0.8);

      const enterHero = () => {
        if (!portalScroll || portalScroll.progress >= 0.82) return;
        S.smooth.to(portalScroll.start + (portalScroll.end - portalScroll.start) * 0.86);
      };
      const enterBtn = $('[data-enter-hero]');
      if (enterBtn) enterBtn.addEventListener('click', enterHero);
      box.addEventListener('click', (e) => {
        if (portalScroll && portalScroll.progress < 0.78 && !e.target.closest('a,button')) enterHero();
      });
    }

    heroExitParallax();
    gsap.to('[data-hero-media] img', { yPercent: 18, ease: 'none', scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });

    // Marquee: endless loop, plus a velocity skew so it leans with the scroll
    gsap.to('.marquee-track', { xPercent: -50, duration: 28, ease: 'none', repeat: -1 });
    gsap.from('.marquee', { autoAlpha: 0, y: 24, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.marquee', start: 'top 92%' } });
    const skewTo = gsap.quickSetter('.marquee-skew', 'skewX', 'deg');
    let skew = 0, skewTarget = 0;
    ScrollTrigger.create({ onUpdate: (self) => { skewTarget = gsap.utils.clamp(-7, 7, self.getVelocity() / -450); } });
    gsap.ticker.add(() => { skew += (skewTarget - skew) * 0.08; skewTo(skew); });

    // Headlines: words rise from a mask
    $$('[data-split]').forEach((el) => {
      const menu = el.closest('.sig');
      gsap.from(split(el), {
        yPercent: menu ? 28 : 115,
        duration: menu ? 1.8 : 1.25,
        stagger: menu ? 0.045 : 0.07,
        ease: menu ? 'power2.out' : 'power4.out',
        scrollTrigger: { trigger: el, start: menu ? 'top 92%' : 'top 85%' },
      });
    });

    // Paragraphs and info blocks fade up. Story copy also unblurs.
    // The coffee menu copy is scrubbed with its cards, below.
    $$('[data-fade]').forEach((el) => {
      if (el.closest('.sig')) return;
      const blur = el.closest('.story-text') ? { filter: 'blur(8px)' } : {};
      gsap.from(el, { y: 40, autoAlpha: 0, duration: 1.15, ease: 'power3.out', ...blur, scrollTrigger: { trigger: el, start: 'top 88%' } });
    });

    // Images: clip-path reveal + settle. Gallery alternates direction.
    // Drink photos are left out so they can ease in with their text.
    const galClips = ['inset(100% 0 0 0)', 'inset(0 100% 0 0)', 'circle(0% at 50% 50%)', 'inset(0 0 100% 0)', 'inset(0 0 0 100%)', 'circle(0% at 50% 50%)'];
    $$('[data-reveal-img]').forEach((el) => {
      if (el.closest('[data-drink]')) return;
      const gal = el.closest('.gal');
      const from = gal ? galClips[[...gal.parentElement.children].indexOf(gal) % galClips.length] : 'inset(100% 0 0 0)';
      const to = from.startsWith('circle') ? 'circle(130% at 50% 50%)' : 'inset(0% 0 0 0)';
      gsap.fromTo(el, { clipPath: from }, { clipPath: to, duration: 1.45, ease: 'power4.inOut', scrollTrigger: { trigger: el, start: 'top 88%' } });
      const img = $('img', el);
      if (img) gsap.from(img, { scale: 1.32, duration: 1.9, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 88%' } });
    });

    // Parallax inside image frames
    $$('.story .media img, .gallery .media img').forEach((img, i) => {
      const travel = 7 + (i % 3) * 2;
      gsap.fromTo(img, { yPercent: -travel }, { yPercent: travel, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // Story photographs pass each other
    gsap.fromTo('.story-a', { y: 20 }, { y: -28, ease: 'none', scrollTrigger: { trigger: '.story', start: 'top bottom', end: 'bottom top', scrub: true } });
    gsap.fromTo('.story-b', { y: -12 }, { y: 32, ease: 'none', scrollTrigger: { trigger: '.story', start: 'top bottom', end: 'bottom top', scrub: true } });

    // Coffee menu: crisp one-shot card reveal so jumping to #coffee never leaves cards covered
    const menuIntro = $('.sig-head p');
    if (menuIntro) {
      gsap.from(menuIntro, {
        y: 20, autoAlpha: 0, duration: 0.9, ease: 'power3.out',
        scrollTrigger: { trigger: '.sig-head', start: 'top 90%', once: true },
      });
    }
    $$('[data-drink]').forEach((el, i) => {
      const wipe = $('.wipe', el);
      gsap.set(wipe, { scaleY: 1, transformOrigin: 'top center' });
      gsap.from(el, {
        y: 26, autoAlpha: 0, duration: 0.85, delay: (i % 2) * 0.08, ease: 'power3.out',
        scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      });
      gsap.to(wipe, {
        scaleY: 0, duration: 1.0, delay: (i % 2) * 0.08, ease: 'power3.inOut',
        scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      });
    });
    if (!$('.film.has3d')) {
      gsap.fromTo('.film-wipe', { scaleY: 0 }, {
        scaleY: 1, ease: 'none', immediateRender: false,
        scrollTrigger: { trigger: '.film', start: 'bottom 92%', end: 'bottom 42%', scrub: 0.8 },
      });
    }

    // Gallery tiles drift and tilt as they cross the viewport
    $$('.gal').forEach((el, i) => {
      gsap.fromTo(el, { y: 16, rotate: i % 2 ? -0.8 : 0.8 }, { y: -18, rotate: i % 2 ? 0.8 : -0.8, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    // Philosophy: words rise and light up as you scroll
    const pw = split($('[data-words]'));
    gsap.fromTo(pw, { opacity: 0.28, y: 18 }, { opacity: 1, y: 0, stagger: 0.08, ease: 'none', scrollTrigger: { trigger: '.phil', start: 'top 80%', end: 'center 60%', scrub: true } });
    gsap.fromTo('[data-words]', { color: '#6a7c66' }, { color: '#22382b', ease: 'none', scrollTrigger: { trigger: '.phil', start: 'top 70%', end: 'center 55%', scrub: true } });

    // Experience: the wipe panel moves on its own. Photos stay full-size underneath.
    gsap.from(split($('.exp-title')), { yPercent: 120, duration: 1.3, stagger: 0.08, ease: 'power4.out', scrollTrigger: { trigger: '.exp', start: 'top 72%' } });
    const layers = $$('.exp-layer');
    const wipe = $('.exp-wipe');
    gsap.set(layers, { autoAlpha: 0 });
    gsap.set(layers[0], { autoAlpha: 1 });
    gsap.set(wipe, { scaleY: 0, transformOrigin: 'bottom center' });
    const ex = gsap.timeline({ defaults: { ease: 'power2.inOut' }, scrollTrigger: { trigger: '.exp', start: 'top top', end: '+=230%', pin: true, scrub: 0.85 } });
    let at = 0.4;
    layers.forEach((l, i) => {
      if (i === layers.length - 1) return;
      const next = layers[i + 1];
      ex.to(wipe, { scaleY: 1, transformOrigin: 'bottom center', duration: 0.7 }, at)
        .set(l, { autoAlpha: 0 }, at + 0.7)
        .set(next, { autoAlpha: 1 }, at + 0.7)
        .to(wipe, { scaleY: 0, transformOrigin: 'top center', duration: 0.7 }, at + 0.7);
      at += 1.55;
    });
    ex.to(wipe, { scaleY: 1, transformOrigin: 'bottom center', duration: 0.8 }, at)
      .to('.exp-copy', { y: -24, ease: 'none', duration: at + 0.8 }, 0);

    // Map pin drops in (keep the teardrop rotation)
    gsap.fromTo('.pin', { y: -40, scale: 0, rotation: -45 }, { y: 0, scale: 1, rotation: -45, duration: 1.05, ease: 'back.out(1.7)', scrollTrigger: { trigger: '.map', start: 'top 78%' } });

    // Footer entrance
    gsap.from('.foot-top > *', { y: 32, autoAlpha: 0, stagger: 0.09, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: '.footer', start: 'top 90%', once: true } });
  }

  /* The cinematic camera: one pinned, scrubbed timeline drives Film.state */
  function film() {
    const el = $('.film');
    if (!el || !el.classList.contains('has3d')) {
      ScrollTrigger.sort();
      ScrollTrigger.refresh();
      return;
    }
    const st = S.Film.state;
    const tl = gsap.timeline({ defaults: { ease: 'none' }, scrollTrigger: { trigger: el, start: 'top top', end: '+=420%', pin: true, scrub: 1.0 } });
    // Continuous flowing camera moves: no hard stop-starts between shots
    tl.to(st, { r: 3.6, h: 0.42, duration: 2.6, ease: 'power1.out' }, 0)
      .to(st, { a: 0.72, duration: 2.6, ease: 'sine.inOut' }, 0)
      // Glide smoothly across to the espresso cup
      .to(st, { fx: 14, fy: 0.92, duration: 1.85, ease: 'sine.inOut' }, 2.45)
      .to(st, { r: 5.4, h: 2.15, a: 0.95, duration: 1.85, ease: 'sine.inOut' }, 2.45)
      // Approach above the rim & start the pour
      .to(st, { r: 3.25, h: 2.55, a: 1.25, duration: 1.5, ease: 'sine.inOut' }, 4.2)
      .to(st, { pour: 1, duration: 1.9, ease: 'sine.inOut' }, 4.35)
      .to(st, { steam: 1, duration: 1.0, ease: 'sine.in' }, 5.8)
      // Long, silky orbit around the steaming cup
      .to(st, { a: 1.25 + Math.PI * 1.45, r: 4.45, h: 1.1, duration: 2.65, ease: 'sine.inOut' }, 5.75)
      // Sweep effortlessly into the second bean field
      .to(st, { fx: 28, fy: 0.36, r: 2.8, h: 0.34, a: 1.25 + Math.PI * 1.9, duration: 1.75, ease: 'sine.inOut' }, 8.35)
      // Pull back for the brand finale
      .to(st, { r: 11.8, h: 2.35, fy: 0.7, duration: 1.7, ease: 'sine.inOut' }, 10.05)
      .to('.film-hint', { autoAlpha: 0, duration: 0.45 }, 0.6)
      .fromTo('.film-wipe', { scaleY: 0 }, { scaleY: 1, duration: 1.6, ease: 'power2.inOut', immediateRender: false }, 10.75)
      .to('.film-brand', { autoAlpha: 0, duration: 0.7, immediateRender: false }, 11.2)
      .to({}, { duration: 0.45 }, 12.5);
    $$('.film-cap', el).forEach((c) => {
      const f = +c.dataset.from, t = +c.dataset.to;
      tl.fromTo(c, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.5 }, f)
        .fromTo(c, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y: -24, duration: 0.5, immediateRender: false }, t - 0.5);
    });
    tl.fromTo('.film-brand', { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.9 }, 10.2);

    ScrollTrigger.sort();
    ScrollTrigger.refresh();
  }

  S.anim = { prepare, preloader, heroIn, scrollFx, film };
})();
