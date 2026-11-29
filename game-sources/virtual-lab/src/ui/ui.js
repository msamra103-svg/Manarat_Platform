// واجهة المستخدم العربية: شاشة البداية، بطاقة المهمة، دفتر المختبر، الصينية، شريط الأدوات السياقي، التنبيهات التعليمية.
import * as THREE from 'three';
import { MISSIONS, FAULTS } from '../lab/missions.js';
import { EXPERIMENTS, experimentById } from '../core/experiments.js';
import { TOOL_INFO, TOOL_ORDER, toolOf } from '../gfx/models.js';
import { MATERIALS, sourceEmf, fmtA, fmtV, K } from '../engine/circuit.js';
import { teacherModal, settingsModal, aboutModal } from './dialogs.js';

const $ = (s, r = document) => r.querySelector(s);
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const P = {
  home: '<path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/>',
  task: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M8.5 12l2 2 4-4M8.5 17h7"/>',
  book: '<path d="M4 5a2 2 0 012-2h13v16H6a2 2 0 00-2 2z"/><path d="M4 19V5M9 8h6M9 12h6"/>',
  flow: '<path d="M3 8h13l-3-3M21 16H8l3 3"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  rotl: '<path d="M4 4v6h6"/><path d="M4 10a8 8 0 112.3 5.7"/>',
  rotr: '<path d="M20 4v6h-6"/><path d="M20 10a8 8 0 10-2.3 5.7"/>',
  back: '<path d="M4 13v5a2 2 0 002 2h12a2 2 0 002-2v-5"/><path d="M12 3v11M8 10l4 4 4-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>',
  rec: '<path d="M4 20h16"/><path d="M14 4l4 4-9 9H5v-4z"/>',
  top: '<rect x="4" y="6" width="16" height="12" rx="1.5"/><path d="M12 2v2M12 20v2"/><circle cx="12" cy="12" r="2"/>',
  view: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  walk: '<circle cx="13" cy="4.5" r="1.8"/><path d="M9 21l2.5-6-2-3 1-5 3 3 3 1M7 13l1.5-5M14.5 21l-1-5"/>',
  cab: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M4 9h16M4 15h16M12 3v18"/>',
  bench: '<path d="M3 9h18M5 9v10M19 9v10M3 9l2-3h14l2 3"/>',
  board: '<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
  restart: '<path d="M4 12a8 8 0 108-8H7"/><path d="M10 1L7 4l3 3"/>',
  wire: '<path d="M4 18c0-8 16-4 16-12"/><circle cx="4" cy="19" r="1.6"/><circle cx="20" cy="5" r="1.6"/>',
  bulb: '<path d="M9 18h6M10 21h4"/><path d="M12 3a6 6 0 00-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0012 3z"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
};
export const ic = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const MODE_NOTE = {
  missions: 'لكل تجربة أهداف واضحة تحققها بطريقتك، ثم تتوقع ما سيحدث، وتجرّب، وتفسّر.',
  guided: 'مناسب للبداية: يرافقك المعمل خطوة بخطوة، ويضيء لك المنافذ المطلوبة على الطاولة.',
  free: 'ابنِ ما تشاء من الدوائر دون أهداف محددة، بكل الأدوات المتاحة في الخزانة.',
};
const TIPS = {
  explore: 'اسحب للنظر حولك · انقر الأرض أو استخدم الأسهم للمشي · انقر إحدى اللافتات للانتقال',
  cabinet: 'انقر الأداة على الرف لتأخذها في صينيتك، ثم اذهب إلى طاولة العمل',
  bench: 'ضع الأدوات من الصينية · اسحب طرف السلك إلى المنفذ · انقر المفتاح لتشغيله',
  board: 'هذه مهمتك. عندما تكون جاهزًا اذهب إلى خزانة الأدوات',
};

export function entryText(e) {
  if (e.kind !== 'measure') return e.text;
  const p = [];
  if (e.src.length) p.push('المصدر: ' + e.src.map((v) => v.toFixed(1) + ' V').join('، '));
  if (e.amm.length) p.push('الأميتر: ' + e.amm.map((v) => v.toFixed(2) + ' A').join('، '));
  if (e.volt.length) p.push('الفولتميتر: ' + e.volt.map((v) => v.toFixed(2) + ' V').join('، '));
  if (e.ohms.length) p.push('المقاومة: ' + e.ohms.map((v) => v + ' Ω').join('، '));
  if (e.mats.length) p.push('العينة: ' + e.mats.join('، '));
  if (e.sw.length) p.push('المفاتيح: ' + e.sw.join('، '));
  if (e.bulbs.length) p.push('المصابيح: ' + e.bulbs.join('، '));
  return p.join(' | ');
}

