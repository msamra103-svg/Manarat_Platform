// المعمل الافتراضي — الكهرباء. نقطة الدخول: التحميل التدريجي، حلقة الرسم، وربط الوحدات.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { initMaterials, M, textTex, FONT, WIRE_COLORS } from './gfx/textures.js';
import { buildRoom, BENCH, CAB, ROOM } from './gfx/room.js';
import { buildDisplay, TOOL_INFO, TOOL_ORDER, toolOf } from './gfx/models.js';
import { WireView } from './gfx/wires.js';
import { Bench } from './lab/bench.js';
import { Controls } from './lab/controls.js';
import { Boy } from './lab/boy.js';
import { EXPERIMENTS, experimentById } from './core/experiments.js';
import { MissionRunner, MISSIONS, missionById } from './lab/missions.js';
import { LabAudio } from './core/audio.js';
import { loadStore, saveStore, clearStore, DEFAULT_CFG } from './core/store.js';
import { UI } from './ui/ui.js';
import { isSource, sourceEmf, MATERIALS, fmtA, fmtV } from './engine/circuit.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const LEVEL_AR = { off: 'مطفأ', glow: 'توهج خافت جدًا', dim: 'إضاءة ضعيفة', normal: 'مضيء', over: 'إضاءة شديدة (جهد زائد)' };

class App {
  constructor() {
    this.h = {}; this.store = loadStore(); this.settings = this.store.settings; this.cfg = this.store.cfg;
    this.tray = {}; this.thumbs = {}; this.mode = 'free'; this.fps = { n: 0, acc: 0, checked: false };
    this.canvas = document.getElementById('scene');
    this.audio = new LabAudio(this.settings);
  }
  on(e, f) { (this.h[e] = this.h[e] || []).push(f); }
  emit(e, d) { const l = this.h[e]; if (l) for (const f of l.slice()) { try { f(d); } catch (err) { console.error('[lab]', e, err); } } }
  save() { saveStore(this.store); }
  toast(m, k) { this.ui.toast(m, k); }

