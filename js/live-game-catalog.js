(() => {
  'use strict';
  const modes = [
    ['knowledge-race', 'سباق المعرفة المباشر'],
    ['football', 'كرة القدم'],
    ['basketball', 'كرة السلة'],
    ['volleyball', 'الكرة الطائرة'],
    ['bowling', 'البولينج'],
    ['target-shooting', 'التصويب على الهدف'],
    ['race', 'سباق السيارات'],
    ['qatar-runner', 'عدّاء قطر'],
    ['qatar-camel-race', 'سباق الهجن القطري'],
    ['horse-jumping-race', 'سباق الخيل — قفز الحواجز'],
    ['fishing', 'صيد الأسماك'],
    ['qatar-hero', 'مغامرات بطل قطر'],
    ['muhimmat-almaarifa', 'مهمّة المعرفة'],
    ['puzzle', 'بازل الصور'],
    ['classic', 'تحدّي المعرفة']
  ];
  const labels = new Map(modes);
  const defaultMode = modes[0][0];
  const validate = id => labels.has(id) ? id : defaultMode;
  function isHost(search = location.search) {
    const params = new URLSearchParams(search);
    return params.get('host') === '1' || params.get('role') === 'host';
  }
  window.LiveGameCatalog = {
    modes, defaultMode, validate, isHost,
    projector: isHost() && new URLSearchParams(location.search).get('projector') === '1',
    label: id => labels.get(validate(id)),
    teamLabel: id => Number(id) === 1 ? 'الفريق الأول' : Number(id) === 2 ? 'الفريق الثاني' : ''
  };
})();