const EXP_ICON = { electricity: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 5 13.5h6L10 22l9-12.5h-6.2L13 2z"/></svg>' };
export class UI {
  constructor(app) {
    this.app = app; this.modalOpen = false; this.joy = { x: 0, y: 0 };
    this.el = { loading: $('#loading'), bar: $('#load-bar'), label: $('#load-label'), title: $('#title'), hud: $('#hud'), toasts: $('#toasts'), modal: $('#modal') };
    this.pick = { mode: 'missions', mission: 'm1' };
    this.view = 'hub'; this.exp = 'electricity';   // شاشة البداية: «المعمل الافتراضي» ← اختيار التجربة ← إعداد التجربة
    this.open = { mission: true, notebook: false };
    this.dismissed = new Set(); this.burned = new Set(); this.lastShort = null;
    this.anch = {}; this.tipShown = {}; this.hold = false; this.near = null; this.armed = null; this.trayDrag = false;
    this.v3 = new THREE.Vector3();
    document.documentElement.classList.toggle('group', !!app.cfg.groupMode);
    document.documentElement.classList.toggle('rm', !!app.settings.reduceMotion);
    const a = app;
    a.on('mode', (m) => this.onMode(m)); a.on('tray', (d) => { this.renderTray(); if (d && d.added) this.fly(d.added); });
    a.on('select', () => this.renderCtx()); a.on('change', () => { this.renderCtx(); this.syncBar(); });
    a.on('mission', (v) => this.renderMission(v)); a.on('sim', (r) => this.refreshAlerts(r));
    a.on('short', (i) => { this.lastShort = i; this.dismissed.forEach((k) => { if (k.startsWith('trip:')) this.dismissed.delete(k); }); this.refreshAlerts(a.bench.res); });
    a.on('burn', (i) => { this.burned.add(i.id); this.refreshAlerts(a.bench.res); });
    a.on('near', (c) => { this.near = c; this.renderChip(); }); a.on('armed', (x) => { this.armed = x; this.renderChip(); this.renderCtx(); });
    a.on('hold', (h) => { this.hold = h.on; this.renderChip(); if ($('#ctx')) $('#ctx').hidden = h.on || !this.ctxHtml; });
    a.on('flow', (f) => { const b = $('[data-act=flow]'); if (b) b.setAttribute('aria-pressed', f); });
    a.on('notebook', () => { if (this.open.notebook) this.renderNotebook(); });
    a.on('session', (s) => { this.dismissed.clear(); this.burned.clear(); this.syncChip(); this._restore = null; this._phase = null; this.setPanel('mission', !!s.mission && window.innerWidth >= 760 && window.innerHeight > 520); this.setPanel('notebook', false); });
    a.on('sampleTested', (s) => this.toast(`${MATERIALS[s.material].name}: ${s.lit ? (s.level === 'dim' ? 'أضاء المصباح بإضاءة ضعيفة' : 'أضاء المصباح') : 'لم يضئ المصباح'}`, s.lit ? 'ok' : 'info'));
    a.on('quality', (lv) => this.toast(lv === 'low' ? 'خُفّضت جودة الرسوم تلقائيًا لتبقى الحركة سلسة.' : 'جهازك قوي: رُفعت جودة الرسوم تلقائيًا.', 'info'));
    document.addEventListener('click', (e) => this.onClick(e));
    document.addEventListener('change', (e) => { if (e.target.matches && e.target.matches('[data-boy]')) { this.app.settings.showBoy = e.target.checked; this.app.save(); this.app.boy.setShown(e.target.checked); } });
    document.addEventListener('fullscreenchange', () => this.syncBar());
    a.on('resize', () => this.layoutFree());
  }

  // ————— التحميل والبداية —————
  progress(p, label) { this.el.bar.style.width = Math.round(p * 100) + '%'; this.el.label.textContent = label; }
  unsupported() { this.el.loading.hidden = true; $('#unsupported').hidden = false; }
  ready() { this.el.loading.hidden = true; this.buildHud(); this.showTitle(); }
  showHub() {
    const pr = this.app.store.progress, boyOpt = `<label class="check boy-opt"><input type="checkbox" data-boy ${this.app.settings.showBoy ? 'checked' : ''}><span><b>إظهار الطالب داخل المعمل</b><small>يدخل ويمشي ويمسك الأدوات بيده — أزل العلامة للعمل بمنظورك المباشر</small></span></label>`;
    const cards = EXPERIMENTS.map((e) => {
      const ms = e.id === 'electricity' ? MISSIONS.filter((m) => this.app.cfg.missions[m.id]) : [], done = ms.filter((m) => pr[m.id] && pr[m.id].done).length;
      return `<button class="exp-card" data-exp="${e.id}" ${e.ready ? '' : 'disabled'}><span class="exp-ic">${EXP_ICON[e.id] || ''}</span><span class="exp-tx"><b>${e.title}</b><small>${e.subtitle}</small><span class="exp-lead">${e.lead}</span><span class="exp-meta">${ms.length} تجارب${done ? ` · أُنجز منها ${done}` : ''}</span></span><span class="exp-go">افتح</span></button>`;
    }).join('');
    this.el.title.innerHTML = `<div class="title-card"><div class="title-head"><p class="school">مدرسة أبو عبيدة الإعدادية للبنين</p><h1>المعمل الافتراضي</h1><p class="lead">اختر التجربة التي تريد إجراءها، ثم ادخل المعمل ونفّذها بنفسك.</p></div>
      <div class="title-body"><h2 class="hub-h">التجارب</h2><div class="exp-list">${cards}<div class="exp-more">تُضاف تجارب أخرى هنا لاحقًا</div></div>${boyOpt}</div>
      <div class="title-foot"><button class="btn" data-act="settings">${ic('gear')}الإعدادات</button><button class="btn ghost" data-act="about">عن المعمل</button></div></div>`;
    this.el.title.hidden = false; this.el.hud.hidden = true;
  }
  showTitle() {
    if (this.view === 'hub') return this.showHub();
    const cfg = this.app.cfg, pr = this.app.store.progress, exp = experimentById(this.exp);
    if (cfg.guidance !== 'steps' && this.pick.mode === 'guided') this.pick.mode = 'missions';
    const avail = MISSIONS.filter((m) => cfg.missions[m.id]);
    if (!avail.find((m) => m.id === this.pick.mission) && avail[0]) this.pick.mission = avail[0].id;
    const seg = [['missions', 'مهام'], ['guided', 'إرشاد خطوة بخطوة'], ['free', 'استكشاف حر']].map(([k, t]) => `<button data-mode="${k}" aria-pressed="${this.pick.mode === k}" ${k === 'guided' && cfg.guidance !== 'steps' ? 'disabled' : ''}>${t}</button>`).join('');
    const list = this.pick.mode === 'free' ? '<p class="mode-note">ستجد في الخزانة: بطاريات، مصدر تيار مستمر، مصابيح، مفاتيح، مقاومات، أميتر، فولتميتر، عينات مواد، وأسلاك توصيل.</p>'
      : `<div class="m-list">${avail.map((m) => { const i = MISSIONS.indexOf(m) + 1, d = pr[m.id]; return `<button class="m-item" data-mission="${m.id}" aria-pressed="${this.pick.mission === m.id}"><span class="n">${i}</span><span><b>${m.title}</b><small>${m.short}${m.extra ? ' — تجربة إثرائية' : ''}</small></span>${d && d.done ? `<span class="ok">أُنجزت · الفهم ${d.got}/${d.total}</span>` : '<span></span>'}</button>`; }).join('')}</div>`;
    this.el.title.innerHTML = `<div class="title-card"><div class="title-head"><button class="back" data-act="hub"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg><span>المعمل الافتراضي · كل التجارب</span></button><h1>تجربة ${exp.title}</h1><p class="lead">ادخل المعمل، خذ أدواتك من الخزانة، وابنِ دائرتك على طاولة العمل، ثم اكتشف بنفسك ما يحدث.</p></div>
      <div class="title-body"><div class="seg" role="group" aria-label="طريقة العمل">${seg}</div><label class="check boy-opt"><input type="checkbox" data-boy ${this.app.settings.showBoy ? 'checked' : ''}><span><b>إظهار الطالب داخل المعمل</b><small>يدخل ويمشي ويمسك الأدوات بيده — أزل العلامة للعمل بمنظورك المباشر</small></span></label><p class="mode-note">${MODE_NOTE[this.pick.mode]}</p>${list}</div>
      <div class="title-foot"><button class="btn primary big" data-act="enter">ادخل المعمل</button><button class="btn" data-act="teacher">لوحة المعلم</button><button class="btn" data-act="settings">${ic('gear')}الإعدادات</button><button class="btn ghost" data-act="about">عن المعمل</button></div></div>`;
    this.el.title.hidden = false; this.el.hud.hidden = true;
  }

  buildHud() {
    const tb = (act, icon, lbl, extra = '') => `<button class="tb" data-act="${act}" title="${lbl}" aria-label="${lbl}" ${extra}>${ic(icon)}<span class="lbl">${lbl}</span></button>`;
    const tbi = (act, icon, lbl, extra = '') => `<button class="tb" data-act="${act}" title="${lbl}" aria-label="${lbl}" ${extra}>${ic(icon)}</button>`;
    this.el.hud.innerHTML = `
      <div class="topbar">
        <div class="tb-group">${tbi('home', 'home', 'القائمة الرئيسية')}<div class="chip"><small id="chip-s"></small><b id="chip-t"></b></div>${tb('panel-mission', 'task', 'بطاقة المهمة', 'aria-pressed="true"')}</div>
        <div class="tb-group">${tb('panel-notebook', 'book', 'دفتر المختبر', 'aria-pressed="false"')}${tb('flow', 'flow', 'مسار التيار', 'aria-pressed="false"')}${tbi('undo', 'undo', 'تراجع عن خطوة')}${tbi('redo', 'redo', 'إعادة الخطوة', 'data-x')}${tbi('restart', 'restart', 'إعادة التجربة من البداية', 'data-x')}${tbi('fullscreen', 'full', 'ملء الشاشة', 'data-x')}${tbi('settings', 'gear', 'الإعدادات', 'data-x')}<button class="tb only-compact" data-act="more" aria-label="المزيد" title="المزيد"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></div>
      </div>
      <aside class="panel start" id="panel-mission" aria-label="بطاقة المهمة"></aside>
      <aside class="panel end closed" id="panel-notebook" aria-label="دفتر المختبر"></aside>
      <div id="anchors"></div><div id="topstack"><button id="mstrip" data-act="panel-mission" hidden></button><div id="alerts"></div><div id="hintchip" hidden></div></div><div class="ctx" id="ctx" hidden></div>
      <div id="joy" hidden><i></i></div>
      <div class="dock">
        <div class="tb-group" id="nav">${tb('go-board', 'board', 'لوحة المهمة')}${tb('go-cabinet', 'cab', 'خزانة الأدوات')}${tb('go-bench', 'bench', 'طاولة العمل')}${tb('go-explore', 'walk', 'تجوّل')}</div>
        <div class="tray" id="tray"></div>
        <div class="tb-group" id="acts">${tb('record', 'rec', 'سجّل القراءة')}${tb('add-wire', 'wire', 'سلك من الدرج')}${tbi('topview', 'top', 'منظر علوي')}${tbi('resetview', 'view', 'المنظر الأصلي')}</div>
      </div>`;
    this.el.hud.querySelectorAll('[data-x]').forEach((b) => b.classList.add('xtra'));
    const A = $('#anchors');
    for (const k of ['board', 'cabinet', 'bench']) { const b = document.createElement('button'); b.className = 'anchor st-label'; b.dataset.act = 'go-' + k; b.innerHTML = `<i></i>${this.app.room.stations[k].label}`; b.hidden = true; A.appendChild(b); this.anch[k] = b; }
    const ring = document.createElement('div'); ring.className = 'anchor cabring'; ring.hidden = true; A.appendChild(ring); this.anch.cabring = ring;
    this.readouts = new Map();
    this.app.on('cabFocus', (i) => { this.cabKb = i >= 0; });
    this.bindJoy(); this.bindTray(); this.renderNotebook();
  }

  // ————— النقرات —————
  onClick(e) {
    const t = e.target.closest('[data-act],[data-mode],[data-mission],[data-ctx],[data-ans],[data-alert],[data-tab],[data-exp]'); if (!t) return;
    const app = this.app, d = t.dataset;
    app.audio.unlock();
    if (d.exp) { this.exp = d.exp; this.view = 'exp'; app.audio.play('ui'); return this.showTitle(); }
    if (d.mode) { this.pick.mode = d.mode; app.audio.play('ui'); return this.showTitle(); }
    if (d.mission) { this.pick.mission = d.mission; app.audio.play('ui'); return this.showTitle(); }
    if (d.ctx) return this.onCtx(d);
    if (d.ans) return this.onAnswer(d);
    if (d.alert) return this.onAlert(d);
    const act = d.act; if (!act) return;
    const refocus = () => { if (!this.modalOpen) app.canvas.focus({ preventScroll: true }); };
    switch (act) {
      case 'hub': this.view = 'hub'; app.audio.play('ui'); this.showTitle(); break;
      case 'enter': this.el.title.hidden = true; this.el.hud.hidden = false; app.startSession(this.pick.mode, this.pick.mission); break;
      case 'teacher': teacherModal(this); break;
      case 'settings': settingsModal(this); break;
      case 'about': aboutModal(this); break;
      case 'close-modal': this.closeModal(); break;
      case 'home': this.confirm('العودة إلى القائمة الرئيسية؟', 'ستبقى قياساتك محفوظة في دفتر المختبر، وتبدأ التجربة من جديد عند دخولها مرة أخرى.', 'العودة إلى القائمة', () => { app.exitToTitle(); this.showTitle(); }); break;
      case 'panel-mission': this.togglePanel('mission'); break;
      case 'panel-notebook': this.togglePanel('notebook'); break;
      case 'flow': app.toggleFlow(); break;
      case 'undo': app.undo(); break; case 'redo': app.redo(); break;
      case 'restart': this.confirm('إعادة التجربة من البداية؟', 'ستُرفع كل الأدوات عن الطاولة وتبدأ أهداف التجربة من جديد. دفتر المختبر لا يُمسح.', 'أعد التجربة', () => app.restart()); break;
      case 'fullscreen': this.fullscreen(); break;
      case 'go-board': app.goStation('board'); break; case 'go-cabinet': app.goStation('cabinet'); break;
      case 'go-bench': app.goStation('bench'); break; case 'go-explore': app.goStation('explore'); break;
      case 'record': app.recordMeasurement(); break;
      case 'add-wire': if (app.cfg.tools.wire) { app.bench.addWire(); app.audio.play('place'); } else this.toast('الأسلاك غير متاحة في إعدادات المعلم.', 'warn'); break;
      case 'topview': app.controls.topView(); break; case 'resetview': Object.assign(app.controls.orb, app.controls.defaultOrbit()); break;
      case 'more': this.openModal(`<div class="p-head"><div><h2>المزيد</h2></div><button class="x" data-act="close-modal" aria-label="إغلاق">${ic('x')}</button></div><div class="p-body"><div class="more-list"><button class="btn" data-act="m-redo">${ic('redo')}إعادة الخطوة</button><button class="btn" data-act="m-restart">${ic('restart')}إعادة التجربة من البداية</button><button class="btn" data-act="m-full">${ic('full')}ملء الشاشة</button><button class="btn" data-act="m-settings">${ic('gear')}الإعدادات</button><button class="btn" data-act="m-about">عن المعمل وطرق التحكم</button></div></div>`, true, (a2) => { this.closeModal(); if (a2 === 'm-redo') app.redo(); else if (a2 === 'm-restart') app.restart(); else if (a2 === 'm-full') this.fullscreen(); else if (a2 === 'm-settings') settingsModal(this); else if (a2 === 'm-about') aboutModal(this); }); break;
      case 'hint': app.runner.hint(); break;
      case 'continue': app.runner.continueAfterExplain(); break;
      case 'next-mission': { const av = MISSIONS.filter((m) => app.cfg.missions[m.id]); const i = av.findIndex((m) => m.id === app.runner.m.id); const nx = av[i + 1]; if (nx) { this.pick.mission = nx.id; app.startSession(app.mode, nx.id); } else { app.exitToTitle(); this.showTitle(); } break; }
      case 'keep-free': app.runner.start(null, 'free'); app.mode = 'free'; app.updateBoard(); this.syncChip(); this.toast('أنت الآن في وضع الاستكشاف الحر على الدائرة نفسها.', 'info'); break;
      case 'to-title': app.exitToTitle(); this.showTitle(); break;
      case 'nb-add': { const ta = $('#nb-text'); const v = ta.value.trim(); if (v) { app.note('note', v); ta.value = ''; this.renderNotebook(); } break; }
      case 'nb-copy': this.copy(this.notebookText(), 'نُسخ دفتر المختبر. يمكنك لصقه في أي مستند.'); break;
      case 'nb-download': this.download('دفتر-المختبر.txt', this.notebookText()); break;
      case 'nb-clear': this.confirm('مسح دفتر المختبر؟', 'ستُحذف كل القياسات والملاحظات المسجلة على هذا الجهاز.', 'امسح الدفتر', () => { app.store.notebook = []; app.save(); this.renderNotebook(); }); break;
      default: if (this.modalAct) this.modalAct(act, t, e);
    }
    if (!['teacher', 'settings', 'about', 'home', 'restart', 'nb-add', 'more'].includes(act)) refocus();
  }

  // ————— الأوضاع —————
  onMode(m) {
    const mode = m.mode, hud = this.el.hud; if (!hud.firstChild) return;
    const cur = mode === 'moving' ? m.to : mode;
    for (const k of ['board', 'cabinet', 'bench', 'explore']) { const b = $(`[data-act=go-${k}]`, $('#nav')); if (b) b.setAttribute('aria-pressed', cur === k); }
    $('#acts').hidden = cur !== 'bench';
    $('#joy').hidden = !(mode === 'explore' && matchMedia('(pointer: coarse)').matches);
    if (mode !== 'bench') { $('#ctx').hidden = true; }
    this.renderTray(); this.renderCtx(); this.syncBar();
    this.app.canvas.style.cursor = mode === 'bench' || mode === 'explore' ? 'grab' : 'default';
    if (TIPS[mode] && !this.tipShown[mode]) { this.tipShown[mode] = true; this.tip((mode === 'explore' && this.app.controls.boyOn ? 'اضغط مرتين متتاليتين على أي مكان ليمشي الطالب إليه، أو حرّكه بالأسهم · اسحب لتدوير النظر · انقر إحدى اللافتات للانتقال' : TIPS[mode]) + (mode === 'cabinet' && window.innerWidth < window.innerHeight ? ' · اسحب يمينًا ويسارًا لرؤية بقية الرف' : '')); }
    if (mode === 'bench' && !this.app.settings.reduceMotion) this.cabKb = false;
    // عند الخزانة تُطوى اللوحات لتظهر الأرفف كاملة، ثم تعود كما كانت
    if (cur === 'cabinet' && !this._restore) { this._restore = Object.assign({}, this.open); this.setPanel('mission', false); this.setPanel('notebook', false); }
    else if (cur !== 'cabinet' && mode !== 'moving' && this._restore) { const r = this._restore; this._restore = null; if (window.innerWidth >= 760) { this.setPanel('mission', r.mission); this.setPanel('notebook', r.notebook); } }
  }
  // المساحة الحرة بين اللوحتين: تتوسطها التنبيهات والإرشادات (في العربية: بطاقة المهمة يمينًا والدفتر يسارًا)
  layoutFree() {
    const hud = this.el.hud, wide = window.innerWidth >= 760, pm = $('#panel-mission'), pn = $('#panel-notebook');
    hud.style.setProperty('--pr', wide && this.open.mission && pm ? pm.offsetWidth + 16 + 'px' : '0px');
    hud.style.setProperty('--pl', wide && this.open.notebook && pn ? pn.offsetWidth + 16 + 'px' : '0px');
  }
  panelShift() {
    let s = 0; const pm = $('#panel-mission'), pn = $('#panel-notebook');
    if (pm && this.open.mission) s += (pm.offsetWidth + 10) / 2; if (pn && this.open.notebook) s -= (pn.offsetWidth + 10) / 2;
    return s;
  }
  tip(text) { this.tipText = text; this.renderChip(); clearTimeout(this._tip); this._tip = setTimeout(() => { this.tipText = null; this.renderChip(); }, 6500); }
  renderChip() {
    const c = $('#hintchip'); if (!c) return;
    let text = null, near = false;
    if (this.hold && this.near) { text = 'اقتراب من المنفذ — أفلِت الآن ليتم التوصيل'; near = true; }
    else if (this.hold && this.app.bench.held) text = 'قرّب الطرف من أحد المنافذ';
    else if (this.armed) text = 'انقر المنفذ الذي تريد توصيل هذا الطرف به، أو انقر سطح الطاولة لوضعه';
    else if (this.tipText && !$('#alerts').children.length) text = this.tipText;
    c.hidden = !text; c.classList.toggle('near', near); if (text) c.textContent = text;
  }
  syncChip() {
    const r = this.app.runner, m = r.m;
    $('#chip-s').textContent = m ? `التجربة ${MISSIONS.indexOf(m) + 1}${this.app.mode === 'guided' ? ' · إرشاد' : ''}` : 'وضع الاستكشاف';
    $('#chip-t').textContent = m ? m.title : 'استكشاف حر';
  }
  syncBar() {
    const b = this.app.bench; if (!b) return;
    const u = $('[data-act=undo]'), r = $('[data-act=redo]'); if (u) u.disabled = !b.canUndo(); if (r) r.disabled = !b.canRedo();
  }
  togglePanel(name) { this.setPanel(name, !this.open[name]); }
  setPanel(name, on) {
    this.open[name] = on; const p = $('#panel-' + name); if (!p) return;
    p.classList.toggle('closed', !on); const b = $(`[data-act=panel-${name}]`); if (b) b.setAttribute('aria-pressed', on);
    if (on && name === 'notebook') this.renderNotebook();
    this.layoutFree(); this.renderStrip();
    if (on && window.innerWidth < 760) { const other = name === 'mission' ? 'notebook' : 'mission'; if (this.open[other]) this.setPanel(other, false); }
  }

  // ————— بطاقة المهمة —————
  renderMission(v) {
    const p = $('#panel-mission'); if (!p) return;
    this.syncChip(); this.app.updateBoard();
    const head = (s, t) => `<div class="p-head"><div><small>${s}</small><h2>${t}</h2></div><button class="x" data-act="panel-mission" aria-label="طيّ البطاقة">${ic('x')}</button></div>`;
    if (!v) {
      this.strip = null; this.renderStrip();
      p.innerHTML = head('وضع الاستكشاف', 'استكشاف حر') + `<div class="p-body"><p class="brief">ابنِ أي دائرة تخطر لك. جرّب مثلًا:</p><ul class="plain"><li>مصباحان على التوالي ثم على التوازي: أيهما أسطع؟</li><li>ماذا يقرأ الأميتر إذا أضفت مصباحًا ثالثًا؟</li><li>ماذا يحدث إذا وصلت قطبي البطارية بسلك واحد؟</li></ul><p class="muted">زر «سجّل القراءة» يحفظ قراءات الأجهزة وحالة المصابيح في دفتر المختبر.</p></div>`;
      return;
    }
    const roomy = window.innerWidth >= 760 && window.innerHeight > 520;
    if (this._phase !== v.phase) { if (this._phase && v.phase !== 'build') { if (roomy) this.setPanel('mission', true); else this.pulseStrip(); } this._phase = v.phase; }
    const nextGoal = v.goals.find((g) => !g.done);
    this.strip = v.phase === 'build' ? ['الهدف', v.step ? v.step.text : nextGoal ? nextGoal.text : ''] : v.phase === 'predict' ? ['توقّع', 'سؤال توقّع بانتظارك — افتح بطاقة المهمة'] : v.phase === 'try' ? ['جرّب', v.poe.tryText] : v.phase === 'explain' ? ['فسّر', 'فسّر ما لاحظتَه — افتح بطاقة المهمة'] : v.phase === 'closing' ? ['أسئلة', 'أسئلة ختامية بانتظارك — افتح بطاقة المهمة'] : ['أحسنت', 'أكملتَ التجربة — افتح البطاقة لرؤية النتيجة'];
    this.renderStrip();
    const n = MISSIONS.findIndex((m) => m.id === v.id) + 1;
    let h = head(`التجربة ${n}${v.mode === 'guided' ? ' · إرشاد خطوة بخطوة' : ''}`, v.title) + '<div class="p-body">';
    h += `<p class="brief">${v.brief}</p>`;
    h += `<ul class="goals">${v.goals.map((g) => `<li class="${g.done ? 'done' : ''}"><span class="box">${g.done ? ic('check') : ''}</span><span>${g.text}</span></li>`).join('')}</ul>`;
    const fb = v.feedback ? `<div class="fb ${v.feedback.ok ? 'ok' : 'no'}">${esc(v.feedback.text)}</div>` : '';
    if (v.phase === 'build') {
      if (v.step) h += `<div class="card step"><h3><span class="tag">الخطوة ${v.step.i + 1} من ${v.step.n}</span></h3><p>${v.step.text}</p></div>`;
      for (const t of v.hints) h += `<div class="hint">${t}</div>`;
      if (v.widget === 'diagnose') {
        h += `<div class="card"><h3>تشخيص العطل</h3>${v.diagnosed ? '' : '<p class="muted">افحص وقِس أولًا، ثم اختر ما تؤيده قياساتك.</p>'}<div class="opts">${Object.keys(FAULTS).map((k) => `<button class="opt ${v.diagnosed && this.app.runner.mem.fault === k ? 'sel' : ''}" data-ans="diag" data-i="${k}" ${v.diagnosed ? 'disabled' : ''}>${FAULTS[k].name}</button>`).join('')}</div>${fb}</div>`;
      }
      if (v.canHint) h += `<button class="btn" data-act="hint">${ic('bulb')}أعطني تلميحًا</button>`;
    } else if (v.phase === 'predict') {
      h += `<div class="card predict"><h3><span class="tag">توقّع</span>قبل أن تجرّب</h3><p>${v.poe.predict.q}</p><div class="opts">${v.poe.predict.options.map((o, i) => `<button class="opt" data-ans="predict" data-i="${i}">${o}</button>`).join('')}</div><p class="muted">لا توجد إجابة خاطئة الآن: سجّل توقعك ثم اختبره بنفسك.</p></div>`;
    } else if (v.phase === 'try') {
      h += `<div class="card try"><h3><span class="tag">جرّب</span></h3><p>${v.poe.tryText}</p>${v.predict != null ? `<p class="muted">توقعك: ${v.poe.predict.options[v.predict]}</p>` : ''}${v.records ? `<p><b>${v.records.count}</b> من ${v.records.target} قراءات بقيم مختلفة</p>` : ''}</div>`;
      if (v.samples) h += this.samplesTable(v.samples);
    } else if (v.phase === 'explain') {
      const done = v.feedback && v.feedback.ok;
      h += `<div class="card explain"><h3><span class="tag">فسّر</span></h3>${v.predict != null ? `<p class="muted">توقعك كان: ${v.poe.predict.options[v.predict]}</p>` : ''}<p>${v.poe.explain.q}</p>${done ? '' : `<div class="opts">${this.shuffled(v.id + 'e', v.poe.explain.options).map(([o, i]) => `<button class="opt" data-ans="explain" data-i="${i}">${o}</button>`).join('')}</div>`}${fb}${done ? '<button class="btn primary" data-act="continue">متابعة</button>' : ''}</div>`;
      if (v.samples) h += this.samplesTable(v.samples);
    } else if (v.phase === 'closing') {
      const c = v.closing;
      h += `<div class="card"><h3><span class="tag">سؤال ${c.i + 1} من ${c.n}</span>أسئلة ختامية</h3><p>${esc(c.q.q)}</p><div class="opts">${this.shuffled(v.id + 'c' + c.i, c.q.options).map(([o, i]) => `<button class="opt" data-ans="closing" data-i="${i}">${esc(o)}</button>`).join('')}</div>${fb}</div>`;
    } else if (v.phase === 'done') {
      const r = v.result, s = r.stats, av = MISSIONS.filter((m) => this.app.cfg.missions[m.id]), last = av[av.length - 1].id === v.id;
      h += `<div class="card done"><h3>أكملتَ التجربة</h3><div class="stats"><div><b>مكتمل</b><span>الأداء العملي</span></div><div><b>${r.understanding.got} من ${r.understanding.total}</b><span>الفهم (من أول إجابة)</span></div><div><b>${mmss(s.time)}</b><span>الزمن</span></div><div><b>${s.steps}</b><span>خطوات العمل</span></div><div><b>${s.attempts}</b><span>محاولات غير موفقة</span></div><div><b>${s.hints}</b><span>تلميحات مستخدمة</span></div></div>
        <div class="row"><button class="btn primary" data-act="${last ? 'to-title' : 'next-mission'}">${last ? 'القائمة الرئيسية' : 'التجربة التالية'}</button><button class="btn" data-act="keep-free">أكمل الاستكشاف</button></div></div>`;
    }
    const keep = this._mScroll === v.id + v.phase ? ($('.p-body', p) || {}).scrollTop : null;
    p.innerHTML = h + '</div>';
    const body = $('.p-body', p), card = body.querySelector('.card:not(.step)');
    if (keep != null) body.scrollTop = keep; else if (v.phase !== 'build' && card) body.scrollTop = Math.max(0, card.offsetTop - 12);
    this._mScroll = v.id + v.phase;
  }
  renderStrip() {
    const el = $('#mstrip'); if (!el) return;
    const show = !!this.app.runner.m && !this.open.mission && this.strip && this.strip[1];
    el.hidden = !show; if (show) el.innerHTML = `<b>${this.strip[0]}</b><span>${this.strip[1]}</span>`;
  }
  pulseStrip() { const el = $('#mstrip'); if (!el) return; el.classList.add('pulse'); clearTimeout(this._ps); this._ps = setTimeout(() => el.classList.remove('pulse'), 4000); }
  samplesTable(s) {
    const lvl = (t) => !t ? '<span class="muted">—</span>' : t.lit ? (t.level === 'dim' ? '<span class="res-dim">يضيء بخفوت</span>' : '<span class="res-lit">يضيء</span>') : '<span class="res-off">لا يضيء</span>';
    const rows = Object.keys(MATERIALS).map((k) => { const pr = s.pred[k], t = s.tested[k]; return `<tr><td><b>${MATERIALS[k].name}</b></td><td><span class="mini"><button class="${pr === 'c' ? 'sel' : ''}" data-ans="sample" data-m="${k}" data-i="c" ${t ? 'disabled' : ''}>موصل</button><button class="${pr === 'i' ? 'sel' : ''}" data-ans="sample" data-m="${k}" data-i="i" ${t ? 'disabled' : ''}>عازل</button></span></td><td>${lvl(t)}</td></tr>`; }).join('');
    return `<div class="card"><h3>جدول اختبار المواد</h3><p class="muted">اختبرتَ ${Object.keys(s.tested).length} من ${s.min} مواد مطلوبة. سجّل توقعك للمادة، ثم حدّد حامل العينات وبدّل العينة.</p><table class="t"><thead><tr><th>المادة</th><th>توقّعي</th><th>النتيجة</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  shuffled(key, options) { // ترتيب ثابت لكل سؤال حتى لا تكون الإجابة الصحيحة دائمًا الأولى
    this._sh = this._sh || {}; const k = key + '|' + options.length;
    if (!this._sh[k]) { const a = options.map((_, i) => i); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } this._sh[k] = a; }
    return this._sh[k].map((i) => [options[i], i]);
  }
  onAnswer(d) {
    const r = this.app.runner, i = d.i;
    if (d.ans === 'predict') r.answerPredict(+i); else if (d.ans === 'explain') r.answerExplain(+i); else if (d.ans === 'closing') r.answerClosing(+i);
    else if (d.ans === 'diag') r.diagnose(i); else if (d.ans === 'sample') r.predictSample(d.m, i);
    this.app.canvas.focus({ preventScroll: true });
  }

  // ————— دفتر المختبر —————
  renderNotebook() {
    const p = $('#panel-notebook'); if (!p) return;
    const nb = this.app.store.notebook, keep = p.querySelector('#nb-text'), draft = keep ? keep.value : '';
    const time = (t) => new Date(t).toLocaleTimeString('ar-QA-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
    const row = (e) => {
      if (e.kind !== 'measure') return `<div class="nb-entry ${e.kind}"><time>${time(e.t)}${e.kind === 'note' ? ' · ملاحظتي' : ''}</time>${esc(e.text)}</div>`;
      const dl = [['المصدر', e.src.map((v) => v.toFixed(1) + ' V')], ['الأميتر', e.amm.map((v) => v.toFixed(2) + ' A')], ['الفولتميتر', e.volt.map((v) => v.toFixed(2) + ' V')], ['المقاومة', e.ohms.map((v) => v + ' Ω')], ['العينة', e.mats], ['المفاتيح', e.sw], ['المصابيح', e.bulbs]].filter((x) => x[1].length).map(([k, v]) => `<dt>${k}</dt><dd ${/[AVΩ]$/.test(v[0]) ? 'dir="ltr" style="text-align:end"' : ''}>${v.join(' ، ')}</dd>`).join('');
      const ratio = e.amm.length === 1 && e.volt.length === 1 && e.amm[0] > 0.004 ? `<dt>الجهد ÷ التيار</dt><dd dir="ltr" style="text-align:end">${(e.volt[0] / e.amm[0]).toFixed(1)} Ω</dd>` : '';
      return `<div class="nb-entry measure"><time>${time(e.t)} · قياس</time><dl>${dl}${ratio}</dl></div>`;
    };
    p.innerHTML = `<div class="p-head"><div><small>يُحفظ على هذا الجهاز فقط</small><h2>دفتر المختبر</h2></div><button class="x" data-act="panel-notebook" aria-label="طيّ الدفتر">${ic('x')}</button></div>
      <div class="p-body">${nb.length ? nb.slice(-60).map(row).join('') : '<p class="muted">الدفتر فارغ. اضغط «سجّل القراءة» وأنت على طاولة العمل لتدوين قراءات الأجهزة وحالة المصابيح، أو اكتب ملاحظتك في الأسفل.</p>'}</div>
      <div class="nb-add"><label class="sr" for="nb-text">ملاحظة جديدة</label><textarea id="nb-text" placeholder="اكتب ما لاحظتَه…"></textarea><div class="row"><button class="btn small primary" data-act="nb-add">أضف الملاحظة</button><button class="btn small" data-act="nb-copy">انسخ الدفتر</button>${window.LAB_SANDBOX ? '' : '<button class="btn small" data-act="nb-download">نزّل ملفًا</button>'}<button class="btn small ghost" data-act="nb-clear">امسح</button></div></div>`;
    $('#nb-text', p).value = draft; const body = $('.p-body', p); body.scrollTop = body.scrollHeight;
  }
  notebookText() {
    const nb = this.app.store.notebook;
    return ['دفتر المختبر — معمل الكهرباء الافتراضي', 'مدرسة أبو عبيدة الإعدادية للبنين', ''].concat(nb.map((e) => `[${new Date(e.t).toLocaleString('ar-QA-u-nu-latn')}] ${e.kind === 'measure' ? 'قياس — ' : e.kind === 'note' ? 'ملاحظة — ' : ''}${entryText(e)}`)).join('\n');
  }
  copy(text, okMsg) {
    const fallback = () => { this.openModal(`<div class="p-head"><div><h2>انسخ النص يدويًا</h2></div><button class="x" data-act="close-modal" aria-label="إغلاق">${ic('x')}</button></div><div class="p-body"><textarea readonly style="width:100%;min-height:16rem;border-radius:10px;border:1.5px solid var(--line);padding:.6rem">${esc(text)}</textarea></div>`, true); };
    try { navigator.clipboard.writeText(text).then(() => this.toast(okMsg, 'ok'), fallback); } catch (e) { fallback(); }
  }
  download(name, text) { try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/plain;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); } catch (e) { this.copy(text, 'تعذّر التنزيل، فنُسخ النص بدلًا من ذلك.'); } }

  // ————— الصينية —————
  renderTray() {
    if (this.trayDrag) { this._trayDirty = true; return; }
    const el = $('#tray'); if (!el) return;
    this._renderTray(el); document.body.classList.toggle('has-tray', !!el.firstChild);
    el.parentElement.classList.toggle('wide', el.querySelectorAll('.t-item').length > 5);
  }
  _renderTray(el) {
    const app = this.app, mode = app.controls ? (app.controls.mode === 'moving' ? app.controls.tween.name : app.controls.mode) : 'title';
    const quick = app.cfg.quickDrawer || app.cfg.groupMode;
    const tools = TOOL_ORDER.filter((t) => app.cfg.tools[t] && ((app.tray[t] || 0) > 0 || (quick && mode === 'bench')));
    const go = (st, txt) => `<button class="t-go" data-act="go-${st}">${txt}</button>`;
    const count = tools.reduce((s, t) => s + (app.tray[t] || 0), 0);
    if (mode !== 'bench' && mode !== 'cabinet') {
      el.innerHTML = count ? `<span class="t-empty">في صينيتك ${count} من الأدوات.</span>${go('bench', 'ضعها على طاولة العمل')}` : mode === 'board' && app.bench.isEmpty() ? go('cabinet', 'اذهب إلى خزانة الأدوات') : '';
      return;
    }
    if (!tools.length) { el.innerHTML = mode === 'cabinet' ? '<span class="t-empty">صينيتك فارغة: انقر الأداة التي تحتاج إليها على الرف.</span>' : `<span class="t-empty">صينيتك فارغة.</span>${go('cabinet', 'خذ أدواتك من الخزانة')}`; return; }
    el.innerHTML = `<span class="t-label">${quick && mode === 'bench' ? 'درج الأدوات' : 'الصينية'}</span>` + (mode === 'cabinet' ? go('bench', 'إلى طاولة العمل') : '') + tools.map((t) => { const n = app.tray[t] || 0; return `<button class="t-item" data-tool="${t}" title="${mode === 'cabinet' ? 'أعِدها إلى الرف' : 'ضعها على الطاولة'}">${n ? `<span class="cnt">${n}</span>` : ''}<img alt="" src="${app.thumbs[t]}" draggable="false"><span>${TOOL_INFO[t].name}</span></button>`; }).join('');
  }
  bindTray() {
    const el = $('#tray'); let st = null;
    const end = () => { this.trayDrag = false; st = null; if (this._trayDirty) { this._trayDirty = false; this.renderTray(); } };
    el.addEventListener('pointerdown', (e) => { const it = e.target.closest('.t-item'); if (!it) return; this.app.audio.unlock(); st = { tool: it.dataset.tool, x: e.clientX, y: e.clientY, id: e.pointerId, dr: null, touch: e.pointerType !== 'mouse' }; this.trayDrag = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} });
    el.addEventListener('pointermove', (e) => {
      if (!st || e.pointerId !== st.id) return; const app = this.app, c = app.controls;
      if (c.mode !== 'bench') return;
      if (!st.dr && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 14 && e.clientY < st.y - 8) {
        const p = c.benchPoint(e.clientX, e.clientY, 0.02); const o = app.placeFromTray(st.tool, p ? p.x : null, p ? p.z : null);
        if (!o) { end(); return; }
        if (st.tool === 'wire') { st.done = true; return; }
        st.dr = { kind: 'comp', x: e.clientX, y: e.clientY, off: { x: 0, z: 0 }, touch: st.touch }; app.bench.dragComp = o.id; app.emit('hold', { on: true });
      }
      if (st.dr) { st.dr.x = e.clientX; st.dr.y = e.clientY; c.doDrag(st.dr, 0, 0); }
    });
    const up = (e, cancel) => {
      if (!st || e.pointerId !== st.id) return; const app = this.app, s = st;
      try { el.releasePointerCapture(e.pointerId); } catch (_) {}
      if (s.dr) app.controls.endDrag(s.dr, false);
      else if (!s.done && !cancel) { if (app.controls.mode === 'cabinet') app.untake(s.tool); else if (app.controls.mode === 'bench') { if (!app.placeFromTray(s.tool)) this.toast('خذ هذه الأداة من الخزانة أولًا.', 'info'); } }
      end(); app.canvas.focus({ preventScroll: true });
    };
    el.addEventListener('pointerup', (e) => up(e, false)); el.addEventListener('pointercancel', (e) => up(e, true));
    // تفعيل بلوحة المفاتيح (Enter/Space على عنصر الصينية)
    el.addEventListener('click', (e) => { if (e.detail !== 0) return; const it = e.target.closest('.t-item'); if (!it) return; const app = this.app; if (app.controls.mode === 'cabinet') app.untake(it.dataset.tool); else if (app.controls.mode === 'bench') { app.placeFromTray(it.dataset.tool); const nx = el.querySelector('.t-item'); if (nx) nx.focus(); else app.canvas.focus({ preventScroll: true }); } });
  }
  fly(tool) {
    if (this.app.settings.reduceMotion) return;
    const img = document.createElement('img'); img.className = 'fly'; img.src = this.app.thumbs[tool]; img.alt = '';
    img.style.left = window.innerWidth / 2 - 30 + 'px'; img.style.top = window.innerHeight * 0.42 + 'px'; document.body.appendChild(img);
    requestAnimationFrame(() => { img.style.transform = `translate(0, ${window.innerHeight * 0.42}px) scale(.5)`; img.style.opacity = '0.2'; });
    setTimeout(() => img.remove(), 560);
  }
  bindJoy() {
    const j = $('#joy'), k = j.firstElementChild; let id = null;
    const set = (e) => { const r = j.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } this.joy.x = x; this.joy.y = y; k.style.transform = `translate(${x * 2.1}rem, ${y * 2.1}rem)`; };
    const stop = () => { id = null; this.joy.x = this.joy.y = 0; k.style.transform = ''; };
    j.addEventListener('pointerdown', (e) => { id = e.pointerId; try { j.setPointerCapture(id); } catch (_) {} set(e); });
    j.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    j.addEventListener('pointerup', stop); j.addEventListener('pointercancel', stop);
  }

  // ————— شريط الأدوات السياقي —————
  renderCtx() {
    const el = $('#ctx'); if (!el) return;
    const app = this.app, b = app.bench, sel = b ? b.selection : null;
    if (!sel || !app.controls || app.controls.mode !== 'bench') { this.ctxHtml = ''; el.hidden = true; return; }
    const B = (act, label, cls = '', extra = '') => `<button data-ctx="${act}" class="${cls}" ${extra}>${label}</button>`;
    let h = '';
    if (sel.kind === 'wire') {
      const w = b.wire(sel.id); if (!w) { el.hidden = true; return; }
      h = `<span class="name">سلك توصيل</span>`;
      h += B('return', ic('back') + 'أعِد السلك', 'danger');
    } else {
      const c = b.comp(sel.id); if (!c) { el.hidden = true; return; }
      const cfg = app.cfg;
      h = `<span class="name">${TOOL_INFO[toolOf(c)].name}</span><span class="grp">`;
      if (c.type === 'battery') {
        h += B('cells-', ic('minus'), '', c.props.cells <= 1 ? 'disabled' : '') + `<span class="val">${(c.props.cells * 1.5).toFixed(1)} V</span>` + B('cells+', ic('plus'), '', c.props.cells >= cfg.maxCells ? 'disabled' : '');
        if (c.state.tripped) h += B('fuse', 'بدّل المصهر', 'warn');
        h += B('newcells', 'أعمدة جديدة');
      } else if (c.type === 'supply') {
        h += B('volts-', ic('minus'), '', c.props.volts <= 0 ? 'disabled' : '') + `<span class="val">${c.props.volts.toFixed(1)} V</span>` + B('volts+', ic('plus'), '', c.props.volts >= cfg.maxVolts ? 'disabled' : '');
        if (c.state.tripped) h += B('fuse', 'أعد ضبط الحماية', 'warn');
      } else if (c.type === 'bulb') {
        h += B('unscrew', c.state.removed ? 'ركّب المصباح' : 'فكّ المصباح') + B('newbulb', 'مصباح جديد', this.burned.has(c.id) && c.state.blown ? 'warn' : '');
      } else if (c.type === 'switch') {
        h += B('toggle', c.state.closed ? 'افتح المفتاح' : 'أغلق المفتاح');
      } else if (c.type === 'resistor') {
        h += cfg.resistors.map((o) => B('ohms', `<span dir="ltr">${o} Ω</span>`, c.props.ohms === o ? 'sel' : '', `data-v="${o}"`)).join('');
      } else if (c.type === 'sample') {
        h += Object.keys(MATERIALS).map((m) => B('mat', MATERIALS[m].name, c.props.material === m ? 'sel' : '', `data-v="${m}"`)).join('');
      }
      h += `</span><span class="grp">${B('rotl', ic('rotl'), '', 'aria-label="تدوير لليسار" title="تدوير"')}${B('rotr', ic('rotr'), '', 'aria-label="تدوير لليمين" title="تدوير"')}${B('return', ic('back') + 'أعِدها', 'danger')}</span>`;
    }
    if (h !== this.ctxHtml) { this.ctxHtml = h; el.innerHTML = h; }
    el.hidden = this.hold;
    // موضع ثابت فوق الشريط السفلي حتى لا يحجب الشريطُ الأدواتِ المجاورة على الطاولة
    const dock = $('.dock'); if (dock) el.style.bottom = dock.offsetHeight + 18 + 'px';
  }
  onCtx(d) {
    const app = this.app, b = app.bench, sel = b.selection; if (!sel) return;
    const c = sel.kind === 'comp' ? b.comp(sel.id) : null, a = d.ctx;
    if (a === 'return') app.returnSelected();
    else if (a === 'unplug') { b.detach(sel.id, sel.end); app.controls.setArmed(null); app.audio.play('unplug'); b.select({ kind: 'wire', id: sel.id }); }
    else if (!c) return;
    else if (a === 'rotl' || a === 'rotr') { b.rotate(c.id, a === 'rotl' ? 45 : -45); app.audio.play('place'); }
    else if (a === 'cells-' || a === 'cells+') { b.setProp(c.id, 'cells', c.props.cells + (a === 'cells+' ? 1 : -1)); app.audio.play('place'); }
    else if (a === 'volts-' || a === 'volts+') { b.setProp(c.id, 'volts', c.props.volts + (a === 'volts+' ? 1.5 : -1.5)); app.audio.play('ui'); }
    else if (a === 'fuse') { b.resetProtection(c.id); app.audio.play('plug'); }
    else if (a === 'newcells') { b.replaceCells(c.id); app.audio.play('place'); this.toast('وُضعت أعمدة جديدة في الحامل.', 'ok'); }
    else if (a === 'unscrew') { b.setState(c.id, 'removed', !c.state.removed); app.audio.play(c.state.removed ? 'unplug' : 'plug'); }
    else if (a === 'newbulb') { b.replaceBulb(c.id); this.burned.delete(c.id); app.audio.play('plug'); this.toast('رُكّب مصباح جديد.', 'ok'); }
    else if (a === 'toggle') { const cl = b.toggleSwitch(c.id); app.audio.play(cl ? 'switchOn' : 'switchOff'); }
    else if (a === 'ohms') { b.setProp(c.id, 'ohms', +d.v); app.audio.play('ui'); }
    else if (a === 'mat') {
      const r = app.runner; if (r.m && r.m.id === 'm3' && r.phase === 'try' && !(r.mem.pred || {})[d.v]) this.toast(`سجّل توقعك لمادة «${MATERIALS[d.v].name}» في بطاقة المهمة قبل اختبارها.`, 'warn');
      b.setProp(c.id, 'material', d.v); app.audio.play('place');
    }
    this.renderCtx(); app.canvas.focus({ preventScroll: true });
  }

  // ————— التنبيهات التعليمية —————
  refreshAlerts(res) {
    const el = $('#alerts'); if (!el) return; const b = this.app.bench, list = [];
    for (const c of b.state.comps) if ((c.type === 'battery' || c.type === 'supply') && c.state.tripped) {
      const via = this.lastShort && this.lastShort.viaAmmeter, cur = this.lastShort ? this.lastShort.current.toFixed(1) : '؟';
      list.push({ k: 'trip:' + c.id, danger: true, t: 'قصر كهربائي — فصلت الحماية الدائرة', p: (via ? 'وُصّل الأميتر بين طرفي مكوّن (على التوازي)، ومقاومته صغيرة جدًا، فصار طريقًا مختصرًا للتيار. ' : 'وجد التيار طريقًا يصل قطبي المصدر دون المرور بمصباح أو مقاومة. ') + `ارتفع التيار إلى نحو ${cur} أمبير؛ في الواقع يسخن السلك والبطارية بشدة، ولذلك فصل ${c.type === 'battery' ? 'المصهر' : 'قاطع الحماية'} الدائرة. أزل سبب القصر، ثم أعد ضبط الحماية.`, act: 'fuse', id: c.id, label: c.type === 'battery' ? 'بدّل المصهر' : 'أعد ضبط الحماية' });
    }
    for (const d of res.diags) {
      if (d.code === 'ammeter_parallel' && !res.short) list.push({ k: 'ap:' + d.id, t: 'الأميتر موصَّل على التوازي', p: 'مقاومة الأميتر صغيرة جدًا؛ إذا وُصّل بين طرفي مكوّن صار طريقًا مختصرًا للتيار (قصرًا). الأميتر يوصَّل على التوالي: افتح المسار وأدخل الجهاز فيه.' });
      if (d.code === 'voltmeter_series') list.push({ k: 'vs:' + d.id, t: 'الفولتميتر موصَّل على التوالي', p: 'مقاومة الفولتميتر كبيرة جدًا، فلا يكاد يمر تيار ولا يضيء المصباح، وتظهر على الجهاز قراءة قريبة من جهد المصدر. الفولتميتر يوصَّل على التوازي بين طرفي المكوّن.' });
      if (d.code === 'meter_reversed') list.push({ k: 'rev:' + d.id, t: 'قراءة سالبة: القطبية معكوسة', p: 'التيار يدخل الجهاز من منفذه الأسود. بدّل موضعي القابسين ليدخل من المنفذ الأحمر (+).' });
      if (d.code === 'bulb_over') list.push({ k: 'over:' + d.id, t: 'جهد زائد على المصباح', p: 'الجهد على المصباح أعلى كثيرًا من قيمته الاسمية' + (this.app.cfg.burnout ? '، وقد يحترق فتيله' : '') + '. قلّل جهد المصدر أو استعمل مصباح 6 فولت.' });
    }
    for (const id of this.burned) { const c = b.comp(id); if (c && c.state.blown) list.push({ k: 'burn:' + id, danger: true, t: 'احترق فتيل المصباح', p: 'تجاوزت القدرة ما يتحمله الفتيل فانقطع، وأصبحت الدائرة مفتوحة عند المصباح. حدّد المصباح واضغط «مصباح جديد»، وخفّض الجهد قبل ذلك.' }); else this.burned.delete(id); }
    const keys = new Set(list.map((a) => a.k)); for (const k of [...this.dismissed]) if (!keys.has(k)) this.dismissed.delete(k);
    const show = list.filter((a) => !this.dismissed.has(a.k)).slice(0, 2);
    const html = show.map((a) => `<div class="alert ${a.danger ? 'danger' : ''}" role="alert"><b>${a.t}</b><button class="x" data-alert="x" data-k="${a.k}" aria-label="إخفاء">${ic('x')}</button><p>${a.p}</p>${a.act ? `<button class="btn small primary act" data-alert="${a.act}" data-id="${a.id}" data-k="${a.k}">${a.label}</button>` : ''}</div>`).join('');
    if (html !== this._alerts) { this._alerts = html; el.innerHTML = html; this.renderChip(); }
  }
  onAlert(d) {
    if (d.alert === 'x') this.dismissed.add(d.k);
    else if (d.alert === 'fuse') { this.app.bench.resetProtection(d.id); this.app.audio.play('plug'); }
    this.refreshAlerts(this.app.bench.res); this.app.canvas.focus({ preventScroll: true });
  }

  // ————— عناصر تتبع المشهد —————
  update() {
    const app = this.app, c = app.controls; if (!c || this.el.hud.hidden) return;
    const mode = c.mode;
    for (const k of ['board', 'cabinet', 'bench']) {
      const el = this.anch[k]; if (mode !== 'explore') { el.hidden = true; continue; }
      const s = c.screenOf(app.room.stations[k].anchor); el.hidden = s.behind || s.x < 40 || s.x > innerWidth - 40 || s.y < 60 || s.y > innerHeight - 120;
      if (!el.hidden) { el.style.left = s.x + 'px'; el.style.top = s.y + 'px'; }
    }
    const ring = this.anch.cabring; ring.hidden = !(mode === 'cabinet' && this.cabKb);
    if (!ring.hidden) { const pk = c.cellPicks[c.cabFocus]; const s = c.screenOf(pk.position); ring.style.left = s.x + 'px'; ring.style.top = s.y + 'px'; }
    // قراءات مكبّرة فوق أجهزة القياس
    const b = app.bench, want = mode === 'bench' && app.settings.bigReadouts, seen = new Set();
    if (want) for (const cp of b.state.comps) {
      if (cp.type !== 'ammeter' && cp.type !== 'voltmeter') continue;
      seen.add(cp.id); let el = this.readouts.get(cp.id);
      if (!el) { el = document.createElement('div'); el.className = 'anchor readout'; $('#anchors').appendChild(el); this.readouts.set(cp.id, el); }
      const v = b.views.get(cp.id), r = b.res.comp[cp.id]; if (!v || !r) continue;
      const s = c.screenOf(v.group.localToWorld(this.v3.copy(v.readoutPos)));
      el.style.left = s.x + 'px'; el.style.top = s.y + 'px';
      const txt = cp.type === 'ammeter' ? fmtA(r.reading) + ' A' : fmtV(r.reading) + ' V';
      if (el.textContent !== txt) el.textContent = txt; el.classList.toggle('neg', r.reading < -0.004);
    }
    for (const [id, el] of this.readouts) if (!seen.has(id)) { el.remove(); this.readouts.delete(id); }
  }

  // ————— رسائل ونوافذ —————
  toast(msg, kind = 'info', ms = 3400) {
    const t = document.createElement('div'); t.className = 'toast ' + kind; t.textContent = msg; this.el.toasts.appendChild(t);
    while (this.el.toasts.children.length > 3) this.el.toasts.firstChild.remove();
    setTimeout(() => t.remove(), ms);
  }
  openModal(html, narrow, onAct) {
    this.modalOpen = true; this.modalAct = onAct || null; this.app.controls && this.app.controls.keys.clear();
    this.el.modal.innerHTML = `<div class="sheet ${narrow ? 'narrow' : ''}" role="dialog" aria-modal="true">${html}</div>`; this.el.modal.hidden = false;
    const f = this.el.modal.querySelector('.p-body button, .p-body input, .p-body select, .foot button, .x'); if (f) f.focus({ preventScroll: true });
  }
  closeModal() { this.modalOpen = false; this.modalAct = null; this.el.modal.hidden = true; this.el.modal.innerHTML = ''; if (this.onModalClose) { const f = this.onModalClose; this.onModalClose = null; f(); } this.app.canvas.focus({ preventScroll: true }); }
  confirm(title, text, yes, fn) {
    this.openModal(`<div class="p-head"><div><h2>${title}</h2></div><button class="x" data-act="close-modal" aria-label="إغلاق">${ic('x')}</button></div><div class="p-body"><p>${text}</p></div><div class="foot"><button class="btn primary" data-act="yes">${yes}</button><button class="btn" data-act="close-modal">إلغاء</button></div>`, true, (act) => { if (act === 'yes') { this.closeModal(); fn(); } });
  }
  fullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else { const p = document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => this.toast('ملء الشاشة غير متاح في هذه النافذة. جرّب مفتاح F11 أو افتح المعمل في تبويب مستقل.', 'warn')); }
    } catch (e) { this.toast('ملء الشاشة غير متاح في هذه النافذة.', 'warn'); }
  }
}
