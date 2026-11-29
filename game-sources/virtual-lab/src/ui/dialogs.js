// النوافذ: لوحة المعلم، الإعدادات، عن المعمل.
import { MISSIONS, FAULTS, missionById } from '../lab/missions.js';
import { TOOL_INFO, TOOL_ORDER } from '../gfx/models.js';
import { DEFAULT_CFG, STORE_KEY } from '../core/store.js';
import { K, BULBS } from '../engine/circuit.js';
import { ic, esc } from './ui.js';

const head = (t, s = '') => `<div class="p-head"><div>${s ? `<small>${s}</small>` : ''}<h2>${t}</h2></div><button class="x" data-act="close-modal" aria-label="إغلاق">${ic('x')}</button></div>`;
const check = (label, attr, on) => `<label class="check"><input type="checkbox" ${attr} ${on ? 'checked' : ''}><span>${label}</span></label>`;
const select = (attr, opts, val) => `<select ${attr}>${opts.map(([v, t]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function teacherModal(ui, tab) {
  const app = ui.app, cfg = app.cfg; tab = tab || ui._ttab || 'exp'; ui._ttab = tab;
  const tabs = [['exp', 'التجارب والأدوات'], ['val', 'القيم والإرشاد'], ['q', 'الأسئلة الختامية'], ['sum', 'ملخص الأداء'], ['data', 'البيانات والدمج']];
  let body = '';
  if (tab === 'exp') {
    body = `<fieldset><legend>التجارب المتاحة للطلاب</legend><div class="checks">${MISSIONS.map((m, i) => check(`${i + 1}. ${m.title}`, `data-cfg="missions.${m.id}"`, cfg.missions[m.id])).join('')}</div></fieldset>
      <fieldset><legend>الأدوات المتاحة في الخزانة</legend><div class="checks">${TOOL_ORDER.map((t) => check(TOOL_INFO[t].name, `data-cfg="tools.${t}"`, cfg.tools[t])).join('')}</div></fieldset>
      <fieldset><legend>تجربة «مهندس الأعطال»</legend><label class="field"><span>العطل المخفي في الدائرة</span>${select('data-cfg="fault"', [['random', 'عشوائي في كل مرة']].concat(Object.keys(FAULTS).map((k) => [k, FAULTS[k].name])), cfg.fault)}</label></fieldset>
      <fieldset><legend>نمط الاستخدام</legend><div class="checks">${check('جماعي على السبورة التفاعلية (واجهة أكبر ودرج أدوات عند الطاولة)', 'data-cfg="groupMode"', cfg.groupMode)}${check('درج أدوات سريع عند الطاولة في النمط الفردي', 'data-cfg="quickDrawer"', cfg.quickDrawer)}</div><p class="muted">في النمط الفردي يأخذ الطالب أدواته من الخزانة. في النمط الجماعي تظهر كل الأدوات المتاحة عند الطاولة مباشرة لتوفير وقت الحصة.</p></fieldset>`;
  } else if (tab === 'val') {
    body = `<fieldset><legend>القيم المسموح بها للمكوّنات</legend>
        <label class="field"><span>أقصى عدد أعمدة في حامل البطاريات</span>${select('data-cfg="maxCells" data-num', [1, 2, 3, 4].map((n) => [n, `${n} (${(n * 1.5).toFixed(1)} فولت)`]), cfg.maxCells)}</label>
        <label class="field"><span>أقصى جهد لمصدر التيار المستمر</span>${select('data-cfg="maxVolts" data-num', [3, 4.5, 6, 9, 12].map((n) => [n, `${n} فولت`]), cfg.maxVolts)}</label>
        <div class="field" style="grid-template-columns:1fr"><span>قيم المقاومات المتاحة (أوم)</span><div class="checks">${[5, 10, 20, 50, 100].map((r) => check(`${r} Ω`, `data-res="${r}"`, cfg.resistors.includes(r))).join('')}</div></div>
        <div class="checks">${check('احتراق فتيل المصباح عند جهد زائد كبير (واقعية أعلى)', 'data-cfg="burnout"', cfg.burnout)}</div></fieldset>
      <fieldset><legend>مستوى الإرشاد</legend><label class="field"><span>المساعدة المتاحة للطالب</span>${select('data-cfg="guidance"', [['none', 'بدون تلميحات'], ['request', 'تلميحات متدرجة عند الطلب'], ['steps', 'تلميحات + وضع الإرشاد خطوة بخطوة']], cfg.guidance === 'steps' ? 'steps' : cfg.guidance)}</label></fieldset>
      <fieldset><legend>شروط إكمال المهمة</legend><div class="checks">${check('إلزام تحدي «توقّع، ثم جرّب، ثم فسّر»', 'data-cfg="requirePOE"', cfg.requirePOE)}${check('إلزام الأسئلة الختامية', 'data-cfg="requireClosing"', cfg.requireClosing)}</div>
        <label class="field"><span>عدد القراءات المطلوبة في تجارب القياس</span>${select('data-cfg="minMeasures" data-num', [2, 3, 4, 5].map((n) => [n, n]), cfg.minMeasures)}</label>
        <label class="field"><span>عدد المواد المطلوب اختبارها</span>${select('data-cfg="minSamples" data-num', [4, 5, 6, 7, 8].map((n) => [n, n]), cfg.minSamples)}</label></fieldset>`;
  } else if (tab === 'q') {
    const qm = ui._qm && missionById(ui._qm) ? ui._qm : 'm1'; ui._qm = qm;
    const list = cfg.questions[qm] && cfg.questions[qm].length ? cfg.questions[qm] : missionById(qm).closing;
    const custom = !!(cfg.questions[qm] && cfg.questions[qm].length);
    body = `<label class="field"><span>التجربة</span>${select('data-qm', MISSIONS.map((m, i) => [m.id, `${i + 1}. ${m.title}`]), qm)}</label>
      <p class="muted">${custom ? 'هذه أسئلتك المعدّلة لهذه التجربة.' : 'هذه الأسئلة الافتراضية. عدّل أي حقل لتصبح أسئلتك الخاصة.'} حدّد الإجابة الصحيحة بالدائرة بجانبها؛ يتغير ترتيب عرض الخيارات للطالب تلقائيًا.</p>
      ${list.map((q, i) => `<div class="q-edit"><input data-q="${i}" data-f="q" value="${esc(q.q)}" aria-label="نص السؤال ${i + 1}">${[0, 1, 2].map((k) => `<div class="o"><input type="radio" name="qc${i}" data-q="${i}" data-f="c" value="${k}" ${q.correct === k ? 'checked' : ''} aria-label="الإجابة الصحيحة"><input data-q="${i}" data-f="o${k}" value="${esc(q.options[k] || '')}" aria-label="الخيار ${k + 1}"></div>`).join('')}<div class="row"><button class="btn small ghost" data-act="q-del" data-i="${i}">احذف السؤال</button></div></div>`).join('')}
      <div class="row"><button class="btn small" data-act="q-add">${ic('plus')}أضف سؤالًا</button>${custom ? '<button class="btn small ghost" data-act="q-reset">استعد الأسئلة الافتراضية</button>' : ''}</div>`;
  } else if (tab === 'sum') {
    const pr = app.store.progress, log = app.store.log.slice(-8).reverse();
    const rows = MISSIONS.map((m, i) => { const d = pr[m.id]; return `<tr><td>${i + 1}. ${m.title}</td>${d ? `<td>أُنجزت</td><td dir="ltr">${mmss(d.time)}</td><td>${d.steps}</td><td>${d.attempts}</td><td>${d.hints}</td><td>${d.measures}</td><td>${d.got}/${d.total}</td>` : '<td colspan="7" class="muted">لم تُنجز بعد</td>'}</tr>`; }).join('');
    const lrows = log.map((l) => { const m = missionById(l.mission); if (!m) return ''; const pred = l.predict != null && m.poe ? m.poe.predict.options[l.predict] : '—'; return `<tr><td>${new Date(l.at).toLocaleString('ar-QA-u-nu-latn', { dateStyle: 'short', timeStyle: 'short' })}</td><td>${m.title}</td><td>${pred}</td><td>${l.explain && l.explain.length ? (l.explain.length === 1 ? 'صحيح من أول مرة' : `بعد ${l.explain.length} محاولات`) : '—'}</td><td>${l.shorts || 0}</td></tr>`; }).join('');
    body = `<p class="muted">ملخص ما جرى على هذا الجهاز. «الخطوات» هي عمليات الوضع والتوصيل والفصل والتشغيل وتغيير القيم. «المحاولات» هي الإجابات غير الموفقة وحالات القصر. «الفهم» يُحتسب من أول إجابة فقط.</p>
      <div style="overflow:auto"><table class="t"><thead><tr><th>التجربة</th><th>الحالة</th><th>الزمن</th><th>الخطوات</th><th>المحاولات</th><th>التلميحات</th><th>القياسات</th><th>الفهم</th></tr></thead><tbody>${rows}</tbody></table></div>
      <h3 class="sec">آخر المحاولات</h3>
      ${log.length ? `<div style="overflow:auto"><table class="t"><thead><tr><th>الوقت</th><th>التجربة</th><th>التوقع المسجَّل</th><th>التفسير</th><th>حالات القصر</th></tr></thead><tbody>${lrows}</tbody></table></div>` : '<p class="muted">لا توجد محاولات مكتملة بعد.</p>'}
      <div class="row"><button class="btn small" data-act="sum-copy">انسخ الملخص</button></div>`;
  } else {
    body = `<div class="note-box"><b>ما الذي يُحفظ الآن؟</b><br>كل شيء يُحفظ داخل متصفح هذا الجهاز فقط (التخزين المحلي، المفتاح <span dir="ltr">${STORE_KEY}</span>): إعدادات الصوت والجودة، إعدادات هذه اللوحة، حالة إنجاز كل تجربة وأرقامها، دفتر المختبر، وآخر 60 محاولة. لا يُرسل شيء إلى أي خادم، ولا توجد أسماء طلاب أو حسابات في هذا النموذج.</div>
      <div class="note-box" style="background:#eaf6fd"><b>مساحة معلمي العلوم</b><br>المعمل مدمج في منصة مدرسة أبو عبيدة الإعدادية للبنين. إعدادات الحصة ودفتر المختبر والنتائج تُحفظ في هذا المتصفح فقط، ولا تُرسل إلى سجل درجات الطلاب أو تُزامن بين الأجهزة.</div>
      <p class="muted">أدوات إعداد الحصة متاحة داخل المعمل. لا تتضمن هذه اللوحة بيانات حسابات أو درجات طلاب على المنصة.</p>
      <div class="row"><button class="btn small" data-act="cfg-reset">استعد إعدادات المعلم الافتراضية</button><button class="btn small ghost" data-act="data-reset" style="color:var(--red)">امسح كل البيانات المحلية</button></div>`;
  }
  const tabsHtml = `<div class="tabs" role="tablist">${tabs.map(([k, t]) => `<button role="tab" data-act="tab" data-t="${k}" aria-selected="${k === tab}">${t}</button>`).join('')}</div>`;
  const editable = () => { const qm = ui._qm; if (!cfg.questions[qm] || !cfg.questions[qm].length) cfg.questions[qm] = JSON.parse(JSON.stringify(missionById(qm).closing)); return cfg.questions[qm]; };
  ui.openModal(head('لوحة المعلم', 'إعدادات الحصة وملخص الأداء') + tabsHtml + `<div class="p-body">${body}</div><div class="foot"><button class="btn primary" data-act="close-modal">تم</button></div>`, false, (act, el) => {
    if (act === 'tab') teacherModal(ui, el.dataset.t);
    else if (act === 'q-add') { editable().push({ q: 'سؤال جديد', options: ['الإجابة الصحيحة', 'خيار ثانٍ', 'خيار ثالث'], correct: 0 }); app.save(); teacherModal(ui, 'q'); }
    else if (act === 'q-del') { const l = editable(); l.splice(+el.dataset.i, 1); app.save(); teacherModal(ui, 'q'); }
    else if (act === 'q-reset') { delete cfg.questions[ui._qm]; app.save(); teacherModal(ui, 'q'); }
    else if (act === 'sum-copy') { const pr = app.store.progress; ui.copy(['ملخص الأداء — معمل الكهرباء الافتراضي'].concat(MISSIONS.map((m, i) => { const d = pr[m.id]; return `${i + 1}. ${m.title}: ${d ? `أُنجزت — الزمن ${mmss(d.time)}، الخطوات ${d.steps}، المحاولات ${d.attempts}، التلميحات ${d.hints}، القياسات ${d.measures}، الفهم ${d.got}/${d.total}` : 'لم تُنجز'}`; })).join('\n'), 'نُسخ الملخص.'); }
    else if (act === 'cfg-reset') { Object.assign(cfg, JSON.parse(JSON.stringify(DEFAULT_CFG))); app.save(); teacherModal(ui, 'exp'); ui.toast('استُعيدت إعدادات المعلم الافتراضية.', 'ok'); }
    else if (act === 'data-reset') { ui.onModalClose = null; ui.confirm('مسح كل البيانات المحلية؟', 'سيُحذف التقدم ودفتر المختبر وإعدادات المعلم والإعدادات العامة من هذا الجهاز.', 'امسح البيانات', () => { app.resetData(); apply(); ui.toast('مُسحت البيانات المحلية.', 'ok'); }); }
  });
  const apply = () => { document.documentElement.classList.toggle('group', !!app.cfg.groupMode); app.refreshCabinet(); ui.renderTray(); if (!ui.el.title.hidden) ui.showTitle(); for (const c of app.bench.state.comps) { app.teacherClamp(c); app.bench.views.get(c.id).sync(c); } app.bench.simulate(); ui.renderCtx(); };
  ui.onModalClose = apply;
  ui.el.modal.onchange = (e) => {
    const t = e.target, d = t.dataset;
    if (d.cfg) {
      const path = d.cfg.split('.'); let o = cfg; while (path.length > 1) o = o[path.shift()];
      o[path[0]] = t.type === 'checkbox' ? t.checked : 'num' in d ? +t.value : t.value;
      if (d.cfg === 'groupMode') document.documentElement.classList.toggle('group', t.checked);
    } else if (d.res) { const r = +d.res; const s = new Set(cfg.resistors); t.checked ? s.add(r) : s.delete(r); if (!s.size) { s.add(r); t.checked = true; } cfg.resistors = [...s].sort((a, b) => a - b); }
    else if ('qm' in d) { ui._qm = t.value; teacherModal(ui, 'q'); return; }
    else if (d.q != null) { const q = editable()[+d.q]; if (!q) return; if (d.f === 'q') q.q = t.value; else if (d.f === 'c') q.correct = +t.value; else q.options[+d.f.slice(1)] = t.value; }
    app.save();
  };
}

export function settingsModal(ui) {
  const app = ui.app, s = app.settings;
  ui.openModal(head('الإعدادات') + `<div class="p-body">
      <fieldset><legend>الصوت</legend><label class="field"><span>مستوى الصوت</span><input type="range" min="0" max="1" step="0.05" value="${s.volume}" data-set="volume" aria-label="مستوى الصوت"></label>
        <div class="checks">${check('كتم الصوت', 'data-set="muted"', s.muted)}${check('صوت خلفية هادئ للمعمل', 'data-set="ambient"', s.ambient)}</div></fieldset>
      <fieldset><legend>العرض</legend><label class="field"><span>جودة الرسوم</span>${select('data-set="quality"', [['auto', 'تلقائية (حسب سرعة الجهاز)'], ['low', 'منخفضة — أسرع'], ['medium', 'متوسطة'], ['high', 'عالية — ظلال أدق وتوهج']], s.quality)}</label>
        <div class="checks">${check('تقليل الحركة (انتقالات فورية بلا تحريك)', 'data-set="reduceMotion"', s.reduceMotion)}${check('تكبير قراءات أجهزة القياس فوقها', 'data-set="bigReadouts"', s.bigReadouts)}${check('إظهار الطالب داخل المعمل', 'data-set="showBoy"', s.showBoy)}</div>
        <div class="row"><button class="btn" data-act="fullscreen">${ic('full')}ملء الشاشة</button></div></fieldset>
      <p class="muted">الجودة الحالية: ${{ low: 'منخفضة', medium: 'متوسطة', high: 'عالية' }[app.level] || 'متوسطة'}.</p>
    </div><div class="foot"><button class="btn primary" data-act="close-modal">تم</button></div>`, true);
  const on = (e) => {
    const t = e.target, k = t.dataset.set; if (!k) return;
    s[k] = t.type === 'checkbox' ? t.checked : t.type === 'range' ? +t.value : t.value;
    if (k === 'quality') { app.fps.checked = s.quality !== 'auto'; app.autoLevel = null; app.setQuality(s.quality); }
    if (k === 'reduceMotion') document.documentElement.classList.toggle('rm', s.reduceMotion);
    if (k === 'showBoy') app.boy.setShown(s.showBoy);
    app.audio.unlock(); app.audio.apply(); if (k === 'volume' && e.type === 'change') app.audio.play('goal');
    app.save();
  };
  ui.el.modal.onchange = on; ui.el.modal.oninput = (e) => { if (e.target.type === 'range') on(e); };
  ui.onModalClose = () => { ui.el.modal.oninput = null; };
}

export function aboutModal(ui) {
  const k = (s) => `<span class="kbd">${s}</span>`;
  ui.openModal(head('عن المعمل', 'التحكم، النموذج العلمي، والمصادر') + `<div class="p-body">
    <h3 class="sec">طرق التحكم</h3>
    <ul class="plain">
      <li><b>الماوس واللمس والقلم:</b> اسحب للنظر أو لتدوير المشهد، انقر الأرض للمشي (ومع ظهور الطالب: اضغط مرتين متتاليتين على المكان ليمشي إليه)، اسحب الأدوات لتحريكها، واسحب طرف السلك إلى المنفذ. إصبعان أو عجلة الماوس للتقريب. يمكن أيضًا نقر طرف السلك ثم نقر المنفذ.</li>
      <li><b>لوحة المفاتيح — التجول:</b> ${k('↑')} ${k('↓')} للمشي، ${k('←')} ${k('→')} للدوران، ${k('1')} لوحة المهمة، ${k('2')} الخزانة، ${k('3')} طاولة العمل.</li>
      <li><b>لوحة المفاتيح — الطاولة:</b> الأسهم لتدوير المشهد، ${k('+')} ${k('−')} للتقريب، ${k('Tab')} للتنقل بين الأدوات والأطراف والمنافذ، ${k('Enter')} للاختيار والتوصيل، ${k('R')} للتدوير، ${k('Delete')} للإرجاع، ${k('M')} تسجيل قراءة، ${k('F')} مسار التيار، ${k('Ctrl')}+${k('Z')} تراجع، ${k('Esc')} رجوع.</li>
    </ul>
    <h3 class="sec">النموذج العلمي والتبسيطات</h3>
    <ul class="plain">
      <li>تُحسب كل دائرة يبنيها الطالب بطريقة تحليل العُقد (قانونا كيرشوف وقانون أوم) عند كل تغيير، ولا توجد دوائر محفوظة مسبقًا.</li>
      <li>العمود الجاف: ${K.CELL_EMF} فولت ومقاومة داخلية ${K.CELL_R} أوم. السلك ${K.WIRE_R} أوم. الأميتر ${K.AMM_R} أوم. الفولتميتر مليون أوم.</li>
      <li><b>تبسيط:</b> المصباح مقاومة ثابتة (مصباح 3 فولت: ${BULBS[3].r} أوم، مصباح 6 فولت: ${BULBS[6].r} أوم). في الواقع ترتفع مقاومة الفتيل كلما سخن.</li>
      <li>شدة الإضاءة المعروضة = (القدرة ÷ القدرة الاسمية) مرفوعة للأس 0.8، ويُعد المصباح مضيئًا إذا بلغت القدرة ${Math.round(K.LIT_RATIO * 100)}% من الاسمية.</li>
      <li>الحماية: إذا تجاوز تيار المصدر ${K.I_TRIP} أمبير فصل المصهر الدائرة بعد نحو نصف ثانية. يحترق فتيل المصباح إذا تجاوزت قدرته ${K.BURN_RATIO} أضعاف الاسمية (يمكن للمعلم تعطيل ذلك).</li>
      <li><b>تبسيط:</b> العوازل تُعامل كدائرة مفتوحة، ولا يُحاكى تسخين المقاومات ولا تغيّر جهد البطارية مع الاستعمال.</li>
      <li>«مسار التيار» طبقة توضيحية اختيارية تبيّن اتجاه التيار الاصطلاحي (من الموجب إلى السالب خارج المصدر)؛ في المعمل الحقيقي لا يُرى التيار.</li>
    </ul>
    <h3 class="sec">المصادر والتراخيص</h3>
    <ul class="plain">
      <li>الغرفة والأدوات والخامات والملصقات والأصوات مولَّدة برمجيًا داخل المشروع.</li>
      <li>نموذج الطالب وحركتا الوقوف والمشي: Microsoft Rocketbox Avatar Library (ترخيص MIT)، وأُضيف إليه في المشروع الثوب والغترة والعقال والبالطو.</li>
      <li>محرك العرض: three.js (ترخيص MIT).</li>
      <li>الخط: IBM Plex Sans Arabic (ترخيص SIL Open Font License 1.1).</li>
    </ul>
  </div><div class="foot"><button class="btn primary" data-act="close-modal">تم</button></div>`);
}
