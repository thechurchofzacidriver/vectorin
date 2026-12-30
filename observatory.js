/* Vectorin observatory: a second view over the same state as the console.
 * Planet = stem (closer to the core = louder), core = filter/space, outer orbit = the piece. */
(() => {
  'use strict';
  const COLORS = ['#f4ebd4', '#7fd6c2', '#f2b65a', '#b49cff', '#ff7a5c', '#5aa9ff'];
  const SECTIONS = [[0, 'مقدمه', 165], [0.16, 'اوج‌گیری', 195], [0.56, 'اوج', 18], [0.74, 'رهایی', 255], [0.88, 'پایان', 215]];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = id => document.getElementById(id);

  const root = document.createElement('div');
  root.id = 'obs'; root.dir = 'rtl';
  root.innerHTML = `
    <canvas aria-hidden="true"></canvas>
    <header>
      <button data-o="panic" class="stop" title="Escape">PANIC</button>
      <div class="pre"><button data-o="prev" aria-label="پری‌ست قبلی">›</button><div><b data-o="name"></b><span data-o="meta"></span></div><button data-o="next" aria-label="پری‌ست بعدی">‹</button></div>
      <button data-o="view">کنسول دقیق</button>
    </header>
    <button data-o="core" class="core" aria-label="هسته: فیلتر و فضا. با کلیدهای جهت‌نما تغییر دهید"></button>
    <footer><button data-o="rec">● ضبط</button><button data-o="play" class="play">▶</button><p>سیاره را به هسته نزدیک کنید تا بلندتر شود · یک ضربه: بی‌صدا · هسته را بکشید: فیلتر و فضا</p></footer>`;
  const style = document.createElement('style');
  style.textContent = `
  #obs{position:fixed;inset:0;z-index:50;background:#040813;color:#f4ebd4;font-family:Vazirmatn,Tahoma,sans-serif;overflow:hidden;touch-action:none;user-select:none}
  #obs canvas{position:absolute;inset:0;width:100%;height:100%}
  #obs header,#obs footer{position:absolute;left:0;right:0;display:flex;align-items:center;gap:10px;padding:12px 14px;justify-content:space-between;pointer-events:none}
  #obs header{top:0}#obs footer{bottom:0;justify-content:center;flex-wrap:wrap}
  #obs button{pointer-events:auto;min-height:44px;min-width:44px;border-radius:99px;border:1px solid #f4ebd455;background:#0b1428cc;color:inherit;font:700 13px Vazirmatn,Tahoma,sans-serif;padding:0 16px;cursor:pointer}
  #obs button:focus-visible{outline:2px solid #ffe16b;outline-offset:2px}
  #obs .stop{background:#a82e24;border-color:#ff9a8a}#obs .on{background:#e34251}
  #obs .play{width:64px;height:64px;font-size:20px;background:#f4ebd4;color:#0b1428}
  #obs .pre{display:flex;align-items:center;gap:8px;text-align:center}#obs .pre div{min-width:min(44vw,260px)}#obs .pre b{display:block;font-size:clamp(14px,3.4vw,22px)}#obs .pre span{font-size:11px;opacity:.7}
  #obs footer p{width:100%;margin:0;text-align:center;font-size:11px;opacity:.55}
  #obs .planet{position:absolute;width:52px;height:52px;margin:-26px 0 0 -26px;padding:0;background:transparent;border:0;cursor:grab}
  #obs .planet span{position:absolute;top:46px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:11px;text-shadow:0 0 6px #000}
  #obs .core{position:absolute;left:50%;top:50%;width:96px;height:96px;margin:-48px;background:transparent;border:0}
  #obsBack{position:fixed;left:50%;transform:translateX(-50%);top:0;z-index:40;min-height:32px;border-radius:0 0 14px 14px;border:0;background:#f4ebd4;color:#0b1428;font:700 12px Tahoma,sans-serif;padding:0 18px;cursor:pointer}
  @media (max-width:520px){#obs header{flex-wrap:wrap;justify-content:center}}`;
  const back = document.createElement('button');
  back.id = 'obsBack'; back.textContent = '✦ رصدخانه'; back.hidden = true;
  document.head.appendChild(style); document.body.append(root, back);

  const q = k => root.querySelector(`[data-o=${k}]`);
  const canvas = root.querySelector('canvas'), g = canvas.getContext('2d');
  let W = 0, H = 0, cx = 0, cy = 0, rMin = 0, rMax = 0, squash = 1;
  const stars = Array.from({ length: 220 }, () => [Math.random(), Math.random(), Math.random()]);
  const waves = [], sparks = [];
  let spin = 0, last = 0, percPrev = 0, motifPrev = -1;

  function resize() {
    const d = Math.min(2, devicePixelRatio || 1);
    W = innerWidth; H = innerHeight; canvas.width = W * d; canvas.height = H * d; g.setTransform(d, 0, 0, d, 0, 0);
    cx = W / 2; cy = H / 2;
    const rx = W / 2 - 44, ry = H / 2 - 150;
    rMax = Math.max(120, Math.min(rx, ry * 1.7)); squash = Math.max(0.55, Math.min(1.35, ry / rMax)); rMin = Math.min(72, rMax * 0.45);
  }
  addEventListener('resize', resize); resize();

  /* ---------- planets ---------- */
  const radius = vol => rMax - (vol / 100) * (rMax - rMin);
  const angle = i => spin * (1 - i * 0.07) + i * Math.PI / 3 - Math.PI / 2;
  const at = (i, r) => [cx + Math.cos(angle(i)) * r, cy + Math.sin(angle(i)) * r * squash];
  let held = -1;

  function setVol(i, v) {
    const id = STEMS[i].id; v = Math.round(clamp(v, 0, 100));
    state.stems[id].vol = v;
    $(`cap-${id}`).style.bottom = v + '%'; $(`sval-${id}`).textContent = v + '%';
    pushAllParamsToWorklet();
  }
  function toggle(i, what) {
    const id = STEMS[i].id; state.stems[id][what] = !state.stems[id][what];
    document.querySelector(`.ms-btn[data-s="${id}"][data-a="${what}"]`).classList.toggle(what === 'mute' ? 'mute-on' : 'solo-on', state.stems[id][what]);
    pushAllParamsToWorklet();
  }

  const planets = STEMS.map((s, i) => {
    const b = document.createElement('button');
    b.className = 'planet'; b.innerHTML = `<span></span>`; b.setAttribute('role', 'slider');
    b.setAttribute('aria-valuemin', 0); b.setAttribute('aria-valuemax', 100);
    let moved = false, x0 = 0, y0 = 0;
    b.addEventListener('pointerdown', e => { held = i; moved = false; x0 = e.clientX; y0 = e.clientY; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', e => {
      if (held !== i) return;
      if (Math.hypot(e.clientX - x0, e.clientY - y0) > 7) moved = true;
      if (moved) setVol(i, (rMax - Math.hypot(e.clientX - cx, (e.clientY - cy) / squash)) / (rMax - rMin) * 100);
    });
    b.addEventListener('pointerup', () => { if (held !== i) return; held = -1; if (moved) saveState(); else toggle(i, 'mute'); });
    b.addEventListener('pointercancel', () => held = -1);
    b.addEventListener('keydown', e => {
      const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key];
      if (step) { e.preventDefault(); setVol(i, state.stems[s.id].vol + step); saveState(); }
      else if (e.key === 'Enter') { e.preventDefault(); toggle(i, 'mute'); }
      else if (e.key.toLowerCase() === 's') toggle(i, 'solo');
    });
    root.appendChild(b); return b;
  });

  /* ---------- core: drag = filter (x) and space (y) ---------- */
  const core = q('core'); let from = null;
  function setTone(c, s) { state.cutoff = clamp(c, 0, 100); state.space = clamp(s, 0, 100); pushAllParamsToWorklet(); syncKnobsAndXY(); }
  core.addEventListener('pointerdown', e => { from = [e.clientX, e.clientY, state.cutoff, state.space]; core.setPointerCapture(e.pointerId); });
  core.addEventListener('pointermove', e => { if (from) setTone(from[2] + (e.clientX - from[0]) * 0.4, from[3] - (e.clientY - from[1]) * 0.4); });
  core.addEventListener('pointerup', () => { from = null; saveState(); });
  core.addEventListener('keydown', e => {
    const d = { ArrowRight: [4, 0], ArrowLeft: [-4, 0], ArrowUp: [0, 4], ArrowDown: [0, -4] }[e.key];
    if (d) { e.preventDefault(); setTone(state.cutoff + d[0], state.space + d[1]); saveState(); }
  });

  /* ---------- HUD ---------- */
  function step(d) {
    const sel = $('presetSelect'); sel.selectedIndex = (sel.selectedIndex + d + sel.options.length) % sel.options.length;
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  }
  q('prev').onclick = () => step(-1); q('next').onclick = () => step(1);
  q('play').onclick = () => togglePlay();
  q('panic').onclick = () => triggerPanic();
  q('rec').onclick = () => $('btnRec').click();
  function show(on) { root.hidden = !on; root.style.display = on ? '' : 'none'; back.hidden = on; try { localStorage.setItem('vectorin-view', on ? 'obs' : 'console'); } catch (e) {} if (on) { resize(); requestAnimationFrame(frame); } }
  q('view').onclick = () => show(false); back.onclick = () => show(true);

  /* ---------- drawing ---------- */
  const ring = (x, y, rx, ry, color, w) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); g.strokeStyle = color; g.lineWidth = w; g.stroke(); };
  const glow = (x, y, r, color, a) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, color); gr.addColorStop(1, 'transparent'); g.globalAlpha = a; g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; };
  let lastHud = '';

  function frame(t) {
    if (root.hidden) return;
    const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
    const playing = state.playing;
    if (playing && !still && held < 0) spin += dt * state.bpm / 60 * 0.12;
    const x = (state.elapsedSec % state.dur) / state.dur;
    const section = SECTIONS.filter(s => x >= s[0]).pop();
    const hue = section[2], level = Math.max(0, Math.min(1, (state.peakDb + 40) / 40)) || 0;

    g.fillStyle = `hsl(${hue + 20} 55% ${4 + level * 3}%)`; g.fillRect(0, 0, W, H);
    glow(cx, cy, Math.max(W, H) * (0.3 + state.space / 300), `hsl(${hue} 80% 40%)`, 0.22 + level * 0.2);
    for (const [sx, sy, s] of stars) {
      g.globalAlpha = 0.25 + 0.6 * s * (still ? 1 : 0.6 + 0.4 * Math.sin(t / 900 + s * 40));
      g.fillStyle = '#fff'; g.fillRect((sx * W + spin * 6 * s) % W, sy * H, s * 1.8, s * 1.8);
    }
    g.globalAlpha = 1;

    // the piece as an orbit: comet = now
    const ox = rMax + 26, oy = rMax * squash + 26;
    ring(cx, cy, ox, oy, '#f4ebd422', 1);
    SECTIONS.forEach(([f, name]) => {
      const a = f * Math.PI * 2 - Math.PI / 2, px = cx + Math.cos(a) * ox, py = cy + Math.sin(a) * oy;
      g.fillStyle = name === section[1] ? '#ffe16b' : '#f4ebd488'; g.beginPath(); g.arc(px, py, 3, 0, 7); g.fill();
      g.font = '11px Tahoma'; g.textAlign = 'center'; g.fillText(name, clamp(px, 28, W - 28), py - 8);
    });
    for (let k = 0; k < 28; k++) {
      const a = (x - k * 0.0025) * Math.PI * 2 - Math.PI / 2;
      glow(cx + Math.cos(a) * ox, cy + Math.sin(a) * oy, 9 - k * 0.28, '#ffe16b', 0.9 - k * 0.03);
    }

    // gravity waves on percussion
    const perc = state.meters[4] || 0;
    if (perc > percPrev + 0.15) waves.push({ r: rMin * 0.6, a: Math.min(1, perc) });
    percPrev = perc;
    for (let k = waves.length - 1; k >= 0; k--) {
      const w = waves[k]; w.r += dt * rMax * 1.1; w.a -= dt * 0.8;
      if (w.a <= 0) waves.splice(k, 1); else ring(cx, cy, w.r, w.r * squash, `rgba(255,122,92,${w.a})`, 2 + w.a * 4);
    }

    // core: size = level, halo = space, color warmth = filter
    const coreR = rMin * 0.42 + level * 14;
    glow(cx, cy, coreR * (2.2 + state.space / 40), `hsl(${20 + state.cutoff * 1.6} 90% 65%)`, 0.55 + level * 0.3);
    g.fillStyle = '#fff6e4'; g.beginPath(); g.arc(cx, cy, coreR * 0.55, 0, 7); g.fill();

    // sparks on each new motif note
    if (playing && state.activeMotifIdx !== motifPrev) {
      motifPrev = state.activeMotifIdx; const [px, py] = at(0, radius(state.stems.piano.vol));
      if (!still) for (let k = 0; k < 7; k++) sparks.push({ x: px, y: py, vx: Math.cos(k) * 40, vy: Math.sin(k * 2.3) * 40, a: 1 });
    }
    for (let k = sparks.length - 1; k >= 0; k--) {
      const s = sparks[k]; s.x += s.vx * dt; s.y += s.vy * dt; s.a -= dt * 1.4;
      if (s.a <= 0) sparks.splice(k, 1); else { g.globalAlpha = s.a; g.fillStyle = COLORS[0]; g.fillRect(s.x, s.y, 2.5, 2.5); g.globalAlpha = 1; }
    }

    const anySolo = STEMS.some(s => state.stems[s.id].solo);
    STEMS.forEach((s, i) => {
      const st = state.stems[s.id], silent = st.mute || (anySolo && !st.solo), r = radius(st.vol);
      const m = silent ? 0 : Math.min(1, state.meters[i] || 0), [px, py] = at(i, r), size = 9 + st.vol * 0.07 + m * 6;
      ring(cx, cy, r, r * squash, held === i ? COLORS[i] : '#f4ebd418', held === i ? 1.5 : 1);
      if (!silent) glow(px, py, size * (2 + m * 2), COLORS[i], 0.35 + m * 0.5);
      g.beginPath(); g.arc(px, py, size, 0, 7);
      if (silent) { g.strokeStyle = COLORS[i]; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }
      else { const gr = g.createRadialGradient(px - size * 0.4, py - size * 0.4, 1, px, py, size); gr.addColorStop(0, '#fff'); gr.addColorStop(0.35, COLORS[i]); gr.addColorStop(1, '#0b1428'); g.fillStyle = gr; g.fill(); }
      if (i === 1) ring(px, py, size * 1.8, size * 0.5, COLORS[i], 1.5);
      const b = planets[i]; b.style.left = px + 'px'; b.style.top = py + 'px';
      const label = `${s.fa} ${silent ? '· خاموش' : st.vol}${st.solo ? ' · تک' : ''}`;
      if (b.firstChild.textContent !== label) { b.firstChild.textContent = label; b.setAttribute('aria-label', label); b.setAttribute('aria-valuenow', st.vol); }
    });

    const rec = $('btnRec').classList.contains('rec-on');
    const hud = [state.name, state.mood, state.key, state.bpm, playing, rec].join('|');
    if (hud !== lastHud) {
      lastHud = hud; q('name').textContent = state.name; q('meta').textContent = `${state.mood} · ${state.key} · ${Math.round(state.bpm)} BPM`;
      q('play').textContent = playing ? '❚❚' : '▶'; q('play').setAttribute('aria-label', playing ? 'توقف' : 'پخش');
      q('rec').classList.toggle('on', rec);
    }
    requestAnimationFrame(frame);
  }

  addEventListener('load', () => {
    let view = 'obs'; try { view = localStorage.getItem('vectorin-view') || 'obs'; } catch (e) {}
    show(view !== 'console');
  });
})();
