(() => {
  'use strict';
  const catalog = window.LiveGameCatalog;
  const introMs = 4000;
  const staleMs = 3500;
  const viewerId = catalog.projector ? crypto.randomUUID() : null;
  let context = null;
  let connection = null;
  let lastPoll = 0;
  let intro = {key:'', until:0};
  let tried = new Set();

  const get = id => document.getElementById(id);
  const alive = c => connection === c;
  const fresh = (time, age) => time > 0 && performance.now() - time < age;

  function stopConnection() {
    const c = connection;
    if (!c) return;
    connection = null;
    const video = get('spectatorVideo');
    if (c.frameCallback != null) video.cancelVideoFrameCallback?.(c.frameCallback);
    c.relay?.close();
    c.peer?.close();
    video.srcObject = null;
    const board = get('spectatorRelayCanvas');
    board.width = 1;
    board.height = 1;
  }

  function close() {
    stopConnection();
    context = null;
    intro = {key:'', until:0};
    tried.clear();
    render();
  }

  function showQuestion(note) {
    const stage = get('spectatorStage');
    if (connection) connection.lastPaintedAt = 0;
    stage.hidden = true;
    stage.dataset.showing = 'question';
    document.body.classList.remove('showing-student-game');
    const hint = get('spectatorNote');
    if (hint && hint.textContent !== note) hint.textContent = note;
  }

  function render() {
    if (!catalog.projector) return;
    const s = context?.state;
    if (!s?.spectator?.enabled || s.phase !== 'question') { showQuestion(''); return; }
    if (!s.spectator.viewer) { showQuestion('السؤال معروض · العرض المباشر مفتوح في نافذة أخرى أو قيد الاتصال.'); return; }
    if (!fresh(lastPoll, 6500)) { showQuestion('السؤال معروض · بانتظار عودة الاتصال.'); return; }
    if (performance.now() < intro.until || context.now() < Date.parse(s.starts_at) + introMs) {
      showQuestion('وقت قراءة السؤال'); return;
    }
    const c = connection;
    const showVideo = c && fresh(c.videoFrame, staleMs);
    const showRelay = c && fresh(c.relayFrame, staleMs);
    if (!showVideo && !showRelay) {
      showQuestion(s.spectator.player ? 'السؤال معروض حتى تصل صورة اللعبة.' : 'السؤال معروض · بانتظار مشاركة أحد الطلاب.');
      return;
    }
    const hint = get('spectatorNote');
    if (hint) hint.textContent = '';
    const stage = get('spectatorStage');
    const name = s.players.find(p => p.id === c.player)?.name || 'أحد الطلاب';
    get('spectatorName').textContent = name;
    get('spectatorVideo').hidden = !showVideo;
    get('spectatorRelayCanvas').hidden = false;
    // Preserve the room timer/header while giving the game the rest of the board.
    const head = document.querySelector('#liveApp .room-head');
    if (!head) { showQuestion(''); return; }
    const top = head.getBoundingClientRect().bottom - stage.parentElement.getBoundingClientRect().top + 8;
    stage.style.top = Math.round(top) + 'px';
    stage.hidden = false;
    const painted = performance.now();
    if (c.lastPaintedAt) c.shownMs += Math.min(1000, painted - c.lastPaintedAt);
    c.lastPaintedAt = painted;
    stage.dataset.showing = 'video';
    document.body.classList.add('showing-student-game');
    stage.dataset.transport = showVideo ? 'peer' : 'relay';
  }

  function paintFrame(c, image) {
    if (!alive(c) || !c.visiblePixels(image)) return false;
    const board = get('spectatorRelayCanvas');
    const width = image.videoWidth || image.width, height = image.videoHeight || image.height;
    if (board.width !== width) board.width = width;
    if (board.height !== height) board.height = height;
    board.getContext('2d').drawImage(image,0,0);
    return true;
  }

  function peerFrame(c, video) {
    const now = performance.now();
    if (now - (c.lastSample || 0) < 50) return;
    c.lastSample = now;
    if (!paintFrame(c,video)) return;
    c.videoFrame = now;
    if (c.relay) { c.relay.close(); c.relay = null; c.relayFrame = 0; }
    render();
  }

  function trackFrames(c, track) {
    if (!alive(c) || track.kind !== 'video') return;
    const video = get('spectatorVideo');
    video.srcObject = new MediaStream([track]);
    video.play().catch(() => {});
    const frame = () => {
      if (!alive(c)) return;
      if (track.readyState === 'live' && !track.muted && video.videoWidth > 0) {
        peerFrame(c,video);
      }
      c.frameCallback = video.requestVideoFrameCallback?.(frame);
    };
    c.frameCallback = video.requestVideoFrameCallback?.(frame);
    track.onended = track.onmute = () => { if (alive(c)) { c.videoFrame = 0; render(); } };
  }

  async function offer(c) {
    try {
      const peer = window.LiveSpectatorRTC.create();
      c.peer = peer;
      peer.ontrack = event => trackFrames(c, event.track);
      peer.addTransceiver('video', {direction:'recvonly'});
      const sdp = await window.LiveSpectatorRTC.localSDP(peer, await peer.createOffer());
      if (!alive(c)) return;
      await c.request('spectator_offer', {viewer_id:viewerId, epoch:c.epoch, sdp});
    } catch {
      if (alive(c)) c.peerFailed = true;
    }
  }

  function startRelay(c) {
    if (!window.LiveSpectatorRelay || !c.relayKey || c.relay || !alive(c)) return;
    c.relay = window.LiveSpectatorRelay.receive(c.relayKey, bitmap => {
      try {
        if (!alive(c) || !bitmap.width || !bitmap.height) return;
        if (fresh(c.videoFrame, staleMs) || !paintFrame(c, bitmap)) return;
        c.relayFrame = performance.now();
        render();
      } finally { bitmap.close(); }
    });
  }

  async function applyAnswer(c, answer) {
    if (!c.peer || !answer || c.answerPending || c.peer.signalingState !== 'have-local-offer') return;
    c.answerPending = true;
    try {
      await c.peer.setRemoteDescription({type:'answer', sdp:answer});
    } catch {
      if (alive(c)) c.peerFailed = true;
    } finally { c.answerPending = false; }
  }

  function update(state, request, now) {
    if (!catalog.projector) return;
    lastPoll = performance.now();
    context = {state, request, now};
    const model = state.spectator;
    const key = state.code + '-' + state.index;
    if (intro.key !== key) { intro = {key, until:performance.now() + introMs}; tried = new Set(); }
    if (!model?.enabled || !model.viewer || state.phase !== 'question' || !model.player) {
      stopConnection();
      render();
      return;
    }
    if (!connection || connection.epoch !== model.epoch || connection.player !== model.player || connection.key !== key) {
      stopConnection();
      const c = {epoch:model.epoch, player:model.player, key, since:performance.now(), relayKey:model.relay_key,
        request, visiblePixels:window.LiveSpectatorSurface.pixelProbe(), peer:null, videoFrame:0, relayFrame:0, relay:null, quality:0, shownMs:0, lastPaintedAt:0};
      connection = c;
      offer(c);
    }
    applyAnswer(connection, model.answer);
    tick();
  }

  // Hidden video is not always composited, so some browsers do not invoke the
  // frame callback until after the stage is shown. Verify actual decoded frames.
  async function checkDecoder(c) {
    if (!c.peer || c.checking || performance.now() < (c.nextCheck || 0)) return;
    c.nextCheck = performance.now() + 750;
    c.checking = true;
    try {
      const stats = await c.peer.getStats();
      if (!alive(c)) return;
      const video = get('spectatorVideo');
      const track = video.srcObject?.getVideoTracks()[0];
      if (!track || track.readyState !== 'live' || track.muted || !video.videoWidth) return;
      for (const row of stats.values()) {
        if (row.type !== 'inbound-rtp' || row.kind !== 'video' || !(row.framesDecoded > (c.decoded || 0))) continue;
        c.decoded = row.framesDecoded;
        peerFrame(c,video);
      }
    } catch { /* The connection may have closed during the stats request. */ }
    finally { c.checking = false; }
  }

  function tick() {
    if (!catalog.projector) return;
    const c = connection;
    if (c && context) {
      if (!fresh(lastPoll, 12000)) { stopConnection(); render(); return; }
      if (!fresh(c.videoFrame, 1200)) checkDecoder(c);
      const video = get('spectatorVideo');
      if (!video.requestVideoFrameCallback && video.readyState >= 2) {
        const frames = video.getVideoPlaybackQuality?.().totalVideoFrames ?? video.webkitDecodedFrameCount;
        const track = video.srcObject?.getVideoTracks()[0];
        if (frames > c.quality && track?.readyState === 'live' && !track.muted) {
          c.quality = frames; peerFrame(c,video);
        }
      }
      if (!fresh(c.videoFrame, staleMs) && (c.peerFailed || performance.now() - c.since >= 5000)) startRelay(c);
      if (!fresh(lastPoll, 6500)) { render(); return; }
      const multi = context.state.spectator.available > 1;
      const remaining = Date.parse(context.state.deadline) - context.now();
      if (multi && remaining >= 6000 && !c.advancing && c.shownMs >= 12000 && (fresh(c.videoFrame, staleMs) || fresh(c.relayFrame, staleMs))) {
        c.advancing = true;
        c.request('spectator_next',{viewer_id:viewerId,epoch:c.epoch}).catch(() => {
          if (alive(c)) { c.advancing = false; c.shownMs = 0; }
        });
      }
      const seen = Math.max(c.since, c.videoFrame, c.relayFrame);
      if (context.state.spectator.available > 1 && !tried.has(c.player) && fresh(lastPoll, 6500) &&
          performance.now() - seen > 14000 && tried.size + 1 < context.state.spectator.available) {
        tried.add(c.player);
        c.request('spectator_next',{viewer_id:viewerId, epoch:c.epoch}).catch(() => {});
      }
    }
    render();
  }
  window.LiveSpectatorViewer = {viewerId, update, tick, close};
})();
