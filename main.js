/* Abstrakt Digital — thinkabstrakt.com */
(() => {
  'use strict';

  /* Where the contact form posts: forms/functions/api/contact.js, which emails
     the request through Resend. It receives a JSON POST of
     { name, email, business, budget, message }. If the request fails, the
     form falls back to opening the visitor's email app. */
  const FORM_ENDPOINT = 'https://abstrakt-forms.pages.dev/api/contact';
  const CONTACT_EMAIL = 'zeke@thinkabstrakt.com';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FINE = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const easeIO = (x) => (x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);

  /* one resize listener for the whole page, run at most once per frame */
  const resizeFns = []; let rzRaf = 0;
  const onResize = (fn) => resizeFns.push(fn);
  addEventListener('resize', () => { if (!rzRaf) rzRaf = requestAnimationFrame(() => { rzRaf = 0; resizeFns.forEach((fn) => fn()); }); }, { passive: true });

  /* ---------- tracking hooks ----------
     No analytics tool is installed. Each event is pushed to window.dataLayer and
     fired as a DOM event, so a tool added later can tell a click on a call button
     (call_click) from a request the form service accepted (call_request_accepted). */
  const track = (name, data) => {
    try {
      const ev = Object.assign({ event: name }, data || {});
      (window.dataLayer = window.dataLayer || []).push(ev);
      document.dispatchEvent(new CustomEvent('abstrakt:track', { detail: ev }));
    } catch (e) { /* tracking never blocks the page */ }
  };
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-track]');
    if (el) track(el.dataset.track, el.dataset.loc ? { location: el.dataset.loc } : null);
  });

  /* ---------- split text into letters ---------- */
  $$('[data-split]').forEach((el) => {
    const text = el.textContent, i0 = +(el.dataset.i0 || 0);
    el.textContent = '';
    [...text].forEach((c, i) => {
      const s = document.createElement('span');
      s.className = c === ' ' ? 'ch ch--sp' : 'ch';
      s.style.setProperty('--i', i + i0);
      s.textContent = c === ' ' ? ' ' : c;
      el.appendChild(s);
    });
  });

  /* ---------- hero headline: fit to the full width, then react to the cursor ---------- */
  const heroH = $('#heroH');
  function fitHero() {
    if (!heroH) return;
    const avail = heroH.parentElement.clientWidth - parseFloat(getComputedStyle(heroH.parentElement).paddingLeft) * 2;
    const probe = heroH.cloneNode(true);
    probe.removeAttribute('id');
    probe.style.cssText = 'position:absolute;visibility:hidden;left:0;top:0;font-size:100px;pointer-events:none';
    probe.classList.add('is-live');
    $$('.ch', probe).forEach((c) => { c.style.animation = 'none'; c.style.transition = 'none'; });
    $$('.hero__line', probe).forEach((l) => { l.style.display = 'inline-block'; l.style.overflow = 'visible'; });
    heroH.parentElement.appendChild(probe);
    const widest = Math.max(...$$('.hero__line', probe).map((l) => l.getBoundingClientRect().width));
    probe.remove();
    if (widest > 0) heroH.style.fontSize = Math.min(190, (100 * avail) / widest * 0.995) + 'px';
  }
  fitHero();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHero);
  // The web font can arrive after fonts.ready has already resolved, so fit again whenever a font finishes loading.
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', fitHero);
  addEventListener('load', fitHero);
  onResize(fitHero);
  if (heroH) setTimeout(() => heroH.classList.add('is-live'), REDUCED ? 0 : 2300);

  /* letters squeeze or swell near the cursor */
  function stretchy(el, { near, far, radius, hot }) {
    if (!el || !FINE || REDUCED) return;
    const chars = $$('.ch', el);
    let raf = 0, px = -1e4, py = -1e4;
    const paint = () => {
      raf = 0;
      const es = chars.map((c) => { // read
        const r = c.getBoundingClientRect();
        const d = Math.hypot(px - (r.left + r.width / 2), (py - (r.top + r.height / 2)) * 0.6);
        const k = clamp(1 - d / radius);
        return k * k * (3 - 2 * k);
      });
      chars.forEach((c, i) => { // then write
        c.style.setProperty('--w', (far + (near - far) * es[i]).toFixed(1) + '%');
        if (hot) c.classList.toggle('hot', es[i] > 0.55);
      });
    };
    addEventListener('pointermove', (e) => { px = e.clientX; py = e.clientY; if (!raf) raf = requestAnimationFrame(paint); }, { passive: true });
    document.addEventListener('pointerleave', () => { px = py = -1e4; if (!raf) raf = requestAnimationFrame(paint); });
  }
  stretchy(heroH, { near: 78, far: 125, radius: 260 });
  stretchy($('#footMark'), { near: 125, far: 82, radius: 380, hot: true });

  /* ---------- hero grid: pulses routing along a dot grid ---------- */
  (function grid() {
    const cv = $('#grid');
    if (!cv || REDUCED) return;
    const ctx = cv.getContext('2d');
    const G = 46, TRAIL = 9, STEP = 95;
    let w = 0, h = 0, cols = 0, rows = 0, mx = -1e4, my = -1e4, on = false, last = 0, acc = 0;
    const pulses = [];
    const spawn = () => {
      const horiz = Math.random() < 0.6;
      const p = horiz
        ? { x: Math.random() < 0.5 ? 0 : cols - 1, y: 1 + ((Math.random() * (rows - 2)) | 0), dx: 0, dy: 0 }
        : { x: 1 + ((Math.random() * (cols - 2)) | 0), y: 0, dx: 0, dy: 1 };
      if (horiz) p.dx = p.x === 0 ? 1 : -1;
      p.trail = [[p.x, p.y]];
      return p;
    };
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / G) + 1; rows = Math.ceil(h / G) + 1;
      pulses.length = 0;
      const n = w < 700 ? 4 : 9;
      for (let i = 0; i < n; i++) { const p = spawn(); const skip = (Math.random() * cols) | 0; for (let k = 0; k < skip; k++) advance(p); pulses.push(p); }
    };
    function advance(p) {
      if (Math.random() < 0.16) { // turn a corner
        if (p.dx) { p.dy = Math.random() < 0.5 ? 1 : -1; p.dx = 0; } else { p.dx = Math.random() < 0.5 ? 1 : -1; p.dy = 0; }
      }
      p.x += p.dx; p.y += p.dy;
      p.trail.push([p.x, p.y]);
      if (p.trail.length > TRAIL) p.trail.shift();
      if (p.x < -TRAIL || p.x > cols + TRAIL || p.y < -TRAIL || p.y > rows + TRAIL) Object.assign(p, spawn());
    }
    const frame = (t) => {
      if (!on) return;
      const dt = Math.min(60, t - last); last = t; acc += dt;
      while (acc > STEP) { acc -= STEP; pulses.forEach(advance); }
      const f = acc / STEP;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x = i * G, y = j * G;
        const d = Math.hypot(mx - x, my - y);
        const k = clamp(1 - d / 190);
        ctx.fillStyle = k > 0.02 ? `rgba(255,211,0,${0.14 + k * 0.75})` : 'rgba(245,242,233,0.13)';
        const s = 1.4 + k * 2.2;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
      ctx.lineCap = 'round';
      pulses.forEach((p) => {
        const tr = p.trail, n = tr.length;
        if (n < 2) return;
        for (let i = 1; i < n; i++) {
          let [x0, y0] = tr[i - 1], [x1, y1] = tr[i];
          if (i === n - 1) { x1 = x0 + (x1 - x0) * f; y1 = y0 + (y1 - y0) * f; }
          if (i === 1) { x0 = x0 + (tr[1][0] - x0) * f; y0 = y0 + (tr[1][1] - y0) * f; }
          ctx.strokeStyle = `rgba(255,211,0,${(i / n) * 0.5})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(x0 * G, y0 * G); ctx.lineTo(x1 * G, y1 * G); ctx.stroke();
        }
        const [ax, ay] = tr[n - 2], [bx, by] = tr[n - 1];
        const hx = (ax + (bx - ax) * f) * G, hy = (ay + (by - ay) * f) * G;
        ctx.fillStyle = '#ffd300'; ctx.shadowColor = '#ffd300'; ctx.shadowBlur = 12;
        ctx.fillRect(hx - 2, hy - 2, 4, 4); ctx.shadowBlur = 0;
      });
      requestAnimationFrame(frame);
    };
    size();
    onResize(size);
    addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; }, { passive: true });
    new IntersectionObserver(([e]) => {
      const was = on; on = e.isIntersecting;
      if (on && !was) { last = performance.now(); requestAnimationFrame(frame); }
    }).observe(cv);
  })();

  /* ---------- tapes: endless, and faster when you scroll ---------- */
  const tapes = $$('[data-tape]').map((run) => {
    const dir = +run.dataset.tape;
    const kids = [...run.children];
    for (let i = 0; i < 5; i++) kids.forEach((k) => run.appendChild(k.cloneNode(true)));
    if (REDUCED || !run.animate) return null;
    const anim = run.animate(
      dir > 0 ? [{ transform: 'translateX(0)' }, { transform: `translateX(${-100 / 6 * 2}%)` }] : [{ transform: `translateX(${-100 / 6 * 2}%)` }, { transform: 'translateX(0)' }],
      { duration: 38000, iterations: Infinity, easing: 'linear' });
    return anim;
  }).filter(Boolean);

  /* ---------- statement: words light up as you scroll ---------- */
  const sayP = $('#sayP');
  let words = [];
  if (sayP && !REDUCED) {
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
            const s = document.createElement('span'); s.className = 'w'; s.textContent = part; frag.appendChild(s); words.push(s);
          });
          n.replaceWith(frag);
        } else walk(n);
      });
    };
    walk(sayP);
    sayP.classList.add('is-split');
  }

  /* ---------- scroll loop ---------- */
  const nav = $('#nav'), stepsWrap = $('#steps'), stps = $$('[data-stp]');
  let lastY = scrollY, vel = 0, ticking = false;
  function onScroll() {
    ticking = false;
    const y = scrollY, vh = innerHeight;
    const dy = y - lastY; lastY = y;
    vel += (Math.abs(dy) - vel) * 0.35;

    // read
    const sayR = words.length ? sayP.getBoundingClientRect() : null;
    const stepR = stepsWrap ? stepsWrap.getBoundingClientRect() : null;
    // write
    nav.classList.toggle('is-stuck', y > 24);
    if (y > 500 && dy > 4) nav.classList.add('is-hidden');
    else if (dy < -4 || y <= 500) nav.classList.remove('is-hidden');

    if (sayR) {
      const p = clamp((vh * 0.86 - sayR.top) / (sayR.height + vh * 0.42));
      const n = words.length;
      words.forEach((w, i) => w.style.setProperty('--o', clamp(p * (n + 6) - i, 0, 1).toFixed(2)));
    }
    if (stepR) {
      const p = clamp((vh * 0.8 - stepR.top) / Math.max(1, Math.min(stepR.height, vh * 0.55)));
      stepsWrap.style.setProperty('--p', p.toFixed(3));
      stps.forEach((s, i) => s.classList.toggle('on', REDUCED || p > i / stps.length + 0.02));
    }
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onResize(onScroll);
  onScroll();
  // ease the tapes back to cruising speed; runs only while they are on screen
  const tapesEl = $('.tapes');
  if (tapes.length && tapesEl) {
    let live = false;
    const velLoop = () => {
      if (!live) return;
      vel *= 0.92;
      const rate = 1 + Math.min(7, vel / 9);
      tapes.forEach((a) => { a.playbackRate += (rate - a.playbackRate) * 0.12; });
      requestAnimationFrame(velLoop);
    };
    new IntersectionObserver(([e]) => {
      const was = live; live = e.isIntersecting;
      tapes.forEach((a) => (live ? a.play() : a.pause()));
      if (live && !was) requestAnimationFrame(velLoop);
    }).observe(tapesEl);
  }

  /* ---------- reveals and counters ---------- */
  const countUp = (el) => {
    const to = +el.dataset.count, pre = el.dataset.pre || '', suf = el.dataset.suf || '';
    if (REDUCED) return;
    const t0 = performance.now(), dur = 1300;
    const tick = (now) => {
      const k = clamp((now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.textContent = pre + Math.round(to * e).toLocaleString('en-US') + suf;
      if (k < 1) requestAnimationFrame(tick);
    };
    el.textContent = pre + '0' + suf;
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      $$('[data-count]', e.target).forEach(countUp);
      io.unobserve(e.target);
    });
  }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal], [data-case]').forEach((el) => io.observe(el));
  $$('[data-rev]').forEach((el) => { const sec = el.closest('.rev'); const o = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { sec.classList.add('in'); o.disconnect(); } }), { threshold: 0.2 }); o.observe(el); });
  $$('.sec__head, .calc__head, .contact__l, .about__r, .prods').forEach((g) => $$('[data-reveal]', g).forEach((el, i) => el.style.setProperty('--rd', i * 0.09 + 's')));

  /* ---------- services accordion ---------- */
  const rows = $$('.svc__row');
  const openRow = (row) => rows.forEach((r) => {
    const a = r === row, b = $('.svc__btn', r);
    r.classList.toggle('is-active', a);
    b.setAttribute('aria-expanded', a);
    if (a) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled'); // one answer always stays open
    $('.svc__body', r).inert = !a;
  });
  rows.forEach((r) => {
    $('.svc__btn', r).addEventListener('click', () => openRow(r));
    if (FINE) r.addEventListener('pointerenter', () => { if (innerWidth > 1000) openRow(r); });
  });

  /* ---------- calculator ---------- */
  (function calc() {
    const f = $('#calcForm'); if (!f) return;
    const R = { people: $('#rPeople'), hours: $('#rHours'), rate: $('#rRate'), share: $('#rShare') };
    const O = { people: $('#oPeople'), hours: $('#oHours'), rate: $('#oRate'), share: $('#oShare') };
    const fmt = (n) => Math.round(n).toLocaleString('en-US');
    function odo(el, str) {
      if (el._len !== str.length) {
        el._len = str.length; el.textContent = '';
        [...str].forEach((c) => {
          if (/\d/.test(c)) {
            const d = document.createElement('span'); d.className = 'odo__d';
            const s = document.createElement('span'); s.className = 'odo__s';
            for (let i = 0; i < 10; i++) { const n = document.createElement('span'); n.textContent = i; s.appendChild(n); }
            d.appendChild(s); el.appendChild(d);
          } else { const x = document.createElement('span'); x.className = 'odo__c'; x.textContent = c; el.appendChild(x); }
        });
      }
      [...str].forEach((c, i) => { const node = el.children[i]; if (/\d/.test(c)) node.firstChild.style.transform = `translateY(${-c}em)`; else node.textContent = c; });
    }
    function update() {
      const people = +R.people.value, hours = +R.hours.value, rate = +R.rate.value, share = +R.share.value / 100;
      O.people.textContent = people; O.hours.textContent = hours; O.rate.textContent = '$' + rate; O.share.textContent = Math.round(share * 100) + '%';
      Object.values(R).forEach((r) => r.style.setProperty('--f', ((r.value - r.min) / (r.max - r.min)) * 100 + '%'));
      const hrs = people * hours * 50, cost = hrs * rate;
      odo($('#odoCost'), '$' + fmt(cost));
      odo($('#odoHours'), fmt(hrs));
      odo($('#odoBack'), '$' + fmt(cost * share));
      odo($('#odoBackH'), fmt(hrs * share));
      R.rate.setAttribute('aria-valuetext', '$' + rate + ' an hour');
      R.share.setAttribute('aria-valuetext', Math.round(share * 100) + ' percent');
      // announce the result once the slider settles, not on every step
      clearTimeout(srT);
      srT = setTimeout(() => { $('#srCost').textContent = `$${fmt(cost)} a year, ${fmt(hrs)} hours. At that share, $${fmt(cost * share)} and ${fmt(hrs * share)} hours come back.`; }, 500);
    }
    let srT = 0;
    f.addEventListener('submit', (e) => e.preventDefault());
    f.addEventListener('input', update);
    update();
  })();

  /* ---------- cursor light + magnetic buttons ---------- */
  if (FINE) {
    $$('.glow').forEach((el) => el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty('--mx', e.clientX - r.left + 'px'); el.style.setProperty('--my', e.clientY - r.top + 'px');
    }, { passive: true }));
    if (!REDUCED) $$('[data-magnet]').forEach((el) => {
      el.addEventListener('pointermove', (e) => {
        const r = el.getBoundingClientRect();
        el.style.setProperty('--bx', ((e.clientX - r.left - r.width / 2) * 0.22).toFixed(1) + 'px');
        el.style.setProperty('--by', ((e.clientY - r.top - r.height / 2) * 0.32).toFixed(1) + 'px');
      });
      el.addEventListener('pointerleave', () => { el.style.setProperty('--bx', '0px'); el.style.setProperty('--by', '0px'); });
    });
  }

  /* ---------- contact form ---------- */
  (function form() {
    const f = $('#form'), msg = $('#formMsg'); if (!f) return;
    const btn = $('button[type="submit"]', f);
    const say = (text, cls, link) => {
      msg.className = 'form__msg ' + (cls || '');
      msg.textContent = text;
      if (link) { const a = document.createElement('a'); a.href = 'mailto:' + link; a.textContent = link; msg.append(' ', a, '.'); }
    };
    const mailto = (d) => {
      const lines = [`Name: ${d.name}`, `Email: ${d.email}`];
      if (d.business) lines.push(`Business: ${d.business}`);
      if (d.budget) lines.push(`Budget: ${d.budget}`);
      const body = lines.concat('', d.message).join('\n');
      location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Audit request from ' + d.name)}&body=${encodeURIComponent(body)}`;
      track('call_request_fallback');
      say('Your email app should have opened with the request filled in. If it did not, write to', 'warn', CONTACT_EMAIL);
    };
    /* one message per field, shown under the field it belongs to */
    const ERR = { name: 'Add your name.', email: 'Add a valid email.', message: 'Add a line about the work.' };
    const fields = $$('input[required], textarea[required]', f);
    const invalid = (el) => !el.value.trim() || (el.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value.trim()));
    const mark = (el, bad) => {
      el.setAttribute('aria-invalid', bad ? 'true' : 'false');
      const err = $('.fld__err', el.closest('.fld'));
      if (err) err.textContent = bad ? ERR[el.name] : '';
      return bad;
    };
    fields.forEach((el) => {
      // check a field once the visitor has typed in it and left it; an error clears as soon as the field is right
      el.addEventListener('input', () => { el.dataset.touched = '1'; if (el.getAttribute('aria-invalid') === 'true' && !invalid(el)) mark(el, false); });
      el.addEventListener('blur', () => { if (el.dataset.touched) mark(el, invalid(el)); });
    });
    let sending = false;
    const lock = (on) => { sending = on; btn.disabled = on; f.setAttribute('aria-busy', on ? 'true' : 'false'); };
    async function send() {
      const d = Object.fromEntries(new FormData(f).entries());
      if (d.company_site) return 'Not sent.'; // honeypot
      delete d.company_site;
      const bad = fields.filter((el) => mark(el, invalid(el)));
      if (bad.length) { bad[0].focus(); say('Add your name, a valid email and a line about the work.', 'err'); return 'Not sent: ' + bad.map((el) => ERR[el.name]).join(' '); }
      track('call_request_submitted');
      if (!FORM_ENDPOINT) { mailto(d); return 'Not sent by the site. An email draft was opened instead.'; }
      lock(true);
      say('Sending…');
      try {
        // Same-site handler first (when the host has one), then the form service.
        let sent = false;
        for (const url of ['/api/contact', FORM_ENDPOINT]) {
          try {
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(d) });
            if (res.ok) { sent = true; break; }
            if (res.status === 422) break;
          } catch (e) { /* try the next one */ }
        }
        if (!sent) throw new Error('send failed');
        track('call_request_accepted');
        f.reset(); fields.forEach((el) => { delete el.dataset.touched; mark(el, false); });
        say('Thanks. We\u2019ll reply within 24 hours to set a time.', 'ok');
        return 'Request sent. Abstrakt Digital replies within 24 hours to set a time.';
      } catch (err) { mailto(d); return 'Not sent by the site. An email draft was opened instead.'; }
      finally { lock(false); }
    }
    f.addEventListener('submit', (e) => {
      e.preventDefault();
      if (sending) return;
      const done = send();
      // a browser agent that filled the form gets the outcome back as text
      if (e.agentInvoked && typeof e.respondWith === 'function') e.respondWith(done);
    });
  })();

  /* ---------- clean section addresses: /work instead of /#work ---------- */
  (function routes() {
    const ROUTES = { '/work': { sel: '#work', title: 'Work | Abstrakt Digital' } };
    const HOME_TITLE = document.title;
    const path = () => location.pathname.replace(/\/+$/, '') || '/';
    const go = (smooth) => {
      const r = ROUTES[path()], el = r && $(r.sel);
      document.title = r ? r.title : HOME_TITLE;
      if (!el) return false;
      el.scrollIntoView({ block: 'start', behavior: smooth && !REDUCED ? 'smooth' : 'instant' });
      return true;
    };
    const plain = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button);
    $$('a[href]').forEach((a) => {
      const h = a.getAttribute('href');
      if (ROUTES[h]) {
        a.addEventListener('click', (e) => {
          if (!plain(e)) return;
          e.preventDefault();
          if (path() !== h || location.hash) history.pushState(null, '', h);
          go(true);
        });
      } else if (h === '#top') {
        a.addEventListener('click', (e) => {
          if (!plain(e) || path() === '/') return;
          e.preventDefault();
          history.pushState(null, '', '/');
          document.title = HOME_TITLE;
          window.scrollTo({ top: 0, behavior: REDUCED ? 'instant' : 'smooth' });
        });
      }
    });
    addEventListener('popstate', () => { if (!go(true) && !location.hash) window.scrollTo({ top: 0 }); });
    if (ROUTES[path()] && !location.hash) {
      // Opened directly at /work: land on the section, and stay on it while fonts and layout settle.
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      let touched = false;
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((ev) => addEventListener(ev, () => { touched = true; }, { once: true, passive: true }));
      const settle = () => { if (!touched) go(false); };
      settle();
      addEventListener('load', () => { settle(); setTimeout(settle, 400); });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(settle);
    }
  })();

  /* ---------- phone menu: the same link list, shown by the Menu button ---------- */
  (function menu() {
    const list = $('#navMenu'), b = $('.nav__menu'); if (!list || !b) return;
    b.setAttribute('aria-expanded', 'false');
    list.addEventListener('toggle', (e) => b.setAttribute('aria-expanded', e.newState === 'open'));
    const close = () => { try { if (list.matches(':popover-open')) list.hidePopover(); } catch (e) { /* no popover support */ } };
    list.addEventListener('click', (e) => { if (e.target.closest('a')) close(); });
    matchMedia('(max-width: 1000px)').addEventListener('change', close);
  })();

  const yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();
})();
