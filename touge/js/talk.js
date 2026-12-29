// ライバルの会話: レースの状況を見てせりふを選び、字幕・声・表情をそろえる
import { Face } from './face.js'; import { CAST, DRIVER } from './cast.js'; import { LINES } from './lines.js';
const MOODS = { start: 'grin', lead: 'smile', chase: 'focus', pass: 'grin', lost: 'shock', close: 'focus', corner: 'focus', drift: 'shock', wall: 'shock', bump: 'angry', rain: 'calm', night: 'calm', last: 'angry', win: 'grin', lose: 'sad' };
// 優先度。大きいものは話の途中でも割り込む
const PRI = { start: 3, pass: 3, lost: 3, win: 4, lose: 4, last: 3, bump: 2, wall: 2, drift: 2, close: 1, corner: 1, rain: 1, night: 1, lead: 0, chase: 0 };
export const driverOf = id => CAST[DRIVER[id] || 'zen'];
export class Talk {
  constructor(el) { this.el = el; this.cv = el.querySelector('canvas'); this.nm = el.querySelector('.who'); this.tx = el.querySelector('.say'); this.voice = 1; this.vol = 1; this.on = false; this.pick(); globalThis.speechSynthesis?.addEventListener?.('voiceschanged', () => this.pick()); }
  pick() { const v = (globalThis.speechSynthesis?.getVoices?.() || []).filter(v => /^ja/i.test(v.lang)); this.vs = v.sort((a, b) => b.localService - a.localService); }
  begin(id, info, o) {   // id: 相手の車, o: {night, wet}
    this.key = DRIVER[id] || 'zen'; this.ch = CAST[this.key]; this.L = LINES[this.key]; const r = Math.min(2, devicePixelRatio || 1), w = this.el.querySelector('canvas').clientWidth || 150; this.cv.width = Math.round(w * r); this.cv.height = Math.round(w * r * 1.15); this.face = new Face(this.ch, this.cv, o.night ? 1 : 0); this.nm.textContent = this.ch.name; this.o = o; this.place = info.name; this.el.style.setProperty('--key', this.ch.key); this.reset(); this.on = true; this.ft = 9; this.face.step(.016); this.face.draw();
  }
  reset() { this.hush(); this.used = {}; this.no = {}; this.cool = 0; this.idle = 6; this.t = 0; this.ahead = null; this.dt0 = 0; this.last = this.wxd = false; this.ci = null; this.began = false; this.near = 0; this.face?.set('calm'); }
  hush() { clearTimeout(this.sw); this.left = 0; this.cur = -1; this.tx.textContent = ''; this.el.classList.remove('on'); if (this.face) this.face.talk = 0; if (this.spoke) { this.spoke = false; globalThis.speechSynthesis?.cancel(); } }
  end() { this.hush(); this.on = false; }
  say(k) {
    if (!this.on || !this.L[k]) return false; const p = PRI[k]; if (this.left > 0 && p <= this.cur) return false; if (this.cool > 0 && p < 2 || this.t < (this.no[k] || 0)) return false; const L = this.L[k]; let i = Math.random() * L.length | 0; if (this.used[k] === i) i = (i + 1) % L.length; this.used[k] = i; this.no[k] = this.t + ({ bump: 32, wall: 18, drift: 16, corner: 22, close: 25 }[k] || 0); const s = L[i].replaceAll('{p}', this.place); this.hush(); this.cur = p; this.left = Math.max(1.9, .9 + s.length * .135); this.cool = this.left + 4.5 + Math.random() * 3; this.idle = 11 + Math.random() * 8; this.tx.textContent = s; this.el.classList.add('on'); this.face.set(MOODS[k]); this.face.talk = 1; if (k === 'bump' || k === 'lost' || k === 'wall') this.face.jolt = .5; this.speak(s); return true;
  }
  speak(s) {
    const S = globalThis.speechSynthesis; if (!this.voice || !S || !this.vs.length) return; const u = new SpeechSynthesisUtterance(s.replace(/[…—]/g, '、')), [pt, rt] = this.ch.voice; const v = this.vs.filter(v => this.ch.male ? /otoya|ichiro|keita|daichi|naoki|(?<!fe)male/i.test(v.name) : /kyoko|haruka|ayumi|nanami|sayaka|o-ren|google/i.test(v.name)); u.voice = v[0] || this.vs[0]; u.lang = 'ja-JP'; u.pitch = v[0] && this.ch.male ? Math.min(1.3, pt + .35) : pt; u.rate = rt * 1.12; u.volume = this.vol;
    u.onend = () => { if (this.cu === u) this.left = Math.min(this.left, .5); }; u.onstart = () => { if (this.cu === u) this.left = Math.max(this.left, .8 + s.length * .16); }; this.cu = u; this.spoke = true; S.speak(u);
  }
  hit() { this.say('wall'); } drift(n) { if (n > 260) this.say('drift'); }
  finish(win) { this.left = 0; this.say(win ? 'lose' : 'win'); }
  update(dt, g, corners) {
    if (!this.on) return; const R = g.rival, v = g.v, F = this.face, run = g.phase === 'race'; this.t += dt; this.cool -= dt; this.idle -= dt; if (this.left > 0) { this.left -= dt; if (this.left < .35) F.talk = 0; if (this.left <= 0) { this.cur = -1; this.tx.textContent = ''; this.el.classList.remove('on'); F.talk = 0; F.set(run ? v.s > R.s ? 'focus' : 'calm' : F.mood); } }
    if (!this.began && this.t > .5) { this.began = true; this.say('start'); }
    if (run) {
      const gap = R.s - v.s, d = Math.abs(gap); if (this.ahead === null) { if (g.time > 4) this.ahead = gap > 0; } else if (gap > 3 && !this.ahead) { this.ahead = true; this.say('pass'); } else if (gap < -3 && this.ahead) { this.ahead = false; this.say('lost'); }
      if (!this.last && g.tr.len - Math.max(v.s, R.s) < 520) { this.last = true; this.say('last'); } if (!this.wxd && g.time > 22) { if (this.o.wet) this.wxd = this.say('rain'); else if (this.o.night) this.wxd = this.say('night'); else this.wxd = true; }
      this.near = d < 7 ? this.near + dt : 0; if (this.near > 2.2) { this.near = -6; this.say('close'); } const c = corners.find(c => c.a * 3 > R.s); if (c && c !== this.ci && Math.abs(c.k) > .055 && c.a * 3 - R.s < 45) { this.ci = c; if (Math.random() < .3) this.say('corner'); } if (this.idle < 0) this.say(gap > 0 ? 'lead' : 'chase');
    }
    this.ft += dt; const every = g.q === 'low' ? 1 / 15 : 1 / 24; if (this.ft >= every) { const h = Math.min(.08, this.ft); this.ft = 0; const lat = R.v * R.v * g.tr.at(g.line.k, R.s / g.tr.step); F.step(h, Math.max(-1, Math.min(1, -lat / 11)), Math.min(1, R.v / 38)); F.draw(); }
  }
}
