/* =========================================================
   PAUL.EXE — a portfolio you can play
   Vanilla JS, no dependencies.
   ========================================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  /* ---------------------------------------------------------
     SAVE FILE (localStorage, always optional)
     --------------------------------------------------------- */
  const SAVE_KEY = 'paul-exe-save-v1';
  const loadSave = () => {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
  };
  const saved = loadSave();

  const SECTIONS = ['alternance', 'projets', 'competences', 'vibe-coding', 'parcours', 'my-school', 'contact'];

  const ACHIEVEMENTS = [
    { id: 'start',    icon: 'star',   name: 'Press Start',   desc: 'Started the adventure.',                   hint: 'Every game begins with one button.' },
    { id: 'listener', icon: 'chat',   name: 'Good Listener', desc: 'Read every line of Paul’s dialogue.',      hint: 'Talk to Paul until he has nothing left to say.' },
    { id: 'poke',     icon: 'heart',  name: 'Poke Master',   desc: 'Poked the avatar 5 times.',                hint: 'Someone on the title screen wants attention.' },
    { id: 'explorer', icon: 'map',    name: 'Explorer',      desc: 'Visited every area of the map.',           hint: 'Scroll through every section.' },
    { id: 'audio',    icon: 'sound',  name: 'Chiptune Fan',  desc: 'Turned the sound effects on.',             hint: 'Your ears are missing something.' },
    { id: 'debug',    icon: 'bug',    name: 'Debugger',      desc: 'Squashed a wild bug.',                     hint: 'Bugs sometimes crawl across the screen…' },
    { id: 'recruit',  icon: 'scroll', name: 'Recruiter',     desc: 'Grabbed the resume or opened a contact.',  hint: 'The main quest giver is waiting.' },
    { id: 'vibe',     icon: 'terminal', name: 'Vibe Coder',  desc: 'Replayed the Claude Code session.',        hint: 'A terminal is waiting for a replay.' },
    { id: 'cheat',    icon: 'trophy', name: 'Old School',    desc: 'Entered the legendary cheat code.',        hint: '↑ ↑ ↓ ↓ ← → ← → B A' },
  ];
  const ACH_IDS = ACHIEVEMENTS.map((a) => a.id);

  const asSet = (arr, allowed) => new Set((Array.isArray(arr) ? arr : []).filter((x) => allowed.includes(x)));
  const state = {
    ach: asSet(saved.ach, ACH_IDS),
    visited: asSet(saved.visited, SECTIONS),
    obj: asSet(saved.obj, ['cv', 'contact']),
    sound: saved.sound === true,
    bugs: Number(saved.bugs) || 0,
    pokes: 0,
  };

  const persist = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        ach: [...state.ach], visited: [...state.visited], obj: [...state.obj], sound: state.sound, bugs: state.bugs,
      }));
    } catch { /* private mode: the game still works, it just won't remember */ }
  };

  /* ---------------------------------------------------------
     PIXEL SPRITES (drawn from text grids → crisp SVG)
     --------------------------------------------------------- */
  function pixelRects(rows, palette) {
    let out = '';
    rows.forEach((row, y) => {
      let x = 0;
      while (x < row.length) {
        const ch = row[x];
        const color = palette[ch];
        if (!color) { x++; continue; }
        let run = 1;
        while (row[x + run] === ch) run++;
        out += `<rect x="${x}" y="${y}" width="${run}" height="1" fill="${color}"/>`;
        x += run;
      }
    });
    return out;
  }

  function pixelSVG(rows, palette, inner = null) {
    const h = rows.length;
    const w = Math.max(...rows.map((r) => r.length));
    return `<svg viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges" aria-hidden="true" focusable="false">${inner ?? pixelRects(rows, palette)}</svg>`;
  }

  // Chibi sprite of Paul (18 × 26): short spiky ash-blond hair, black rectangular
  // glasses (purple anti-blue-light glint), blue eyes, thin mustache + goatee, black sweater
  const AVATAR = [
    '.....kk.kk.kk.....', //  0  spiky top
    '...kkhhkhhkhhkk...',
    '..khhhHhhHhhHhhk..',
    '.khhHhhhhhhhhhHhk.',
    '.khhhhhhhhhhhhhhk.',
    '.khhshhhhhhhhshhk.', //  5  hairline
    '.khsssssssssssshk.', //  6  forehead
    '.kssBBssssssBBssk.', //  7  eyebrows
    '.kggggggssggggggk.', //  8  glasses: top of the frames
    'SggLweVggggLweVggS', //  9  ears, temples, lenses, eyes, bridge
    'SkgLeeLgssgLeeLgkS', // 10
    'SkggggggssggggggkS', // 11  bottom of the frames
    '.kscsssssssssscsk.', // 12  cheeks
    '.ksssssqqqqsssssk.', // 13  thin mustache
    '..kssssmmmmssssk..', // 14  closed mouth
    '...ksssrrrrsssk...', // 15  goatee
    '....ksrrrrrrsk....', // 16
    '......krrrrk......', // 17  goatee below the chin
    '....kdDksskDdk....', // 18  crew neck
    '...kddddddddddk...',
    '...ksddddddddsk...',
    '...ksddddddddsk...',
    '....kllllllllk....',
    '....kllk..kllk....',
    '...kbbbk..kbbbk...',
    '...kkkkk..kkkkk...',
  ];
  const AVATAR_PAL = {
    k: '#1b1538', h: '#7d6a4a', H: '#a8946c', B: '#6a5638', s: '#ffd9c2', S: '#f0bc9c',
    c: '#ffb0bd', m: '#c0606f', q: '#b9976f', r: '#8a6a48', g: '#121019', L: '#e4e7f8',
    V: '#9d86ff', e: '#2c55b8', w: '#ffffff', d: '#302b45', D: '#4f4870', l: '#262047', b: '#ff4f9a',
  };

  // layers: base (eyes painted as skin) → dark eyes (hidden to blink)
  // → eye glint (moves inside the eye to follow the cursor)
  function avatarSVG(rows) {
    const base = rows.map((r) => r.replace(/[ew]/g, 's'));
    const eyes = rows.map((r) => r.replace(/[^ew]/g, '.').replace(/w/g, 'e'));
    const glint = rows.map((r) => r.replace(/[^w]/g, '.'));
    const inner = `${pixelRects(base, AVATAR_PAL)}<g class="eyes">${pixelRects(eyes, AVATAR_PAL)}<g class="eyes-track">${pixelRects(glint, AVATAR_PAL)}</g></g>`;
    return pixelSVG(rows, AVATAR_PAL, inner);
  }

  const BUG = [
    '..k......k..',
    '...k....k...',
    '...kkkkkk...',
    '..kGwGGwGk..',
    'k.kggggggk.k',
    '.kkgGggGgkk.',
    'k.kggggggk.k',
    '.kkgGggGgkk.',
    'k.kggggggk.k',
    '...kkkkkk...',
  ];
  const BUG_SVG = pixelSVG(BUG, { k: '#10331f', g: '#4dff8f', G: '#1fae5a', w: '#ffffff' });

  // single-colour icons (use currentColor)
  const X = { X: 'currentColor' };
  const ICONS = {
    trophy: pixelSVG(['XXXXXXXX', 'X.XXXX.X', 'X.XXXX.X', '.XXXXXX.', '..XXXX..', '...XX...', '..XXXX..', '.XXXXXX.'], X),
    lock: pixelSVG(['..XXX..', '.X...X.', '.X...X.', 'XXXXXXX', 'XXX.XXX', 'XXX.XXX', 'XXXXXXX', 'XXXXXXX'], X),
    sound: pixelSVG(['....X.....', '...XX..X..', 'XXXXX...X.', 'XXXXX.X.X.', 'XXXXX.X.X.', 'XXXXX...X.', '...XX..X..', '....X.....'], X),
    mute: pixelSVG(['....X.....', '...XX.....', 'XXXXX.X..X', 'XXXXX..XX.', 'XXXXX..XX.', 'XXXXX.X..X', '...XX.....', '....X.....'], X),
    star: pixelSVG(['....X....', '....X....', '...XXX...', 'XXXXXXXXX', '.XXXXXXX.', '..XXXXX..', '..XX.XX..', '.XX...XX.', '.X.....X.'], X),
    heart: pixelSVG(['.XX..XX.', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..', '...XX...'], X),
    scroll: pixelSVG(['XXXXXX.', 'X....XX', 'X.XX..X', 'X.....X', 'X.XXX.X', 'X.....X', 'X.XXX.X', 'X.....X', 'XXXXXXX'], X),
    chat: pixelSVG(['XXXXXXXXX', 'X.......X', 'X.XX.XX.X', 'X.......X', 'XXXXXXXXX', '..XX.....', '.XX......'], X),
    map: pixelSVG(['XXX.XXX.X', 'X.XXX.XXX', 'X..X..X.X', 'X..X..X.X', 'X..X..X.X', 'XXX.XXX.X', '.X...X.XX'], X),
    bug: pixelSVG(['X.....X', '.X...X.', '..XXX..', 'XXXXXXX', '.XXXXX.', 'XXXXXXX', '.XXXXX.', 'X.XXX.X'], X),
    terminal: pixelSVG(['XXXXXXXXXX', 'X........X', 'X.X......X', 'X..X.....X', 'X.X..XXX.X', 'X........X', 'XXXXXXXXXX'], X),
  };

  // Claude Code's mascot, redrawn from its terminal block glyphs
  //  ▐▛███▜▌
  // ▝▜█████▛▘
  //   ▘▘ ▝▝
  // Terminal "pixels" are twice as tall as wide, hence scale(1 2).
  function buddySVG() {
    const C = '#d77757';
    const r = (x, y, w, h, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}"/>`;
    const legs = (xs, cls) => `<g class="${cls}">${xs.map((x) => r(x, 4, 1, 1, C)).join('')}</g>`;
    return '<svg viewBox="0 0 18 10" shape-rendering="crispEdges" aria-hidden="true" focusable="false"><g transform="scale(1 2)">'
      + r(3, 0, 12, 4, C)
      + `<g class="b-eyes">${r(5, 1, 1, 1, '#1b1538')}${r(12, 1, 1, 1, '#1b1538')}</g>`
      + r(1, 2, 2, 1, C)
      + `<g class="b-arm-down">${r(15, 2, 2, 1, C)}</g>`
      + `<g class="b-arm-up">${r(15, 1, 2, 1, C)}</g>`
      + legs([4, 6, 11, 13], 'b-legs-a')
      + legs([5, 7, 10, 12], 'b-legs-b')
      + '</g></svg>';
  }

  $$('[data-sprite="avatar"]').forEach((el) => { el.innerHTML = avatarSVG(AVATAR); });
  $$('[data-sprite="buddy"]').forEach((el) => { el.innerHTML = buddySVG(); });
  $$('[data-sprite="face"]').forEach((el) => { el.innerHTML = pixelSVG(AVATAR.slice(0, 18), AVATAR_PAL); });
  $$('[data-icon]').forEach((el) => { el.innerHTML = ICONS[el.dataset.icon] || ''; });

  /* ---------------------------------------------------------
     CHIPTUNE SOUND EFFECTS (WebAudio, off by default)
     --------------------------------------------------------- */
  const sfx = (() => {
    let ac = null;
    let master = null;
    const ctx = () => {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        ac = new AC();
        master = ac.createGain();
        master.gain.value = 0.1;
        master.connect(ac.destination);
      }
      if (ac.state === 'suspended') ac.resume();
      return ac;
    };
    const tone = (freq, dur = 0.08, { type = 'square', delay = 0, slide = 0, vol = 1 } = {}) => {
      if (!state.sound) return;
      const a = ctx();
      if (!a) return;
      const t = a.currentTime + delay;
      const osc = a.createOscillator();
      const gain = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(t);
      osc.stop(t + dur + 0.03);
    };
    const noise = (dur = 0.18, vol = 0.8) => {
      if (!state.sound) return;
      const a = ctx();
      if (!a) return;
      const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = a.createBufferSource();
      const gain = a.createGain();
      gain.gain.value = vol;
      src.buffer = buf;
      src.connect(gain);
      gain.connect(master);
      src.start();
    };
    return {
      wake: () => { if (state.sound) ctx(); },
      blip: () => tone(880, 0.035, { vol: 0.3 }),
      type: () => tone(rand(500, 600), 0.03, { vol: 0.22 }),
      select: () => { tone(660, 0.06); tone(990, 0.09, { delay: 0.06 }); },
      coin: () => { tone(988, 0.07); tone(1319, 0.28, { delay: 0.07 }); },
      jump: () => tone(280, 0.16, { slide: 620 }),
      achievement: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.13, { delay: i * 0.08 })),
      levelUp: () => [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.11, { delay: 0.35 + i * 0.065, type: i % 2 ? 'square' : 'triangle' })),
      squash: () => { noise(0.2); tone(220, 0.16, { slide: -170, type: 'sawtooth' }); },
      error: () => tone(170, 0.28, { type: 'sawtooth', slide: -70 }),
      tick: () => tone(440, 0.05, { vol: 0.35 }),
      cheat: () => [262, 330, 392, 523, 392, 523, 659, 1047].forEach((f, i) => tone(f, 0.09, { delay: i * 0.07 })),
    };
  })();

  // browsers only allow audio after a user gesture
  ['pointerdown', 'keydown'].forEach((evt) => window.addEventListener(evt, () => sfx.wake(), { once: true, passive: true }));

  /* ---------------------------------------------------------
     FX CANVAS — pixel sparks & confetti (on top of everything)
     --------------------------------------------------------- */
  const fx = (() => {
    const canvas = $('#fx');
    const g = canvas.getContext('2d');
    const COLORS = ['#ff4f9a', '#ffd23f', '#3ef2ff', '#4dff8f', '#7b6cff', '#ffffff'];
    let W = 0;
    let H = 0;
    let running = false;
    const parts = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const tick = () => {
      g.clearRect(0, 0, W, H);
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life++;
        p.vy += p.g;
        p.vx *= 0.985;
        p.x += p.vx;
        p.y += p.vy;
        const k = 1 - p.life / p.max;
        if (k <= 0 || p.y > H + 30) { parts.splice(i, 1); continue; }
        g.globalAlpha = Math.min(1, k * 1.6);
        g.fillStyle = p.c;
        const sw = p.flip ? Math.max(1, p.s * Math.abs(Math.cos(p.life * 0.12 + p.seed))) : Math.max(1, p.s * (0.4 + k * 0.6));
        g.fillRect(Math.round(p.x - sw / 2), Math.round(p.y - p.s / 2), Math.round(sw), Math.round(p.s));
      }
      g.globalAlpha = 1;
      if (parts.length) requestAnimationFrame(tick);
      else { running = false; g.clearRect(0, 0, W, H); }
    };
    const start = () => { if (!running) { running = true; requestAnimationFrame(tick); } };

    const burst = (x, y, n = 14, { power = 4, colors = COLORS, gravity = 0.2 } = {}) => {
      if (reduceMotion) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = power * rand(0.4, 1.3);
        parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - power * 0.45, g: gravity, s: rand(3, 6), c: pick(colors), life: 0, max: rand(28, 52) });
      }
      start();
    };

    const confetti = () => {
      if (reduceMotion) return;
      for (let i = 0; i < 140; i++) {
        parts.push({ x: rand(0, W), y: rand(-H * 0.6, -10), vx: rand(-0.8, 0.8), vy: rand(1, 3), g: 0.025, s: rand(5, 9), c: pick(COLORS), life: 0, max: rand(220, 320), flip: true, seed: rand(0, 6) });
      }
      start();
    };

    window.addEventListener('resize', resize);
    resize();
    return { burst, confetti };
  })();

  // tactile feedback on every click
  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    fx.burst(e.clientX, e.clientY, 8, { power: 2.6 });
  }, { passive: true });

  /* ---------------------------------------------------------
     BACKGROUND — interactive pixel starfield
     --------------------------------------------------------- */
  (() => {
    const canvas = $('#bg');
    const g = canvas.getContext('2d');
    const COLORS = ['#ffffff', '#cfc8ff', '#3ef2ff', '#ff9ac6', '#ffd23f'];
    let W = 0;
    let H = 0;
    let stars = [];
    let t = 0;
    let mx = 0;
    let my = 0;
    let ox = 0;
    let oy = 0;
    let cursor = null;
    let shooting = null;
    let nextShoot = rand(200, 500);

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(190, (W * H) / 8000));
      stars = Array.from({ length: count }, () => ({
        x: rand(0, W),
        y: rand(0, H),
        z: 1 + Math.floor(Math.random() * 3),
        tw: rand(0, Math.PI * 2),
        sp: rand(0.02, 0.06),
        c: Math.random() < 0.7 ? COLORS[0] : pick(COLORS.slice(1)),
      }));
      if (reduceMotion) draw();
    };

    const draw = () => {
      g.clearRect(0, 0, W, H);
      const scroll = window.scrollY;
      const cheat = document.body.classList.contains('cheat');
      const lines = [];
      for (const s of stars) {
        const px = (((s.x + ox * s.z * 8) % W) + W) % W;
        const py = (((s.y - scroll * s.z * 0.05 + oy * s.z * 8) % H) + H) % H;
        let a = reduceMotion ? 0.7 : 0.35 + 0.65 * Math.abs(Math.sin(s.tw + t * s.sp));
        let size = s.z;
        if (cursor) {
          const d = Math.hypot(px - cursor.x, py - cursor.y);
          if (d < 130) {
            a = 1;
            size += 1;
            lines.push([px, py, 1 - d / 130]);
          }
        }
        g.globalAlpha = a;
        g.fillStyle = cheat ? `hsl(${(t * 3 + s.x) % 360} 100% 70%)` : s.c;
        g.fillRect(Math.round(px), Math.round(py), size, size);
        if (s.z === 3 && a > 0.92) {
          g.globalAlpha = a * 0.5;
          g.fillRect(Math.round(px) - 2, Math.round(py) + 1, size + 4, 1);
          g.fillRect(Math.round(px) + 1, Math.round(py) - 2, 1, size + 4);
        }
      }
      // constellation lines between the cursor and nearby stars
      if (cursor && lines.length) {
        g.lineWidth = 1;
        for (const [x, y, k] of lines) {
          g.globalAlpha = k * 0.35;
          g.strokeStyle = cheat ? `hsl(${(t * 3) % 360} 100% 70%)` : '#7b6cff';
          g.beginPath();
          g.moveTo(cursor.x, cursor.y);
          g.lineTo(x + 1, y + 1);
          g.stroke();
        }
      }
      // shooting star
      if (shooting) {
        const s = shooting;
        for (let i = 0; i < 14; i++) {
          g.globalAlpha = (1 - i / 14) * (1 - s.life / s.max);
          g.fillStyle = i < 2 ? '#ffffff' : '#ffd23f';
          g.fillRect(Math.round(s.x - s.vx * i * 0.6), Math.round(s.y - s.vy * i * 0.6), 3, 3);
        }
      }
      g.globalAlpha = 1;
    };

    const loop = () => {
      t++;
      ox += (mx - ox) * 0.05;
      oy += (my - oy) * 0.05;
      if (shooting) {
        shooting.x += shooting.vx;
        shooting.y += shooting.vy;
        shooting.life++;
        if (shooting.life > shooting.max) shooting = null;
      } else if (--nextShoot <= 0) {
        shooting = { x: rand(W * 0.3, W * 1.1), y: rand(-20, H * 0.3), vx: -rand(7, 10), vy: rand(2.5, 4), life: 0, max: 70 };
        nextShoot = rand(300, 700);
      }
      draw();
      requestAnimationFrame(loop);
    };

    window.addEventListener('resize', resize);
    resize();
    if (!reduceMotion) {
      window.addEventListener('pointermove', (e) => {
        mx = -(e.clientX / W - 0.5);
        my = -(e.clientY / H - 0.5);
        if (finePointer) cursor = { x: e.clientX, y: e.clientY };
      }, { passive: true });
      document.addEventListener('pointerleave', () => { cursor = null; });
      requestAnimationFrame(loop);
    }
  })();

  /* ---------------------------------------------------------
     HUD — XP, levels, achievements, toasts
     --------------------------------------------------------- */
  const XP_SECTION = 50;
  const XP_ACH = 100;
  const XP_PER_LV = 150;
  const MAX_XP = SECTIONS.length * XP_SECTION + ACHIEVEMENTS.length * XP_ACH;
  const xpTotal = () => state.visited.size * XP_SECTION + state.ach.size * XP_ACH;
  const levelOf = (xp) => 1 + Math.floor(xp / XP_PER_LV);
  let shownLevel = levelOf(xpTotal());

  const hudLv = $('#hud-lv');
  const hudLvWrap = $('#hud-lv-wrap');
  const hudXp = $('#hud-xp');
  const hudXpFill = $('#hud-xp-fill');
  const hudAch = $('#hud-ach');
  const trophyBtn = $('#btn-trophy');

  function renderHUD({ silent = false } = {}) {
    const xp = xpTotal();
    const lv = levelOf(xp);
    const maxed = xp >= MAX_XP;
    hudLv.textContent = maxed ? 'MAX' : String(lv);
    $$('.lv-mirror').forEach((el) => { el.textContent = maxed ? 'MAX' : String(lv); });
    hudXpFill.style.width = `${maxed ? 100 : ((xp % XP_PER_LV) / XP_PER_LV) * 100}%`;
    hudXp.setAttribute('aria-valuenow', String(Math.round((xp / MAX_XP) * 100)));
    hudAch.textContent = `${state.ach.size}/${ACHIEVEMENTS.length}`;
    document.body.classList.toggle('complete', state.ach.size === ACHIEVEMENTS.length);
    if (lv > shownLevel && !silent) levelUp(lv);
    shownLevel = lv;
  }

  function levelUp(lv) {
    const box = $('#levelup');
    $('#levelup-lv').textContent = String(lv);
    box.classList.remove('show');
    void box.offsetWidth;
    box.classList.add('show');
    hudLvWrap.classList.remove('flash');
    void hudLvWrap.offsetWidth;
    hudLvWrap.classList.add('flash');
    sfx.levelUp();
  }

  function xpPop(text) {
    const r = hudXp.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'xp-pop';
    el.textContent = text;
    el.style.left = `${r.left}px`;
    el.style.top = `${r.bottom + 6}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  function toast({ kicker, title, desc = '', icon = 'trophy', variant = '' }) {
    const wrap = $('#toasts');
    const el = document.createElement('div');
    el.className = `toast ${variant}`.trim();
    el.innerHTML = `<div class="toast-ico">${ICONS[icon] || ICONS.star}</div><div><p class="toast-kicker"></p><p class="toast-title"></p><p class="toast-desc"></p></div>`;
    $('.toast-kicker', el).textContent = kicker;
    $('.toast-title', el).textContent = title;
    $('.toast-desc', el).textContent = desc;
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 350);
    }, 4000);
  }

  function unlock(id) {
    if (state.ach.has(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    state.ach.add(id);
    persist();
    sfx.achievement();
    toast({ kicker: 'ACHIEVEMENT UNLOCKED', title: a.name, desc: a.desc, icon: a.icon });
    xpPop(`+${XP_ACH} XP`);
    trophyBtn.classList.remove('bump');
    void trophyBtn.offsetWidth;
    trophyBtn.classList.add('bump');
    renderHUD();
    renderAchList();
    if (state.ach.size === ACHIEVEMENTS.length) setTimeout(completeGame, 1600);
  }

  function completeGame() {
    fx.confetti();
    sfx.cheat();
    toast({ kicker: '100% COMPLETE', title: 'Thanks for playing!', desc: 'You found everything. Now let’s build something together?', icon: 'heart', variant: 'info' });
  }

  function visit(id) {
    if (!SECTIONS.includes(id) || state.visited.has(id)) return;
    state.visited.add(id);
    persist();
    xpPop(`+${XP_SECTION} XP`);
    renderHUD();
    if (SECTIONS.every((s) => state.visited.has(s))) unlock('explorer');
  }

  /* achievements dialog */
  const achDialog = $('#ach-dialog');
  function renderAchList() {
    const list = $('#ach-list');
    list.innerHTML = '';
    ACHIEVEMENTS.forEach((a) => {
      const got = state.ach.has(a.id);
      const li = document.createElement('li');
      li.className = `ach${got ? ' unlocked' : ''}`;
      li.innerHTML = `<span class="ach-ico">${got ? ICONS[a.icon] : ICONS.lock}</span><span><span class="ach-name"></span><span class="ach-desc"></span></span>`;
      $('.ach-name', li).textContent = got ? a.name : '???';
      $('.ach-desc', li).textContent = got ? a.desc : `Hint: ${a.hint}`;
      list.appendChild(li);
    });
    const pct = Math.round((state.ach.size / ACHIEVEMENTS.length) * 100);
    $('#ach-bar').style.width = `${pct}%`;
    $('#ach-meta').textContent = `${state.ach.size}/${ACHIEVEMENTS.length} unlocked · ${pct}% complete · ${state.bugs} bug${state.bugs === 1 ? '' : 's'} squashed · ${xpTotal()} XP`;
  }

  trophyBtn.addEventListener('click', () => {
    renderAchList();
    sfx.select();
    if (typeof achDialog.showModal === 'function') achDialog.showModal();
    else achDialog.setAttribute('open', '');
  });
  const closeAch = () => {
    if (typeof achDialog.close === 'function') achDialog.close();
    else achDialog.removeAttribute('open');
  };
  $('#ach-close').addEventListener('click', closeAch);
  achDialog.addEventListener('click', (e) => { if (e.target === achDialog) closeAch(); });

  const resetBtn = $('#ach-reset');
  let resetTimer = null;
  resetBtn.addEventListener('click', () => {
    if (!resetBtn.dataset.armed) {
      resetBtn.dataset.armed = '1';
      resetBtn.textContent = 'Sure? Click again';
      resetTimer = setTimeout(() => { delete resetBtn.dataset.armed; resetBtn.textContent = 'Reset save'; }, 3000);
      return;
    }
    clearTimeout(resetTimer);
    delete resetBtn.dataset.armed;
    resetBtn.textContent = 'Reset save';
    state.ach.clear();
    state.visited.clear();
    state.obj.clear();
    state.bugs = 0;
    persist();
    renderHUD({ silent: true });
    renderAchList();
    renderObjectives();
    sfx.error();
    toast({ kicker: 'SAVE FILE', title: 'Save erased', desc: 'New game started. Good luck!', icon: 'scroll', variant: 'error' });
  });

  /* ---------------------------------------------------------
     SOUND TOGGLE
     --------------------------------------------------------- */
  const soundBtn = $('#btn-sound');
  const renderSound = () => {
    soundBtn.setAttribute('aria-pressed', String(state.sound));
    $('#sound-label').textContent = state.sound ? 'ON' : 'OFF';
    $('#sound-ico').innerHTML = state.sound ? ICONS.sound : ICONS.mute;
  };
  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    persist();
    renderSound();
    if (state.sound) {
      sfx.wake();
      sfx.select();
      unlock('audio');
    }
  });

  // hover blips on interactive things
  let lastHover = null;
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest('a, button, .dialog, .stat, .gstat');
    if (el === lastHover) return;
    lastHover = el;
    if (el && !el.classList.contains('bug')) sfx.blip();
  });

  /* ---------------------------------------------------------
     MOBILE MENU + NAV
     --------------------------------------------------------- */
  const menu = $('#hud-menu');
  const menuToggle = $('#menu-toggle');
  const setMenu = (open) => {
    menu.classList.toggle('open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
  };
  menuToggle.addEventListener('click', () => { setMenu(!menu.classList.contains('open')); sfx.select(); });
  document.addEventListener('click', (e) => { if (!menu.contains(e.target)) setMenu(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  $$('#menu-list a').forEach((a) => a.addEventListener('click', () => { setMenu(false); sfx.select(); }));

  /* ---------------------------------------------------------
     BOOT SCREEN
     --------------------------------------------------------- */
  const TIPS = [
    'Poke the avatar to say hi.',
    'Click the dialogue box to read the next line.',
    'Turn on the sound for some chiptune blips.',
    'Bugs sometimes crawl across the screen. Squash them!',
    'There is a legendary code hidden somewhere…',
    'Visit every area to level up.',
    'Replay the Claude Code session in the Special skill area.',
  ];

  function boot(done) {
    const el = $('#loader');
    let seen = false;
    try { seen = sessionStorage.getItem('paul-exe-booted') === '1'; } catch { /* ignore */ }
    if (!el || reduceMotion || seen) {
      if (el) el.remove();
      done();
      return;
    }
    $('#loader-tip').textContent = pick(TIPS);
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      el.classList.add('done');
      try { sessionStorage.setItem('paul-exe-booted', '1'); } catch { /* ignore */ }
      setTimeout(() => el.remove(), 450);
      done();
    };
    el.addEventListener('click', finish);
    window.addEventListener('keydown', finish, { once: true });
    setTimeout(finish, 1500);
  }

  /* ---------------------------------------------------------
     DIALOGUE BOX (typewriter)
     --------------------------------------------------------- */
  const LINES = [
    'Hi, I’m Paul! Welcome to my portfolio.',
    'First-year student at Zone01 Rouen.',
    'I explore different programming languages through various hands-on projects.',
    'I’m currently an apprentice developer… and my contact stays open!',
  ];

  const dialog = (() => {
    const box = $('#dialog');
    const out = $('#dialog-text');
    const sr = $('#dialog-sr');
    const count = $('#dialog-count');
    let index = 0;
    let typing = false;
    let timer = null;

    const finish = () => {
      clearInterval(timer);
      out.textContent = LINES[index];
      typing = false;
      box.classList.remove('typing');
      if (index === LINES.length - 1) unlock('listener');
    };

    const show = (i) => {
      index = i;
      const full = LINES[index];
      sr.textContent = full;
      count.textContent = `${index + 1}/${LINES.length}`;
      box.classList.add('typing');
      typing = true;
      if (reduceMotion) { finish(); return; }
      let n = 0;
      out.textContent = '';
      clearInterval(timer);
      timer = setInterval(() => {
        n++;
        out.textContent = full.slice(0, n);
        if (n % 2 === 0 && full[n - 1] !== ' ') sfx.type();
        if (n >= full.length) finish();
      }, 26);
    };

    const next = () => {
      if (typing) { finish(); return; }
      sfx.blip();
      show((index + 1) % LINES.length);
    };

    box.addEventListener('click', next);
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); next(); }
    });

    return { start: () => show(0) };
  })();

  /* ---------------------------------------------------------
     AVATAR — poke it, it follows your cursor with its eyes
     --------------------------------------------------------- */
  const avatar = $('#avatar');
  const speech = $('#speech');
  const POKE_LINES = [
    'Hey there! Nice to meet you.',
    'Ouch! I’m a developer, not a punching bag.',
    'Have you tried my Arkanoid? Hit PLAY!',
    'It works on my machine™',
    'Psst… try ↑↑↓↓←→←→BA.',
    'Okay okay, you win. Achievement unlocked?',
    'git commit -m "got poked again"',
    'Already an apprentice, but always happy to chat!',
    'Every squashed bug = more XP!',
    'I vibe code with Claude Code. See my special skill!',
  ];
  let sayTimer = null;
  const say = (text, ms = 2800) => {
    speech.textContent = text;
    speech.classList.add('show');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => speech.classList.remove('show'), ms);
  };

  avatar.addEventListener('click', () => {
    state.pokes++;
    avatar.classList.remove('jump');
    void avatar.offsetWidth;
    avatar.classList.add('jump');
    sfx.jump();
    say(POKE_LINES[(state.pokes - 1) % POKE_LINES.length]);
    const r = avatar.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height * 0.25, 16, { power: 4.5 });
    if (state.pokes >= 5) unlock('poke');
  });
  avatar.addEventListener('animationend', (e) => {
    if (e.animationName === 'jump') avatar.classList.remove('jump');
  });

  // the eye glint follows the cursor inside each 2×2 eye (behind the glasses)
  const eyes = $('.eyes-track', avatar);
  let eyeRaf = null;
  window.addEventListener('pointermove', (e) => {
    if (eyeRaf || !eyes) return;
    eyeRaf = requestAnimationFrame(() => {
      eyeRaf = null;
      const r = avatar.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height * 0.4;
      const dx = e.clientX > cx + 30 ? 1 : 0;
      const dy = e.clientY > cy + 80 ? 1 : 0;
      eyes.setAttribute('transform', `translate(${dx} ${dy})`);
    });
  }, { passive: true });

  // blinking
  const eyesInner = $('.eyes', avatar);
  if (eyesInner && !reduceMotion) {
    const blink = () => {
      eyesInner.setAttribute('opacity', '0');
      setTimeout(() => eyesInner.removeAttribute('opacity'), 130);
      setTimeout(blink, rand(2500, 5500));
    };
    setTimeout(blink, 2500);
  }

  /* ---------------------------------------------------------
     PRESS START / RESUME / OBJECTIVES / CONTACT
     --------------------------------------------------------- */
  $('#btn-start').addEventListener('click', () => {
    sfx.coin();
    unlock('start');
  });

  function renderObjectives() {
    $$('.objectives [data-obj]').forEach((li) => li.classList.toggle('done', state.obj.has(li.dataset.obj)));
  }
  function completeObjective(id) {
    if (state.obj.has(id)) return;
    state.obj.add(id);
    persist();
    renderObjectives();
  }

  const cvBtn = $('#btn-cv');
  cvBtn.addEventListener('click', (e) => {
    e.preventDefault();
    sfx.coin();
    unlock('recruit');
    completeObjective('cv');
    const href = cvBtn.getAttribute('href');
    fetch(href)
      .then((res) => {
        if (!res.ok) throw Object.assign(new Error('missing'), { missing: true });
        return res.blob();
      })
      .then((blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'Paul-Vandewalle-CV.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        toast({ kicker: 'ITEM OBTAINED', title: 'Resume.pdf', desc: 'Added to your downloads.', icon: 'scroll', variant: 'info' });
      })
      .catch((err) => {
        if (err && err.missing) {
          sfx.error();
          toast({ kicker: 'OOPS', title: 'Resume not found', desc: 'The scroll seems lost. Contact me directly instead!', icon: 'scroll', variant: 'error' });
        } else {
          window.location.href = href; // e.g. opened from file:// — let the browser handle it
        }
      });
  });

  const choices = $$('.choice a');
  choices.forEach((a, i) => {
    a.addEventListener('click', () => {
      sfx.select();
      unlock('recruit');
      completeObjective('contact');
    });
    a.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const j = (i + (e.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length;
      choices[j].focus();
      sfx.blip();
    });
  });

  /* ---------------------------------------------------------
     STATUS — radar chart linked to the stat bars
     --------------------------------------------------------- */
  (() => {
    const svg = $('#radar');
    const items = $$('.stat');
    if (!svg || !items.length) return;
    const N = items.length;
    const R = 100;
    const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
    const pt = (i, r) => [Math.cos(angle(i)) * r, Math.sin(angle(i)) * r];
    const fmt = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
    const vals = items.map((li) => parseFloat(li.style.getPropertyValue('--v')) || 0);

    let html = '';
    [25, 50, 75, 100].forEach((v) => {
      html += `<polygon class="ring${v === 100 ? ' outer' : ''}" points="${items.map((_, i) => fmt(pt(i, (R * v) / 100))).join(' ')}"/>`;
    });
    items.forEach((_, i) => {
      const [x, y] = pt(i, R);
      html += `<line class="axis" x1="0" y1="0" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    });
    html += `<polygon class="area" points="${vals.map((v, i) => fmt(pt(i, (R * v) / 100))).join(' ')}"/>`;
    vals.forEach((v, i) => {
      const [x, y] = pt(i, (R * v) / 100);
      html += `<circle class="dot" data-i="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5"/>`;
    });
    items.forEach((_, i) => {
      const [x, y] = pt(i, R + 16);
      const anchor = Math.abs(x) < 8 ? 'middle' : x > 0 ? 'start' : 'end';
      html += `<text class="lbl" data-i="${i}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle"></text>`;
    });
    svg.innerHTML = html;
    $$('.lbl', svg).forEach((t, i) => { t.textContent = items[i].dataset.short; });

    const highlight = (i, on) => {
      items[i].classList.toggle('hl', on);
      $$(`[data-i="${i}"]`, svg).forEach((n) => n.classList.toggle('hl', on));
    };
    items.forEach((li, i) => {
      li.addEventListener('mouseenter', () => highlight(i, true));
      li.addEventListener('mouseleave', () => highlight(i, false));
    });
    $$('.dot, .lbl', svg).forEach((n) => {
      const i = Number(n.dataset.i);
      n.addEventListener('mouseenter', () => highlight(i, true));
      n.addEventListener('mouseleave', () => highlight(i, false));
    });
  })();

  /* ---------------------------------------------------------
     PLAYER 2 — Claude Code's pixel mascot (synced with the terminal)
     --------------------------------------------------------- */
  const buddy = (() => {
    const stage = $('#buddy-stage');
    const btn = $('#buddy');
    const bubble = $('#buddy-say');
    if (!stage || !btn || !bubble) return null;

    const LINES = [
      '✻ Ready when you are!',
      'Let’s build something.',
      'Tests passed ✓',
      'Nothing pushed. Promise.',
      'Paul prompts, I code, Paul reviews.',
      'Want a new section? Just ask.',
    ];
    const VERBS = ['Vibing', 'Pondering', 'Crafting', 'Thinking', 'Compiling'];
    const SPIN = ['·', '✢', '✳', '✶', '✻', '✽'];
    let hideTimer = null;
    let spinTimer = null;
    let line = 0;

    const hide = () => stage.classList.remove('talking', 'thinking');
    const stopSpin = () => {
      clearInterval(spinTimer);
      spinTimer = null;
      stage.classList.remove('thinking');
    };
    const say = (text, ms = 2600) => {
      stopSpin();
      clearTimeout(hideTimer);
      bubble.textContent = text;
      stage.classList.add('talking');
      if (ms) hideTimer = setTimeout(hide, ms);
    };
    const hop = () => {
      btn.classList.remove('hop');
      void btn.offsetWidth;
      btn.classList.add('hop');
    };

    btn.addEventListener('animationend', (e) => {
      if (e.animationName === 'buddy-hop') btn.classList.remove('hop');
    });
    btn.addEventListener('click', () => {
      sfx.jump();
      hop();
      say(LINES[line++ % LINES.length]);
      const r = btn.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top + r.height / 3, 14, { power: 4, colors: ['#d77757', '#f0a48a', '#ffd23f', '#ffffff'] });
    });

    return {
      // spinner bubble while "Claude Code" is working in the terminal
      think() {
        if (spinTimer) return;
        clearTimeout(hideTimer);
        const verb = pick(VERBS);
        let i = 0;
        stage.classList.add('talking', 'thinking');
        const render = () => { bubble.textContent = `${SPIN[i++ % SPIN.length]} ${verb}…`; };
        render();
        spinTimer = setInterval(render, 130);
      },
      idle() {
        if (!spinTimer) return;
        stopSpin();
        hide();
      },
      done(text) {
        say(text, 3200);
        hop();
      },
    };
  })();

  /* ---------------------------------------------------------
     SPECIAL SKILL — replay of the Claude Code session
     (the transcript lives in the HTML: it is the no-JS fallback
     and the single source of truth)
     --------------------------------------------------------- */
  (() => {
    const term = $('#term');
    const body = $('#term-body');
    if (!term || !body) return;

    const LINES = $$('.tl', body).map((el) => ({
      kind: (el.className.match(/tl-(\w+)/) || [])[1] || 'ai',
      text: el.textContent,
    }));

    // screen readers get the whole transcript at once, not the typing
    const transcript = document.createElement('div');
    transcript.className = 'sr-only';
    transcript.textContent = LINES.map((l) => l.text).filter(Boolean).join('\n');
    body.after(transcript);
    body.setAttribute('aria-hidden', 'true');

    const caret = document.createElement('span');
    caret.className = 'caret';
    const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    let run = 0;

    const build = () => {
      body.innerHTML = '';
      return LINES.map((l) => {
        const line = document.createElement('span');
        line.className = `tl tl-${l.kind}`;
        const ghost = document.createElement('span');
        ghost.className = 'tl-ghost';
        ghost.textContent = l.text || ' ';
        const live = document.createElement('span');
        live.className = 'tl-live';
        line.append(ghost, live);
        body.appendChild(line);
        return { ...l, line, live };
      });
    };
    const write = (row, text) => {
      row.live.textContent = '';
      if (row.kind === 'ai' && text.startsWith('●')) {
        const bullet = document.createElement('span');
        bullet.className = 'tl-bullet';
        bullet.textContent = '●';
        row.live.append(bullet, text.slice(1));
      } else {
        row.live.textContent = text;
      }
      row.live.appendChild(caret);
    };

    async function play() {
      const id = ++run;
      const rows = build();
      if (reduceMotion) {
        rows.forEach((r) => { r.live.textContent = r.text; });
        return;
      }
      for (const r of rows) {
        if (id !== run) return;
        if (r.kind === 'gap') { await wait(260); continue; }
        if (r.kind === 'cmd' || r.kind === 'user') {
          // typed by "me"
          if (buddy) buddy.idle();
          for (let n = 1; n <= r.text.length; n++) {
            if (id !== run) return;
            write(r, r.text.slice(0, n));
            if (n % 3 === 0 && r.text[n - 1] !== ' ') sfx.type();
            await wait(r.kind === 'cmd' ? 55 : 20);
          }
          await wait(240);
        } else if (r.kind === 'ai') {
          // Claude Code "thinking", then answering
          if (buddy) buddy.think();
          r.line.classList.add('thinking');
          write(r, '●');
          await wait(520);
          if (id !== run) return;
          r.line.classList.remove('thinking');
          write(r, r.text);
          sfx.tick();
          await wait(140);
        } else {
          await wait(200);
          if (id !== run) return;
          write(r, r.text);
          sfx.blip();
        }
      }
      if (id === run && buddy) buddy.done('✓ Done! Paul reviews, then ships.');
    }

    build();
    if (reduceMotion || !('IntersectionObserver' in window)) {
      play();
    } else {
      const io = new IntersectionObserver(([en]) => {
        if (!en.isIntersecting) return;
        io.disconnect();
        play();
      }, { threshold: 0.35 });
      io.observe(term);
    }

    $('#term-replay').addEventListener('click', () => {
      sfx.select();
      play();
      unlock('vibe');
    });
  })();

  /* ---------------------------------------------------------
     SCROLL: reveal, section discovery, active menu item
     --------------------------------------------------------- */
  function countUp(el) {
    const target = Number(el.dataset.count);
    if (!target) return;
    if (reduceMotion) { el.textContent = target.toLocaleString('en-US'); return; }
    const t0 = performance.now();
    const dur = 1400;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = Math.round(target * eased).toLocaleString('en-US');
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function onReveal(el) {
    if (el.classList.contains('guild')) $$('[data-count]', el).forEach(countUp);
    if (el.classList.contains('status') && state.sound) {
      for (let i = 0; i < 6; i++) setTimeout(() => sfx.tick(), 300 + i * 110);
    }
  }

  if ('IntersectionObserver' in window) {
    // reduced motion: nothing is hidden, everything is simply there
    if (!reduceMotion) {
      document.documentElement.classList.add('io');
      const revealIO = new IntersectionObserver((entries) => {
        entries.forEach((en) => {
          if (!en.isIntersecting) return;
          en.target.classList.add('in-view');
          revealIO.unobserve(en.target);
          onReveal(en.target);
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      $$('.reveal').forEach((el) => revealIO.observe(el));
    }

    const links = new Map($$('#menu-list a').map((a) => [a.getAttribute('href').slice(1), a]));
    const setCurrent = (id) => links.forEach((a, key) => {
      if (key === id) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });

    const spy = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const id = en.target.id;
        setCurrent(SECTIONS.includes(id) ? id : null);
        visit(id);
      });
    }, { rootMargin: '-42% 0px -52% 0px' });
    [$('#top'), ...SECTIONS.map((id) => document.getElementById(id))].filter(Boolean).forEach((s) => spy.observe(s));

    // the last section might never reach the middle of tall screens
    window.addEventListener('scroll', () => {
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 8) {
        setCurrent('contact');
        visit('contact');
      }
    }, { passive: true });
  } else {
    $$('.guild [data-count]').forEach((el) => { el.textContent = Number(el.dataset.count).toLocaleString('en-US'); });
  }

  /* ---------------------------------------------------------
     PROJECT CARDS — 3D tilt + holo shine
     --------------------------------------------------------- */
  if (finePointer && !reduceMotion) {
    $$('.qcard:not(.locked)').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.setProperty('--ry', `${(px - 0.5) * 12}deg`);
        card.style.setProperty('--rx', `${(0.5 - py) * 9}deg`);
        card.style.setProperty('--mx', `${px * 100}%`);
        card.style.setProperty('--my', `${py * 100}%`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });
  }

  /* ---------------------------------------------------------
     ARKANOID CARD — self-playing attract mode
     --------------------------------------------------------- */
  $$('canvas.breakout').forEach((canvas) => {
    const g = canvas.getContext('2d');
    const COLORS = ['#ff4f9a', '#ffd23f', '#4dff8f', '#3ef2ff'];
    let W = 200;
    let H = 150;
    let bricks = [];
    let ball;
    let pad;
    let visible = false;
    let running = false;

    const reset = () => {
      const cols = 10;
      const bw = (W - 16) / cols;
      bricks = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < cols; c++) bricks.push({ x: 8 + c * bw, y: 10 + r * 8, w: bw - 2, h: 6, color: COLORS[r], on: true });
      }
      ball = { x: W / 2, y: H - 20, vx: 1.3, vy: -1.6 };
      pad = { x: W / 2 - 16, w: 32, y: H - 8 };
    };

    const size = () => {
      const r = canvas.getBoundingClientRect();
      W = 200;
      H = Math.max(80, Math.round((200 * r.height) / Math.max(1, r.width)));
      canvas.width = W;
      canvas.height = H;
      reset();
      draw();
    };

    const step = () => {
      ball.x += ball.vx;
      ball.y += ball.vy;
      if (ball.x <= 2) { ball.x = 2; ball.vx = Math.abs(ball.vx); }
      if (ball.x >= W - 2) { ball.x = W - 2; ball.vx = -Math.abs(ball.vx); }
      if (ball.y <= 2) { ball.y = 2; ball.vy = Math.abs(ball.vy); }
      pad.x += (ball.x - pad.w / 2 - pad.x) * 0.14;
      pad.x = Math.max(0, Math.min(W - pad.w, pad.x));
      if (ball.vy > 0 && ball.y >= pad.y - 2 && ball.y <= pad.y + 3 && ball.x >= pad.x - 2 && ball.x <= pad.x + pad.w + 2) {
        ball.vy = -Math.abs(ball.vy);
        const off = (ball.x - (pad.x + pad.w / 2)) / (pad.w / 2);
        ball.vx = off * 1.6 + rand(-0.9, 0.9);
        if (Math.abs(ball.vx) < 0.5) ball.vx = ball.vx < 0 ? -0.7 : 0.7;
      }
      if (ball.y > H + 4) { ball.x = W / 2; ball.y = H - 20; ball.vy = -1.6; }
      for (const b of bricks) {
        if (b.on && ball.x > b.x - 1 && ball.x < b.x + b.w + 1 && ball.y > b.y - 1 && ball.y < b.y + b.h + 1) {
          b.on = false;
          ball.vy = -ball.vy;
          break;
        }
      }
      if (bricks.every((b) => !b.on)) reset();
    };

    function draw() {
      g.fillStyle = '#0a0818';
      g.fillRect(0, 0, W, H);
      g.fillStyle = 'rgba(255,255,255,0.05)';
      for (let y = 0; y < H; y += 3) g.fillRect(0, y, W, 1);
      for (const b of bricks) {
        if (!b.on) continue;
        g.fillStyle = b.color;
        g.fillRect(Math.round(b.x), b.y, Math.round(b.w), b.h);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(Math.round(b.x), b.y, Math.round(b.w), 1);
      }
      g.fillStyle = '#ebe7ff';
      g.fillRect(Math.round(pad.x), pad.y, pad.w, 3);
      g.fillStyle = '#ffffff';
      g.fillRect(Math.round(ball.x) - 1, Math.round(ball.y) - 1, 3, 3);
    }

    const loop = () => {
      if (!visible) { running = false; return; }
      step();
      draw();
      requestAnimationFrame(loop);
    };

    size();
    window.addEventListener('resize', size);
    if (!reduceMotion && 'IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => {
        visible = en.isIntersecting;
        if (visible && !running) { running = true; requestAnimationFrame(loop); }
      }).observe(canvas);
    }
  });

  /* ---------------------------------------------------------
     WILD BUGS — squash them for an achievement
     --------------------------------------------------------- */
  function onoma(x, y, jp, en) {
    const el = document.createElement('div');
    el.className = 'onoma-fx';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<b lang="ja"></b><small></small>';
    $('b', el).textContent = jp;
    $('small', el).textContent = en;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function spawnBug() {
    const bug = document.createElement('button');
    bug.type = 'button';
    bug.className = 'bug';
    bug.setAttribute('aria-label', 'A wild bug appeared! Squash it');
    bug.innerHTML = `<span class="bug-body">${BUG_SVG}</span>`;
    document.body.appendChild(bug);

    let alive = true;
    const remove = () => { alive = false; bug.remove(); };

    if (reduceMotion) {
      bug.classList.add('still');
      bug.style.transform = `translate(${rand(20, window.innerWidth - 70)}px, ${rand(window.innerHeight * 0.3, window.innerHeight - 90)}px)`;
      setTimeout(() => { if (alive) remove(); }, 15000);
    } else {
      const fromLeft = Math.random() < 0.5;
      const speed = (finePointer ? rand(1.3, 2.3) : rand(0.9, 1.5)) * (fromLeft ? 1 : -1);
      const y0 = rand(window.innerHeight * 0.3, window.innerHeight * 0.82);
      const amp = rand(14, 34);
      let x = fromLeft ? -50 : window.innerWidth + 10;
      let t = 0;
      if (!fromLeft) bug.classList.add('left');
      const move = () => {
        if (!alive) return;
        t++;
        x += speed;
        const y = y0 + Math.sin(t / 20) * amp;
        bug.style.transform = `translate(${x}px, ${y}px)`;
        if (x < -70 || x > window.innerWidth + 70) { remove(); return; }
        requestAnimationFrame(move);
      };
      requestAnimationFrame(move);
    }

    bug.addEventListener('click', () => {
      if (!alive) return;
      const r = bug.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      remove();
      sfx.squash();
      fx.burst(cx, cy, 24, { power: 5, colors: ['#4dff8f', '#1fae5a', '#ffffff', '#ffd23f'] });
      onoma(cx, cy, 'グシャ!', 'SQUASHED');
      state.bugs++;
      persist();
      unlock('debug');
      renderAchList();
    });
  }

  function scheduleBugs() {
    const loop = () => {
      setTimeout(() => {
        if (!document.hidden && !$('.bug')) spawnBug();
        loop();
      }, rand(26000, 45000));
    };
    setTimeout(() => {
      if (!document.hidden) spawnBug();
      loop();
    }, 14000);
  }

  /* ---------------------------------------------------------
     CHEAT CODE — ↑ ↑ ↓ ↓ ← → ← → B A (swipes + taps on mobile)
     --------------------------------------------------------- */
  const CODE = 'UUDDLRLRBA';
  let buffer = '';
  const pushToken = (tk) => {
    buffer = (buffer + tk).slice(-CODE.length);
    if (buffer === CODE) { buffer = ''; activateCheat(); }
  };
  const KEYMAP = { ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R', b: 'B', B: 'B', a: 'A', A: 'A' };
  document.addEventListener('keydown', (e) => {
    const tk = KEYMAP[e.key];
    if (tk) pushToken(tk);
    else if (e.key !== 'Shift') buffer = '';
  });

  let touch = null;
  window.addEventListener('touchstart', (e) => {
    const t = e.changedTouches[0];
    touch = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, { passive: true });
  window.addEventListener('touchend', (e) => {
    if (!touch) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    const dist = Math.max(Math.abs(dx), Math.abs(dy));
    if (dist < 12 && Date.now() - touch.time < 350) {
      pushToken(buffer.endsWith('B') ? 'A' : 'B');
    } else if (dist > 40) {
      pushToken(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : (dy > 0 ? 'D' : 'U'));
    }
    touch = null;
  }, { passive: true });

  function activateCheat() {
    document.body.classList.add('cheat');
    sfx.cheat();
    fx.confetti();
    toast({ kicker: 'CHEAT CODE ACTIVATED', title: '+30 lives (not really)', desc: 'Rainbow mode on… and a bug swarm is incoming!', icon: 'star', variant: 'info' });
    setTimeout(() => unlock('cheat'), 600);
    for (let i = 0; i < 5; i++) setTimeout(spawnBug, 1200 + i * 650);
  }

  /* ---------------------------------------------------------
     FOOTER — CONTINUE? countdown
     --------------------------------------------------------- */
  (() => {
    const box = $('#continue');
    const count = $('#continue-count');
    const msg = $('#continue-msg');
    let n = 9;
    let timer = null;
    let over = false;

    const render = () => { count.textContent = String(n); };
    const stop = () => { clearInterval(timer); timer = null; box.classList.remove('ticking'); };
    const gameOver = () => {
      over = true;
      stop();
      box.classList.add('over');
      msg.textContent = 'GAME OVER… just kidding. Thanks for playing!';
    };
    const reset = () => {
      over = false;
      n = 9;
      render();
      box.classList.remove('over');
      msg.textContent = '';
    };
    const start = () => {
      if (timer || over) return;
      box.classList.add('ticking');
      timer = setInterval(() => {
        n--;
        render();
        sfx.tick();
        if (n <= 0) { gameOver(); sfx.error(); }
      }, 1000);
    };

    $('#continue-yes').addEventListener('click', () => {
      stop();
      reset();
      sfx.coin();
      toast({ kicker: 'CONTINUE!', title: 'Back to the title screen', desc: 'Thanks for playing again ♥', icon: 'heart', variant: 'info' });
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    $('#continue-no').addEventListener('click', () => {
      n = 0;
      render();
      gameOver();
      sfx.error();
    });

    if (!reduceMotion && 'IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => {
        if (en.isIntersecting) start();
        else { stop(); if (!over) { n = 9; render(); } }
      }, { threshold: 0.6 }).observe(box);
    }
  })();

  /* ---------------------------------------------------------
     START
     --------------------------------------------------------- */
  renderSound();
  renderHUD({ silent: true });
  renderAchList();
  renderObjectives();

  boot(() => {
    setTimeout(() => dialog.start(), reduceMotion ? 0 : 350);
    setTimeout(() => { if (!state.pokes) say('Psst! Click me!', 3200); }, 4200);
    scheduleBugs();
  });
})();
