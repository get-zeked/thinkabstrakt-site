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
  addEventListener('resize', fitHero);
  if (heroH) setTimeout(() => heroH.classList.add('is-live'), REDUCED ? 0 : 2300);

  /* letters squeeze or swell near the cursor */
  function stretchy(el, { near, far, radius, hot }) {
    if (!el || !FINE || REDUCED) return;
    const chars = $$('.ch', el);
    let raf = 0, px = -1e4, py = -1e4;
    const paint = () => {
      raf = 0;
      chars.forEach((c) => {
        const r = c.getBoundingClientRect();
        const d = Math.hypot(px - (r.left + r.width / 2), (py - (r.top + r.height / 2)) * 0.6);
        const k = clamp(1 - d / radius);
        const e = k * k * (3 - 2 * k);
        c.style.setProperty('--w', (far + (near - far) * e).toFixed(1) + '%');
        if (hot) c.classList.toggle('hot', e > 0.55);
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
    addEventListener('resize', size);
    addEventListener('pointermove', (e) => { const r = cv.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top; }, { passive: true });
    new IntersectionObserver(([e]) => {
      const was = on; on = e.isIntersecting;
      if (on && !was) { last = performance.now(); requestAnimationFrame(frame); }
    }).observe(cv);
  })();

  /* ---------- hero demo ---------- */
  (function demo() {
    const root = $('#demo');
    if (!root) return;
    // Sample data. Every business, name, time and step here is made up to illustrate the idea.
    const SCENARIOS = [
      { tab: 'Body shop', job: 'Hail claim, 2021 F-150', stamp: 'Job closed', steps: [
        { when: '9:14 PM', title: 'Lead comes in', who: 'cust', kind: 'Web form', text: 'Marcus R. reports hail damage on a 2021 F-150.', log: 'lead.created  source=web-form' },
        { when: '+4 sec', title: 'Texted back', who: 'sys', kind: 'SMS', text: '“Hi Marcus, we got your request. Want an evaluation slot tomorrow?”', log: 'sms.sent  to=lead  wait=4s' },
        { when: '+3 min', title: 'Evaluation booked', who: 'sys', kind: 'Calendar', text: 'Thu 10:30 AM, evaluation. Reminder set.', log: 'calendar.booked  thu-10:30  reminder=on' },
        { when: 'Thu 10:42 AM', title: 'Vehicle checked in', who: 'team', kind: 'Intake', text: 'Photos and claim number logged. Shop notified.', log: 'intake.logged  photos=14  claim=attached' },
        { when: 'Day 3', title: 'Repair update sent', who: 'sys', kind: 'SMS', text: '“Panels 5 of 7 done. On track for Friday.”', log: 'status.sent  stage=repair  5/7' },
        { when: 'Day 5', title: 'Ready for pickup', who: 'sys', kind: 'SMS', text: 'Pickup notice sent, then a review request.', log: 'job.closed  review.requested' },
      ] },
      { tab: 'Insurance agency', job: 'Health coverage, family of four', stamp: 'Case filed', steps: [
        { when: '8:02 AM', title: 'Quote request', who: 'cust', kind: 'Web form', text: 'Dana K. asks about coverage for a family of four.', log: 'lead.created  source=quote-form' },
        { when: '+6 sec', title: 'Intake link sent', who: 'sys', kind: 'SMS + email', text: '“Hi Dana, here is your secure intake link. It takes about 5 minutes.”', log: 'intake.link.sent  wait=6s' },
        { when: '+11 min', title: 'Consent signed', who: 'sys', kind: 'E-sign', text: 'Consent form signed and filed to the case.', log: 'consent.signed  filed=case' },
        { when: '+1 hr', title: 'Plan review booked', who: 'sys', kind: 'Calendar', text: 'Wed 2:00 PM, plan review with an agent.', log: 'calendar.booked  wed-14:00' },
        { when: 'Wed 2:00 PM', title: 'Agent reviews plans', who: 'team', kind: 'Case', text: 'Household, eligibility and plans in one record.', log: 'case.reviewed  agent=assigned' },
        { when: 'Next fall', title: 'Renewal reminder', who: 'sys', kind: 'Task', text: 'Follow-up queued for open enrollment.', log: 'renewal.queued  open-enrollment' },
      ] },
      { tab: 'Med spa', job: 'New consult, after hours', stamp: 'Rebooked', steps: [
        { when: '9:47 PM', title: 'After-hours call', who: 'cust', kind: 'Phone', text: 'A new caller asks about a consult.', log: 'call.inbound  after-hours' },
        { when: '+0 sec', title: 'Assistant answers', who: 'sys', kind: 'Voice AI', text: 'Answers questions and offers Saturday at 11:00 AM.', log: 'voice.answered  offer=sat-11:00' },
        { when: '+2 min', title: 'Deposit paid', who: 'sys', kind: 'Payment', text: 'Deposit link sent by text and paid.', log: 'deposit.paid  booking=held' },
        { when: 'Fri', title: 'Forms and reminder', who: 'sys', kind: 'SMS', text: 'Intake form done. “See you tomorrow at 11.”', log: 'intake.complete  reminder.sent' },
        { when: 'Sat 11:00 AM', title: 'The consult', who: 'team', kind: 'Visit', text: 'Your provider does the part only a person can.', log: 'visit.checked-in' },
        { when: '+6 wks', title: 'Follow-up and rebook', who: 'sys', kind: 'SMS', text: '“Time for your next visit? Tap to book.”', log: 'followup.sent  rebooked=yes' },
      ] },
    ];
    const WHO = { sys: ['System', 'step__who--sys'], team: ['Your team', 'step__who--team'], cust: ['Customer', ''] };
    const tabsEl = $('#demoTabs'), stepsEl = $('#demoSteps'), rail = $('#demoRail'), logEl = $('#demoLog');
    const jobEl = $('#demoJob'), sysEl = $('#demoSys'), sysOfEl = $('#demoSysOf'), teamEl = $('#demoTeam');
    const stampEl = $('#demoStamp'), playBtn = $('#demoPlay'), replayBtn = $('#demoReplay');
    const isRow = () => innerWidth > 860;
    let idx = 0, t = 0, playing = false, auto = true, visible = false, raf = 0, timer = 0, shown = -2;

    const pill = document.createElement('i');
    pill.className = 'tab__pill';
    tabsEl.appendChild(pill);
    SCENARIOS.forEach((s, i) => {
      const b = document.createElement('button');
      b.className = 'tab'; b.type = 'button'; b.setAttribute('role', 'tab'); b.textContent = s.tab;
      b.addEventListener('click', () => { auto = false; load(i, true); });
      tabsEl.appendChild(b);
    });
    const tabs = $$('.tab', tabsEl);
    const movePill = () => { const b = tabs[idx]; pill.style.width = b.offsetWidth + 'px'; pill.style.transform = `translateX(${b.offsetLeft}px)`; };

    function load(i, autoplay) {
      stop();
      idx = i; t = 0; shown = -2;
      const sc = SCENARIOS[i];
      tabs.forEach((b, k) => b.setAttribute('aria-selected', k === i ? 'true' : 'false'));
      movePill();
      jobEl.innerHTML = `Sample job <span aria-hidden="true">/</span> ${sc.tab} <span aria-hidden="true">/</span> <b>${sc.job}</b>`;
      sysOfEl.textContent = sc.steps.filter((s) => s.who === 'sys').length;
      stampEl.textContent = sc.stamp;
      root.style.setProperty('--n', isRow() ? sc.steps.length : 1);
      stepsEl.innerHTML = sc.steps.map((s, k) => `
        <li class="step">
          <button class="step__node" type="button" data-k="${k}" aria-label="Jump to step ${k + 1}: ${s.title}"></button>
          <p class="step__when">${s.when}</p>
          <h3 class="step__title">${s.title}</h3>
          <p class="step__who ${WHO[s.who][1]}">${WHO[s.who][0]}</p>
          <div class="step__card"><span class="step__kind">${s.kind}</span>${s.text}</div>
        </li>`).join('');
      render();
      if (autoplay && visible && !REDUCED) play();
      if (REDUCED) { t = 1; render(); }
    }

    function render() {
      const sc = SCENARIOS[idx], n = sc.steps.length;
      const cur = Math.floor(t * (n - 1) + 1e-6);
      rail.style.setProperty('--t', t.toFixed(4));
      if (cur === shown) return;
      shown = cur;
      const started = t > 0 || playing || cur > 0;
      $$('.step', stepsEl).forEach((li, k) => {
        li.classList.toggle('is-done', started && k <= cur);
        li.classList.toggle('is-now', started && k === cur);
      });
      const done = started ? sc.steps.slice(0, cur + 1) : [];
      sysEl.textContent = done.filter((s) => s.who === 'sys').length;
      teamEl.textContent = done.filter((s) => s.who === 'team').length;
      const s = sc.steps[cur];
      logEl.innerHTML = started ? `<b>${s.when.toLowerCase()}</b>&nbsp;&nbsp;${s.log}` : 'waiting for a lead';
      stampEl.classList.toggle('show', started && cur === n - 1);
    }

    function stop() { playing = false; cancelAnimationFrame(raf); clearTimeout(timer); setBtn(); }
    function setBtn() {
      playBtn.classList.toggle('is-paused', !playing);
      $('.ctl__txt', playBtn).textContent = playing ? 'Pause' : 'Play';
      playBtn.setAttribute('aria-label', playing ? 'Pause the demo' : 'Play the demo');
    }
    function play() {
      const n = SCENARIOS[idx].steps.length;
      if (t >= 1) { t = 0; shown = -2; }
      playing = true; setBtn(); shown = -2; render();
      const hop = () => {
        if (!playing) return;
        const from = t, to = Math.min(1, (Math.floor(t * (n - 1) + 1e-6) + 1) / (n - 1));
        const dur = 950 * Math.max(.35, (to - from) * (n - 1)), t0 = performance.now();
        const tick = (now) => {
          if (!playing) return;
          const k = clamp((now - t0) / dur);
          t = from + (to - from) * easeIO(k);
          render();
          if (k < 1) raf = requestAnimationFrame(tick);
          else if (to >= 1) finish();
          else timer = setTimeout(hop, 900);
        };
        raf = requestAnimationFrame(tick);
      };
      timer = setTimeout(hop, t === 0 ? 900 : 250);
    }
    function finish() {
      playing = false; setBtn();
      if (auto && visible) timer = setTimeout(() => load((idx + 1) % SCENARIOS.length, true), 3600);
    }

    playBtn.addEventListener('click', () => { auto = false; playing ? stop() : play(); });
    replayBtn.addEventListener('click', () => { auto = false; t = 0; shown = -2; stop(); render(); play(); });
    stepsEl.addEventListener('click', (e) => {
      const b = e.target.closest('.step__node'); if (!b) return;
      auto = false; stop(); t = +b.dataset.k / (SCENARIOS[idx].steps.length - 1); shown = -2; render();
    });

    // scrub
    const track = $('.demo__track', rail);
    const seek = (e) => { const r = track.getBoundingClientRect(); t = clamp((e.clientX - r.left) / r.width); render(); };
    rail.addEventListener('pointerdown', (e) => {
      if (!isRow() || e.target.closest('.step__node')) return;
      const r = track.getBoundingClientRect();
      if (e.clientY < r.top - 16 || e.clientY > r.top + 20) return;
      auto = false; stop(); shown = -2;
      rail.classList.add('is-drag'); rail.setPointerCapture(e.pointerId); seek(e);
      const move = (ev) => seek(ev);
      const up = () => { rail.classList.remove('is-drag'); rail.removeEventListener('pointermove', move); rail.removeEventListener('pointerup', up); rail.removeEventListener('pointercancel', up); };
      rail.addEventListener('pointermove', move); rail.addEventListener('pointerup', up); rail.addEventListener('pointercancel', up);
    });

    let wasRow = isRow();
    addEventListener('resize', () => { movePill(); if (isRow() !== wasRow) { wasRow = isRow(); root.style.setProperty('--n', wasRow ? SCENARIOS[idx].steps.length : 1); } });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(movePill);

    load(0, false);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && auto && !playing && !REDUCED) { clearTimeout(timer); timer = setTimeout(() => { if (visible && auto && !playing) play(); }, t === 0 ? 1500 : 300); }
      if (!visible && auto) stop();
    }, { threshold: 0.3 }).observe(root);
  })();

  /* ---------- tapes: endless, and faster when you scroll ---------- */
  const tapes = $$('[data-tape]').map((run) => {
    const dir = +run.dataset.tape;
    const base = run.innerHTML;
    let html = base;
    for (let i = 0; i < 5; i++) html += base;
    run.innerHTML = html;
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

    nav.classList.toggle('is-stuck', y > 24);
    if (y > 500 && dy > 4) nav.classList.add('is-hidden');
    else if (dy < -4 || y <= 500) nav.classList.remove('is-hidden');

    if (words.length) {
      const r = sayP.getBoundingClientRect();
      const p = clamp((vh * 0.86 - r.top) / (r.height + vh * 0.42));
      const n = words.length;
      words.forEach((w, i) => w.style.setProperty('--o', clamp(p * (n + 6) - i, 0, 1).toFixed(2)));
    }
    if (stepsWrap) {
      const r = stepsWrap.getBoundingClientRect();
      const p = clamp((vh * 0.8 - r.top) / Math.max(1, Math.min(r.height, vh * 0.55)));
      stepsWrap.style.setProperty('--p', p.toFixed(3));
      stps.forEach((s, i) => s.classList.toggle('on', REDUCED || p > i / stps.length + 0.02));
    }
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener('resize', onScroll);
  onScroll();
  (function velLoop() { // ease the tapes back to cruising speed
    vel *= 0.92;
    const rate = 1 + Math.min(7, vel / 9);
    tapes.forEach((a) => { a.playbackRate += (rate - a.playbackRate) * 0.12; });
    requestAnimationFrame(velLoop);
  })();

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
  const openRow = (row) => rows.forEach((r) => { const a = r === row; r.classList.toggle('is-active', a); $('.svc__btn', r).setAttribute('aria-expanded', a); });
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
      $('#srCost').textContent = `$${fmt(cost)} a year, ${fmt(hrs)} hours. At that share, $${fmt(cost * share)} and ${fmt(hrs * share)} hours come back.`;
    }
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
    const say = (text, cls) => { msg.className = 'form__msg ' + (cls || ''); msg.innerHTML = text; };
    const mailto = (d) => {
      const lines = [`Name: ${d.name}`, `Email: ${d.email}`];
      if (d.business) lines.push(`Business: ${d.business}`);
      if (d.budget) lines.push(`Budget: ${d.budget}`);
      const body = lines.concat('', d.message).join('\n');
      location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Audit request from ' + d.name)}&body=${encodeURIComponent(body)}`;
      track('call_request_fallback');
      say(`Your email app should have opened with the request filled in. If it did not, write to <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a>.`, 'warn');
    };
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f).entries());
      if (d.company_site) return; // honeypot
      delete d.company_site;
      let bad = false;
      $$('.fld', f).forEach((fld) => {
        const el = $('input, textarea', fld);
        const invalid = el.required && !el.value.trim() || (el.type === 'email' && el.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(el.value));
        fld.classList.toggle('bad', !!invalid); if (invalid && !bad) { bad = true; el.focus(); }
      });
      if (bad) return say('Add your name, a valid email and a line about the work.', 'err');
      track('call_request_submitted');
      if (!FORM_ENDPOINT) return mailto(d);
      say('Sending…');
      try {
        // Same-site handler first (when the host has one), then the form service.
        let sent = false;
        for (const url of ['/api/contact', FORM_ENDPOINT]) {
          try {
            const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) });
            if (res.ok) { sent = true; break; }
            if (res.status === 422) break;
          } catch (e) { /* try the next one */ }
        }
        if (!sent) throw new Error('send failed');
        track('call_request_accepted');
        f.reset(); say('Thanks. We\u2019ll reply within 24 hours to set a time.', 'ok');
      } catch (err) { mailto(d); }
    });
    f.addEventListener('input', (e) => { const fld = e.target.closest('.fld'); if (fld) fld.classList.remove('bad'); });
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
      window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 84, behavior: smooth && !REDUCED ? 'smooth' : 'instant' });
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

  const yr = $('#yr'); if (yr) yr.textContent = new Date().getFullYear();
})();
