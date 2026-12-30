/* Renders every factory preset through the shipped engine (vectorin-dsp.js), with the
 * presets read from index.html. Checks: finite, ceiling -1 dB, keeps sounding after
 * percussion, each fader has an effect, panic within 30 ms. */
const fs = require('fs'), path = require('path');
const Engine = require('../vectorin-dsp.js').createEngine();
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const PRESETS = eval(html.match(/const FACTORY_PRESETS = Object\.freeze\((\[[\s\S]*?\])\);/)[1]);
const SR = 48000, CEIL = Math.pow(10, -1 / 20), L = new Float32Array(128), R = new Float32Array(128);
let failures = 0;
const check = (ok, text) => { if (!ok) failures++; console.log(`${ok ? 'PASS' : 'FAIL'} ${text}`); };
function setup(p, stems) {
  const d = new Engine(SR);
  const set = (k, v) => d.message({ t: 'param', k, v });
  set('trimDb', p.trim); set('masterVol', 0.8); set('tick', p.tick);
  for (const k of ['cutoff', 'space', 'drive', 'density']) set(k, p[k] / 100);
  for (const k in stems) set(k, stems[k] / 100);
  return d;
}
function play(d, seconds) {
  let peak = 0, sq = 0, n = 0, bad = false;
  for (let b = 0; b < seconds * SR / 128; b++) {
    if (b % 188 === 0) d.message({ t: 'chord', fs: [146.8, 220, 293.7, 349.2], sub: 73.4, int: 0.9 });
    if (b % 94 === 0) { d.message({ t: 'piano', f: 440, v: 0.8 }); d.message({ t: 'ost', f: 73.4, v: 0.7 }); d.message({ t: 'tick', v: 0.6 }); }
    if (b % 188 === 90) d.message({ t: 'perc', v: 0.9, b: true });
    d.render(L, R);
    for (let i = 0; i < 128; i++) { if (!Number.isFinite(L[i] + R[i])) bad = true; const a = Math.max(Math.abs(L[i]), Math.abs(R[i])); peak = Math.max(peak, a); sq += L[i] * L[i]; n++; }
  }
  return { peak, rms: Math.sqrt(sq / n), bad };
}
const db = v => (20 * Math.log10(Math.max(v, 1e-9))).toFixed(1);
for (const p of PRESETS) {
  const d = setup(p, p.stems); play(d, 4); const r = play(d, 4); // second window is after several hits
  check(!r.bad && r.peak <= CEIL + 1e-4 && r.rms > 0.01, `${p.id} peak ${db(r.peak)} dB, rms ${db(r.rms)} dB`);
}
const base = PRESETS[0];
const full = play(setup(base, base.stems), 4).rms;
for (const k in base.stems) {
  const r = play(setup(base, { ...base.stems, [k]: 0 }), 4).rms;
  check(Math.abs(r - full) > 1e-5, `fader ${k} changes the sound`);
}
const d = setup(base, base.stems); play(d, 2); d.message({ t: 'panic' });
for (let b = 0; b < 12; b++) d.render(L, R); d.render(L, R);
check(Math.max(...L.map(Math.abs)) < 1e-4, 'panic silences within 30 ms');
console.log(failures ? `\n${failures} test(s) failed` : '\nALL TESTS PASSED');
process.exit(failures ? 1 : 0);
