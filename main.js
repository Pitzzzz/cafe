/* Boot, content hooks and interactions. Replace image URLs in Popolo.IMAGES to swap photography. */
(function () {
  const S = (window.Popolo = window.Popolo || {});
  const reduce = document.documentElement.classList.contains('reduce');
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));

  /* Temporary free-to-use Unsplash photos. Swap for files in assets/images/ later. */
  const U = (id, w = 1600) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=75`;
  S.IMAGES = {
    hero: U('photo-1495474472287-4d71bcdd2085', 2200),
    story1: U('photo-1447933601403-0c6688de566e', 1100), story2: U('photo-1442512595331-e89e73853f31', 1000),
    filmfb: U('photo-1447933601403-0c6688de566e', 1800),
    d1: U('photo-1510707577719-ae7c14805e3a', 1000), d2: U('photo-1509042239860-f550ce710b93', 1000),
    d3: U('photo-1517701604599-bb29b565090c', 1000), d4: U('photo-1461023058943-07fcbe16d735', 1000),
    exp1: U('photo-1554118811-1e0d58224f24', 2000), exp2: U('photo-1521017432531-fbd92d768814', 2000), exp3: U('photo-1453614512568-c4024d13c247', 2000),
    g1: U('photo-1559925393-8be0ec4767c8', 1000), g2: U('photo-1498804103079-a6351b050096', 900), g3: U('photo-1511920170033-f8396924c348', 900),
    g4: U('photo-1497935586351-b67a49e012bf', 900), g5: U('photo-1514432324607-a09d9b4aefdd', 1400), g6: U('photo-1506619216599-9d16d0903dfd', 1200),
  };

  function images() {
    $$('img[data-img]').forEach((img) => {
      const src = S.IMAGES[img.dataset.img];
      if (!src) return;
      if (img.dataset.img !== 'hero') img.loading = 'lazy';
      img.decoding = 'async';
      img.addEventListener('error', () => { img.style.display = 'none'; img.parentElement.classList.add('img-fail'); });
      img.src = src;
    });
  }

  function menu() {
    const btn = $('.nav-toggle');
    const set = (open) => {
      document.body.classList.toggle('menu-open', open);
      btn.setAttribute('aria-expanded', open);
      btn.setAttribute('aria-label', open ? 'Tutup menu' : 'Buka menu');
      open ? S.smooth.stop() : S.smooth.start();
    };
    btn.addEventListener('click', () => set(!document.body.classList.contains('menu-open')));
    $$('.menu a').forEach((a) => a.addEventListener('click', () => set(false)));
    addEventListener('keydown', (e) => { if (e.key === 'Escape') set(false); });
  }

  function cursorAndMagnets() {
    if (reduce || !matchMedia('(hover:hover) and (pointer:fine)').matches) return;
    document.documentElement.classList.add('has-cursor');
    const c = $('.cursor');
    const mx = gsap.quickTo(c, 'x', { duration: 0.25, ease: 'power3.out' });
    const my = gsap.quickTo(c, 'y', { duration: 0.25, ease: 'power3.out' });
    addEventListener('pointermove', (e) => { mx(e.clientX); my(e.clientY); }, { passive: true });
    $$('a,button,[data-cursor],[data-drink],.gal').forEach((el) => {
      el.addEventListener('pointerenter', () => c.classList.add('big'));
      el.addEventListener('pointerleave', () => c.classList.remove('big'));
    });
    // Subtle magnetic pull
    $$('[data-magnetic]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.22, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.4, ease: 'power3.out' });
      });
      el.addEventListener('pointerleave', () => gsap.to(el, { x: 0, y: 0, duration: 0.7, ease: 'power3.out' }));
    });
  }

  function coffeeMenu() {
    const filters = $$('[data-filter]');
    const cards = $$('[data-drink]');
    const count = $('.sig-count');
    if (!filters.length || !cards.length) return;

    const labels = {
      all: 'Menampilkan semua 4 menu andalan Bogor',
      cold: 'Menampilkan 2 menu dingin & es kubus',
      milk: 'Menampilkan 1 menu kopi susu',
      filter: 'Menampilkan 1 seduhan filter Nusantara',
    };

    filters.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.filter;
        filters.forEach((b) => {
          const on = b === btn;
          b.classList.toggle('is-active', on);
          b.setAttribute('aria-pressed', String(on));
        });
        const shown = [];
        cards.forEach((card) => {
          const match = cat === 'all' || card.dataset.cat === cat;
          card.classList.toggle('is-hidden', !match);
          if (match) {
            const wipe = $('.wipe', card);
            if (window.gsap) {
              gsap.killTweensOf(card);
              if (wipe) { gsap.killTweensOf(wipe); gsap.set(wipe, { scaleY: 0 }); }
            }
            shown.push(card);
          }
        });
        if (count) count.textContent = labels[cat] || '';
        if (!reduce && window.gsap && shown.length) {
          gsap.fromTo(shown, { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45, stagger: 0.05, ease: 'power2.out', clearProps: 'transform,opacity,visibility' });
        }
        if (window.ScrollTrigger) ScrollTrigger.refresh();
      });
    });

    $$('.drink-btn').forEach((btn) => {
      const notes = btn.closest('.drink-info').querySelector('.drink-notes');
      if (!notes) return;
      btn.addEventListener('click', () => {
        const open = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!open));
        notes.hidden = open;
        if (!open && !reduce && window.gsap) {
          gsap.fromTo(notes, { y: -6, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.28, ease: 'power2.out', clearProps: 'transform,opacity,visibility' });
        }
        if (window.ScrollTrigger) ScrollTrigger.refresh();
      });
    });
  }

  function newsletter() {
    const f = $('[data-news]'), msg = $('.news-msg', f), input = $('input', f);
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.value.trim());
      msg.textContent = ok ? 'Terima kasih. Kabar terbaru dari Popolo akan segera kami kirim.' : 'Mohon masukkan alamat email yang valid.';
      if (ok) input.value = '';
    });
  }

  function boot() {
    $('[data-year]').textContent = new Date().getFullYear();
    images();
    menu();
    coffeeMenu();
    newsletter();
    S.smooth.init();

    const film = $('.film');
    if (S.Film && S.Film.supported()) {
      film.classList.add('has3d');
      try { S.Film.init($('.film-stage', film), $('.film-canvas', film)); }
      catch (err) { console.warn('3D scene disabled:', err); film.classList.remove('has3d'); }
    }

    S.anim.prepare();
    S.anim.preloader(() => S.anim.heroIn());
    S.anim.scrollFx();
    S.anim.film();
    cursorAndMagnets();
    addEventListener('load', () => ScrollTrigger.refresh());
  }

  document.readyState === 'loading' ? document.addEventListener('DOMContentLoaded', boot) : boot();
})();
