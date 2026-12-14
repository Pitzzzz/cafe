/* Lenis smooth scroll, wired into GSAP's ticker so ScrollTrigger stays in sync. */
(function () {
  const S = (window.Popolo = window.Popolo || {});
  const reduce = document.documentElement.classList.contains('reduce');
  let lenis = null;

  S.smooth = {
    init() {
      if (window.gsap && window.ScrollTrigger) gsap.registerPlugin(ScrollTrigger);
      if (!reduce && window.Lenis) {
        lenis = new Lenis({ duration: 1.35, easing: (t) => 1 - Math.pow(1 - t, 4), smoothWheel: true, wheelMultiplier: 0.92 });
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((time) => lenis.raf(time * 1000));
        gsap.ticker.lagSmoothing(0);
      }
      // Smooth anchor links (Lenis if available, native smooth otherwise)
      document.addEventListener('click', (e) => {
        const a = e.target.closest('a[href^="#"]');
        if (!a || a.getAttribute('href') === '#') return;
        const target = document.querySelector(a.getAttribute('href'));
        if (!target) return;
        e.preventDefault();
        document.body.classList.remove('menu-open');
        S.smooth.start();
        const offset = target.id === 'home' ? 0 : -72;
        if (lenis) lenis.scrollTo(target, { duration: 1.4, offset });
        else {
          const top = target.getBoundingClientRect().top + window.scrollY + offset;
          window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
        }
      });
    },
    to(target, opts = {}) {
      if (lenis) lenis.scrollTo(target, { duration: 1.35, ...opts });
      else if (typeof target === 'number') window.scrollTo({ top: target, behavior: reduce ? 'auto' : 'smooth' });
    },
    stop() { lenis && lenis.stop(); },
    start() { lenis && lenis.start(); },
  };
})();
