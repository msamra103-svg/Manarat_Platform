(() => {
  'use strict';
  const catalog = window.LiveGameCatalog;
  const escape = window.Manarat.esc;
  const dates = {
    'horse-jumping-race': '20261117', 'muhimmat-almaarifa': '20261115',
    'qatar-camel-race': '20261113'
  };

  function gameCover(id) {
    const game = catalog.validate(id);
    const cover = game === catalog.defaultMode ? 'classic' : game;
    return 'assets/game-covers/' + cover + '.' + (dates[cover] || '20261102') + '.jpg';
  }

  function setupFields(preselected) {
    const current = catalog.validate(preselected);
    const options = catalog.modes.map(([id, name]) =>
      `<option value="${id}" ${id === current ? 'selected' : ''}>${escape(name)}</option>`
    ).join('');
    return `<div class="live-game-picker">
      <img src="${gameCover(current)}" id="liveGameCover" width="100" height="76" alt="">
      <div><label for="gameMode">لعبة المسابقة</label>
      <select id="gameMode" aria-describedby="gameHelp">${options}</select></div>
    </div><p class="help" id="gameHelp"></p>`;
  }

  function bindSetup() {
    const input = document.getElementById('gameMode');
    if (!input) return;
    function describe() {
      document.getElementById('liveGameCover').src = gameCover(input.value);
      document.getElementById('gameHelp').textContent = input.value === catalog.defaultMode
        ? 'يشاهد الجميع السؤال نفسه ويجيب كل طالب من جهازه.'
        : 'يلعب كل طالب ' + catalog.label(input.value) + ' على جهازه. تبدأ الجولة للجميع معًا وتظهر نقاط الإجابات في لوحة المعلم.';
    }
    input.addEventListener('change', describe);
    describe();
  }

  function teamResult(teams) {
    const leaders = (teams || []).filter(team => Number(team.count) > 0 && Number(team.rank) === 1);
    if (leaders.length === 2) return 'تعادل الفريقان في المركز الأول';
    if (leaders.length === 1) return 'الفائز بالمسابقة: ' + catalog.teamLabel(leaders[0].id);
    return '';
  }

  function teamScores(room) {
    if (!room.team_mode || !room.teams?.length) return '';
    return `<div class="live-team-scores" aria-label="نقاط الفريقين">${room.teams.map(team =>
      `<div><span>${escape(catalog.teamLabel(team.id))}</span><strong>${Number(team.points) || 0}</strong><small>نقطة</small></div>`
    ).join('')}</div>`;
  }

  function ranking(room) {
    if ((!catalog.isHost() || catalog.projector) && room.show_ranking === false && room.phase !== 'finished') {
      return '<h2>تقدّم المسابقة</h2><p class="muted">يعرض المعلم الترتيب في وقت لاحق.</p>';
    }
    return `<h2>المشاركون والنقاط</h2>${teamScores(room)}<div class="table-wrap"><table class="board">
      <thead><tr><th>المركز</th><th>الطالب</th><th>النقاط</th></tr></thead>
      <tbody>${room.players.map(player => `<tr><td>${Number(player.rank)}</td>
        <td>${window.LiveExperience.avatar(player.avatar)}<span>${escape(player.name)}</span>
        ${room.team_mode ? `<small class="team-tag">${escape(catalog.teamLabel(player.team))}</small>` : ''}</td>
        <td>${Number(player.points)}</td></tr>`).join('')}</tbody></table></div>`;
  }

  function preferences() {
    return `<label for="projectorMode">ما الذي يظهر على السبورة؟</label>
      <select id="projectorMode">
        <option value="question">السؤال والنتائج</option>
        <option value="students">السؤال ثم ألعاب الطلاب بالتناوب</option>
      </select>
      <p class="help">افتح «عرض السبورة» بعد إنشاء القاعة. في وضع التناوب يُعرض السؤال أولًا، ثم تظهر لعبة طالب وافق على المشاركة. يتغيّر الطالب مع كل سؤال، وأثناء السؤال الطويل ينتقل العرض بين المشاركين كل ١٢ ثانية من اللعب المعروض.</p>
      <fieldset class="live-team-options"><legend>المنافسة والترتيب</legend>
      <label><input id="teamMode" type="checkbox"> توزيع المشاركين على فريقين وجمع نقاط كل فريق</label>
      <label><input id="showRanking" type="checkbox" checked> إظهار الترتيب للطلاب أثناء اللعب</label>
    </fieldset>`;
  }
  window.LiveGameHost = { setupFields, bindSetup, teamScores, teamResult, ranking, preferences };
})();
