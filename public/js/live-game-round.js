/* The live room owns participation, the clock and the grade. The embedded game owns the controls. */
(function () {
  'use strict';

  function create({ environment = window, games, start, announce, showResult, pause = () => {} }) {
    const { parent, location } = environment;
    let round;
    let pending;
    let grade;

    function post(type, fields = {}) {
      parent.postMessage({ type, token: round?.token, roundKey: round?.roundKey, ...fields }, location.origin);
    }

    function normalize(data) {
      const question = data.question;
      const puzzle = data.gameMode === 'puzzle' && question?.type === 'puzzle_image';
      if (!Object.hasOwn(games, data.gameMode) || !question || typeof question.text !== 'string'
          || !question.text.trim() || (!puzzle && (!Array.isArray(question.options) || question.options.length < 2
          || question.options.length > 8 || !question.options.every(o => typeof o === 'string' && o.trim())))
          || typeof data.token !== 'string' || !data.token || typeof data.roundKey !== 'string' || !data.roundKey) return null;
      let image = '';
      if (typeof question.image === 'string' && question.image) {
        try {
          const url = new URL(question.image, location.href);
          if (['https:', 'http:'].includes(url.protocol) || /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml)[;,]/i.test(question.image)) image = url.href;
        } catch { /* A round without an image can still be played. */ }
      }
      if (puzzle && (!image || ![2,3,4,5].includes(Number(question.puzzle_grid)))) return null;
      return {
        token: data.token, roundKey: data.roundKey, gameMode: data.gameMode,
        title: String(data.title || games[data.gameMode][1]), student: String(data.student || ''),
        number: Math.max(1, Number(data.number) || 1), total: Math.max(1, Number(data.total) || 1),
        question: { id: 'live-question', type: puzzle ? 'puzzle_image' : 'multiple_choice', text: question.text, options: puzzle ? [] : question.options.slice(), image, puzzle_grid:Number(question.puzzle_grid), show_reference:question.show_reference !== false, points: 100 }
      };
    }

    function receive(event) {
      const data = event.data;
      if (event.origin !== location.origin || event.source !== parent || !data || typeof data !== 'object') return;
      if (data.type === 'live-game-round') {
        if (!round) {
          const next = normalize(data);
          if (!next) {
            parent.postMessage({type:'live-game-unavailable',token:data.token,roundKey:data.roundKey}, location.origin);
            return;
          }
          round = next;
          try { start(next); }
          catch { post('live-game-unavailable'); return; }
        }
        if (round.token === data.token && round.roundKey === data.roundKey) post('live-game-started');
        return;
      }
      if (!round || data.token !== round.token || data.roundKey !== round.roundKey) return;
      if (data.type === 'live-game-pause' || data.type === 'live-game-resume') pause(data.type === 'live-game-pause');
      if (data.type === 'live-game-accepted' && pending) announce('حُفظ اختيارك. جارٍ استلام النتيجة…');
      if (data.type === 'live-game-error' && pending) {
        const { reject } = pending;
        pending = null;
        reject(new Error(String(data.message || 'تعذّر حفظ الإجابة. أعد المحاولة.')));
      }
      if (data.type === 'live-game-grade' && pending && typeof data.correct === 'boolean') {
        grade = { correct: data.correct, points: Math.max(0, Number(data.points) || 0), pending: false,
          feedback: data.correct ? 'إجابة صحيحة' : 'إجابة غير صحيحة', explanation: '' };
        const { resolve } = pending;
        pending = null;
        resolve(grade);
        if (!grade.correct && ['horse-jumping-race','muhimmat-almaarifa'].includes(round.gameMode)) showResult(grade);
      }
    }

    function answer(value) {
      const puzzle = round?.question.type === 'puzzle_image';
      const valid = puzzle ? Array.isArray(value) && value.length === round.question.puzzle_grid ** 2 && value.every((id,index) => id === index)
        : round && Number.isInteger(value) && value >= 0 && value < round.question.options.length;
      if (!valid) {
        return Promise.reject(new Error('اختر إجابة قبل انتهاء وقت الجولة.'));
      }
      if (grade) return Promise.reject(new Error('سُجّلت إجابتك لهذه الجولة.'));
      if (pending) return pending.promise;
      let resolve, reject;
      const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
      pending = { promise, resolve, reject };
      post('live-game-answer', puzzle ? {tiles:value.slice()} : {option:value});
      return promise;
    }

    function finish() {
      if (!grade) throw new Error('أكمل سؤال الجولة أولًا.');
      showResult(grade);
      return { score: grade.correct ? 100 : 0, passed: grade.correct, group: false, pending: false };
    }

    environment.addEventListener('message', receive);
    post('live-game-ready');
    return { answer, finish, get round() { return round; } };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
  else window.ManaratLiveGameRound = { create };
})();
