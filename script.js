/* ==========================================================================
   PAUL — VOL.02 · The animated volume
   Scene engine (one manga page per screen) + camera transitions + effects.
   Vanilla JS, no dependency.
   ========================================================================== */
(() => {
  'use strict';

  /* Resume download switch.
     false: the resume buttons show a "Coming soon" message instead of downloading the PDF.
     true:  the buttons download Paul-Vandewalle-CV.pdf again. */
  const CV_DOWNLOAD_ENABLED = false;

  /* Idle screen: after this long with no mouse, keyboard, wheel or touch
     activity, Paul dozes off over the page until the reader moves again.
     Long on purpose, so it never interrupts someone who is just reading. */
  const IDLE_DELAY = 90 * 1000;

  const $ =(sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;
  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const fmt = (n) => Math.max(0, Math.round(n)).toLocaleString('en-US');
  const restart = (el, cls) => { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  const dialogOpen = () => !!document.querySelector('dialog[open]');

  /* ---------------------------------------------------------
     SAVE
     --------------------------------------------------------- */
  const SAVE_KEY = 'paul-manga3-save-v1';
  const loadSave = () => {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
  };
  const saved = loadSave();

  const CHAPTERS = ['alternance', 'projets', 'competences', 'vibe-coding', 'parcours', 'my-school', 'contact'];
  const FEATS = [
    { id: 'start',    k: '始', name: 'Chapter One',   desc: 'Started reading the volume.',                     hint: 'Press the big button on the cover.' },
    { id: 'listener', k: '聞', name: 'Good Listener', desc: 'Read every line of Paul’s speech bubble.',         hint: 'Paul’s bubble on the cover has more to say.' },
    { id: 'poke',     k: '衝', name: 'Impact Frame',  desc: 'Poked Paul 5 times.',                             hint: 'The guy on the cover wants attention.' },
    { id: 'explorer', k: '航', name: 'Grand Line',    desc: 'Read all 7 chapters.',                            hint: 'Turn every page of the volume.' },
    { id: 'audio',    k: '音', name: 'Full SFX',      desc: 'Turned the sound effects on.',                    hint: 'Manga is silent. This one doesn’t have to be.' },
    { id: 'recruit',  k: '賞', name: 'Bounty Hunter', desc: 'Grabbed the resume or followed a contact lead.',   hint: 'The wanted poster has leads.' },
    { id: 'summon',   k: '召', name: 'Summoner',      desc: 'Performed the summoning jutsu.',                  hint: 'Chapter 4 hides a technique.' },
    { id: 'scouter',  k: '戦', name: 'Over 9000',     desc: 'Broke the scouter (and the screen).',             hint: 'Scan Paul’s power level… again, and again.' },
    { id: 'clones',   k: '影', name: 'Shadow Clones', desc: 'Said a certain orange ninja’s catchphrase.',       hint: 'A certain ninja ends his sentences with it, ttebayo. Type it!' },
    { id: 'gomu',     k: '伸', name: 'Straw Hat',     desc: 'Grabbed a straw hat with a rubber arm.',            hint: '“Gomu gomu no…” Type it, no spaces (or whisper it in the 目次 menu).' },
    { id: 'konami',   k: '時', name: 'The World',     desc: 'Stopped time for five seconds.',                    hint: '↑ ↑ ↓ ↓ ← → ← → B A (or whisper “za warudo” in the 目次 menu).' },
    { id: 'nap',      k: '眠', name: 'Power Nap',     desc: 'Let Paul doze off, then woke him up.',             hint: 'Leave the page alone for a while… (or whisper “oyasumi” in the 目次 menu).' },
  ];
  const FEAT_IDS = FEATS.map((f) => f.id);
  const asSet = (arr, allowed) => new Set((Array.isArray(arr) ? arr : []).filter((x) => allowed.includes(x)));
  const state = {
    read: asSet(saved.read, CHAPTERS),
    feats: asSet(saved.feats, FEAT_IDS),
    objs: asSet(saved.objs, ['cv', 'contact']),
    sound: saved.sound === true,
    color: saved.ink !== 'bw',
  };
  const persist = () => {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({
        read: [...state.read], feats: [...state.feats], objs: [...state.objs],
        sound: state.sound, ink: state.color ? 'color' : 'bw',
      }));
    } catch { /* private mode */ }
  };
  let frozen = false; // ZA WARUDO: JS loops pause while time is stopped

  /* ---------------------------------------------------------
     SOUND (WebAudio, off by default)
     Anime-style sound design, fully synthesised (no audio file) and kept
     away from "video game" sounds (no square waves, no chiptune arpeggios):
     foley (air, paper, cloth, glass, smoke, wood), taiko and timpani, gongs,
     chimes and mark-tree sparkles, an orchestral ensemble, a jaw harp for
     the comic springs. Each effect is placed in stereo and sent to a room
     and/or hall reverb; a compressor and a limiter glue the master and keep
     stacked effects from clipping.
     --------------------------------------------------------- */
  const sfx = (() => {
    let ac = null;
    let master = null;
    let room = null;
    let hall = null;
    let noiseBuf = null;
    let crunch = null;
    /* stereo reverb impulse: decaying noise that also darkens as it fades */
    const impulse = (a, secs, pre, pow) => {
      const len = Math.round(a.sampleRate * secs);
      const start = Math.round(a.sampleRate * pre);
      const buf = a.createBuffer(2, start + len, a.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const c = buf.getChannelData(ch);
        let y = 0;
        for (let i = 0; i < len; i++) {
          const k = i / len;
          y += (0.9 - 0.8 * k) * ((Math.random() * 2 - 1) - y);
          c[start + i] = y * Math.pow(1 - k, pow);
        }
      }
      return buf;
    };
    const ctx = () => {
      if (!state.sound) return null;
      try {
        if (!ac) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return null;
          ac = new AC();
          const limiter = ac.createDynamicsCompressor();
          limiter.threshold.value = -3;
          limiter.knee.value = 0;
          limiter.ratio.value = 20;
          limiter.attack.value = 0.001;
          limiter.release.value = 0.12;
          limiter.connect(ac.destination);
          const glue = ac.createDynamicsCompressor();
          glue.threshold.value = -20;
          glue.knee.value = 8;
          glue.ratio.value = 4;
          glue.attack.value = 0.005;
          glue.release.value = 0.25;
          glue.connect(limiter);
          master = ac.createGain();
          master.gain.value = 1;
          master.connect(glue);
          /* two seconds of white noise, shared by every noisy layer */
          noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
          const n = noiseBuf.getChannelData(0);
          for (let i = 0; i < n.length; i++) n[i] = Math.random() * 2 - 1;
          room = ac.createConvolver();
          room.buffer = impulse(ac, 0.7, 0.005, 3);
          hall = ac.createConvolver();
          hall.buffer = impulse(ac, 2.8, 0.02, 2.3);
          const roomWet = ac.createGain();
          roomWet.gain.value = 0.3;
          room.connect(roomWet).connect(master);
          const hallWet = ac.createGain();
          hallWet.gain.value = 0.34;
          hall.connect(hallWet).connect(master);
          /* soft saturation for drums and hits */
          crunch = new Float32Array(1024);
          for (let i = 0; i < 1024; i++) crunch[i] = Math.tanh(3 * (i / 511.5 - 1)) / Math.tanh(3);
        }
        if (ac.state === 'suspended') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
      } catch { return null; }
      return ac;
    };

    /* ---- plumbing ---- */
    /* pan from a screen x position (left speaker … right speaker) */
    const panX = (x) => (typeof x === 'number' ? clamp((x / window.innerWidth) * 2 - 1, -1, 1) * 0.7 : 0);
    /* one sound's output: stereo position + reverb sends, unplugged once it is over */
    const bus = (a, { pan = 0, room: r = 0, hall: h = 0, life = 1 } = {}) => {
      const g = a.createGain();
      let tail = g;
      if (pan && a.createStereoPanner) {
        tail = a.createStereoPanner();
        tail.pan.value = clamp(pan, -1, 1);
        g.connect(tail);
      }
      tail.connect(master);
      [[r, room], [h, hall]].forEach(([amount, verb]) => {
        if (!amount) return;
        const send = a.createGain();
        send.gain.value = amount;
        tail.connect(send).connect(verb);
      });
      setTimeout(() => { try { g.disconnect(); tail.disconnect(); } catch { /* already gone */ } }, (life + 3) * 1000);
      return g;
    };
    const play = (opts, build) => {
      const a = ctx();
      if (!a) return;
      try { build(a, bus(a, opts), a.currentTime + 0.01); } catch { /* never let a sound break the page */ }
    };
    /* attack → (hold) → exponential decay */
    const env = (param, t, att, hold, dec, peak) => {
      param.setValueAtTime(0.0001, t);
      param.exponentialRampToValueAtTime(peak, t + att);
      if (hold) param.setValueAtTime(peak, t + att + hold);
      param.exponentialRampToValueAtTime(0.0001, t + att + hold + dec);
    };
    const saturate = (a, out) => {
      const w = a.createWaveShaper();
      w.curve = crunch;
      w.connect(out);
      return w;
    };
    /* a stereo panner travelling from one side to the other */
    const sweep = (a, out, t, from, to, dur) => {
      if (!a.createStereoPanner) return out;
      const p = a.createStereoPanner();
      p.pan.setValueAtTime(from, t);
      p.pan.linearRampToValueAtTime(to, t + dur);
      p.connect(out);
      return p;
    };
    const panned = (a, out, pan) => {
      if (!a.createStereoPanner) return out;
      const p = a.createStereoPanner();
      p.pan.value = clamp(pan, -1, 1);
      p.connect(out);
      return p;
    };
    /* feedback echo (the time-stop clock) */
    const echo = (a, out, time, feedback, tone) => {
      const input = a.createGain();
      const d = a.createDelay(1);
      d.delayTime.value = time;
      const fb = a.createGain();
      fb.gain.value = feedback;
      const fl = a.createBiquadFilter();
      fl.type = 'lowpass';
      fl.frequency.value = tone;
      input.connect(out);
      input.connect(d);
      d.connect(fl);
      fl.connect(fb).connect(d);
      fl.connect(out);
      return input;
    };

    /* ---- layers ---- */
    /* oscillator, optional glide and vibrato */
    const tone = (a, out, t, { f = 440, to = 0, glide = 0, type = 'sine', att = 0.003, hold = 0, dec = 0.15, vol = 0.2, vib = 0, rate = 6 }) => {
      const end = t + att + hold + dec + 0.05;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (to) o.frequency.exponentialRampToValueAtTime(to, t + (glide || att + hold + dec));
      if (vib) {
        const lfo = a.createOscillator();
        const depth = a.createGain();
        lfo.frequency.value = rate;
        depth.gain.value = vib;
        lfo.connect(depth).connect(o.frequency);
        lfo.start(t);
        lfo.stop(end);
      }
      env(g.gain, t, att, hold, dec, vol);
      o.connect(g).connect(out);
      o.start(t);
      o.stop(end);
    };
    /* filtered noise; with `mid` the filter rises to it during the attack, then falls to `to` */
    const hiss = (a, out, t, { kind = 'bandpass', f = 1000, mid = 0, to = 0, glide = 0, q = 1, att = 0.004, hold = 0, dec = 0.2, vol = 0.3 }) => {
      const len = att + hold + dec + 0.05;
      const s = a.createBufferSource();
      s.buffer = noiseBuf;
      const fl = a.createBiquadFilter();
      fl.type = kind;
      fl.Q.value = q;
      fl.frequency.setValueAtTime(f, t);
      if (mid) fl.frequency.exponentialRampToValueAtTime(mid, t + att);
      if (to) fl.frequency.exponentialRampToValueAtTime(to, t + (glide || len));
      const g = a.createGain();
      env(g.gain, t, att, hold, dec, vol);
      s.connect(fl).connect(g).connect(out);
      s.start(t, Math.random() * Math.max(0, noiseBuf.duration - len - 0.01));
      s.stop(t + len);
      return g;
    };
    /* FM bell: bright metallic partials that mellow as they ring */
    const bell = (a, out, t, { f = 1200, ratio = 3.5, index = 2, dec = 0.6, vol = 0.1 }) => {
      const car = a.createOscillator();
      const mod = a.createOscillator();
      const depth = a.createGain();
      const g = a.createGain();
      car.frequency.value = f;
      mod.frequency.value = f * ratio;
      depth.gain.setValueAtTime(f * index, t);
      depth.gain.exponentialRampToValueAtTime(f * 0.05, t + dec);
      mod.connect(depth).connect(car.frequency);
      env(g.gain, t, 0.002, 0, dec, vol);
      car.connect(g).connect(out);
      [car, mod].forEach((o) => { o.start(t); o.stop(t + dec + 0.05); });
    };
    /* struck metal bar (glockenspiel, chimes): partials 1, 2.76, 5.4 */
    const chime = (a, out, t, f, { dec = 1, vol = 0.08 } = {}) => {
      [[1, 1], [2.76, 0.32], [5.4, 0.12]].forEach(([m, k]) => tone(a, out, t, { f: f * m, att: 0.001, dec: dec / Math.sqrt(m), vol: vol * k }));
    };
    /* mark tree: a run of small chimes, the anime "kira kira" */
    const markTree = (a, out, t, { n = 12, dur = 0.5, from = 5400, to = 2400, vol = 0.04 } = {}) => {
      const run = sweep(a, out, t, from > to ? -0.6 : 0.6, from > to ? 0.6 : -0.6, dur);
      for (let i = 0; i < n; i++) {
        const k = i / (n - 1);
        chime(a, run, t + k * dur, from * Math.pow(to / from, k) * rand(0.98, 1.02), { dec: 0.9, vol });
      }
    };
    /* gong / tam-tam: inharmonic partials, the upper ones bloom late */
    const gong = (a, out, t, { f = 80, dec = 2.5, vol = 0.25 } = {}) => {
      [[1, 1, 0.005], [1.48, 0.6, 0.03], [2.13, 0.45, 0.06], [2.98, 0.3, 0.09], [4.1, 0.2, 0.12]].forEach(([m, k, att]) => {
        tone(a, out, t, { f: f * m, att, dec: dec / (0.6 + m * 0.3), vol: vol * k, vib: f * m * 0.004, rate: 3 + m });
      });
      hiss(a, out, t, { f: 1200, q: 0.6, att: 0.08, dec: dec * 0.5, vol: vol * 0.25 });
    };
    /* taiko / timpani: pitched thump, shell, skin slap */
    const taiko = (a, out, t, { f = 80, vol = 0.6, dec = 0.7 } = {}) => {
      tone(a, saturate(a, out), t, { f: f * 1.8, to: f, glide: 0.04, att: 0.002, dec, vol });
      tone(a, out, t, { f: f * 2.4, to: f * 1.5, glide: 0.05, type: 'triangle', att: 0.002, dec: 0.14, vol: vol * 0.3 });
      hiss(a, out, t, { kind: 'lowpass', f: 1400, to: 300, att: 0.001, dec: 0.06, vol: vol * 0.5 });
    };
    const cymbal = (a, out, t, { dec = 1.4, vol = 0.16 } = {}) => {
      hiss(a, out, t, { kind: 'highpass', f: 5500, att: 0.002, dec, vol });
      hiss(a, out, t, { f: 9000, q: 1.5, att: 0.002, dec: dec * 0.6, vol: vol * 0.6 });
      bell(a, out, t, { f: 3700, ratio: 1.48, index: 6, dec: dec * 0.7, vol: vol * 0.25 });
    };
    /* orchestral ensemble (strings / brass): four detuned voices per note,
       warm filter that can open like a brass attack, light vibrato */
    const ensemble = (a, out, t, freqs, { att = 0.03, hold = 0.2, dec = 0.6, vol = 0.05, cut = 2000, open = 0 } = {}) => {
      const fl = a.createBiquadFilter();
      fl.type = 'lowpass';
      fl.Q.value = 0.7;
      if (open) {
        fl.frequency.setValueAtTime(cut * 0.3, t);
        fl.frequency.exponentialRampToValueAtTime(cut, t + open);
      } else fl.frequency.value = cut;
      fl.connect(out);
      freqs.forEach((f) => [-12, -4, 4, 12].forEach((c) => {
        tone(a, fl, t, { f: f * Math.pow(2, c / 1200), type: 'sawtooth', att, hold, dec, vol: vol / 2, vib: f * 0.004, rate: rand(4.5, 6) });
      }));
    };
    /* jaw harp: a buzzing tone through a wobbling resonance ("boyoyoing") */
    const twang = (a, out, t, { f = 110, from = 400, to = 1800, dur = 0.6, rate = 10, vol = 0.8 } = {}) => {
      const o = a.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      const fl = a.createBiquadFilter();
      fl.type = 'bandpass';
      fl.Q.value = 9;
      fl.frequency.setValueAtTime(from, t);
      fl.frequency.exponentialRampToValueAtTime(to, t + dur * 0.7);
      const lfo = a.createOscillator();
      const depth = a.createGain();
      lfo.frequency.value = rate;
      depth.gain.value = from * 0.6;
      lfo.connect(depth).connect(fl.frequency);
      const g = a.createGain();
      env(g.gain, t, 0.005, 0, dur, vol);
      o.connect(fl).connect(g).connect(out);
      [o, lfo].forEach((x) => { x.start(t); x.stop(t + dur + 0.05); });
    };
    /* resonant wooden / clock click */
    const knock = (a, out, t, f, { q = 8, vol = 0.6, dec = 0.03 } = {}) => hiss(a, out, t, { f, q, att: 0.001, dec, vol });
    /* paper flutter that slows down (a page turning) */
    const flutter = (a, out, t, dur, vol) => {
      const am = a.createGain();
      am.gain.value = 0.55;
      const lfo = a.createOscillator();
      const depth = a.createGain();
      lfo.type = 'square';
      lfo.frequency.setValueAtTime(34, t);
      lfo.frequency.exponentialRampToValueAtTime(11, t + dur);
      depth.gain.value = 0.45;
      lfo.connect(depth).connect(am.gain);
      am.connect(out);
      lfo.start(t);
      lfo.stop(t + dur + 0.08);
      hiss(a, am, t, { f: 2600, q: 0.9, att: 0.03, dec: dur - 0.03, vol });
    };

    return {
      /* UI: a soft wooden tap */
      blip: () => play({ room: 0.15, life: 0.4 }, (a, o, t) => {
        knock(a, o, t, 1800, { q: 5, vol: 4, dec: 0.04 });
        tone(a, o, t, { f: 700, att: 0.001, dec: 0.06, vol: 0.15 });
      }),
      /* mechanical key (terminal) */
      type: () => play({ pan: rand(-0.15, 0.15), life: 0.1 }, (a, o, t) => {
        hiss(a, o, t, { f: rand(2800, 4600), q: 2.5, att: 0.001, dec: 0.018, vol: 0.32 });
        tone(a, o, t, { f: rand(170, 210), to: 120, att: 0.001, dec: 0.03, vol: 0.06 });
      }),
      /* speech bubble writing: a faint pen tick */
      talk: () => play({ life: 0.1 }, (a, o, t) => {
        hiss(a, o, t, { f: rand(3200, 4800), q: 3, att: 0.001, dec: 0.012, vol: 0.5 });
      }),
      /* "pon!": a mouth / cork pop */
      pop: (x) => play({ pan: panX(x), room: 0.2, life: 0.4 }, (a, o, t) => {
        hiss(a, o, t, { f: 350, to: 1500, glide: 0.04, q: 12, att: 0.001, dec: 0.07, vol: 18 });
        hiss(a, o, t, { kind: 'lowpass', f: 600, att: 0.001, dec: 0.03, vol: 0.8 });
      }),
      /* punch "BAKI!": cloth swish, thud, crack */
      hit: (x) => play({ pan: panX(x), room: 0.3, hall: 0.12, life: 0.8 }, (a, o, t) => {
        hiss(a, o, t, { f: 1200, to: 4500, q: 1.5, att: 0.05, dec: 0.02, vol: 0.22 });
        const h = t + 0.06;
        tone(a, saturate(a, o), h, { f: 210, to: 50, glide: 0.12, att: 0.002, dec: 0.28, vol: 0.7 });
        hiss(a, o, h, { kind: 'highpass', f: 2500, att: 0.001, dec: 0.05, vol: 0.4 });
        hiss(a, o, h, { kind: 'lowpass', f: 3500, to: 300, att: 0.001, dec: 0.16, vol: 0.45 });
      }),
      /* "shuuun": air crossing the screen; soft = quieter, for hovers */
      whoosh: (soft = false) => play({ room: 0.1, hall: soft ? 0 : 0.15, life: 0.8 }, (a, o, t) => {
        const dur = soft ? 0.26 : 0.5;
        const out = sweep(a, o, t, -0.8, 0.8, dur);
        hiss(a, out, t, { f: 300, mid: 3500, to: 600, q: 2, att: dur * 0.45, dec: dur * 0.55, vol: soft ? 0.16 : 0.5 });
        hiss(a, out, t, { kind: 'highpass', f: 3000, to: 7000, att: dur * 0.5, dec: dur * 0.4, vol: soft ? 0.03 : 0.1 });
      }),
      /* very fast "shu!": hand seals, the rubber arm yanking */
      shun: () => play({ room: 0.15, life: 0.5 }, (a, o, t) => {
        const out = sweep(a, o, t, 0.6, -0.6, 0.14);
        hiss(a, out, t, { f: 7000, to: 1200, q: 3, att: 0.006, dec: 0.13, vol: 2.5 });
        hiss(a, out, t, { f: 2500, to: 800, att: 0.006, dec: 0.12, vol: 0.35 });
      }),
      /* page turn: paper flutter, a gust, and the page landing */
      page: () => play({ room: 0.15, life: 0.9 }, (a, o, t) => {
        const out = sweep(a, o, t, 0.6, -0.6, 0.32);
        flutter(a, out, t, 0.3, 0.5);
        hiss(a, out, t, { f: 500, mid: 2500, to: 800, q: 1.2, att: 0.15, dec: 0.2, vol: 0.18 });
        hiss(a, out, t + 0.26, { kind: 'lowpass', f: 700, att: 0.004, dec: 0.1, vol: 0.4 });
        tone(a, out, t + 0.26, { f: 140, to: 70, att: 0.003, dec: 0.09, vol: 0.2 });
      }),
      /* "DOOON": taiko, gong, cymbal crash */
      impact: () => play({ room: 0.2, hall: 0.45, life: 2.5 }, (a, o, t) => {
        taiko(a, o, t, { f: 65, vol: 0.75, dec: 0.9 });
        gong(a, o, t, { f: 70, dec: 2.2, vol: 0.2 });
        cymbal(a, o, t, { dec: 1.3, vol: 0.12 });
        hiss(a, o, t, { kind: 'lowpass', f: 4000, to: 300, att: 0.001, dec: 0.2, vol: 0.4 });
      }),
      /* a single taiko hit */
      drum: () => play({ room: 0.2, hall: 0.25, life: 1.2 }, (a, o, t) => taiko(a, o, t, { f: 85, vol: 0.6, dec: 0.6 })),
      /* "BOFUN!": a big smoke cloud */
      poof: () => play({ room: 0.2, hall: 0.35, life: 1.6 }, (a, o, t) => {
        hiss(a, o, t, { kind: 'lowpass', f: 3200, to: 150, glide: 0.6, att: 0.01, dec: 0.75, vol: 0.7 });
        hiss(a, o, t, { f: 650, q: 0.7, att: 0.02, dec: 0.45, vol: 0.3 });
        taiko(a, o, t, { f: 58, vol: 0.4, dec: 0.45 });
      }),
      /* "bon bon bon": one smoke puff per shadow clone, left to right */
      clones: (n = 5) => play({ room: 0.2, hall: 0.25, life: 1.6 }, (a, o, t) => {
        for (let i = 0; i < n; i++) {
          const at = t + 0.06 + i * 0.11;
          const out = panned(a, o, n > 1 ? -0.8 + (1.6 * i) / (n - 1) : 0);
          hiss(a, out, at, { kind: 'lowpass', f: 2600, to: 250, att: 0.004, dec: 0.28, vol: 0.55 });
          taiko(a, out, at, { f: 120, vol: 0.22, dec: 0.15 });
        }
      }),
      /* new feat, "kira-rin!": a mark-tree run, then two chimes */
      coin: () => play({ room: 0.15, hall: 0.35, life: 2 }, (a, o, t) => {
        markTree(a, o, t, { from: 5200, to: 2600, n: 12, dur: 0.4, vol: 0.035 });
        chime(a, o, t + 0.42, 1318.5, { dec: 1.5, vol: 0.1 });
        chime(a, o, t + 0.42, 1975.5, { dec: 1.3, vol: 0.06 });
      }),
      /* scouter: the device's electronic "pipipi", then the reading */
      scan: () => play({ room: 0.15, life: 1.2 }, (a, o, t) => {
        for (let i = 0; i < 8; i++) bell(a, o, t + i * 0.06, { f: i % 2 ? 1800 : 2400, ratio: 2, index: 0.3, dec: 0.05, vol: 0.09 });
        tone(a, o, t + 0.5, { f: 600, to: 2800, glide: 0.45, att: 0.01, dec: 0.45, vol: 0.06, vib: 120, rate: 25 });
      }),
      /* rubber arm: a jaw-harp "boyoyoing" stretching upwards */
      stretch: () => play({ room: 0.2, life: 1.3 }, (a, o, t) => {
        twang(a, o, t, { f: 98, from: 300, to: 2200, dur: 0.85, rate: 11, vol: 1.4 });
        hiss(a, o, t, { f: 900, to: 2500, q: 6, att: 0.05, dec: 0.6, vol: 0.25 });
      }),
      /* glass shattering over a deep drum and gong */
      crack: () => play({ room: 0.2, hall: 0.45, life: 2.5 }, (a, o, t) => {
        for (let i = 0; i < 10; i++) hiss(a, o, t + rand(0, 0.1), { f: rand(3000, 8000), q: 25, att: 0.001, dec: rand(0.08, 0.25), vol: 0.9 });
        hiss(a, o, t, { kind: 'highpass', f: 3000, to: 900, att: 0.001, dec: 0.4, vol: 0.45 });
        hiss(a, o, t, { f: 6500, q: 4, att: 0.001, dec: 0.06, vol: 0.35 });
        taiko(a, o, t, { f: 55, vol: 0.6, dec: 1 });
        gong(a, o, t, { f: 62, dec: 2, vol: 0.15 });
      }),
      /* lightning; soft = the cover's ambient bolts, loud = with thunder */
      zap: (soft = false) => play({ room: 0.15, hall: soft ? 0 : 0.3, life: soft ? 0.5 : 1.8 }, (a, o, t) => {
        const k = soft ? 0.3 : 1;
        const gate = a.createGain();
        gate.gain.value = 0.5;
        const lfo = a.createOscillator();
        const depth = a.createGain();
        lfo.type = 'square';
        lfo.frequency.value = 60;
        depth.gain.value = 0.5;
        lfo.connect(depth).connect(gate.gain);
        gate.connect(o);
        lfo.start(t);
        lfo.stop(t + 0.3);
        hiss(a, gate, t, { kind: 'highpass', f: 2000, att: 0.002, dec: 0.2, vol: 0.45 * k });
        for (let i = 0; i < 3; i++) hiss(a, o, t + rand(0.02, 0.15), { kind: 'highpass', f: 6000, att: 0.001, dec: 0.01, vol: 0.25 * k });
        if (!soft) hiss(a, o, t + 0.05, { kind: 'lowpass', f: 500, to: 70, att: 0.06, dec: 1.1, vol: 0.5 });
      }),
      /* time-stop clock: tick … tock, with an echo */
      tick: () => play({ hall: 0.35, life: 2 }, (a, o, t) => {
        const e = echo(a, o, 0.16, 0.42, 2800);
        knock(a, e, t, 2800, { q: 10, vol: 3.5, dec: 0.025 });
        knock(a, e, t, 1200, { q: 4, vol: 0.8, dec: 0.03 });
        knock(a, e, t + 0.5, 2000, { q: 10, vol: 3.2, dec: 0.03 });
        knock(a, e, t + 0.5, 900, { q: 4, vol: 0.8, dec: 0.03 });
      }),
      /* every feat: timpani roll, brass chord, crash, a rising sparkle */
      fanfare: () => play({ room: 0.2, hall: 0.45, life: 3 }, (a, o, t) => {
        for (let i = 0; i < 6; i++) taiko(a, o, t + i * 0.055, { f: 95, vol: 0.1 + i * 0.05, dec: 0.18 });
        const c = t + 0.33;
        taiko(a, o, c, { f: 70, vol: 0.65, dec: 1 });
        ensemble(a, o, c, [261.6, 329.6, 392, 523.25], { att: 0.03, hold: 0.7, dec: 0.8, vol: 0.05, cut: 2600, open: 0.08 });
        cymbal(a, o, c, { dec: 1.8, vol: 0.16 });
        markTree(a, o, c + 0.1, { from: 2400, to: 5600, n: 12, dur: 0.5, vol: 0.03 });
      }),
      /* ink splash: splat, drum, droplets */
      splat: (x) => play({ pan: panX(x), room: 0.2, hall: 0.2, life: 1.2 }, (a, o, t) => {
        hiss(a, o, t, { kind: 'lowpass', f: 2000, to: 200, att: 0.003, dec: 0.3, vol: 0.65 });
        tone(a, o, t, { f: 340, to: 70, att: 0.002, dec: 0.14, vol: 0.4 });
        taiko(a, o, t, { f: 100, vol: 0.35, dec: 0.4 });
        for (let i = 0; i < 5; i++) {
          const f = rand(500, 900);
          tone(a, o, t + rand(0.08, 0.3), { f, to: f * 2.2, glide: 0.025, att: 0.001, dec: 0.03, vol: 0.06 });
        }
      }),
      /* eyecatch jingle: glockenspiel motif, plucked bass, sparkle */
      sting: () => play({ room: 0.15, hall: 0.35, life: 2.2 }, (a, o, t) => {
        [[783.99, 0], [1046.5, 0.1], [1318.5, 0.2], [1568, 0.3]].forEach(([f, at]) => chime(a, o, t + at, f, { dec: 0.8, vol: 0.09 }));
        const c = t + 0.42;
        [1046.5, 1318.5, 1568, 2093].forEach((f) => chime(a, o, c, f, { dec: 1.4, vol: 0.055 }));
        tone(a, o, t, { f: 130.8, att: 0.002, dec: 0.2, vol: 0.3 });
        tone(a, o, c, { f: 130.8, att: 0.002, dec: 0.5, vol: 0.35 });
        markTree(a, o, c + 0.05, { from: 5600, to: 2600, n: 10, dur: 0.4, vol: 0.025 });
        cymbal(a, o, c, { dec: 1.2, vol: 0.08 });
      }),
      /* ZA WARUDO: a reversed cymbal swells… then the world stops on a gong */
      timeStop: () => play({ room: 0.1, hall: 0.6, life: 3.5 }, (a, o, t) => {
        hiss(a, o, t, { kind: 'lowpass', f: 200, to: 6000, glide: 0.45, att: 0.45, dec: 0.03, vol: 0.4 });
        const b = t + 0.47;
        taiko(a, o, b, { f: 48, vol: 0.8, dec: 1.6 });
        gong(a, o, b, { f: 55, dec: 3, vol: 0.3 });
        cymbal(a, o, b, { dec: 2, vol: 0.12 });
        hiss(a, o, b, { kind: 'lowpass', f: 800, to: 60, glide: 1.5, att: 0.01, dec: 1.6, vol: 0.35 });
      }),
      /* …and time starts again */
      timeResume: () => play({ room: 0.1, hall: 0.5, life: 2.5 }, (a, o, t) => {
        hiss(a, o, t, { kind: 'lowpass', f: 150, to: 5000, glide: 0.5, att: 0.5, dec: 0.05, vol: 0.45 });
        const b = t + 0.52;
        cymbal(a, o, b, { dec: 1.2, vol: 0.14 });
        gong(a, o, b, { f: 110, dec: 1.5, vol: 0.15 });
        hiss(a, sweep(a, o, b, -0.7, 0.7, 0.4), b, { f: 400, mid: 3000, to: 700, q: 1.5, att: 0.15, dec: 0.3, vol: 0.4 });
      }),
      /* startled "!?": a metallic "pikiin" and a quick upward swish */
      surprise: () => play({ room: 0.15, hall: 0.3, life: 1.5 }, (a, o, t) => {
        hiss(a, o, t, { kind: 'highpass', f: 1500, to: 6000, att: 0.06, dec: 0.05, vol: 0.3 });
        bell(a, o, t + 0.05, { f: 2400, ratio: 1.41, index: 2.5, dec: 1, vol: 0.12 });
        chime(a, o, t + 0.05, 3200, { dec: 0.8, vol: 0.05 });
      }),
      /* glasses gleam "kiran": a rising mark tree and a ringing "kiin" */
      shing: () => play({ room: 0.1, hall: 0.35, life: 2 }, (a, o, t) => {
        markTree(a, o, t, { from: 2600, to: 6000, n: 10, dur: 0.3, vol: 0.03 });
        hiss(a, o, t + 0.28, { kind: 'highpass', f: 9000, to: 4000, att: 0.003, dec: 0.12, vol: 0.25 });
        bell(a, o, t + 0.28, { f: 3150, ratio: 1.414, index: 3, dec: 1.5, vol: 0.1 });
      }),
      /* a wave crashing: "zazaan" */
      wave: () => play({ room: 0.1, hall: 0.3, life: 2 }, (a, o, t) => {
        const out = sweep(a, o, t, -0.5, 0.5, 1.2);
        hiss(a, out, t, { kind: 'lowpass', f: 300, mid: 1800, to: 350, att: 0.35, dec: 0.9, vol: 0.5 });
        hiss(a, out, t + 0.25, { kind: 'highpass', f: 3500, att: 0.1, dec: 0.8, vol: 0.12 });
      }),
      /* comic spring "boing" (jaw harp) */
      boing: () => play({ room: 0.15, life: 0.8 }, (a, o, t) => {
        twang(a, o, t, { f: 130, from: 500, to: 1400, dur: 0.38, rate: 16, vol: 2 });
      }),
      /* "dun dun DUUUN": low brass and strings over timpani */
      dramatic: () => play({ room: 0.15, hall: 0.45, life: 3.5 }, (a, o, t) => {
        [0, 0.26].forEach((at) => {
          ensemble(a, o, t + at, [146.8, 174.6, 220], { att: 0.012, hold: 0.08, dec: 0.15, vol: 0.06, cut: 2200, open: 0.04 });
          taiko(a, o, t + at, { f: 75, vol: 0.45, dec: 0.3 });
        });
        ensemble(a, o, t + 0.55, [138.6, 164.8, 207.7], { att: 0.015, hold: 0.6, dec: 1, vol: 0.065, cut: 2000, open: 0.05 });
        taiko(a, o, t + 0.55, { f: 60, vol: 0.7, dec: 1.2 });
        gong(a, o, t + 0.55, { f: 65, dec: 2.5, vol: 0.18 });
        cymbal(a, o, t + 0.55, { dec: 1.6, vol: 0.12 });
      }),
    };
  })();

  /* ---------------------------------------------------------
     SMALL HELPERS: onomatopoeia pops, burst bubbles
     --------------------------------------------------------- */
  const sfxLayer = $('#sfx-layer');
  function popSfx(x, y, text, { size = 1.6, red = false, rot = null } = {}) {
    if (reduceMotion || !sfxLayer) return;
    const el = document.createElement('span');
    el.className = red ? 'pop red' : 'pop';
    el.lang = 'ja';
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--fs', `${size}rem`);
    el.style.setProperty('--r', `${rot === null ? rand(-18, 18).toFixed(1) : rot}deg`);
    sfxLayer.appendChild(el);
    while (sfxLayer.children.length > 16) sfxLayer.firstElementChild.remove();
    setTimeout(() => el.remove(), 900);
  }

  function burstPolygon(svg, spikes = 18) {
    svg.setAttribute('viewBox', '0 0 200 120');
    svg.setAttribute('preserveAspectRatio', 'none');
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + rand(-0.04, 0.04);
      const r = i % 2 === 0 ? rand(1, 1.13) : rand(0.76, 0.84);
      pts.push(`${(100 + Math.cos(a) * 98 * r).toFixed(1)},${(60 + Math.sin(a) * 57 * r).toFixed(1)}`);
    }
    svg.innerHTML = `<polygon points="${pts.join(' ')}"/>`;
  }

  /* is this element on screen right now (active scene or a playing overlay)? */
  function isLive(el) {
    const host = el.closest('.scene, .op, .eyecatch, .fx-speed');
    if (!host) return true;
    if (host.classList.contains('scene')) return host.classList.contains('active') || host.classList.contains('leaving');
    return host.classList.contains('on') || host.classList.contains('play');
  }

  /* ---------------------------------------------------------
     FOCUS LINES (three flickering frames)
     --------------------------------------------------------- */
  const focusLines = (() => {
    const items = new Map();
    let timer = null;
    const build = (svg) => {
      const r = svg.getBoundingClientRect();
      const W = Math.max(40, Math.round(r.width || svg.clientWidth || window.innerWidth));
      const H = Math.max(40, Math.round(r.height || svg.clientHeight || window.innerHeight));
      const cx = W * (parseFloat(svg.dataset.cx) || 0.5);
      const cy = H * (parseFloat(svg.dataset.cy) || 0.5);
      const n = parseInt(svg.dataset.n, 10) || 120;
      const base = Math.min(W, H) * (parseFloat(svg.dataset.r) || 0.3);
      const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) + 30;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.setAttribute('preserveAspectRatio', 'none');
      let html = '';
      for (let f = 0; f < 3; f++) {
        let d = '';
        for (let i = 0; i < n; i++) {
          const a = ((i + Math.random() * 0.8) / n) * Math.PI * 2;
          const w = rand(0.0035, 0.017);
          const ri = base * rand(0.85, 1.65);
          d += `M${(cx + Math.cos(a - w) * R).toFixed(1)} ${(cy + Math.sin(a - w) * R).toFixed(1)}`
            + `L${(cx + Math.cos(a + w) * R).toFixed(1)} ${(cy + Math.sin(a + w) * R).toFixed(1)}`
            + `L${(cx + Math.cos(a) * ri).toFixed(1)} ${(cy + Math.sin(a) * ri).toFixed(1)}Z`;
        }
        html += `<path class="ff${f === 0 ? ' on' : ''}" d="${d}"/>`;
      }
      svg.innerHTML = html;
      items.set(svg, { i: 0 });
    };
    const tick = () => {
      if (frozen) return;
      items.forEach((st, svg) => {
        if (!svg.isConnected || !isLive(svg)) return;
        const frames = svg.children;
        if (frames.length < 2) return;
        frames[st.i].classList.remove('on');
        st.i = (st.i + 1) % frames.length;
        frames[st.i].classList.add('on');
      });
    };
    const add = (svg) => {
      build(svg);
      if (!timer && !reduceMotion) timer = setInterval(tick, 110);
    };
    const rebuildAll = () => items.forEach((_, svg) => { if (svg.isConnected) build(svg); else items.delete(svg); });
    return { add, rebuildAll };
  })();

  /* ---------------------------------------------------------
     CHARACTER CLONES (one inline drawing reused everywhere)
     --------------------------------------------------------- */
  const heroBtn = $('#hero-char');
  const heroArt = heroBtn && $('.paul-art', heroBtn);
  const VIEWS = { head: '40 34 240 272', eyes: '96 136 128 54', bust: '-6 36 332 274' };
  let cloneN = 0;
  function cloneArt(view = null, expression = 'default') {
    if (!heroArt) return document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    cloneN++;
    const html = heroArt.outerHTML
      .replace(/id="([\w-]+)"/g, `id="$1-c${cloneN}"`)
      .replace(/url\(#([\w-]+)\)/g, `url(#$1-c${cloneN})`);
    const tpl = document.createElement('template');
    tpl.innerHTML = html.trim();
    const svg = tpl.content.firstElementChild;
    if (view && VIEWS[view]) svg.setAttribute('viewBox', VIEWS[view]);
    svg.setAttribute('data-x', expression);
    return svg;
  }
  $$('[data-art]').forEach((el) => el.appendChild(cloneArt(el.dataset.art, el.dataset.x || 'default')));

  /* kinetic titles: one span per letter */
  $$('.kinetic').forEach((el) => {
    const text = el.textContent;
    if (!el.hasAttribute('aria-hidden')) el.setAttribute('aria-label', text);
    const wrap = document.createElement('span');
    wrap.setAttribute('aria-hidden', 'true');
    [...text].forEach((ch, i) => {
      const s = document.createElement('span');
      s.className = 'k';
      s.style.setProperty('--k', String(i));
      s.textContent = ch;
      wrap.appendChild(s);
    });
    el.textContent = '';
    el.appendChild(wrap);
  });

  /* ---------------------------------------------------------
     SETTINGS: colour pages, sound
     --------------------------------------------------------- */
  const colorBtn = $('#btn-color');
  const soundBtn = $('#btn-sound');
  function applyColor() {
    if (state.color) root.setAttribute('data-color', 'on');
    else root.removeAttribute('data-color');
    colorBtn.setAttribute('aria-pressed', String(!state.color));
    colorBtn.title = state.color ? 'Black & white edition' : 'Colour edition';
    window.dispatchEvent(new Event('inkchange'));
  }
  function applySound() {
    soundBtn.setAttribute('aria-pressed', String(state.sound));
    soundBtn.setAttribute('aria-label', state.sound ? 'Sound effects: on' : 'Sound effects: off');
  }
  applyColor();
  applySound();
  colorBtn.addEventListener('click', () => { state.color = !state.color; persist(); applyColor(); sfx.blip(); });
  soundBtn.addEventListener('click', () => {
    state.sound = !state.sound;
    persist();
    applySound();
    if (state.sound) { sfx.shing(); unlock('audio'); }
  });

  /* ---------------------------------------------------------
     BOUNTY & FEATS
     --------------------------------------------------------- */
  const B_CHAPTER = 50000000;
  const B_FEAT = 100000000;
  const MAX_BOUNTY = CHAPTERS.length * B_CHAPTER + FEATS.length * B_FEAT;
  const bountyOf = () => state.read.size * B_CHAPTER + state.feats.size * B_FEAT;
  const rankOf = (b) => {
    if (b >= MAX_BOUNTY) return 'Dev King';
    if (b >= 1000000000) return 'Emperor';
    if (b >= 600000000) return 'Warlord';
    if (b >= 250000000) return 'Supernova';
    return 'Rookie';
  };
  const bountyBtn = $('#btn-feats');
  let displayed = bountyOf();
  let bountyRaf = 0;
  const paintBounty = (v) => {
    displayed = v;
    const t = fmt(v);
    ['#bounty', '#feats-bounty'].forEach((sel) => { const el = $(sel); if (el) el.textContent = t; });
  };

  /* slot-machine digits */
  function odometer(el, value, { base = 1.1, step = 0.12 } = {}) {
    if (!el) return;
    const str = typeof value === 'number' ? fmt(value) : String(value);
    el.textContent = '';
    const sr = document.createElement('span');
    sr.className = 'sr-only';
    sr.textContent = str;
    el.appendChild(sr);
    let di = 0;
    [...str].forEach((ch) => {
      if (/\d/.test(ch)) {
        const d = document.createElement('span');
        d.className = 'odo-d';
        d.setAttribute('aria-hidden', 'true');
        const strip = document.createElement('span');
        strip.className = 'odo-strip';
        for (let k = 0; k < 20; k++) {
          const i = document.createElement('i');
          i.textContent = String(k % 10);
          strip.appendChild(i);
        }
        d.style.setProperty('--n', String(10 + Number(ch)));
        d.style.setProperty('--dur', `${(base + di * step).toFixed(2)}s`);
        d.appendChild(strip);
        el.appendChild(d);
        if (!reduceMotion) d.classList.add('roll');
        di++;
      } else {
        const s = document.createElement('span');
        s.className = 'odo-sep';
        s.setAttribute('aria-hidden', 'true');
        s.textContent = ch;
        el.appendChild(s);
      }
    });
  }
  /* a big bounty must still fit inside the poster frame: shrink the line if needed */
  function fitPoster() {
    const line = $('.w-bounty');
    if (!line) return;
    line.style.fontSize = '';
    const room = line.clientWidth * 0.94;
    const need = [...line.children].reduce((w, c) => w + (c.classList.contains('sr-only') ? 0 : c.offsetWidth), 0) + 6;
    if (room > 0 && need > room) line.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(line).fontSize) * room) / need)}px`;
  }
  const renderPoster = () => { odometer($('#poster-bounty'), bountyOf(), { base: 0.9, step: 0.08 }); fitPoster(); };

  function renderBounty({ animate = true } = {}) {
    const target = bountyOf();
    const rank = rankOf(target);
    $('#poster-rank').textContent = rank;
    $('#feats-rank').textContent = rank;
    $('#feat-count').textContent = `${state.feats.size}/${FEATS.length}`;
    bountyBtn.setAttribute('aria-label', `Bounty ${fmt(target)} berries, rank ${rank}, ${state.feats.size} of ${FEATS.length} feats. Open the feats list`);
    if (cur >= 0 && scenes[cur].id === 'contact') renderPoster();
    cancelAnimationFrame(bountyRaf);
    if (!animate || reduceMotion || target === displayed) { paintBounty(target); return; }
    const from = displayed;
    const t0 = performance.now();
    const stepFn = (now) => {
      const k = Math.min(1, (now - t0) / 900);
      paintBounty(from + (target - from) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) bountyRaf = requestAnimationFrame(stepFn);
    };
    bountyRaf = requestAnimationFrame(stepFn);
    restart(bountyBtn, 'bump');
  }

  function bountyPop(text) {
    if (reduceMotion) return;
    const r = bountyBtn.getBoundingClientRect();
    const el = document.createElement('span');
    el.className = 'bounty-pop';
    el.textContent = text;
    el.style.right = `${Math.max(8, window.innerWidth - r.right)}px`;
    el.style.top = `${r.bottom + 10}px`;
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 1400);
  }

  function toast({ k, kicker, title, desc = '', bounty = '' }) {
    const wrap = $('#toasts');
    const el = document.createElement('div');
    el.className = 'toast';
    const parts = [['span', 'toast-k', k], ['p', 'toast-kicker', kicker], ['p', 'toast-title', title]];
    if (desc) parts.push(['p', 'toast-desc', desc]);
    if (bounty) parts.push(['p', 'toast-bounty', bounty]);
    parts.forEach(([tag, cls, text]) => {
      const n = document.createElement(tag);
      n.className = cls;
      n.textContent = text;
      if (cls === 'toast-k') { n.lang = 'ja'; n.setAttribute('aria-hidden', 'true'); }
      el.appendChild(n);
    });
    wrap.appendChild(el);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 420); }, 3800);
  }

  function unlock(id) {
    if (state.feats.has(id)) return;
    const f = FEATS.find((x) => x.id === id);
    if (!f) return;
    state.feats.add(id);
    persist();
    renderBounty();
    renderFeats();
    toast({ k: f.k, kicker: 'BOUNTY UPDATE · NEW FEAT', title: f.name, desc: f.desc, bounty: `+ ฿${fmt(B_FEAT)}` });
    sfx.coin();
    if (state.feats.size === FEATS.length) setTimeout(finale, 1000);
  }

  function finale() {
    toast({ k: '王', kicker: 'ALL FEATS CLEARED', title: 'Dev King!', desc: 'Every feat unlocked. Thanks for reading so closely!', bounty: `฿${fmt(bountyOf())}` });
    sfx.fanfare();
    for (let i = 0; i < 12; i++) {
      setTimeout(() => popSfx(rand(40, window.innerWidth - 40), rand(90, window.innerHeight - 80), pick(['ドン!', 'バン!', 'ドドド', '完!']), { size: rand(1.6, 3), red: i % 3 === 0 }), i * 110);
    }
  }

  function visit(id) {
    if (!CHAPTERS.includes(id) || state.read.has(id)) return;
    state.read.add(id);
    persist();
    renderBounty();
    bountyPop(`+ ฿${fmt(B_CHAPTER)}`);
    if (CHAPTERS.every((c) => state.read.has(c))) unlock('explorer');
  }

  const featsDlg = $('#feats');
  function renderFeats() {
    const list = $('#feats-list');
    list.textContent = '';
    FEATS.forEach((f) => {
      const got = state.feats.has(f.id);
      const li = document.createElement('li');
      li.className = got ? 'got' : 'locked';
      const k = document.createElement('span');
      k.className = 'fk';
      k.lang = 'ja';
      k.setAttribute('aria-hidden', 'true');
      k.textContent = got ? f.k : '?';
      const box = document.createElement('div');
      const name = document.createElement('p');
      name.className = 'fn';
      name.textContent = got ? `${f.name} ✓` : f.name;
      const desc = document.createElement('p');
      desc.className = 'fd';
      desc.textContent = got ? f.desc : `Hint: ${f.hint}`;
      box.append(name, desc);
      li.append(k, box);
      list.appendChild(li);
    });
    const pct = Math.round((state.feats.size / FEATS.length) * 100);
    $('#feats-bar').style.width = `${pct}%`;
    $('#feats-meta').textContent = `${state.feats.size}/${FEATS.length} feats · ${state.read.size}/${CHAPTERS.length} chapters read · ${pct}% complete`;
  }
  const openDialog = (dlg) => {
    if (typeof dlg.showModal === 'function') { if (!dlg.open) dlg.showModal(); }
    else dlg.setAttribute('open', '');
  };
  const closeDialog = (dlg) => {
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  };
  bountyBtn.addEventListener('click', () => { renderFeats(); openDialog(featsDlg); sfx.pop(); });
  $('#feats-close').addEventListener('click', () => closeDialog(featsDlg));
  $$('dialog').forEach((dlg) => dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(dlg); }));

  const resetBtn = $('#feats-reset');
  let resetArmed = false;
  let resetTimer = null;
  resetBtn.addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      resetBtn.textContent = 'Sure? Click again';
      clearTimeout(resetTimer);
      resetTimer = setTimeout(() => { resetArmed = false; resetBtn.textContent = 'Reset save'; }, 3000);
      return;
    }
    resetArmed = false;
    clearTimeout(resetTimer);
    resetBtn.textContent = 'Reset save';
    state.read.clear();
    state.feats.clear();
    state.objs.clear();
    persist();
    renderObjectives();
    renderBounty({ animate: false });
    renderFeats();
  });

  /* objectives (chapter 1) */
  function renderObjectives() {
    $$('.objectives [data-obj]').forEach((li) => li.classList.toggle('done', state.objs.has(li.dataset.obj)));
  }
  const markObjective = (obj) => { state.objs.add(obj); persist(); renderObjectives(); unlock('recruit'); };
  /* links to files that live outside this folder: only trust them once they answer */
  const probe = (href) => {
    if (!/^https?:$/.test(location.protocol)) return Promise.resolve(false);
    return fetch(href, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok).catch(() => false);
  };
  let cvOnline = false;
  const cvLinks = $$('#btn-cv, [data-cv]');
  if (CV_DOWNLOAD_ENABLED && cvLinks.length) probe(cvLinks[0].getAttribute('href')).then((ok) => { cvOnline = ok; });
  cvLinks.forEach((a) => a.addEventListener('click', (e) => {
    markObjective('cv');
    if (cvOnline) return;
    e.preventDefault();
    toast({ k: '書', kicker: 'RESUME', title: 'Coming soon', desc: 'The PDF isn’t online yet. Reach me by email or LinkedIn and I’ll send it right away.' });
    sfx.blip();
  }));
  const editions = $('#editions');
  if (editions) {
    const links = $$('a[data-probe]', editions);
    Promise.all(links.map((a) => probe(a.getAttribute('href')))).then((oks) => {
      links.forEach((a, i) => { a.hidden = !oks[i]; });
      $$('.ed-sep', editions).forEach((s) => { s.hidden = !(oks[0] && oks[1]); });
      editions.hidden = !oks.some(Boolean);
    });
  }
  $$('[data-contact]').forEach((a) => a.addEventListener('click', () => markObjective('contact')));

  /* ---------------------------------------------------------
     THE SCENE ENGINE
     --------------------------------------------------------- */
  const stage = $('#main');
  const scenes = $$('.scene', stage);
  const ids = scenes.map((s) => s.id);
  const stripLinks = $$('#strip-list a');
  const tocLinks = $$('#toc a');
  const prevBtn = $('#btn-prev');
  const nextBtn = $('#btn-next');
  const hudCh = $('.hud-ch');
  const fxSpeed = $('#fx-speed');
  const splash = $('#fx-splash');
  const splashPath = $('#splash-path');
  const eyecatch = $('#eyecatch');
  const menuDlg = $('#menu');
  const seen = new Set();
  let cur = -1;
  let busy = false;
  let eyecatchSeen = false;

  const srPage = document.createElement('p');
  srPage.className = 'sr-only';
  srPage.setAttribute('aria-live', 'polite');
  document.body.appendChild(srPage);

  scenes.forEach((s) => {
    s.setAttribute('tabindex', '-1');
    const shade = document.createElement('div');
    shade.className = 'shade';
    shade.setAttribute('aria-hidden', 'true');
    s.appendChild(shade);
  });

  const HOOKS = {};
  const LEAVE = {};

  function setHud(i) {
    const s = scenes[i];
    $('#hud-jp').textContent = s.dataset.jp || '';
    $('#hud-en').textContent = s.dataset.en || '';
    restart(hudCh, 'swap');
    stripLinks.forEach((a, k) => {
      a.classList.toggle('current', k === i);
      a.classList.toggle('seen', seen.has(k));
      if (k === i) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
    tocLinks.forEach((a, k) => a.classList.toggle('current', k === i));
    prevBtn.disabled = i === 0;
    nextBtn.disabled = i === scenes.length - 1;
    srPage.textContent = `${s.dataset.en || ''}, page ${i + 1} of ${scenes.length}`;
  }

  function enter(scene) {
    scene.classList.remove('enter');
    void scene.offsetWidth;
    scene.classList.add('enter');
    scene.scrollTop = 0;
    const hook = HOOKS[scene.id];
    if (hook) hook(scene);
    visit(scene.id);
  }

  function finishFrom(from) {
    if (!from) return;
    from.classList.remove('active', 'leaving', 'enter', 'flip-out', 'flip-in', 'zoom-out', 'zoom-in', 'shatter-out', 'fade-in', 'rubber');
    $$('.pnl, .sc-head, .legend', from).forEach((el) => { el.style.removeProperty('--sx'); el.style.removeProperty('--sy'); el.style.removeProperty('--sr'); });
    const hook = LEAVE[from.id];
    if (hook) hook(from);
  }

  function splatPath() {
    const n = 30;
    let d = '';
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      let r = 52 + rand(-5, 6);
      if (i % 3 === 0) r += rand(10, 30);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    d += 'Z';
    for (let i = 0; i < 7; i++) {
      const a = rand(0, Math.PI * 2);
      const r = rand(70, 92);
      const s = rand(2, 6);
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      d += `M${(x - s).toFixed(1)} ${y.toFixed(1)}a${s} ${s} 0 1 0 ${(2 * s).toFixed(1)} 0a${s} ${s} 0 1 0 ${(-2 * s).toFixed(1)} 0Z`;
    }
    return d;
  }

  const TRANSITIONS = {
    async none(from, to) {
      to.classList.add('active');
      finishFrom(from);
      enter(to);
    },
    async fade(from, to) {
      to.classList.add('active', 'fade-in');
      finishFrom(from);
      enter(to);
      await wait(260);
      to.classList.remove('fade-in');
    },
    async flip(from, to, dir) {
      sfx.page();
      if (dir > 0) {
        from.classList.remove('enter');
        from.classList.add('leaving', 'flip-out');
        to.classList.add('active');
        enter(to);
        await wait(900);
        finishFrom(from);
      } else {
        to.classList.add('active', 'leaving', 'flip-in');
        enter(to);
        await wait(900);
        to.classList.remove('leaving', 'flip-in');
        finishFrom(from);
      }
    },
    async shatter(from, to) {
      from.classList.remove('enter');
      $$('.pnl, .sc-head, .legend', from).forEach((el) => {
        el.style.setProperty('--sx', `${rand(-70, 70).toFixed(0)}vw`);
        el.style.setProperty('--sy', `${rand(-70, 70).toFixed(0)}vh`);
        el.style.setProperty('--sr', `${rand(-80, 80).toFixed(0)}deg`);
      });
      from.classList.add('leaving', 'shatter-out');
      sfx.crack();
      impactFrame();
      await wait(440);
      to.classList.add('active');
      finishFrom(from);
      enter(to);
    },
    async zoom(from, to) {
      restart(fxSpeed, 'on');
      sfx.whoosh();
      setTimeout(() => sfx.drum(), 420);
      from.classList.remove('enter');
      from.classList.add('leaving', 'zoom-out');
      to.classList.add('active', 'zoom-in');
      enter(to);
      await wait(620);
      finishFrom(from);
      await wait(160);
      to.classList.remove('zoom-in');
      fxSpeed.classList.remove('on');
    },
    async splash(from, to, dir, opts) {
      splash.style.setProperty('--sx', `${opts.x ?? window.innerWidth / 2}px`);
      splash.style.setProperty('--sy', `${opts.y ?? window.innerHeight / 2}px`);
      splashPath.setAttribute('d', splatPath());
      $('#splash-jp').textContent = to.dataset.jp || '';
      splash.classList.remove('out');
      restart(splash, 'in');
      sfx.splat(opts.x);
      await wait(460);
      finishFrom(from);
      to.classList.add('active');
      enter(to);
      splash.classList.remove('in');
      splash.classList.add('out');
      await wait(470);
      splash.classList.remove('out');
    },
    async eyecatch(from, to) {
      eyecatchSeen = true;
      $('#ec-ch').textContent = `${to.dataset.jp || ''} · ${(to.dataset.en || '').toUpperCase()}`;
      restart(eyecatch, 'on');
      sfx.whoosh();
      setTimeout(() => sfx.sting(), 320);
      await wait(700);
      finishFrom(from);
      to.classList.add('active');
      await wait(520);
      enter(to);
      await wait(420);
      eyecatch.classList.remove('on');
    },
  };

  function updateHash(id, push) {
    const url = `#${id}`;
    if (location.hash === url) return;
    try {
      if (push) history.pushState(null, '', url);
      else history.replaceState(null, '', url);
    } catch { /* file:// in some browsers */ }
  }

  async function go(i, opts = {}) {
    if (busy || i < 0 || i >= scenes.length || i === cur) return;
    const from = cur >= 0 ? scenes[cur] : null;
    const to = scenes[i];
    const dir = cur < 0 || i > cur ? 1 : -1;
    let kind = opts.kind;
    if (!kind) {
      if (dir > 0) kind = to.dataset.in || 'splash';
      else kind = from && from.dataset.in === 'flip' ? 'flip' : (from && from.dataset.in === 'zoom' ? 'zoom' : 'splash');
    }
    if (kind === 'eyecatch' && eyecatchSeen && !opts.force) kind = 'splash';
    if (dir < 0 && kind === 'eyecatch' && !opts.force) kind = 'splash';
    if (!from) kind = 'none';
    if (reduceMotion && kind !== 'none') kind = 'fade';

    busy = true;
    hideHint();
    cur = i;
    seen.add(i);
    setHud(i);
    if (opts.push !== false) updateHash(to.id, true);
    try {
      await TRANSITIONS[kind](from, to, dir, opts);
    } finally {
      busy = false;
    }
    const ae = document.activeElement;
    if (!ae || ae === document.body || (ae.closest('.scene') && ae.closest('.scene') !== to) || opts.focus) {
      to.focus({ preventScroll: true });
    }
  }
  const next = (opts) => go(cur + 1, opts);
  const prev = (opts) => go(cur - 1, opts);

  prevBtn.addEventListener('click', () => prev());
  nextBtn.addEventListener('click', () => next());

  /* internal links: strip, table of contents, CTAs */
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = decodeURIComponent(a.getAttribute('href').slice(1));
    const i = ids.indexOf(id);
    if (i < 0) return;
    e.preventDefault();
    if (a.id === 'btn-start') unlock('start');
    if (menuDlg.open) closeDialog(menuDlg);
    const far = cur >= 0 && Math.abs(i - cur) > 1;
    go(i, { kind: far ? 'eyecatch' : undefined, force: far, x: e.clientX || undefined, y: e.clientY || undefined, focus: a.closest('#toc, #strip-list') !== null });
  });
  window.addEventListener('popstate', () => {
    const i = ids.indexOf(decodeURIComponent(location.hash.slice(1)));
    go(i < 0 ? 0 : i, { push: false });
  });

  /* menu */
  $('#btn-menu').addEventListener('click', () => { openDialog(menuDlg); sfx.whoosh(true); });
  $('#menu-close').addEventListener('click', () => closeDialog(menuDlg));

  /* hint */
  const hint = $('#hint');
  const hideHint = () => { if (hint) hint.classList.add('gone'); };
  setTimeout(hideHint, 12000);

  /* can this element (or an ancestor) still scroll in that direction? */
  function canScroll(el, dy) {
    for (let n = el; n && n !== document.body && n !== stage; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 2) {
        const oy = getComputedStyle(n).overflowY;
        if (oy === 'auto' || oy === 'scroll') {
          if (dy > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 2) return true;
          if (dy < 0 && n.scrollTop > 2) return true;
        }
      }
    }
    return false;
  }

  /* wheel: a fresh gesture at the edge of the page turns it */
  let gesture = { scrolled: false, done: false, acc: 0 };
  let gestureTimer = null;
  window.addEventListener('wheel', (e) => {
    if (dialogOpen() || !e.target.closest || !e.target.closest('#main')) return;
    clearTimeout(gestureTimer);
    gestureTimer = setTimeout(() => { gesture = { scrolled: false, done: false, acc: 0 }; }, 220);
    const dy = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (canScroll(e.target, dy)) { gesture.scrolled = true; return; }
    if (gesture.scrolled || gesture.done || busy) return;
    gesture.acc += dy;
    if (Math.abs(gesture.acc) > 70) {
      gesture.done = true;
      if (gesture.acc > 0) next(); else prev();
    }
  }, { passive: true });

  /* touch: horizontal swipe always turns the page, vertical only at the edges */
  let touch = null;
  stage.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { touch = null; return; }
    const t = e.touches[0];
    touch = { x: t.clientX, y: t.clientY, top: !canScroll(e.target, -1), bottom: !canScroll(e.target, 1) };
  }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!touch || dialogOpen()) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touch.x;
    const dy = t.clientY - touch.y;
    const adx = Math.abs(dx);
    const ady = Math.abs(dy);
    if (adx > 60 && adx > ady * 1.4) { if (dx < 0) next(); else prev(); }
    else if (ady > 90 && ady > adx * 1.4) {
      if (dy < 0 && touch.bottom) next();
      else if (dy > 0 && touch.top) prev();
    }
    touch = null;
  }, { passive: true });

  /* keyboard */
  let kIdx = 0; // Konami code progress (shared with the secrets below)
  document.addEventListener('keydown', (e) => {
    if (dialogOpen() || e.ctrlKey || e.metaKey || e.altKey) return;
    if (kIdx >= 4 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return; // typing the legendary code
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    const onButton = e.target.closest && e.target.closest('button, a, [role="button"]');
    switch (e.key) {
      case 'ArrowRight': case 'PageDown': next(); break;
      case 'ArrowLeft': case 'PageUp': prev(); break;
      case ' ':
        if (onButton) return;
        if (canScroll(scenes[cur] || stage, e.shiftKey ? -1 : 1)) return;
        e.preventDefault();
        if (e.shiftKey) prev(); else next();
        break;
      case 'Home': go(0); break;
      case 'End': go(scenes.length - 1); break;
      default:
        if (/^[0-7]$/.test(e.key)) go(Number(e.key), { kind: Math.abs(Number(e.key) - cur) > 1 ? 'eyecatch' : undefined, force: true });
    }
  });

  /* ---------------------------------------------------------
     IMPACT FRAME
     --------------------------------------------------------- */
  let lastFlash = 0;
  function impactFrame() {
    if (reduceMotion) return;
    const now = performance.now();
    if (now - lastFlash < 1200) return; // never strobe
    lastFlash = now;
    restart($('#impact'), 'on');
    restart(document.body, 'shake');
    setTimeout(() => document.body.classList.remove('shake'), 400);
  }

  /* ---------------------------------------------------------
     PARALLAX (2.5D: layers drift with the pointer)
     --------------------------------------------------------- */
  if (finePointer && !reduceMotion) {
    let tx = 0;
    let ty = 0;
    let mx = 0;
    let my = 0;
    let raf = 0;
    const loop = () => {
      mx += (tx - mx) * 0.08;
      my += (ty - my) * 0.08;
      stage.style.setProperty('--mx', mx.toFixed(3));
      stage.style.setProperty('--my', my.toFixed(3));
      raf = Math.abs(tx - mx) > 0.002 || Math.abs(ty - my) > 0.002 ? requestAnimationFrame(loop) : 0;
    };
    window.addEventListener('pointermove', (e) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      if (!raf) raf = requestAnimationFrame(loop);
    }, { passive: true });
  }

  /* ---------------------------------------------------------
     INK LAYER: brush trail + splatters
     --------------------------------------------------------- */
  const ink = (() => {
    const canvas = $('#ink');
    const g = canvas && canvas.getContext('2d');
    if (!g || reduceMotion) return { splat() {} };
    let W = 0;
    let H = 0;
    let dpr = 1;
    const pts = [];
    const drops = [];
    let raf = 0;
    let color = '#141414';
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    const LIFE = 420; // ms a trail point stays on screen
    /* Catmull-Rom point between b and c (a and d are their neighbours) */
    const cr = (a, b, c, d, t) => {
      const t2 = t * t;
      const t3 = t2 * t;
      return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
    };
    /* The brush trail is ONE filled shape: a smooth curve through the pointer
       samples, wide at the cursor and tapering to a point at the tail.
       (One stroke per segment made dark dots where the round caps overlapped,
       and straight segments made kinks in the curves.) */
    const drawTrail = (now) => {
      const q = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[Math.max(0, i - 1)];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[Math.min(pts.length - 1, i + 2)];
        const n = clamp(Math.ceil(Math.hypot(p2.x - p1.x, p2.y - p1.y) / 3), 1, 12);
        for (let j = 0; j < n; j++) {
          const t = j / n;
          q.push({
            x: cr(p0.x, p1.x, p2.x, p3.x, t),
            y: cr(p0.y, p1.y, p2.y, p3.y, t),
            t: p1.t + (p2.t - p1.t) * t,
            s: p1.s + (p2.s - p1.s) * t,
          });
        }
      }
      q.push(pts[pts.length - 1]);
      const left = [];
      const right = [];
      let nx = 0;
      let ny = 0;
      let hw = 0;
      q.forEach((p, i) => {
        const a = q[Math.max(0, i - 1)];
        const b = q[Math.min(q.length - 1, i + 1)];
        const len = Math.hypot(b.x - a.x, b.y - a.y);
        if (len > 0.01) { nx = -(b.y - a.y) / len; ny = (b.x - a.x) / len; }
        const life = clamp(1 - (now - p.t) / LIFE, 0, 1);
        hw = (life * (1 + 7 * Math.min(1, p.s / 0.75))) / 2;
        left.push(p.x + nx * hw, p.y + ny * hw);
        right.push(p.x - nx * hw, p.y - ny * hw);
      });
      const head = q[q.length - 1];
      const ang = Math.atan2(ny, nx);
      g.beginPath();
      g.moveTo(left[0], left[1]);
      for (let i = 2; i < left.length; i += 2) g.lineTo(left[i], left[i + 1]);
      g.arc(head.x, head.y, hw, ang, ang - Math.PI, true); // round tip at the cursor
      for (let i = right.length - 2; i >= 0; i -= 2) g.lineTo(right[i], right[i + 1]);
      g.closePath();
      g.globalAlpha = 0.85;
      g.fillStyle = color;
      g.fill();
    };
    const frame = (now) => {
      g.clearRect(0, 0, W, H);
      while (pts.length && now - pts[0].t > LIFE) pts.shift();
      if (pts.length > 1) drawTrail(now);
      for (let i = drops.length - 1; i >= 0; i--) {
        const d = drops[i];
        d.life -= 1;
        if (d.life <= 0) { drops.splice(i, 1); continue; }
        if (d.fly > 0) { d.x += d.vx; d.y += d.vy; d.vx *= 0.86; d.vy *= 0.86; d.fly--; }
        g.globalAlpha = Math.min(1, d.life / 30) * 0.9;
        g.fillStyle = d.red ? '#e1262d' : color;
        g.beginPath();
        g.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;
      raf = pts.length > 1 || drops.length ? requestAnimationFrame(frame) : 0;
      if (!raf) g.clearRect(0, 0, W, H);
    };
    const start = () => { if (!raf) raf = requestAnimationFrame(frame); };
    const pickColor = () => {
      const s = cur >= 0 ? scenes[cur] : null;
      color = s && s.classList.contains('dark') ? '#f2ede4' : '#141414';
    };
    if (finePointer) {
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const now = performance.now();
        /* every sample since the last frame, not just one per frame: rounder curves */
        const samples = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
        (samples.length ? samples : [e]).forEach((ev) => {
          const t = now - Math.max(0, e.timeStamp - ev.timeStamp);
          const last = pts[pts.length - 1];
          if (!last) { pts.push({ x: ev.clientX, y: ev.clientY, t, s: 0 }); return; }
          const d = Math.hypot(ev.clientX - last.x, ev.clientY - last.y);
          if (d < 2) return;
          const speed = d / Math.max(4, t - last.t); // px per ms, smoothed below
          pts.push({ x: ev.clientX, y: ev.clientY, t, s: last.s * 0.6 + speed * 0.4 });
        });
        while (pts.length > 120) pts.shift();
        pickColor();
        start();
      }, { passive: true });
    }
    const splat = (x, y, n = 16) => {
      pickColor();
      drops.push({ x, y, vx: 0, vy: 0, r: rand(7, 11), life: 70, fly: 0 });
      for (let i = 0; i < n; i++) {
        const a = rand(0, Math.PI * 2);
        const s = rand(3, 11);
        drops.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(1.2, 4.6), life: rand(45, 80), fly: Math.round(rand(6, 14)), red: Math.random() < 0.18 });
      }
      start();
    };
    return { splat };
  })();

  const CLICK_SFX = ['バン!', 'ドン!', 'パン!', 'ズン', 'ゴッ', 'ドカッ', 'ピシッ'];
  let lastClickSfx = 0;
  stage.addEventListener('click', (e) => {
    if (reduceMotion || !e.target.closest) return;
    if (e.target.closest('a, button, input, label, select, textarea, [role="button"], .bubble, .scroll, .stat, .mission, .isle, .wanted, .moves')) return;
    const sel = window.getSelection && window.getSelection();
    if (sel && String(sel).length) return;
    const now = performance.now();
    if (now - lastClickSfx < 250) return;
    lastClickSfx = now;
    ink.splat(e.clientX, e.clientY);
    popSfx(e.clientX, e.clientY - 20, pick(CLICK_SFX), { size: rand(1.2, 1.9) });
    sfx.hit(e.clientX);
  });

  /* ---------------------------------------------------------
     COVER — speech bubble, poke, aura, lightning
     --------------------------------------------------------- */
  const LINES = [
    'Hi, I’m Paul! Welcome to volume 2 of my portfolio.',
    'First-year student at Zone01 Rouen.',
    'I explore different programming languages through various hands-on projects.',
    'I’m currently an apprentice developer… and my contact stays open!',
    'I’m gonna be the best developer I can be. Believe it!',
  ];
  const dialog = (() => {
    const box = $('#dialog');
    const out = $('#dialog-text');
    const sr = $('#dialog-sr');
    const count = $('#dialog-count');
    let index = 0;
    let typing = false;
    let timer = null;
    let started = false;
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
        if (n % 2 === 0 && full[n - 1] !== ' ') sfx.talk();
        if (n >= full.length) finish();
      }, 26);
    };
    const nextLine = () => {
      if (typing) { finish(); return; }
      sfx.blip();
      show((index + 1) % LINES.length);
    };
    box.addEventListener('click', nextLine);
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); nextLine(); }
    });
    return { start: () => { if (started) return; started = true; setTimeout(() => show(0), reduceMotion ? 0 : 900); } };
  })();

  const aura = (() => {
    const svg = $('#aura');
    if (!svg) return { power() {} };
    const cx = 160;
    const cy = 236;
    const rx = 150;
    const ry = 196;
    const ring = (amp, scale) => {
      const n = 44;
      let d = '';
      for (let i = 0; i <= n; i++) {
        const th = -Math.PI / 2 + (i / n) * Math.PI * 2;
        const up = 1 + 0.25 * Math.max(0, -Math.sin(th));
        const spike = i % 2 === 0 ? 1 + amp * rand(0.55, 1) * up : 1 + amp * rand(0, 0.18);
        const x = cx + Math.cos(th) * rx * scale * spike;
        const y = clamp(cy + Math.sin(th) * ry * scale * spike, -6, 399);
        d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      }
      return `${d}Z`;
    };
    let html = '';
    for (let f = 0; f < 3; f++) html += `<g class="af${f === 0 ? ' on' : ''}"><path class="au-o" d="${ring(0.3, 1)}"/><path class="au-i" d="${ring(0.18, 0.86)}"/></g>`;
    svg.innerHTML = html;
    let i = 0;
    let fast = 0;
    if (!reduceMotion) {
      setInterval(() => {
        if (frozen || !isLive(svg)) return;
        if (fast > 0) fast--;
        else if (Math.random() < 0.35) return;
        const frames = svg.children;
        frames[i].classList.remove('on');
        i = (i + 1) % frames.length;
        frames[i].classList.add('on');
      }, 80);
    }
    return {
      power() {
        fast = 18;
        svg.classList.add('power');
        setTimeout(() => svg.classList.remove('power'), 1100);
      },
    };
  })();

  const bolts = (() => {
    const svg = $('#bolts');
    if (!svg || reduceMotion) return { strike() {} };
    const paths = $$('path', svg);
    const strike = (loud = false) => {
      const left = Math.random() < 0.5;
      let x = left ? rand(20, 90) : rand(230, 300);
      let y = rand(10, 60);
      let d = `M${x.toFixed(0)} ${y.toFixed(0)}`;
      for (let k = 0; k < 6; k++) {
        x += (left ? -1 : 1) * rand(-4, 22) + rand(-16, 16);
        y += rand(18, 34);
        d += `L${x.toFixed(0)} ${y.toFixed(0)}`;
      }
      paths.forEach((p) => p.setAttribute('d', d));
      restart(svg, 'flash');
      sfx.zap(!loud);
    };
    setInterval(() => { if (!frozen && isLive(svg) && !document.hidden && Math.random() < 0.7) strike(); }, 2300);
    return { strike };
  })();

  const POKES = [
    'Hey! Nice to meet you!',
    'Ouch! I’m a developer, not a punching bag!',
    'Power level rising! Chapter 3 has a scouter…',
    'It works on my machine™︎!',
    'Gomu gomu no… wait, wrong manga.',
    'Psst… whisper “dattebayo” in the 目次 menu.',
    'git commit -m "got poked again"',
    'Already an apprentice, but always happy to chat!',
    'Every page you turn raises my bounty!',
    'I vibe code with Claude Code. Chapter 4!',
    'Omae wa mou… poked.',
  ];
  const shout = $('#shout');
  const shoutText = $('#shout-text');
  const shoutBurst = shout && $('.burst', shout);
  let pokes = 0;
  let shoutTimer = null;
  let faceTimer = null;
  if (heroBtn && heroArt) {
    heroBtn.addEventListener('click', (e) => {
      const line = POKES[pokes % POKES.length];
      pokes++;
      heroArt.setAttribute('data-x', ['shock', 'gleam', 'happy'][(pokes - 1) % 3]);
      clearTimeout(faceTimer);
      faceTimer = setTimeout(() => heroArt.setAttribute('data-x', 'default'), 1100);
      burstPolygon(shoutBurst);
      shoutText.textContent = line;
      shout.classList.remove('hide');
      restart(shout, 'show');
      clearTimeout(shoutTimer);
      shoutTimer = setTimeout(() => { shout.classList.remove('show'); shout.classList.add('hide'); }, 2800);
      restart(heroBtn, 'hit');
      impactFrame();
      aura.power();
      bolts.strike(true);
      sfx.impact();
      const faceSfx = { shock: sfx.surprise, gleam: sfx.shing, happy: sfx.boing }[heroArt.getAttribute('data-x')];
      if (faceSfx) setTimeout(faceSfx, 140);
      const r = heroBtn.getBoundingClientRect();
      const x = e.clientX || r.left + r.width / 2;
      const y = e.clientY || r.top + r.height * 0.4;
      popSfx(x, y, pick(['バシッ!', 'ドゴッ!', 'ボコッ!', 'パンッ!']), { size: 2.3, red: true });
      ink.splat(x, y, 10);
      if (pokes === 5) unlock('poke');
    });
  }
  if (heroBtn && finePointer && !reduceMotion) {
    let raf = 0;
    let px = 0;
    let py = 0;
    window.addEventListener('pointermove', (e) => {
      px = e.clientX;
      py = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!isLive(heroBtn)) return;
        const r = heroBtn.getBoundingClientRect();
        const dx = clamp((px - (r.left + r.width / 2)) / 260, -1, 1);
        const dy = clamp((py - (r.top + r.height * 0.43)) / 260, -1, 1);
        heroBtn.style.setProperty('--ex', `${(dx * 3).toFixed(2)}px`);
        heroBtn.style.setProperty('--ey', `${(dy * 2.2).toFixed(2)}px`);
      });
    }, { passive: true });
  }
  HOOKS.top = () => dialog.start();

  /* ---------------------------------------------------------
     CH.2 — missions: focus view + arcade
     --------------------------------------------------------- */
  const fview = $('#fview');
  const fvBody = $('#fv-body');
  const fvFrame = $('#fv-frame');
  function openMission(card) {
    const art = $('.m-art', card).cloneNode(true);
    const origCanvas = $('canvas', card);
    const copyCanvas = $('canvas', art);
    if (origCanvas && copyCanvas) {
      copyCanvas.width = origCanvas.width;
      copyCanvas.height = origCanvas.height;
      const cg = copyCanvas.getContext('2d');
      if (cg) cg.drawImage(origCanvas, 0, 0);
    }
    fvBody.textContent = '';
    const artBox = document.createElement('div');
    artBox.className = 'fv-art';
    artBox.setAttribute('aria-hidden', 'true');
    artBox.appendChild(art);
    const content = document.createElement('div');
    content.className = 'fv-content';
    const h = document.createElement('h2');
    h.id = 'fv-title';
    h.textContent = $('.m-title', card).textContent;
    content.append($('.m-top', card).cloneNode(true), h, $('.detail', card).cloneNode(true));
    fvBody.append(artBox, content);
    openDialog(fview);
    const r = card.getBoundingClientRect();
    const f = fvFrame.getBoundingClientRect();
    fvFrame.style.setProperty('--fx', `${(r.left - f.left).toFixed(0)}px`);
    fvFrame.style.setProperty('--fy', `${(r.top - f.top).toFixed(0)}px`);
    fvFrame.style.setProperty('--fsx', String(clamp(r.width / Math.max(1, f.width), 0.1, 1.5)));
    fvFrame.style.setProperty('--fsy', String(clamp(r.height / Math.max(1, f.height), 0.1, 1.5)));
    if (!reduceMotion) restart(fvFrame, 'anim');
    fvFrame.scrollTop = 0;
    sfx.whoosh();
  }
  $$('.mission').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      openMission(card);
    });
  });
  $('#fv-close').addEventListener('click', () => closeDialog(fview));
  if (finePointer) $$('.mission').forEach((m) => m.addEventListener('mouseenter', () => sfx.whoosh(true)));

  const arcade = (() => {
    const canvas = $('canvas.breakout');
    const g = canvas && canvas.getContext('2d');
    if (!g) return { start() {}, stop() {} };
    let W = 200;
    let H = 120;
    let bricks = [];
    let ball;
    let pad;
    let running = false;
    let C = { ink: '#141414', paper: '#fbf8f1', accent: '#e1262d' };
    const bg = document.createElement('canvas');
    const readColors = () => {
      const cs = getComputedStyle(canvas);
      C = { ink: cs.getPropertyValue('--ink').trim() || C.ink, paper: cs.getPropertyValue('--paper').trim() || C.paper, accent: cs.getPropertyValue('--accent').trim() || C.accent };
      bg.width = W;
      bg.height = H;
      const b = bg.getContext('2d');
      b.fillStyle = C.paper;
      b.fillRect(0, 0, W, H);
      b.fillStyle = C.ink;
      b.globalAlpha = 0.14;
      for (let y = 2; y < H; y += 4) for (let x = (y % 8 === 2 ? 0 : 2); x < W; x += 4) b.fillRect(x, y, 1, 1);
      b.globalAlpha = 1;
    };
    const reset = () => {
      const cols = 9;
      const bw = (W - 16) / cols;
      bricks = [];
      for (let r = 0; r < 4; r++) for (let c = 0; c < cols; c++) bricks.push({ x: 8 + c * bw, y: 8 + r * 8, w: bw - 3, h: 5, kind: r, on: true });
      ball = { x: W / 2, y: H - 18, vx: 1.2, vy: -1.5 };
      pad = { x: W / 2 - 16, w: 32, y: H - 7 };
    };
    const step = () => {
      ball.x += ball.vx;
      ball.y += ball.vy;
      if (ball.x <= 2) { ball.x = 2; ball.vx = Math.abs(ball.vx); }
      if (ball.x >= W - 2) { ball.x = W - 2; ball.vx = -Math.abs(ball.vx); }
      if (ball.y <= 2) { ball.y = 2; ball.vy = Math.abs(ball.vy); }
      pad.x += (ball.x - pad.w / 2 - pad.x) * 0.14;
      pad.x = clamp(pad.x, 0, W - pad.w);
      if (ball.vy > 0 && ball.y >= pad.y - 2 && ball.y <= pad.y + 3 && ball.x >= pad.x - 2 && ball.x <= pad.x + pad.w + 2) {
        ball.vy = -Math.abs(ball.vy);
        ball.vx = ((ball.x - (pad.x + pad.w / 2)) / (pad.w / 2)) * 1.5 + rand(-0.8, 0.8);
        if (Math.abs(ball.vx) < 0.5) ball.vx = ball.vx < 0 ? -0.7 : 0.7;
      }
      if (ball.y > H + 4) { ball.x = W / 2; ball.y = H - 18; ball.vy = -1.5; }
      for (const b of bricks) {
        if (b.on && ball.x > b.x - 1 && ball.x < b.x + b.w + 1 && ball.y > b.y - 1 && ball.y < b.y + b.h + 1) { b.on = false; ball.vy = -ball.vy; break; }
      }
      if (bricks.every((b) => !b.on)) reset();
    };
    const draw = () => {
      g.drawImage(bg, 0, 0);
      for (const b of bricks) {
        if (!b.on) continue;
        const x = Math.round(b.x);
        const w = Math.round(b.w);
        if (b.kind === 1) { g.fillStyle = C.accent; g.fillRect(x, b.y, w, b.h); }
        else {
          g.fillStyle = C.ink;
          g.fillRect(x, b.y, w, b.h);
          if (b.kind === 2) { g.fillStyle = C.paper; g.fillRect(x + 1, b.y + 1, w - 2, b.h - 2); }
        }
      }
      g.fillStyle = C.ink;
      g.fillRect(Math.round(pad.x), pad.y, pad.w, 3);
      g.fillRect(Math.round(ball.x) - 1, Math.round(ball.y) - 1, 3, 3);
    };
    const size = () => {
      const r = canvas.getBoundingClientRect();
      W = 200;
      H = Math.max(80, Math.round((200 * (r.height || 120)) / Math.max(1, r.width || 200)));
      canvas.width = W;
      canvas.height = H;
      readColors();
      reset();
      draw();
    };
    const loop = () => {
      if (!running) return;
      if (!frozen) { step(); draw(); }
      requestAnimationFrame(loop);
    };
    window.addEventListener('inkchange', () => { if (!pad) return; readColors(); draw(); });
    return {
      size,
      start() { size(); if (!running && !reduceMotion) { running = true; requestAnimationFrame(loop); } },
      stop() { running = false; },
    };
  })();
  HOOKS.projets = () => setTimeout(() => arcade.start(), 700);
  LEAVE.projets = () => arcade.stop();

  /* ---------------------------------------------------------
     CH.3 — databook: radar + scouter (+ screen crack)
     --------------------------------------------------------- */
  (() => {
    const svg = $('#radar');
    const items = $$('.stat');
    if (!svg || !items.length) return;
    const N = items.length;
    const R = 100;
    const angle = (i) => -Math.PI / 2 + (i * 2 * Math.PI) / N;
    const pt = (i, r) => [Math.cos(angle(i)) * r, Math.sin(angle(i)) * r];
    const f = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
    const vals = items.map((li) => parseFloat(li.style.getPropertyValue('--v')) || 0);
    let html = '<defs><pattern id="radar-tone" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><rect class="tone-bg" width="6" height="6"/><circle class="tone-dot" cx="3" cy="3" r="1.6"/></pattern></defs>';
    [25, 50, 75, 100].forEach((v) => {
      html += `<polygon class="ring${v === 100 ? ' outer' : ''}" points="${items.map((_, i) => f(pt(i, (R * v) / 100))).join(' ')}"/>`;
    });
    items.forEach((_, i) => {
      const [x, y] = pt(i, R);
      html += `<line class="axis" x1="0" y1="0" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
    });
    html += `<polygon class="area" points="${vals.map((v, i) => f(pt(i, (R * v) / 100))).join(' ')}"/>`;
    vals.forEach((v, i) => {
      const [x, y] = pt(i, (R * v) / 100);
      html += `<circle class="dot" data-i="${i}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.5"/>`;
    });
    items.forEach((_, i) => {
      const [x, y] = pt(i, R + 18);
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

  function boom(text) {
    const el = document.createElement('div');
    el.className = 'boom';
    el.setAttribute('aria-hidden', 'true');
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'burst');
    burstPolygon(svg, 22);
    const p = document.createElement('p');
    p.textContent = text;
    el.append(svg, p);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), reduceMotion ? 2200 : 2700);
  }

  function crackScreen(x, y) {
    const wrap = $('#crack');
    const svg = $('#crack-svg');
    if (!wrap || !svg || reduceMotion) return;
    const W = window.innerWidth;
    const H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const far = Math.hypot(W, H);
    let html = '';
    const n = 12;
    const spokes = [];
    for (let i = 0; i < n; i++) {
      let a = (i / n) * Math.PI * 2 + rand(-0.18, 0.18);
      const len = far * rand(0.3, 0.75);
      let px = x;
      let py = y;
      const pts = [[px, py]];
      const segs = 7;
      for (let s = 0; s < segs; s++) {
        a += rand(-0.3, 0.3);
        const l = (len / segs) * rand(0.7, 1.3);
        px += Math.cos(a) * l;
        py += Math.sin(a) * l;
        pts.push([px, py]);
      }
      spokes.push(pts);
      const d = pts.map(([u, v], k) => `${k ? 'L' : 'M'}${u.toFixed(0)} ${v.toFixed(0)}`).join('');
      html += `<path class="ck-w" pathLength="1" d="${d}"/><path class="ck-b" pathLength="1" d="${d}"/>`;
      const b = pts[Math.floor(rand(2, 5))];
      const ba = a + rand(-1.2, 1.2);
      const bl = rand(40, 140);
      const bd = `M${b[0].toFixed(0)} ${b[1].toFixed(0)}L${(b[0] + Math.cos(ba) * bl * 0.5 + rand(-10, 10)).toFixed(0)} ${(b[1] + Math.sin(ba) * bl * 0.5 + rand(-10, 10)).toFixed(0)}L${(b[0] + Math.cos(ba) * bl).toFixed(0)} ${(b[1] + Math.sin(ba) * bl).toFixed(0)}`;
      html += `<path class="ck-w" pathLength="1" d="${bd}"/><path class="ck-b" pathLength="1" d="${bd}"/>`;
    }
    [1, 2].forEach((ringIdx) => {
      const d = spokes.map((pts, k) => { const p = pts[Math.min(pts.length - 1, ringIdx + 1)]; return `${k ? 'L' : 'M'}${p[0].toFixed(0)} ${p[1].toFixed(0)}`; }).join('') + 'Z';
      html += `<path class="ck-w" pathLength="1" d="${d}"/><path class="ck-b" pathLength="1" d="${d}"/>`;
    });
    const sh = spokes.slice(0, 3).map((pts) => pts[1]);
    html += `<path class="ck-shard" d="M${x} ${y}L${sh.map((p) => `${p[0].toFixed(0)} ${p[1].toFixed(0)}`).join('L')}Z"/>`;
    svg.innerHTML = html;
    restart(wrap, 'on');
    setTimeout(() => wrap.classList.remove('on'), 2300);
  }

  (() => {
    const box = $('#scouter');
    const btn = $('#btn-scan');
    const out = $('#scouter-out');
    const num = $('#scouter-num');
    if (!box || !btn) return;
    const total = $$('.stat').reduce((s, li) => s + (parseFloat(li.style.getPropertyValue('--v')) || 0), 0);
    let scans = 0;
    let busyScan = false;
    const roll = (from, to, dur) => new Promise((resolve) => {
      if (reduceMotion) { num.textContent = fmt(to); resolve(); return; }
      const t0 = performance.now();
      const stepFn = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        num.textContent = fmt(from + (to - from) * k + (k < 1 ? rand(-40, 40) : 0));
        if (k < 1) requestAnimationFrame(stepFn);
        else resolve();
      };
      requestAnimationFrame(stepFn);
    });
    btn.addEventListener('click', async () => {
      if (busyScan) return;
      busyScan = true;
      btn.disabled = true;
      scans++;
      box.classList.add('on');
      box.classList.remove('broken');
      sfx.scan();
      if (scans === 1) {
        out.textContent = 'Scanning…';
        await roll(0, total, 1100);
        out.textContent = `Power level: ${fmt(total)}. Rising every day.`;
        btn.textContent = 'Scan again';
      } else if (scans === 2) {
        out.textContent = 'Wait… it keeps rising?!';
        await roll(total, 4200, 1300);
        out.textContent = 'Power level 4,200?! That’s impossible…';
        sfx.dramatic();
        btn.textContent = 'One more scan';
      } else if (scans === 3) {
        out.textContent = 'The numbers are going crazy…';
        await roll(4200, 9001, 1500);
        box.classList.add('broken');
        sfx.crack();
        impactFrame();
        const lens = $('.scouter-lens', box).getBoundingClientRect();
        crackScreen(lens.left + lens.width / 2, lens.top + lens.height / 2);
        boom('IT’S OVER 9000!!');
        out.textContent = 'IT’S OVER 9000!! The scouter broke.';
        btn.textContent = 'Get a new scouter';
        unlock('scouter');
      } else {
        scans = 0;
        box.classList.remove('on', 'broken');
        num.textContent = '0';
        out.textContent = 'New scouter equipped. Ready to scan.';
        btn.textContent = 'Scan power level';
      }
      btn.disabled = false;
      busyScan = false;
    });
  })();

  /* ---------------------------------------------------------
     CH.4 — secret technique: scroll replay + summoning
     --------------------------------------------------------- */
  const term = (() => {
    const scroll = $('#term');
    const body = $('#term-body');
    if (!scroll || !body) return { play() {} };
    const lines = $$('.tl', body);
    let timer = null;
    const play = () => {
      clearTimeout(timer);
      if (reduceMotion) { body.classList.remove('playing'); return; }
      restart(scroll, 'unroll');
      body.classList.add('playing');
      lines.forEach((l) => l.classList.remove('shown'));
      let i = 0;
      const step = () => {
        if (i >= lines.length) { body.classList.remove('playing'); return; }
        const l = lines[i++];
        l.classList.add('shown');
        const paper = l.closest('.scroll-paper');
        if (paper && paper.scrollHeight > paper.clientHeight) paper.scrollTop = paper.scrollHeight;
        if (!l.classList.contains('tl-gap')) sfx.type();
        timer = setTimeout(step, l.classList.contains('tl-gap') ? 160 : l.classList.contains('tl-user') ? 260 : 360);
      };
      timer = setTimeout(step, 600);
    };
    $('#term-replay').addEventListener('click', () => { play(); sfx.blip(); });
    return { play };
  })();
  let termPlayed = false;
  HOOKS['vibe-coding'] = () => { if (!termPlayed) { termPlayed = true; setTimeout(() => term.play(), 900); } };

  (() => {
    const stagePnl = $('#summon-stage');
    const btn = $('#btn-summon');
    const seals = $$('.combo li');
    const buddyBtn = $('#buddy');
    const say = $('#buddy-say');
    const jfx = $('#jutsu-fx');
    if (!stagePnl || !btn || !buddyBtn || !say) return;
    const walker = $('.buddy-walker', stagePnl);
    const LINES2 = [
      '✻ You called? Ready when you are!',
      'Let’s build something.',
      'Tests passed ✓',
      'Nothing pushed. Promise.',
      'Paul prompts, I code, Paul reviews.',
      'Want a new chapter? Just ask.',
      'I stayed in the folder, ttebayo!',
    ];
    let line = 0;
    let sayTimer = null;
    let busyJ = false;
    const speak = (text, ms = 2800) => {
      say.textContent = text;
      say.classList.add('show');
      walker.classList.add('wave');
      clearTimeout(sayTimer);
      sayTimer = setTimeout(() => { say.classList.remove('show'); walker.classList.remove('wave'); }, ms);
    };
    async function perform() {
      if (busyJ) return;
      busyJ = true;
      btn.disabled = true;
      const fast = reduceMotion;
      stagePnl.classList.remove('summoned', 'slam', 'poof');
      say.classList.remove('show');
      seals.forEach((s) => s.classList.remove('done', 'active'));
      for (const s of seals) {
        s.classList.add('active');
        sfx.shun();
        const r = $('.seal', s).getBoundingClientRect();
        popSfx(r.right + 8, r.top + 4, 'シュッ', { size: 1.1, rot: -10 });
        await wait(fast ? 80 : 380);
        s.classList.remove('active');
        s.classList.add('done');
      }
      const vis = stagePnl.getBoundingClientRect();
      if (vis.top < 60 || vis.bottom > window.innerHeight) stagePnl.scrollIntoView({ behavior: fast ? 'auto' : 'smooth', block: 'center' });
      if (jfx && !fast) restart(jfx, 'on');
      impactFrame();
      sfx.impact();
      await wait(fast ? 50 : 700);
      stagePnl.classList.add('slam');
      const sr = stagePnl.getBoundingClientRect();
      popSfx(sr.left + sr.width / 2, sr.top + sr.height * 0.82, 'バン!', { size: 2.2, rot: -6 });
      sfx.hit(sr.left + sr.width / 2);
      ink.splat(sr.left + sr.width / 2, sr.top + sr.height * 0.82, 22);
      await wait(fast ? 50 : 520);
      stagePnl.classList.add('poof');
      sfx.poof();
      await wait(fast ? 50 : 260);
      stagePnl.classList.add('summoned');
      await wait(fast ? 0 : 480);
      speak(LINES2[0], 3200);
      line = 1;
      unlock('summon');
      term.play();
      await wait(fast ? 0 : 900);
      stagePnl.classList.remove('slam', 'poof');
      seals.forEach((s) => s.classList.remove('done'));
      if (jfx) jfx.classList.remove('on');
      btn.disabled = false;
      busyJ = false;
    }
    btn.addEventListener('click', perform);
    buddyBtn.addEventListener('click', () => { speak(LINES2[line % LINES2.length]); line++; sfx.pop(); });
  })();

  /* ---------------------------------------------------------
     CH.5 — voyage: the ship sails from island to island
     --------------------------------------------------------- */
  const voyage = (() => {
    const sea = $('#sea');
    const svg = $('#route');
    const path = $('#route-path');
    const done = $('#route-done');
    const ship = $('#ship');
    const shipLayer = $('#ship-layer');
    if (!sea || !svg || !path) return { layout() {}, enter() {}, leave() {} };
    const items = $$('.isle-item', sea);
    let lens = [];
    let len = 0;
    let pos = 0;
    let at = 0;
    let raf = 0;
    let flip = 1;
    let played = false;
    let seqTimer = null;
    const tmp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    svg.appendChild(tmp);
    tmp.setAttribute('fill', 'none');
    tmp.setAttribute('stroke', 'none');

    const place = (L) => {
      if (!len) return;
      const p = path.getPointAtLength(clamp(L, 0, len));
      const q = path.getPointAtLength(clamp(L + 2, 0, len));
      if (Math.abs(q.x - p.x) > 0.3) flip = q.x < p.x ? -1 : 1;
      ship.setAttribute('transform', `translate(${(p.x - 4).toFixed(1)} ${(p.y + 44).toFixed(1)}) scale(${flip} 1)`);
      done.style.strokeDashoffset = String(len - clamp(L, 0, len));
    };
    const layout = () => {
      const W = sea.clientWidth;
      const H = sea.clientHeight;
      if (!W || !H) return;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      if (shipLayer) shipLayer.setAttribute('viewBox', `0 0 ${W} ${H}`);
      const pts = items.map((it) => [it.offsetLeft, it.offsetTop]);
      const vertical = Math.abs(pts[pts.length - 1][1] - pts[0][1]) > Math.abs(pts[pts.length - 1][0] - pts[0][0]);
      let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
      lens = [0];
      let total = 0;
      for (let i = 1; i < pts.length; i++) {
        const [xa, ya] = pts[i - 1];
        const [xb, yb] = pts[i];
        const seg = vertical
          ? ` C${xa.toFixed(1)} ${((ya + yb) / 2).toFixed(1)} ${xb.toFixed(1)} ${((ya + yb) / 2).toFixed(1)} ${xb.toFixed(1)} ${yb.toFixed(1)}`
          : ` C${((xa + xb) / 2).toFixed(1)} ${ya.toFixed(1)} ${((xa + xb) / 2).toFixed(1)} ${yb.toFixed(1)} ${xb.toFixed(1)} ${yb.toFixed(1)}`;
        tmp.setAttribute('d', `M${xa.toFixed(1)} ${ya.toFixed(1)}${seg}`);
        total += tmp.getTotalLength();
        lens.push(total);
        d += seg;
      }
      path.setAttribute('d', d);
      done.setAttribute('d', d);
      len = path.getTotalLength();
      done.style.strokeDasharray = `${len} ${len}`;
      pos = lens[at] || 0;
      place(pos);
    };
    const reach = () => items.forEach((it, i) => { if (pos >= lens[i] - 2) it.classList.add('reached'); });
    const sailTo = (i, then) => {
      cancelAnimationFrame(raf);
      at = i;
      const from = pos;
      const target = lens[i];
      if (reduceMotion || Math.abs(target - from) < 1) {
        pos = target;
        place(pos);
        reach();
        if (then) then();
        return;
      }
      const dur = clamp(Math.abs(target - from) * 2.6, 500, 2400);
      const t0 = performance.now();
      const stepFn = (now) => {
        const k = Math.min(1, (now - t0) / dur);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        pos = from + (target - from) * e;
        place(pos);
        reach();
        if (k < 1) raf = requestAnimationFrame(stepFn);
        else {
          const it = items[i];
          const r = $('.isle', it).getBoundingClientRect();
          popSfx(r.left + r.width / 2, r.top - 10, pick(['ザザッ', 'ドン!', 'ザブン']), { size: 1.5 });
          if (then) then();
        }
      };
      raf = requestAnimationFrame(stepFn);
    };
    items.forEach((it, i) => $('.isle', it).addEventListener('click', () => { sfx.wave(); sailTo(i); }));
    return {
      layout,
      enter() {
        layout();
        if (played) return;
        played = true;
        at = 0;
        pos = 0;
        place(0);
        items.forEach((it) => it.classList.remove('reached'));
        seqTimer = setTimeout(() => {
          items[0].classList.add('reached');
          seqTimer = setTimeout(() => sailTo(1, () => { seqTimer = setTimeout(() => sailTo(2), 500); }), 700);
        }, 600);
      },
      leave() { clearTimeout(seqTimer); cancelAnimationFrame(raf); reach(); },
    };
  })();
  HOOKS.parcours = () => voyage.enter();
  LEAVE.parcours = () => voyage.leave();

  /* ---------------------------------------------------------
     CH.6 & CH.7 — odometers
     --------------------------------------------------------- */
  HOOKS['my-school'] = (scene) => $$('.odo[data-count]', scene).forEach((el, i) => odometer(el, Number(el.dataset.count), { base: 1 + i * 0.15 }));
  HOOKS.contact = () => renderPoster();

  /* ---------------------------------------------------------
     SECRETS — shadow clones, rubber pages, colour spread
     --------------------------------------------------------- */
  let clonesTimer = null;
  function shadowClones() {
    unlock('clones');
    const layer = $('#clones');
    if (!layer) return;
    clearTimeout(clonesTimer);
    layer.textContent = '';
    const small = window.innerWidth < 700;
    const n = small ? 4 : 7;
    sfx.clones(n);
    for (let i = 0; i < n; i++) {
      const c = document.createElement('div');
      c.className = 'clone';
      c.style.left = `${(((i + 0.5) / n) * 100 + rand(-3, 3)).toFixed(1)}%`;
      c.style.top = `${rand(36, 76).toFixed(1)}%`;
      c.style.setProperty('--w', `${Math.round((small ? 116 : 170) * rand(0.85, 1.15))}px`);
      c.style.setProperty('--r', `${rand(-12, 12).toFixed(1)}deg`);
      const art = document.createElement('span');
      art.className = 'clone-art';
      art.appendChild(cloneArt(null, pick(['default', 'happy', 'gleam'])));
      const s = document.createElement('span');
      s.className = 'sfx';
      s.lang = 'ja';
      s.textContent = 'ボン!';
      c.append(art, s);
      layer.appendChild(c);
      setTimeout(() => c.classList.add('in'), reduceMotion ? 0 : 60 + i * 110);
    }
    clonesTimer = setTimeout(() => {
      [...layer.children].forEach((c, i) => setTimeout(() => c.classList.add('out'), i * 70));
      sfx.poof();
      setTimeout(() => { layer.textContent = ''; }, 900);
    }, 3800);
  }
  /* GOMU GOMU NO…
     A straw hat drifts in on the wind, spinning on itself and growing as it
     comes closer to the screen. A rubber hand stretches in from the corner,
     closes on the brim, holds it for a second, then yanks it out of the frame.
     One deterministic timeline; every shape is redrawn in SVG each frame and
     nothing reads the layout inside the loop. */
  let gomuBusy = false;
  function gomuGomu() {
    const layer = $('#gomu');
    const svg = $('#gomu-svg');
    if (gomuBusy || !layer || !svg) return;
    if (reduceMotion) { unlock('gomu'); return; }
    gomuBusy = true;

    const byId = (id) => document.getElementById(id);
    const el = {
      wind: byId('g-wind'), trail: byId('g-trail'), burst: byId('g-burst'), shadow: byId('h-shadow'),
      hat: byId('hat3d'), under: byId('h-under'), brim: byId('h-brim'), brimW: byId('h-brim-weave'),
      crown: byId('h-crown'), crownW: byId('h-crown-weave'), band: byId('h-band'), shine: byId('h-shine'),
      arm: byId('arm-shape'), hl: byId('arm-hl'),
      hand: byId('hand'), fInk: byId('hd-fing-ink'), fSkin: byId('hd-fing-skin'), crease: byId('hd-crease'),
    };
    const txt1 = byId('gomu-txt');
    const txt2 = byId('gomu-txt2');
    const W = window.innerWidth;
    const H = window.innerHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const small = W < 700;
    const onCover = cur >= 0 && scenes[cur].id === 'top' && heroBtn && heroArt;
    const hr = onCover ? heroBtn.getBoundingClientRect() : null;

    const f1 = (n) => n.toFixed(1);
    const lerp = (a, b, k) => a + (b - a) * k;
    const easeInOutSine = (k) => 0.5 - 0.5 * Math.cos(Math.PI * k);
    const easeOutBack = (k, s = 1.3) => 1 + (s + 1) * Math.pow(k - 1, 3) + s * Math.pow(k - 1, 2);
    const easeInBack = (k, s = 1.6) => (s + 1) * k * k * k - s * k * k;
    const rot = (x, y, deg) => {
      const r = (deg * Math.PI) / 180;
      const c = Math.cos(r);
      const s = Math.sin(r);
      return { x: x * c - y * s, y: x * s + y * c };
    };
    const ell = (cx, cy, rx, ry) => `M${f1(cx - rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 1 0 ${f1(cx + rx)} ${f1(cy)}A${f1(rx)} ${f1(ry)} 0 1 0 ${f1(cx - rx)} ${f1(cy)}Z`;
    const bez = (u, a, b, c, d) => { const v = 1 - u; return v * v * v * a + 3 * v * v * u * b + 3 * v * u * u * c + u * u * u * d; };

    /* ---- staging ---- */
    const RB = 64; // brim radius (hat units)
    const RC = 33; // crown radius
    const HC = 38; // crown height
    const GRIP = { x: -RB * 0.86, y: 10 }; // where the fingers close on the brim
    const sEnd = clamp(Math.min(W * 1.4, H) / 300, 1.35, 2.7); // close to the screen
    const s0 = sEnd * 0.13; // far away
    const P0 = { x: W * 0.14, y: H * 0.16 };
    const P1 = { x: W * 0.4, y: H * -0.06 };
    const P2 = { x: W * (small ? 0.88 : 0.66), y: H * (small ? 0.1 : 0.2) };
    const P3 = small ? { x: W * 0.56, y: H * 0.27 } : { x: W * 0.47, y: H * 0.43 };
    const O = { x: -80, y: H * (small ? 0.9 : 0.84) }; // the arm comes from (and goes back to) this corner
    const handS = clamp(sEnd * 0.7, 1.15, 1.7);

    const T_FLOAT = 2700;              // the hat drifts in
    const T_REACH0 = 2420;             // the hand starts reaching
    const D_REACH = 600;
    const T_GRAB = T_REACH0 + D_REACH; // fingers close
    const T_YANK = T_GRAB + 1000;      // one second of tension
    const D_YANK = 540;
    const T_END = T_YANK + D_YANK + 280;

    /* ---- drawing ---- */
    function drawHat(cx, cy, s, rollDeg, tilt, spin) {
      const st = Math.sin(tilt);
      const ct = Math.cos(tilt);
      const yb = 10 - 3 * ct;
      const ryB = Math.max(3, RB * st);
      const ryC = Math.max(2, RC * st);
      const top = yb - HC * ct - RC * st * 0.45;
      const bh = 10 * ct;
      el.hat.setAttribute('transform', `translate(${f1(cx)} ${f1(cy)}) rotate(${f1(rollDeg)}) scale(${s.toFixed(3)})`);
      const fade = clamp(t / 380, 0, 1).toFixed(2);
      el.hat.style.opacity = fade;
      el.shadow.style.opacity = ((small ? 0.07 : 0.11) * fade).toFixed(3);
      el.hat.style.setProperty('--hs', `${(2 + 1.1 * s).toFixed(2)}px`);
      el.under.setAttribute('d', ell(0, 10 + 4.5 * ct, RB, ryB));
      el.brim.setAttribute('d', ell(0, 10, RB, ryB));
      let bw = '';
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2 + spin;
        const sa = Math.sin(a);
        if (sa < 0.12) continue;
        const ca = Math.cos(a);
        bw += `M${f1(ca * RC * 1.12)} ${f1(10 + sa * RC * 1.12 * st)}L${f1(ca * RB * 0.92)} ${f1(10 + sa * RB * 0.92 * st)}`;
      }
      bw += `M${f1(-RB * 0.74)} 10A${f1(RB * 0.74)} ${f1(Math.max(2, RB * 0.74 * st))} 0 0 0 ${f1(RB * 0.74)} 10`;
      el.brimW.setAttribute('d', bw);
      el.crown.setAttribute('d', `M${f1(-RC)} ${f1(yb)}C${f1(-RC)} ${f1(yb - HC * ct * 0.85)} ${f1(-RC * 0.6)} ${f1(top)} 0 ${f1(top)}C${f1(RC * 0.6)} ${f1(top)} ${f1(RC)} ${f1(yb - HC * ct * 0.85)} ${f1(RC)} ${f1(yb)}A${f1(RC)} ${f1(ryC)} 0 0 1 ${f1(-RC)} ${f1(yb)}Z`);
      let cw = '';
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + spin;
        const sa = Math.sin(a);
        if (sa < 0.2) continue;
        const ca = Math.cos(a);
        const x0 = ca * RC * 0.97;
        const y0 = yb - bh + sa * ryC * 0.97;
        cw += `M${f1(x0)} ${f1(y0)}Q${f1(ca * RC * 0.9)} ${f1(lerp(y0, top, 0.55))} ${f1(ca * RC * 0.32)} ${f1(top + 5)}`;
      }
      el.crownW.setAttribute('d', cw);
      el.band.setAttribute('d', `M${f1(-RC)} ${f1(yb)}A${f1(RC)} ${f1(ryC)} 0 0 0 ${f1(RC)} ${f1(yb)}L${f1(RC * 0.985)} ${f1(yb - bh)}A${f1(RC * 0.985)} ${f1(ryC)} 0 0 1 ${f1(-RC * 0.985)} ${f1(yb - bh)}Z`);
      el.shine.setAttribute('d', `M${f1(-RC * 0.62)} ${f1(lerp(yb - bh, top, 0.35))}Q${f1(-RC * 0.5)} ${f1(top + 7)} ${f1(-RC * 0.08)} ${f1(top + 3)}`);
      el.shadow.setAttribute('cx', f1(cx + 14 * s));
      el.shadow.setAttribute('cy', f1(cy + (small ? 30 : 42) * s));
      el.shadow.setAttribute('rx', f1(RB * s * 0.85));
      el.shadow.setAttribute('ry', f1(RB * s * 0.16));
    }

    const KN = [-10, -3.5, 3, 9.5];
    const FL = [19, 22, 21, 17];
    function drawHand(x, y, angDeg, curl) {
      el.hand.setAttribute('transform', `translate(${f1(x)} ${f1(y)}) rotate(${f1(angDeg)}) scale(${handS.toFixed(3)})`);
      let d = '';
      let cr = '';
      KN.forEach((ky, i) => {
        const L = FL[i];
        const kx = 13;
        const tx = lerp(kx + L, kx + L * 0.32, curl);
        const ty = lerp(ky * 1.22, ky * 0.5 + 11, curl);
        const cx = lerp(kx + L * 0.5, kx + L * 0.8, curl);
        const cy = lerp(ky * 1.1, ky + 1, curl);
        d += `M${kx} ${f1(ky)}Q${f1(cx)} ${f1(cy)} ${f1(tx)} ${f1(ty)}`;
        if (curl > 0.6) cr += `M${f1(kx + 7)} ${f1(ky - 2.4)}Q${f1(kx + 10)} ${f1(ky)} ${f1(kx + 7)} ${f1(ky + 2.4)}`;
      });
      d += `M2 -11Q${f1(lerp(6, 11, curl))} ${f1(lerp(-24, -20, curl))} ${f1(lerp(12, 17, curl))} ${f1(lerp(-30, -13, curl))}`;
      el.fInk.setAttribute('d', d);
      el.fSkin.setAttribute('d', d);
      el.crease.setAttribute('d', cr);
    }
    const hideHand = () => {
      el.hand.setAttribute('transform', 'translate(-999 -999)');
      ['arm', 'hl'].forEach((k) => el[k].setAttribute('d', 'M0 0'));
    };

    /* the arm runs from the corner to the palm; returns the angle of its last segment */
    function drawArm(hx, hy, speed, now) {
      const dx = hx - O.x;
      const dy = hy - O.y;
      const len = Math.hypot(dx, dy);
      if (len < 8) { hideHand(); return 0; }
      const ux = dx / len;
      const uy = dy / len;
      let nx = -uy;
      let ny = ux;
      if (ny < 0) { nx = -nx; ny = -ny; } // the rubber sags downwards
      const amp = clamp(speed / 70, 0, 26);
      const sag = clamp(len * 0.06, 0, 40);
      const wave = now / 42;
      const n = 40;
      const w0 = 19 * (handS / 1.5);
      const w1 = 12 * (handS / 1.5);
      const pt = (t) => {
        const bell = Math.sin(t * Math.PI);
        const off = sag * bell + Math.sin(t * Math.PI * 3.2 - wave) * amp * bell;
        return [O.x + dx * t + nx * off, O.y + dy * t + ny * off];
      };
      const L = [];
      const R = [];
      const M = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const [x, y] = pt(t);
        const [xa, ya] = pt(Math.max(0, t - 0.01));
        const [xb, yb] = pt(Math.min(1, t + 0.01));
        let tx = xb - xa;
        let ty = yb - ya;
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        const w = lerp(w0, w1, t);
        L.push([x - ty * w, y + tx * w]);
        R.push([x + ty * w, y - tx * w]);
        M.push([x, y, -ty, tx, w]);
      }
      let d = `M${f1(L[0][0])} ${f1(L[0][1])}`;
      for (let i = 1; i <= n; i++) d += `L${f1(L[i][0])} ${f1(L[i][1])}`;
      for (let i = n; i >= 0; i--) d += `L${f1(R[i][0])} ${f1(R[i][1])}`;
      el.arm.setAttribute('d', `${d}Z`);
      let h = '';
      for (let i = 3; i <= n - 3; i++) {
        const [x, y, px, py, w] = M[i];
        h += `${i === 3 ? 'M' : 'L'}${f1(x + px * w * 0.45)} ${f1(y + py * w * 0.45)}`;
      }
      el.hl.setAttribute('d', h);
      const a = M[n - 2];
      return (Math.atan2(hy - a[1], hx - a[0]) * 180) / Math.PI;
    }

    function drawWind(vx, vy, s) {
      const sp = Math.hypot(vx, vy);
      if (sp < 25) { el.wind.setAttribute('d', 'M0 0'); return; }
      const bx = -vx / sp;
      const by = -vy / sp;
      const px = -by;
      const py = bx;
      let d = '';
      for (let i = -1; i <= 1; i++) {
        const sx = hat.x + bx * RB * s * 0.95 + px * i * 20 * s;
        const sy = hat.y + by * RB * s * 0.95 + py * i * 20 * s + 8 * s;
        const l = (26 + Math.min(sp, 420) * 0.12) * Math.max(s, 0.6);
        const ex = sx + bx * l;
        const ey = sy + by * l;
        d += `M${f1(sx)} ${f1(sy)}Q${f1((sx + ex) / 2 + px * 8 * s)} ${f1((sy + ey) / 2 + py * 8 * s)} ${f1(ex)} ${f1(ey)}`;
      }
      el.wind.setAttribute('d', d);
      el.wind.style.opacity = String(clamp(sp / 260, 0.15, 0.6));
    }

    function drawTrail(vx, vy) {
      const sp = Math.hypot(vx, vy);
      if (sp < 900) { el.trail.setAttribute('d', 'M0 0'); return; }
      const ux = vx / sp;
      const uy = vy / sp;
      let d = '';
      const from = [hand, hat];
      for (let i = 0; i < 12; i++) {
        const c = from[i % 2];
        const off = rand(-1, 1) * (i % 2 ? RB * hat.s * 0.8 : 30);
        const back = rand(20, 70);
        const l = rand(80, 240) * clamp(sp / 2600, 0.5, 1.4);
        const x0 = c.x - ux * back - uy * off;
        const y0 = c.y - uy * back + ux * off;
        d += `M${f1(x0)} ${f1(y0)}L${f1(x0 - ux * l)} ${f1(y0 - uy * l)}`;
      }
      el.trail.setAttribute('d', d);
    }

    let burstAt = -1;
    let burstPt = null;
    function drawBurst(t) {
      if (burstAt < 0) return;
      const q = (t - burstAt) / 340;
      if (q > 1) { el.burst.setAttribute('d', 'M0 0'); burstAt = -1; return; }
      let d = '';
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + 0.2;
        const r0 = (34 + q * 46) * (handS / 1.5);
        const r1 = r0 + (24 + (i % 2) * 22) * (handS / 1.5);
        d += `M${f1(burstPt.x + Math.cos(a) * r0)} ${f1(burstPt.y + Math.sin(a) * r0)}L${f1(burstPt.x + Math.cos(a) * r1)} ${f1(burstPt.y + Math.sin(a) * r1)}`;
      }
      el.burst.setAttribute('d', d);
      el.burst.style.opacity = String(1 - q);
    }

    const face = (x, ms = 0) => {
      if (!onCover) return;
      heroArt.setAttribute('data-x', x);
      clearTimeout(faceTimer);
      if (ms) faceTimer = setTimeout(() => heroArt.setAttribute('data-x', 'default'), ms);
    };
    // no layout reads here: the classes were cleared when the animation started
    const showTxt = (node, x, y) => {
      node.style.left = `${clamp(x, 12, Math.max(12, W - (small ? 250 : 330)))}px`;
      node.style.top = `${clamp(y, 70, H - 120)}px`;
      node.classList.add('show');
    };
    /* camera shake: only the overlay jolts (shaking the whole page would force a repaint mid-animation) */
    let shakeAt = -1;
    const cam = byId('g-cam');
    const camShake = () => {
      if (!cam) return;
      if (shakeAt < 0) { cam.removeAttribute('transform'); return; }
      const k = (t - shakeAt) / 320;
      if (k >= 1) { shakeAt = -1; cam.removeAttribute('transform'); return; }
      const a = 8 * (1 - k) * (1 - k);
      cam.setAttribute('transform', `translate(${f1(Math.sin(t / 13) * a)} ${f1(Math.cos(t / 17) * a)})`);
    };

    /* ---- state ---- */
    const hat = { x: P0.x, y: P0.y, s: s0, roll: -10, tilt: 0.34, spin: 0 };
    let spinV = 3.4;
    let hand = { x: O.x, y: O.y };
    let grip = null;
    let rollGrab = 0;
    let rollYank = 0;
    let out = null;
    let t = 0;
    let last = performance.now();
    let prevHat = { x: hat.x, y: hat.y };
    let prevHand = { x: hand.x, y: hand.y };
    const fired = new Set();
    const once = (key, cond, fn) => { if (cond && !fired.has(key)) { fired.add(key); fn(); } };
    const gripPoint = () => {
      const r = rot(GRIP.x * hat.s, GRIP.y * hat.s, hat.roll);
      return { x: hat.x + r.x, y: hat.y + r.y };
    };
    const hangFromHand = () => {
      const r = rot(GRIP.x * hat.s, GRIP.y * hat.s, hat.roll);
      hat.x = hand.x - r.x;
      hat.y = hand.y - r.y;
    };

    layer.classList.add('on');
    [txt1, txt2].forEach((node) => node.classList.remove('show'));
    el.burst.setAttribute('d', 'M0 0');
    el.trail.setAttribute('d', 'M0 0');
    hideHand();

    function frame(now) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!frozen) t += dt * 1000;
      const step = frozen ? 0 : dt;

      /* 1. the hat floats in, spinning, closer and closer */
      if (t < T_GRAB) {
        const u = clamp(t / T_FLOAT, 0, 1);
        const e = easeInOutSine(u);
        hat.s = 1 / lerp(1 / s0, 1 / sEnd, e); // perspective: slow far away, fast up close
        hat.x = bez(e, P0.x, P1.x, P2.x, P3.x) + Math.cos(t / 410) * 5 * hat.s;
        hat.y = bez(e, P0.y, P1.y, P2.y, P3.y) + Math.sin(t / 260) * 7 * hat.s;
        hat.roll = -10 + Math.sin(t / 380) * 17 * (1 - 0.55 * e);
        hat.tilt = 0.34 + 0.14 * Math.sin(t / 330 + 1);
        spinV = 3.4 - 1.8 * e;
      }

      /* 2. the rubber hand reaches for the brim */
      let curl = 0;
      let armOn = false;
      if (t >= T_REACH0 && t < T_GRAB) {
        armOn = true;
        const q = clamp((t - T_REACH0) / D_REACH, 0, 1);
        const G = gripPoint();
        const e = easeOutBack(q, 1.15);
        hand = { x: lerp(O.x, G.x, e), y: lerp(O.y, G.y, e) };
        curl = q > 0.8 ? ((q - 0.8) / 0.2) * 0.3 : 0;
      }

      /* 3. grab: the fingers close, one second of tension */
      if (t >= T_GRAB && t < T_YANK) {
        armOn = true;
        if (!grip) {
          grip = gripPoint();
          rollGrab = hat.roll;
          burstAt = t;
          burstPt = { ...grip };
          popSfx(grip.x + 40, grip.y - 78, 'ガシッ!!', { size: 2.4, red: true, rot: -10 });
          ink.splat(grip.x, grip.y, 10);
          sfx.hit(grip.x);
          shakeAt = t;
        }
        const k = t - T_GRAB;
        curl = clamp(0.3 + k / 140, 0, 1);
        const tension = Math.min(1, k / 300);
        hand = {
          x: grip.x + Math.sin(t / 21) * 1.5 * tension - Math.min(1, k / 1000) * 6,
          y: grip.y + Math.cos(t / 27) * 1.5 * tension + Math.min(1, k / 1000) * 4,
        };
        hat.roll = rollGrab + 13 * Math.exp(-k / 420) * Math.sin((k / 1000) * Math.PI * 2 * 2.1) + Math.sin(t / 190) * 2 * tension;
        hat.tilt = lerp(hat.tilt, 0.3, 1 - Math.pow(0.04, step));
        spinV *= Math.pow(0.02, step);
        hangFromHand();
      }

      /* 4. yank it out of the frame */
      if (t >= T_YANK) {
        if (!grip) grip = gripPoint();
        if (!out) {
          const dx = O.x - grip.x;
          const dy = O.y - grip.y;
          const l = Math.hypot(dx, dy) || 1;
          out = { x: O.x + (dx / l) * 460, y: O.y + (dy / l) * 460 };
          rollYank = hat.roll;
          txt1.classList.remove('show');
          showTxt(txt2, grip.x - 240, grip.y + 40);
          sfx.shun();
        }
        const q = clamp((t - T_YANK) / D_YANK, 0, 1);
        const e = easeInBack(q, 1.7);
        const base = { x: grip.x - 6, y: grip.y + 4 };
        hand = { x: lerp(base.x, out.x, e), y: lerp(base.y, out.y, e) };
        curl = 1;
        armOn = q < 1;
        hat.roll = rollYank - 42 * q * q;
        spinV = 5 * q;
        hangFromHand();
      }
      if (!frozen) hat.spin += spinV * step;

      /* timed touches */
      once('fuwa1', t > 650, () => { popSfx(hat.x + 24 * hat.s, hat.y - 40 * hat.s - 20, 'フワッ', { size: 1.25, rot: -8 }); sfx.whoosh(true); });
      once('fuwa2', t > 1650, () => popSfx(hat.x + 50 * hat.s, hat.y - 50 * hat.s, 'フワ…', { size: 1.6, rot: 6 }));
      once('spot', t > 2150 && onCover, () => {
        face('shock');
        popSfx(hr.left + hr.width * 0.68, hr.top + hr.height * 0.12, '!?', { size: 2.4, red: true, rot: 8 });
      });
      once('call', t > 2250, () => showTxt(txt1, 16, H * (small ? 0.7 : 0.62)));
      once('reach', t > T_REACH0, () => sfx.stretch());
      once('guu', t > T_GRAB + 380, () => popSfx(clamp(grip.x - 74 * (handS / 1.5), 60, W - 60), grip.y + 14, 'グググ…', { size: 1.35, rot: -8 }));
      once('gone', t > T_YANK + D_YANK * 0.85, () => {
        popSfx(64, H * 0.9, 'ヒュンッ', { size: 1.6, rot: -12 });
        if (cur >= 0) restart(scenes[cur], 'rubber');
        setTimeout(() => { if (cur >= 0) scenes[cur].classList.remove('rubber'); }, 1200);
        face('default');
      });

      /* draw */
      const vHat = step ? { x: (hat.x - prevHat.x) / step, y: (hat.y - prevHat.y) / step } : { x: 0, y: 0 };
      const vHand = step ? { x: (hand.x - prevHand.x) / step, y: (hand.y - prevHand.y) / step } : { x: 0, y: 0 };
      prevHat = { x: hat.x, y: hat.y };
      prevHand = { x: hand.x, y: hand.y };
      drawHat(hat.x, hat.y, hat.s, hat.roll, hat.tilt, hat.spin);
      if (t < T_GRAB) drawWind(vHat.x, vHat.y, hat.s);
      else el.wind.setAttribute('d', 'M0 0');
      if (armOn) {
        const ang = drawArm(hand.x, hand.y, Math.hypot(vHand.x, vHand.y), now);
        drawHand(hand.x, hand.y, ang, curl);
      } else hideHand();
      if (t >= T_YANK) drawTrail(vHand.x, vHand.y);
      drawBurst(t);
      camShake();

      if (t < T_END) {
        requestAnimationFrame(frame);
        return;
      }
      hideHand();
      el.hat.setAttribute('transform', 'translate(-999 -999)');
      el.shadow.setAttribute('cx', '-999');
      ['wind', 'trail', 'burst'].forEach((k) => el[k].setAttribute('d', 'M0 0'));
      layer.classList.remove('on');
      [txt1, txt2].forEach((node) => node.classList.remove('show'));
      if (cam) cam.removeAttribute('transform');
      gomuBusy = false;
      unlock('gomu');
    }
    requestAnimationFrame(frame);
  }

  /* ZA WARUDO: time stops for five seconds */
  let zaBusy = false;
  async function zaWarudo() {
    unlock('konami');
    const za = $('#zawarudo');
    if (zaBusy || !za) return;
    zaBusy = true;
    const count = $('#za-count');
    $('#za-bubble').style.setProperty('--zmax', String(Math.ceil((Math.hypot(window.innerWidth, window.innerHeight) / 20) * 1.15)));
    za.classList.remove('end', 'stopped');
    count.textContent = '5';
    za.classList.add('on');
    const bubble = $('#za-bubble');
    if (!reduceMotion && bubble) restart(bubble, 'burst');
    sfx.timeStop();
    await wait(reduceMotion ? 0 : 520);
    root.classList.add('time-stop');
    frozen = true;
    za.classList.add('stopped');
    for (let n = 5; n >= 1; n--) {
      count.textContent = String(n);
      sfx.tick();
      await wait(1000);
    }
    za.classList.add('end');
    await wait(reduceMotion ? 200 : 700);
    if (!reduceMotion && bubble) restart(bubble, 'burst');
    sfx.timeResume();
    await wait(reduceMotion ? 0 : 520);
    root.classList.remove('time-stop');
    frozen = false;
    za.classList.remove('stopped');
    await wait(900);
    za.classList.remove('on', 'end');
    if (bubble) bubble.classList.remove('burst');
    zaBusy = false;
  }

  /* ---------------------------------------------------------
     NAP — nobody has moved for IDLE_DELAY: Paul dozes off over the
     page (nose bubble, Zzz, counting bugs instead of sheep) and wakes
     up with a start at the first mouse move, key, wheel or touch.
     --------------------------------------------------------- */
  const nap = (() => {
    const layer = $('#nap');
    const art = layer && $('.paul-art', layer);
    if (!layer || !art) return { sleep() {} };
    const dream = $('#nap-dream', layer);
    if (!finePointer) $('#nap-hint', layer).textContent = 'Tap anywhere to wake Paul up';
    art.insertAdjacentHTML('beforeend',
      '<g transform="translate(165 205)"><g class="nap-bub"><circle cx="14" cy="8.5" r="16"/><path d="M4.5 1 Q7.5 -5.5 15 -6"/></g>'
      + '<text class="nap-pang" x="22" y="-4" text-anchor="middle">パチン!</text></g>');

    let mode = 'awake'; // awake → asleep → waking → awake
    let last = Date.now();
    let timer = 0;
    let breaths = 0;
    let bugs = 0;
    let px = null;
    let py = null;

    const busyElsewhere = () => dialogOpen() || frozen || gomuBusy || zaBusy
      || !!document.querySelector('#op:not(.done)');
    const arm = (ms) => { clearTimeout(timer); timer = setTimeout(check, ms); };
    function check() {
      if (mode !== 'awake') return;
      const left = IDLE_DELAY - (Date.now() - last);
      if (left > 200) { arm(left); return; } // the reader moved meanwhile
      if (busyElsewhere()) { last = Date.now(); arm(IDLE_DELAY); return; }
      sleep();
    }
    function countBug() {
      bugs++;
      dream.textContent = `${bugs} bug${bugs === 1 ? '' : 's'}…`;
      if (bugs > 1) restart(dream, 'tick');
    }
    function sleep() {
      if (mode !== 'awake') return;
      mode = 'asleep';
      clearTimeout(timer);
      art.setAttribute('data-x', 'sleep');
      bugs = 0;
      countBug();
      layer.classList.add('on');
      if (!reduceMotion) breaths = setInterval(countBug, 3600);
    }
    function wake() {
      mode = 'waking';
      clearInterval(breaths);
      art.setAttribute('data-x', 'shock');
      layer.classList.add('wake');
      sfx.pop();
      sfx.surprise();
      setTimeout(() => {
        layer.classList.add('out');
        setTimeout(() => {
          layer.classList.remove('on', 'wake', 'out');
          art.setAttribute('data-x', 'sleep');
          mode = 'awake';
          last = Date.now();
          arm(IDLE_DELAY);
          unlock('nap'); // once the screen is gone, so the bounty toast is seen
        }, reduceMotion ? 0 : 400);
      }, reduceMotion ? 0 : 560);
    }
    const stir = () => {
      last = Date.now();
      if (mode === 'asleep') wake();
    };

    /* tiny or synthetic moves (same spot on screen) don't count */
    window.addEventListener('pointermove', (e) => {
      const moved = px === null || Math.abs(e.screenX - px) + Math.abs(e.screenY - py) > 2;
      px = e.screenX;
      py = e.screenY;
      if (moved) stir();
    }, { passive: true });
    ['pointerdown', 'wheel', 'touchstart'].forEach((type) => window.addEventListener(type, stir, { passive: true }));
    /* the key that wakes Paul up must not also turn the page or cast a secret */
    const NAV_KEYS = [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End'];
    window.addEventListener('keydown', (e) => {
      const up = mode !== 'awake';
      stir();
      if (!up) return;
      e.stopPropagation();
      if (NAV_KEYS.includes(e.key)) e.preventDefault();
    }, true);

    arm(IDLE_DELAY);
    return { sleep };
  })();

  const KONAMI = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let typed = '';
  document.addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const key = e.key && e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (key === KONAMI[kIdx]) {
      kIdx++;
      if (kIdx === KONAMI.length) { kIdx = 0; zaWarudo(); }
    } else kIdx = key === KONAMI[0] ? 1 : 0;
    if (/^[a-z0-9]$/.test(key)) {
      typed = (typed + key).slice(-12);
      if (typed.endsWith('dattebayo')) { typed = ''; shadowClones(); }
      else if (typed.endsWith('gomugomu')) { typed = ''; gomuGomu(); }
      else if (typed.endsWith('zawarudo')) { typed = ''; zaWarudo(); }
      else if (typed.endsWith('oyasumi')) { typed = ''; nap.sleep(); }
    }
  });
  const secretForm = $('#secret-form');
  if (secretForm) {
    secretForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('#secret-in');
      const msg = $('#secret-msg');
      const v = input.value.toLowerCase().replace(/[^a-z0-9]/g, '');
      const cast = (fn, text) => { msg.textContent = text; closeDialog(menuDlg); setTimeout(fn, 300); };
      if (!v) msg.textContent = 'Whisper something first…';
      else if (v.includes('dattebayo') || v.includes('believeit')) cast(shadowClones, 'Shadow clone jutsu! Believe it!');
      else if (v.includes('gomugomu')) cast(gomuGomu, 'Gomu gomu no… grab!');
      else if (v.includes('zawarudo') || v.includes('theworld') || v.includes('konami') || v === 'uuddlrlrba') cast(zaWarudo, 'ZA WARUDO! Time, stop!');
      else if (v.includes('oyasumi') || v.includes('goodnight')) cast(nap.sleep, 'Oyasumi… Paul dozes off.');
      else if (v.includes('9000')) msg.textContent = 'Try the scouter in chapter 3…';
      else if (['bankai', 'kamehameha', 'rasengan', 'plusultra'].some((w) => v.includes(w))) msg.textContent = 'Wrong manga… but nice try!';
      else msg.textContent = 'Nothing happens… maybe a catchphrase?';
      input.value = '';
    });
  }

  /* ---------------------------------------------------------
     OPENING (anime OP) + INIT
     --------------------------------------------------------- */
  function opening(done) {
    const op = $('#op');
    let seenOp = false;
    try { seenOp = sessionStorage.getItem('paul-manga3-op') === '1'; } catch { /* ignore */ }
    if (!op || reduceMotion || seenOp) {
      if (op) op.remove();
      done();
      return;
    }
    op.classList.add('play');
    $$('.focus', op).forEach((svg) => focusLines.add(svg));
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      op.classList.add('done');
      try { sessionStorage.setItem('paul-manga3-op', '1'); } catch { /* ignore */ }
      setTimeout(() => op.remove(), 520);
      done();
    };
    op.addEventListener('click', finish);
    window.addEventListener('keydown', finish, { once: true });
    setTimeout(finish, 4750);
  }

  renderObjectives();
  renderBounty({ animate: false });
  renderFeats();
  $$('.focus').forEach((svg) => { if (!svg.closest('#op')) focusLines.add(svg); });

  const startIndex = Math.max(0, ids.indexOf(decodeURIComponent(location.hash.slice(1))));
  opening(() => { go(startIndex, { kind: 'none', push: false }); });

  let resizeTimer = null;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      focusLines.rebuildAll();
      voyage.layout();
      arcade.size && arcade.size();
      fitPoster();
    }, 180);
  });
  const relayout = () => { focusLines.rebuildAll(); voyage.layout(); fitPoster(); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(relayout);
  window.addEventListener('load', relayout);
})();