  async boot() {
    this.ui = new UI(this);
    if (new URLSearchParams(location.search).get('platform') === '1' && window.parent !== window) {
      window.LAB_PARENT_ORIGIN = location.origin;
    }
    const step = async (p, label) => { this.ui.progress(p, label); await nextFrame(); await nextFrame(); };
    await step(0.06, 'تحميل الخطوط العربية…');
    try { await Promise.all(['400', '500', '600', '700'].map((w) => document.fonts.load(`${w} 24px "IBM Plex Sans Arabic"`, 'معمل الكهرباء A1 Ω'))); } catch (e) {}
    await step(0.16, 'تهيئة المحرك الرسومي…');
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch (e) { this.ui.unsupported(); this.bridge('school-lab-unavailable', {}); return; }
    const r = this.renderer;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02;
    r.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ui.toast('توقف المحرك الرسومي مؤقتًا. أعد تحميل الصفحة إن لم يعد المشهد.', 'warn'); });
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0xdfe6ea);
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.03, 40);
    await step(0.3, 'تجهيز الخامات…');
    initMaterials();
    await step(0.44, 'بناء المعمل…');
    this.room = buildRoom(this.scene);
    await step(0.6, 'ضبط الإضاءة والانعكاسات…');
    this.buildEnvironment();
    await step(0.72, 'ترتيب خزانة الأدوات…');
    this.buildCabinet();
    await step(0.82, 'تصوير الأدوات…');
    this.buildThumbs();
    await step(0.92, 'تجهيز طاولة العمل…');
    this.bench = new Bench(this);
    this.controls = new Controls(this);
    this.controls.hot = this.hot; this.controls.cellPicks = this.cellPicks;
    this.boy = new Boy(this); if (this.settings.showBoy) this.boy.setShown(true);
    this.on('boy', () => { const c = this.controls; if (c.mode !== 'title') { c.orb = c.defaultOrbit(); if (c.mode === 'explore' && c.boyOn) { c.ex.x = this.boy.pos.x; c.ex.z = this.boy.pos.z; } } });
    this.runner = new MissionRunner(this);
    this.wire();
    this.resize(); window.addEventListener('resize', () => this.resize());
    this.setQuality(this.settings.quality);
    this.room.setBoard({ title: 'مرحبًا بك في معمل الكهرباء', brief: 'اختر تجربة من القائمة، أو ادخل في وضع الاستكشاف الحر لتبني دوائرك بنفسك.', tag: '' });
    this.last = performance.now();
    r.setAnimationLoop(() => this.frame());
    await step(1, 'المعمل جاهز');
    this.applyExternalConfig();
    this.ui.ready();
    this.bridge('school-lab-ready', { version: '1.2.0', experiments: EXPERIMENTS.filter((e) => e.ready).map((e) => e.id), missions: MISSIONS.map((m) => m.id) });
  }

  // إعدادات تمررها المنصة المستضيفة (اختياري): window.LAB_CONFIG أو معاملات الرابط ?mission=m3&mode=guided&group=1
  applyExternalConfig() {
    const ext = window.LAB_CONFIG || {}; let q; try { q = new URLSearchParams(location.search); } catch (e) { q = new URLSearchParams(''); }
    if (ext.parentOrigin) window.LAB_PARENT_ORIGIN = ext.parentOrigin;
    if (ext.cfg && typeof ext.cfg === 'object') for (const k of Object.keys(ext.cfg)) if (k in DEFAULT_CFG) this.cfg[k] = ext.cfg[k];
    if (q.get('group') === '1') this.cfg.groupMode = true;
    const boy = typeof ext.showBoy === 'boolean' ? ext.showBoy : q.get('boy') === '0' ? false : q.get('boy') === '1' ? true : null;
    if (boy !== null) { this.settings.showBoy = boy; if (this.boy) this.boy.setShown(boy); }
    document.documentElement.classList.toggle('group', !!this.cfg.groupMode);
    const m = ext.mission || q.get('mission'), mode = ext.mode || q.get('mode');
    if (m && missionById(m) && this.cfg.missions[m]) this.ui.pick.mission = m;
    if (['missions', 'guided', 'free'].includes(mode)) this.ui.pick.mode = mode;
    // فتح تجربة بعينها مباشرة (exp=electricity) أو عند تحديد مهمة؛ وإلا تبدأ الصفحة من قائمة التجارب
    const ex = ext.experiment || q.get('exp'); if ((ex && experimentById(ex) && experimentById(ex).ready) || m) { this.ui.exp = ex && experimentById(ex) ? ex : 'electricity'; this.ui.view = 'exp'; }
  }

  // بيئة الانعكاس تُلتقط من غرفة المعمل نفسها ليتطابق لمعان الزجاج والمعدن مع المكان
  buildEnvironment() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    this.scene.position.set(0, -1.35, -0.2); this.scene.updateMatrixWorld(true);
    const rt = pm.fromScene(this.scene, 0.035, 0.1, 30);
    this.scene.position.set(0, 0, 0); this.scene.updateMatrixWorld(true);
    this.scene.environment = rt.texture; this.scene.environmentIntensity = 0.32;
    pm.dispose();
  }

  buildCabinet() {
    this.cellPicks = []; this.cabItems = {}; this.hot = [];
    const g = new THREE.Group(); this.scene.add(g); this.cabGroup = g;
    TOOL_ORDER.forEach((tool, i) => {
      const cell = this.room.cells[i]; const holder = new THREE.Group(); holder.position.copy(cell.pos); holder.rotation.y = -Math.PI / 2; g.add(holder);
      if (tool === 'wire') {
        ['red', 'black', 'blue', 'yellow', 'green'].forEach((c, k) => {
          const m = new THREE.MeshStandardMaterial({ color: WIRE_COLORS[c], roughness: 0.55 });
          const t = new THREE.Mesh(new THREE.TorusGeometry(0.05 - k * 0.002, 0.0034, 8, 40), m); t.rotation.x = Math.PI / 2; t.position.set((k - 2) * 0.004, 0.006 + k * 0.0072, (k % 2) * 0.006); t.castShadow = true; holder.add(t);
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.026, 12), m); p.rotation.z = Math.PI / 2; p.position.set(-0.07 + k * 0.035, 0.008, 0.085); p.castShadow = true; holder.add(p);
          const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.012, 8), M.steel); pin.rotation.z = Math.PI / 2; pin.position.set(-0.07 + k * 0.035 + 0.019, 0.008, 0.085); holder.add(pin);
        });
      } else {
        const v = buildDisplay(tool); holder.add(v.group);
        if (tool === 'battery' || tool === 'bulb3' || tool === 'switch') { const v2 = buildDisplay(tool); v2.group.position.set(tool === 'battery' ? 0 : 0.02, 0, -0.105); v2.group.rotation.y = 0.12; holder.add(v2.group); }
      }
      this.cabItems[tool] = holder;
      // لوحات الأسماء غير متأثرة بالإضاءة لتبقى مقروءة حتى تحت ضوء الشمس المباشر
      const label = new THREE.Mesh(new THREE.PlaneGeometry(0.29, 0.062), new THREE.MeshBasicMaterial({ map: textTex([{ t: TOOL_INFO[tool].plural, size: 54, weight: 700, color: '#0c2029' }], { w: 512, h: 110, bg: '#ece9df', radius: 14, border: '#12303A', borderW: 5 }), toneMapped: false }));
      label.position.copy(cell.labelPos); label.rotation.y = -Math.PI / 2; g.add(label);
      const pick = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.34, 0.325), M.pick); pick.position.set(cell.pos.x, cell.pos.y + 0.12, cell.pos.z); pick.userData.tool = tool; g.add(pick); this.cellPicks.push(pick);
    });
    // مناطق النقر في وضع التجول
    const hot = (name, w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), M.pick); m.position.set(x, y, z); m.userData.hot = name; this.scene.add(m); this.hot.push(m); };
    hot('cabinet', 0.7, 2.3, CAB.w, CAB.x, 1.15, CAB.z);
    hot('bench', BENCH.w, 0.5, BENCH.d, BENCH.x, BENCH.top + 0.15, BENCH.z);
    hot('board', 2.5, 1.5, 0.2, 0.2, 1.6, -ROOM.D / 2 + 0.1);
  }
  refreshCabinet() { for (const t of TOOL_ORDER) this.cabItems[t].visible = !!this.cfg.tools[t]; }

  buildThumbs() {
    const r = this.renderer, sc = new THREE.Scene(); sc.environment = this.scene.environment; sc.environmentIntensity = 0.9;
    sc.add(new THREE.HemisphereLight(0xffffff, 0xb0b0b0, 1.6)); const dl = new THREE.DirectionalLight(0xffffff, 2.4); dl.position.set(0.4, 1, 0.6); sc.add(dl);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 5), size = 168;
    const prev = r.getPixelRatio(); r.setPixelRatio(1); r.setSize(size, size, false);
    const c2 = document.createElement('canvas'); c2.width = c2.height = size; const g2 = c2.getContext('2d');
    for (const tool of TOOL_ORDER) {
      let obj, rad = 0.1, hgt = 0.05, wv = null;
      if (tool === 'wire') { obj = new THREE.Group(); wv = new WireView({ id: 'thumb', color: 'red' }, obj, 1); wv.update([{ pos: new THREE.Vector3(-0.055, 0, 0.02), attached: false, tableY: 0 }, { pos: new THREE.Vector3(0.055, 0, -0.02), attached: false, tableY: 0 }]); rad = 0.085; hgt = 0.01; }
      else { const v = buildDisplay(tool); obj = v.group; v.blob.visible = false; rad = Math.max(v.size[0], v.size[2]) * 0.62; hgt = v.size[1] * 0.5; }
      sc.add(obj);
      const d = rad / Math.tan((15 * Math.PI) / 180) * 1.12;
      cam.position.set(d * 0.32, hgt + d * 0.62, d * 0.72); cam.lookAt(0, hgt * 0.8, 0);
      r.setClearColor(0x000000, 0); r.clear(); r.render(sc, cam);
      g2.clearRect(0, 0, size, size); g2.drawImage(r.domElement, 0, 0, size, size);
      this.thumbs[tool] = c2.toDataURL('image/png');
      sc.remove(obj); if (wv) wv.dispose();
    }
    r.setPixelRatio(prev);
  }

  // ————— الجودة والأداء —————
  setQuality(q) {
    this.settings.quality = q;
    const level = q === 'auto' ? (this.autoLevel || 'medium') : q; this.level = level;
    const dpr = window.devicePixelRatio || 1, r = this.renderer, room = this.room;
    r.setPixelRatio(level === 'low' ? Math.min(dpr, 1) : level === 'medium' ? Math.min(dpr, 1.5) : Math.min(dpr, 2));
    const setMap = (l, s) => { if (l.shadow.mapSize.x !== s) { l.shadow.mapSize.set(s, s); if (l.shadow.map) { l.shadow.map.dispose(); l.shadow.map = null; } } };
    room.sun.castShadow = level !== 'low'; setMap(room.sun, level === 'high' ? 2048 : 1024);
    setMap(room.benchLight, level === 'low' ? 1024 : 2048);
    r.shadowMap.needsUpdate = true;
    this.useBloom = level === 'high';
    this.resize();
  }
  resize() {
    const w = window.innerWidth, h = window.innerHeight, r = this.renderer; if (!r) return;
    r.setSize(w, h, false); this.camera.aspect = w / h;
    this.camera.fov = w / h < 1 ? Math.min(92, (2 * Math.atan(Math.tan((64 * Math.PI) / 360) / (w / h)) * 180) / Math.PI) : 58;
    this.camera.updateProjectionMatrix();
    if (this.useBloom) {
      const pr = r.getPixelRatio();
      if (!this.composer) {
        const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 });
        this.composer = new EffectComposer(r, rt);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.2, 0.45, 1.9); this.composer.addPass(this.bloom);
        this.composer.addPass(new OutputPass());
      }
      this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    }
    this.emit('resize');
  }
  frame() {
    const now = performance.now(); let dt = (now - this.last) / 1000; this.last = now;
    if (document.hidden) return;
    const raw = dt; dt = Math.min(dt, 0.05);
    this.controls.update(dt, Math.min(raw, 0.3)); this.bench.update(dt, Math.min(raw, 0.3)); this.boy.update(dt); this.room.update(dt); this.ui.update(dt);
    this.applyViewOffset(dt);
    if (this.useBloom && this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    // قياس تلقائي للأداء: يخفّض الجودة أو يرفعها مرة واحدة
    if (this.settings.quality === 'auto' && !this.fps.checked && this.controls.mode !== 'title') {
      this.fps.n++; if (this.fps.n > 20) this.fps.acc += raw;
      if (this.fps.n >= 110) {
        const avg = this.fps.acc / 90; this.fps.checked = true;
        const lv = avg > 0.04 ? 'low' : avg < 0.0185 ? 'high' : 'medium';
        if (lv !== this.level) { this.autoLevel = lv; this.setQuality('auto'); this.emit('quality', lv); }
      }
    }
  }

  // عند فتح لوحة جانبية يُزاح مركز المشهد ليبقى موضع العمل ظاهرًا في المساحة الحرة
  applyViewOffset(dt) {
    const w = window.innerWidth, h = window.innerHeight, m = this.controls.mode === 'moving' ? this.controls.tween.name : this.controls.mode;
    let off = 0;
    if (w >= 760 && (m === 'bench' || m === 'board' || m === 'cabinet')) off = this.ui.panelShift();
    this.viewOff = (this.viewOff || 0) + (off - (this.viewOff || 0)) * (this.settings.reduceMotion ? 1 : Math.min(1, dt * 7));
    if (Math.abs(this.viewOff) > 0.5) this.camera.setViewOffset(w, h, this.viewOff, 0, w, h); else if (this.camera.view && this.camera.view.enabled) this.camera.clearViewOffset();
  }

  // ————— ربط الأحداث —————
  wire() {
    this.on('short', (i) => { this.audio.play('trip'); this.note('event', `قصر كهربائي: ارتفع التيار إلى نحو ${i.current.toFixed(1)} أمبير ففصل مصهر الحماية.`); });
    this.on('burn', () => { this.audio.play('burn'); this.note('event', 'احترق فتيل مصباح لأن الجهد عليه تجاوز قيمته الاسمية كثيرًا.'); });
    this.on('sim', (res) => { if (res.short && !this._buzz) { this._buzz = true; this.audio.play('buzz'); } if (!res.short) this._buzz = false; });
    this.on('sampleTested', (s) => this.note('event', `اختبار ${MATERIALS[s.material].name}: ${s.lit ? (s.level === 'dim' ? 'أضاء المصباح بإضاءة ضعيفة' : 'أضاء المصباح') : 'لم يضئ المصباح'}.`));
    this.on('change', () => this.autosave());
  }
  autosave() { clearTimeout(this._sv); this._sv = setTimeout(() => this.save(), 600); }

  teacherClamp(c) {
    const cfg = this.cfg;
    if (c.type === 'battery') c.props.cells = Math.max(1, Math.min(cfg.maxCells, c.props.cells || 1));
    if (c.type === 'supply') c.props.volts = Math.max(0, Math.min(cfg.maxVolts, Math.round((c.props.volts || 0) * 2) / 2));
    if (c.type === 'resistor' && !cfg.resistors.includes(c.props.ohms)) c.props.ohms = cfg.resistors[Math.min(1, cfg.resistors.length - 1)] || 10;
  }

  // ————— الجلسة والتنقل —————
  startSession(mode, missionId) {
    this.mode = mode; this.audio.unlock();
    this.tray = {}; this.bench.reset(); this.bench.flow = false;
    this.controls.orb = this.controls.defaultOrbit();
    this.refreshCabinet();
    this.runner.start(mode === 'free' ? null : missionId, mode);
    const m = this.runner.m;
    this.updateBoard();
    this.emit('tray'); this.emit('session', { mode, mission: m ? m.id : null });
    if (m) this.controls.goTo('board'); else this.controls.goTo('explore', { from: this.controls.boyOn ? { x: 1.45, z: 1.15, yaw: 0.72, pitch: -0.1 } : { x: 2.3, z: 2.3, yaw: 0.72, pitch: -0.14 } });
    this.bridge('school-lab-progress', { event: 'start', experiment: 'electricity', mode, mission: m ? m.id : null });
  }
  updateBoard() {
    const v = this.runner.view;
    if (!this.runner.m) this.room.setBoard({ title: 'استكشاف حر', brief: 'خذ ما تشاء من خزانة الأدوات، وابنِ دوائرك على طاولة العمل. جرّب، وغيّر التوصيلات، وسجّل ما تلاحظه في دفتر المختبر.', tag: 'وضع الاستكشاف' });
    else this.room.setBoard({ title: v.title, brief: v.brief, goals: v.goals, tag: `التجربة ${MISSIONS.findIndex((x) => x.id === v.id) + 1}` });
  }
  goStation(name) { if (this.controls.mode === 'title') return; this.controls.goTo(name); }
  exitToTitle() { this.save(); this.controls.cancelDrag(); this.controls.mode = 'title'; this.bench.select(null); this.emit('mode', { mode: 'title' }); }

  // ————— الأدوات —————
  takeTool(tool) {
    if (!this.cfg.tools[tool]) { this.toast('هذه الأداة غير متاحة في إعدادات المعلم.', 'warn'); return; }
    this.tray[tool] = (this.tray[tool] || 0) + 1; this.audio.play('pick'); this.emit('tray', { added: tool });
  }
  untake(tool) { if (this.tray[tool] > 0) { this.tray[tool]--; this.audio.play('place'); this.emit('tray'); } }
  placeFromTray(tool, x, z) {
    const quick = this.cfg.quickDrawer || this.cfg.groupMode;
    if (!this.cfg.tools[tool]) return null;
    if (!(this.tray[tool] > 0) && !quick && tool !== 'wire') return null;
    if (this.tray[tool] > 0) this.tray[tool]--;
    const o = tool === 'wire' ? this.bench.addWire(null, x, z) : this.bench.addComponent(tool, x, z);
    this.audio.play('place'); this.emit('tray');
    if (tool !== 'wire') this.bench.select({ kind: 'comp', id: o.id });
    return o;
  }
  returnSelected() {
    const s = this.bench.selection; if (!s) return;
    if (s.kind === 'comp') { const c = this.bench.comp(s.id); if (!c) return; const t = toolOf(c); this.bench.removeComponent(s.id); this.tray[t] = (this.tray[t] || 0) + 1; }
    else { this.controls.setArmed(null); this.bench.removeWire(s.id); }
    this.audio.play('pick'); this.emit('tray');
  }
  toggleFlow() { this.bench.flow = !this.bench.flow; this.emit('flow', this.bench.flow); if (this.bench.flow && !this._flowTold) { this._flowTold = true; this.toast('مسار التيار تمثيل توضيحي: في المعمل الحقيقي لا يُرى التيار، بل يُستدل عليه بآثاره.', 'info', 5200); } }
  undo() { if (!this.bench.undo()) this.toast('لا توجد خطوة سابقة للتراجع عنها.', 'info'); else this.audio.play('ui'); }
  redo() { if (this.bench.redo()) this.audio.play('ui'); }
  restart() {
    const m = this.runner.m, mode = this.mode;
    this.bench.reset(); this.tray = {}; this.runner.start(m ? m.id : null, mode); this.updateBoard(); this.emit('tray'); this.toast('أُعيدت التجربة من بدايتها.', 'info');
  }

  // ————— دفتر المختبر —————
  note(kind, text) { this.store.notebook.push({ t: Date.now(), kind, text, mission: this.runner && this.runner.m ? this.runner.m.id : null }); this.emit('notebook'); this.autosave(); }
  recordMeasurement() {
    const b = this.bench, res = b.res, st = b.state;
    if (!st.comps.length) { this.toast('لا توجد دائرة على الطاولة لتسجيل قراءتها.', 'info'); return; }
    const e = { t: Date.now(), kind: 'measure', mission: this.runner.m ? this.runner.m.id : null, src: [], amm: [], volt: [], bulbs: [], sw: [], ohms: [], mats: [] };
    for (const c of st.comps) {
      const r = res.comp[c.id];
      if (isSource(c)) e.src.push(c.state.tripped ? 0 : +sourceEmf(c).toFixed(1));
      else if (c.type === 'ammeter') e.amm.push(+fmtA(r.reading));
      else if (c.type === 'voltmeter') e.volt.push(+fmtV(r.reading));
      else if (c.type === 'bulb') e.bulbs.push(c.state.blown ? 'محترق' : c.state.removed ? 'مفكوك' : LEVEL_AR[r.level]);
      else if (c.type === 'switch') e.sw.push(c.state.closed ? 'مغلق' : 'مفتوح');
      else if (c.type === 'resistor') e.ohms.push(c.props.ohms);
      else if (c.type === 'sample') e.mats.push(MATERIALS[c.props.material].name);
    }
    this.store.notebook.push(e); this.audio.play('record');
    this.emit('action', { type: 'record', entry: e }); this.emit('notebook'); this.autosave();
    this.toast('سُجّلت القراءة في دفتر المختبر.', 'ok');
  }

  onMissionDone(m, result, ans) {
    const s = result.stats;
    this.store.progress[m.id] = { done: true, at: Date.now(), time: s.time, steps: s.steps, attempts: s.attempts, hints: s.hints, measures: s.measures, shorts: s.shorts, got: result.understanding.got, total: result.understanding.total, mode: this.mode };
    this.store.log.push({ at: Date.now(), mission: m.id, mode: this.mode, time: s.time, steps: s.steps, attempts: s.attempts, hints: s.hints, measures: s.measures, shorts: s.shorts, got: result.understanding.got, total: result.understanding.total, predict: ans.predict, explain: ans.explain, diag: ans.diag });
    this.note('event', `اكتملت تجربة «${m.title}»: الأداء العملي مكتمل، الفهم ${result.understanding.got} من ${result.understanding.total}.`);
    this.save();
    this.bridge('school-lab-complete', { experiment: 'electricity', mission: m.id, mode: this.mode, practical: true, understanding: result.understanding, stats: s });
  }
  resetData() { clearStore(); this.store = loadStore(); this.settings = this.store.settings; this.cfg = this.store.cfg; this.audio.s = this.settings; this.audio.apply(); this.emit('notebook'); }

  // ————— جسر الدمج مع المنصة (معطّل ما لم تحدد المنصة أصلها) —————
  bridge(type, payload) {
    const origin = window.LAB_PARENT_ORIGIN;
    if (!origin || window.parent === window) return;
    try { window.parent.postMessage(Object.assign({ type, source: 'abu-ubaida-virtual-lab' }, payload), origin); } catch (e) {}
  }
}

const app = new App();
window.__lab = app;
app.boot().catch((e) => { console.error(e); const el = document.getElementById('load-label'); if (el) el.textContent = 'تعذّر تشغيل المعمل. أعد تحميل الصفحة للمحاولة مجددًا.'; app.bridge('school-lab-error', {}); });
export { app, MISSIONS, missionById, DEFAULT_CFG, LEVEL_AR };
