/* Installed only by the nested game documents of a live classroom round. */
(function () {
  'use strict';
  function create() {
    let paused = false;
    const clocks = new Map();
    function attach(win) {
      const doc = win.document;
      if (clocks.get(win)?.document === doc) return;
      const now = win.performance.now.bind(win.performance);
      const nativeTimeout = win.setTimeout.bind(win);
      const clearNativeTimeout = win.clearTimeout.bind(win);
      const nativeFrame = win.requestAnimationFrame.bind(win);
      const cancelNativeFrame = win.cancelAnimationFrame.bind(win);
      const epoch = win.Date.now() - now();
      let pausedAt = paused ? now() : null, excluded = 0, sequence = 0;
      const tasks = new Map();
      const activeTime = () => (pausedAt ?? now()) - excluded;

      function arm(task) {
        if (pausedAt !== null) return;
        function invoke() {
          if (!tasks.has(task.id) || pausedAt !== null) return;
          if (task.period === null) tasks.delete(task.id);
          else { task.due = activeTime() + task.period; arm(task); }
          if (task.frame) task.callback(activeTime());
          else task.callback.apply(win, task.args);
        }
        task.nativeId = task.frame ? nativeFrame(invoke) : nativeTimeout(invoke, Math.max(0, task.due - activeTime()));
      }
      function schedule(callback, delay, repeat, frame, args) {
        const ms = Math.max(0, Number(delay) || 0);
        const task = {id:++sequence, callback, args, period:repeat ? ms : null, frame, due:activeTime() + ms};
        tasks.set(task.id, task);
        arm(task);
        return task.id;
      }
      function cancel(id) {
        const task = tasks.get(id);
        if (!task) return;
        (task.frame ? cancelNativeFrame : clearNativeTimeout)(task.nativeId);
        tasks.delete(id);
      }
      win.requestAnimationFrame = callback => schedule(callback, 0, false, true, []);
      win.setTimeout = (callback, ms, ...args) => schedule(callback, ms, false, false, args);
      win.setInterval = (callback, ms, ...args) => schedule(callback, ms, true, false, args);
      win.cancelAnimationFrame = win.clearTimeout = win.clearInterval = cancel;
      win.Date.now = () => Math.round(epoch + activeTime());
      Object.defineProperty(win.performance, 'now', {configurable:true, value:activeTime});
      const runningMedia = new Set(), runningAnimations = new Set();
      function setPaused(value) {
        if (value === (pausedAt !== null)) return;
        if (value) {
          pausedAt = now();
          for (const t of tasks.values()) (t.frame ? cancelNativeFrame : clearNativeTimeout)(t.nativeId);
          for (const media of doc.querySelectorAll('audio,video')) if (!media.paused) { runningMedia.add(media); media.pause(); }
          for (const anim of doc.getAnimations?.() || []) if (anim.playState === 'running') { runningAnimations.add(anim); anim.pause(); }
        } else {
          excluded += now() - pausedAt;
          pausedAt = null;
          for (const t of tasks.values()) arm(t);
          for (const media of runningMedia) media.play()?.catch(() => {});
          for (const anim of runningAnimations) anim.play();
          runningAnimations.clear();
          runningMedia.clear();
        }
      }
      clocks.set(win, {document:doc, setPaused});
      win.addEventListener('pagehide', () => { if (clocks.get(win)?.document === doc) clocks.delete(win); }, {once:true});
    }
    return { attach, pause(value) { paused = value; for (const clock of clocks.values()) clock.setPaused(value); } };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { create };
  else if (new URLSearchParams(location.search).get('liveGame') === '1') window.ManaratLiveClocks = create();
})();
