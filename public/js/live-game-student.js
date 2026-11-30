/* A live room owns its timer and result. Each iframe handles one playable round. */
(() => {
  'use strict';
  let round = null;
  let warmedRoom = '';
  const prefetched = new Set();

  // Use the selected entry's real asset URLs, including its existing version strings.
  // Hints do not run game code or create a player before the teacher starts.
  async function warm(state) {
    const mode = state.game_mode;
    const catalog = window.LiveGameCatalog;
    if (!mode || !catalog || catalog.validate(mode) !== mode || mode === 'knowledge-race' ||
        mode === 'classic' || mode === 'puzzle' || navigator.connection?.saveData) return;
    const key = state.code + '-' + mode;
    if (warmedRoom === key) return;
    warmedRoom = key;
    const folder = mode === 'race' ? 'champions-race' : mode;
    const entry = new URL('games/' + folder + '/index.html', location.href);
    try {
      const response = await fetch(entry, {mode:'same-origin', redirect:'error', priority:'low'});
      if (!response.ok) return;
      const template = document.createElement('template');
      template.innerHTML = await response.text();
      if (warmedRoom !== key) return;
      for (const element of template.content.querySelectorAll('script[src],link[rel="stylesheet"][href]')) {
        const href = new URL(element.getAttribute('src') || element.getAttribute('href'), entry);
        if (href.origin !== location.origin || !href.pathname.startsWith('/games/') || prefetched.has(href.href)) continue;
        prefetched.add(href.href);
        const link = document.createElement('link');
        link.rel = 'prefetch';
        link.href = href.href;
        document.head.append(link);
      }
    } catch { /* The engine loads its normal assets when play begins. */ }
  }
  const get = id => document.getElementById(id);
  const activePhases = ['question', 'paused', 'reveal'];

  function handles(state) {
    return !!state.game_mode && state.game_mode !== 'knowledge-race' &&
      activePhases.includes(state.phase) && Array.isArray(state.question?.options);
  }

  function close() {
    if (!round) return;
    clearTimeout(round.loadTimeout);
    document.body.classList.remove('playing-live-game');
    get('liveGameStandings')?.close();
    round.frame.remove();
    round = null;
  }

  function send(type, payload = {}) {
    if (!round?.ready) return;
    round.frame.contentWindow?.postMessage({type, token: round.token, roundKey: round.key, ...payload}, location.origin);
  }

  function setup(state, key, save, now, asset) {
    close();
    const app = get('liveApp');
    const mine = state.players.find(player => player.id === state.me);
    app.innerHTML = `<section class="game-live-toolbar" aria-label="حالة الجولة">
      <div><strong id="liveGameRoomTitle"></strong><span id="liveGameProgress"></span></div>
      <div class="game-live-metrics"><b id="liveGameClock" role="timer"></b><span id="liveGameScore"></span><button id="liveGameBoard" type="button" class="quiet">الترتيب</button></div>
      <button type="button" id="liveGameFallback" class="quiet" aria-expanded="false">عرض السؤال نصيًا</button>
    </section><section class="game-live-stage" aria-label="ملعب المسابقة">
      <iframe id="liveGameFrame" title="لعبة الجولة المباشرة" allow="autoplay; fullscreen" allowfullscreen></iframe>
      <section id="liveGameText" class="game-live-text" hidden aria-label="السؤال والإجابات">
        <div><h2 id="liveGameQuestion"></h2><div class="answers" id="liveGameChoices"></div></div>
      </section><div class="game-live-mask" id="liveGameMask" role="status"><span></span></div>
    </section><p class="game-live-feedback" id="liveGameFeedback" role="status"></p>
      <dialog id="liveGameStandings" aria-labelledby="liveGameStandingsTitle"><div class="game-board-head"><h2 id="liveGameStandingsTitle">ترتيب المسابقة</h2><form method="dialog"><button class="quiet">إغلاق</button></form></div><div id="liveGameLeaders"></div></dialog>`;
    document.body.classList.add('session-screen', 'playing-live-game');
    app.dataset.phase = state.phase;
    const frame = get('liveGameFrame');
    const token = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    round = {key, token, frame, save, now, asset, state, puzzle:state.question.type === 'puzzle_image', ready:false, started:false, loadingFailed:false,
      expanded:false, pending:false, sentGrade:false, restored:!!state.answer};
    get('liveGameRoomTitle').textContent = state.title;
    get('liveGameProgress').textContent = (window.LiveGameCatalog?.label(state.game_mode) || 'المسابقة') + ' · السؤال ' + (state.index + 1) + ' من ' + state.total;
    get('liveGameQuestion').textContent = state.question.text;
    state.question.options.forEach((option, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice';
      button.textContent = String(i + 1) + ' · ' + option;
      button.addEventListener('click', () => answer(i, true));
      get('liveGameChoices').append(button);
    });
    const board = get('liveGameStandings');
    get('liveGameBoard').onclick = () => {
      if (round.state.show_ranking === false) return;
      updateLeaders(round.state);
      board.showModal();
    };
    const fallback = get('liveGameFallback');
    if (round.puzzle) {
      fallback.textContent = 'إعادة تحميل الصورة';
      fallback.hidden = true;
    }
    fallback.onclick = () => {
      if (round.puzzle) retryPuzzle();
      else { round.manualView = true; expand(!round.expanded); }
    };
    frame.src = 'index.html?liveGame=1';
    round.student = mine?.name || '';
    round.loadTimeout = setTimeout(() => {
      if (!round || round.key !== key || round.started || round.state.answer) return;
      round.loadingFailed = true;
      if (round.puzzle) get('liveGameFallback').hidden = false;
      clock();
    }, 8000);
    if (round.restored && !round.puzzle) expand(true);
  }

  function unavailable(message) {
    round.loadingFailed = true;
    if (!round.puzzle) { expand(true); return; }
    round.error = message || 'تعذّر تجهيز البازل. أعد تحميل الصورة.';
    get('liveGameFallback').hidden = false;
    clock();
  }

  function retryPuzzle() {
    if (!round || round.assetPending) return;
    round.error = '';
    round.loadingFailed = false;
    if (round.ready && !round.configSent) configure();
    else {
      round.ready = false;
      round.started = false;
      round.configSent = false;
      round.frame.src = 'index.html?liveGame=1';
    }
    clock();
  }

  async function configure() {
    const current = round;
    if (!current || !current.ready || current.assetPending) return;
    const s = current.state, source = s.question;
    const question = {type:source.type || 'multiple_choice', text:source.text || (current.puzzle ? 'أكمل تركيب الصورة.' : ''), options:source.options};
    if (current.puzzle) {
      current.assetPending = true;
      try {
        const result = await current.asset(s.index);
        if (current !== round) return;
        if (!result?.image) throw new Error('تعذّر تحميل صورة البازل.');
        Object.assign(question, {image:result.image, puzzle_grid:source.puzzle_grid, show_reference:source.show_reference});
      } catch (error) {
        if (current === round) unavailable(error.message);
        return;
      } finally {
        current.assetPending = false;
      }
    }
    current.configSent = true;
    send('live-game-round', {gameMode:s.game_mode, title:s.title, student:current.student,
      number:s.index + 1, total:s.total, question});
  }

  function expand(value) {
    if (!round) return;
    round.expanded = value;
    get('liveGameText').hidden = !value;
    const button = get('liveGameFallback');
    button.setAttribute('aria-expanded', String(value));
    button.textContent = value ? 'العودة إلى اللعبة' : 'عرض السؤال نصيًا';
    clock();
  }

  function available() {
    if (!round) return false;
    const {state, now} = round;
    const time = now();
    return state.phase === 'question' && time >= Date.parse(state.starts_at) && time < Date.parse(state.deadline);
  }

  function grade() {
    if (!round?.started || round.sentGrade || !round.state.answer) return;
    send('live-game-accepted');
    const {correct, points} = round.state.answer;
    if (typeof correct === 'boolean') {
      round.sentGrade = true;
      send('live-game-grade', {correct, points: Number(points) || 0});
    }
  }

  async function answer(option, fromText = false, tiles) {
    const current = round;
    if (!current || current.pending || current.state.answer) return;
    if (!available()) {
      send('live-game-error', {message:'هذا السؤال لا يستقبل إجابات الآن.'});
      return;
    }
    let selection;
    if (current.puzzle) {
      if (!Array.isArray(tiles) || !tiles.length || tiles.length > 100 || !tiles.every(Number.isInteger)) return;
      selection = {tiles};
    } else {
      if (!Number.isInteger(option) || option < 0 || option >= current.state.question.options.length) return;
      selection = {choice:option};
    }
    current.pending = true;
    current.error = '';
    clock();
    try {
      if (fromText) current.textSubmission = true;
      await current.save(current.state.index, selection);
      if (current === round) { current.error = ''; grade(); }
    } catch (error) {
      if (current !== round) return;
      if (fromText) current.textSubmission = false;
      current.error = error.message || 'تعذّر حفظ الإجابة. حاول مرة أخرى.';
      send('live-game-error', {message:current.error});
    } finally {
      if (current === round) {
        current.pending = false;
        clock();
      }
    }
  }

  function updateLeaders(state) {
    const list = get('liveGameLeaders');
    const content = document.createDocumentFragment();
    function row(rank, name, points) {
      const entry = document.createElement('div');
      entry.className = 'game-board-entry';
      for (const value of [rank != null ? '#' + rank : '—', name, (points ?? 0) + ' نقطة']) {
        const item = document.createElement('span');
        item.textContent = value;
        entry.append(item);
      }
      content.append(entry);
    }
    if (state.team_mode) {
      for (const team of state.teams || []) row(team.rank, Number(team.id) === 1 ? 'الفريق الأول' : 'الفريق الثاني', team.points);
    }
    for (const player of state.players) row(player.rank, player.name + (player.id === state.me ? ' · أنت' : ''), player.points);
    list.replaceChildren(content);
  }

  function update(state, save, now, asset) {
    const key = state.code + '-' + state.index;
    if (!round || round.key !== key) setup(state, key, save, now, asset);
    round.state = state;
    if (state.answer) round.error = '';
    get('liveApp').dataset.phase = state.phase;
    const mine = state.players.find(player => player.id === state.me);
    const parts = [];
    if (mine) {
      if (mine.points != null) parts.push(mine.points + ' نقطة');
      if (state.show_ranking !== false && mine.rank != null) parts.push('المركز ' + mine.rank);
      if (state.team_mode && mine.team) parts.push('الفريق ' + (Number(mine.team) === 1 ? 'الأول' : 'الثاني'));
    }
    get('liveGameScore').textContent = parts.join(' · ');
    const board = get('liveGameStandings');
    get('liveGameBoard').hidden = state.show_ranking === false;
    if (board.open) {
      if (state.show_ranking === false) board.close();
      else updateLeaders(state);
    }
    grade();
    clock();
  }

  function clock() {
    if (!round) return;
    const {state, pending, expanded} = round;
    const left = Math.max(0, Math.ceil((Date.parse(state.deadline) - round.now()) / 1000));
    const wait = Math.max(0, Math.ceil((Date.parse(state.starts_at) - round.now()) / 1000));
    const answered = !!state.answer;
    const paused = state.phase === 'paused';
    const loading = !round.started && !expanded;
    const beforeStart = state.phase === 'question' && wait > 0;
    const expired = state.phase === 'question' && left === 0 && !answered;
    const freeze = paused || beforeStart || expired || (state.phase === 'reveal' && !answered);
    if (round.started && round.paused !== freeze) {
      round.paused = freeze;
      send(freeze ? 'live-game-pause' : 'live-game-resume');
    }
    const mask = paused ? 'أوقف المعلم الجولة مؤقتًا' : beforeStart ? 'استعد · ' + wait :
      (round.puzzle && round.restored) ? 'حُفظ حلّك لهذه الجولة' :
      loading ? (round.loadingFailed && round.puzzle ? 'جارٍ تحميل البازل…' : 'جارٍ تجهيز اللعبة…') : expired ? 'انتهى الوقت · بانتظار النتيجة' :
      (state.phase === 'reveal' && !answered && !expanded) ? 'انتهت الجولة دون تسجيل إجابة' : '';
    const shield = get('liveGameMask');
    if (shield.firstElementChild.textContent !== mask) shield.firstElementChild.textContent = mask;
    shield.hidden = !mask;
    if (paused && !round.frame.inert && document.activeElement === round.frame) round.frame.blur();
    round.frame.inert = !!mask || expanded;
    get('liveGameClock').textContent = paused ? 'متوقفة' : state.phase === 'reveal' ? 'نتيجة الجولة' : beforeStart ? 'استعد' : left + ' ث';
    get('liveGameFallback').disabled = pending || ((round.restored || round.textSubmission) && answered);
    const buttons = get('liveGameChoices').children;
    for (let i = 0; i < buttons.length; i++) {
      buttons[i].disabled = !available() || answered || pending;
      buttons[i].classList.toggle('selected', state.answer?.choice === i);
      buttons[i].classList.toggle('correct', state.phase === 'reveal' && state.question.correct === i);
    }
    const feedback = round.error || (pending && !answered ? 'جارٍ حفظ إجابتك…' :
      answered ? (typeof state.answer.correct === 'boolean' ? (state.answer.correct ? 'إجابة صحيحة · ' + (state.answer.points || 0) + ' نقطة' : 'إجابة غير صحيحة') : 'حُفظت إجابتك') :
      state.phase === 'reveal' ? 'لم تُسجَّل إجابة في هذه الجولة.' :
      round.loadingFailed && !round.started ? 'يمكنك الإجابة نصيًا أثناء تحميل اللعبة.' : '');
    const label = get('liveGameFeedback');
    if (label.textContent !== feedback) label.textContent = feedback;
  }

  window.addEventListener('message', event => {
    if (!round || event.origin !== location.origin || event.source !== round.frame.contentWindow) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'live-game-ready') {
      if (round.ready) return;
      round.ready = true;
      configure();
      return;
    }
    if (!round.ready || data.token !== round.token || data.roundKey !== round.key) return;
    if (data.type === 'live-game-started') {
      round.started = true;
      round.paused = false;
      clearTimeout(round.loadTimeout);
      round.error = '';
      if (round.puzzle) get('liveGameFallback').hidden = true;
      else if (round.loadingFailed && !round.manualView && !round.pending && !round.state.answer) expand(false);
      grade();
      clock();
    } else if (data.type === 'live-game-unavailable') {
      unavailable();
    } else if (data.type === 'live-game-answer') {
      if (round.state.answer && typeof round.state.answer.correct === 'boolean') {
        send('live-game-grade', {correct:round.state.answer.correct, points:round.state.answer.points || 0});
      } else if (!round.expanded) answer(data.option, false, data.tiles);
    }
  });

  window.LiveGameStudent = {handles, warm, update, clock, close};
})();
