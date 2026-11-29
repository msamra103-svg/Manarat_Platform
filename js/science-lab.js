/* Abu Ubaida science lab host. Local learning only; no grades submitted. */
(() => {
  'use strict';
  const frame = document.getElementById('scienceLabFrame');
  const status = document.getElementById('labStatus');
  const full = document.getElementById('labFullscreen');
  const guide = document.getElementById('labGuide');
  const query = new URLSearchParams(location.search);
  const url = new URL('games/virtual-lab/index.html', location.href);
  url.searchParams.set('platform', '1');
  url.searchParams.set('v', '1.2.1');
  const allowed = {mode:['free','guided','missions'], exp:['electricity'], group:['0','1'], boy:['0','1']};
  for (const [key, values] of Object.entries(allowed)) {
    if (values.includes(query.get(key))) url.searchParams.set(key, query.get(key));
  }
  if (/^m[1-9]$/.test(query.get('mission') || '')) url.searchParams.set('mission', query.get('mission'));
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== frame.contentWindow) return;
    const message = event.data;
    if (!message || message.source !== 'abu-ubaida-virtual-lab') return;
    const labels = {
      'school-lab-ready': 'المعمل جاهز',
      'school-lab-progress': 'التجربة قيد العمل',
      'school-lab-complete': 'اكتملت المهمة · محفوظة على الجهاز',
      'school-lab-unavailable': 'تحقّق من دعم الرسوميات',
      'school-lab-error': 'تعذّر تحميل المعمل'
    };
    if (labels[message.type]) status.textContent = labels[message.type];
  });
  frame.src = url.href;
  document.getElementById('labHelp').addEventListener('click', () => guide.showModal());
  document.getElementById('closeLabGuide').addEventListener('click', () => guide.close());
  guide.addEventListener('click', event => { if (event.target === guide) { const r = guide.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) guide.close(); } });
  full.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
      else status.textContent = 'ملء الشاشة غير متاح في هذا المتصفح';
    } catch { status.textContent = 'يمكنك استخدام ملء الشاشة من قائمة المتصفح'; }
  });
  document.addEventListener('fullscreenchange', () => {
    const active = !!document.fullscreenElement;
    full.setAttribute('aria-pressed', String(active));
    full.setAttribute('aria-label', active ? 'الخروج من ملء الشاشة' : 'ملء الشاشة');
  });
})();
