/* A student's opt-in is local to this visit. Only the classroom game surface is sent. */
(() => {
  'use strict';
  let room = null;
  let active = null;
  let lastUpdate = 0;
  let expiryTimer = 0;
  const usable = () => !!window.LiveSpectatorSurface?.supported() &&
    (!!window.RTCPeerConnection || !!window.LiveSpectatorRelay);

  function stopPeer(session) {
    if (!session?.peer) return;
    const peer = session.peer;
    session.peer = null;
    peer.onconnectionstatechange = null;
    peer.close();
  }

  function stopMedia() {
    const old = active;
    active = null;
    if (!old) return;
    stopPeer(old);
    old.relay?.close();
    old.surface?.close();
  }

  function close() {
    clearTimeout(expiryTimer);
    stopMedia();
    room = null;
    document.getElementById('spectatorConsentPanel')?.remove();
  }

  function sharing() {
    return !!room?.allowed && usable();
  }

  function isCurrent(session) {
    return active === session && sharing() && Date.now() - lastUpdate < 12000 &&
      room?.state?.spectator?.player === room?.state?.me && room.state.phase === 'question';
  }

  async function consent(allowed) {
    const current = room;
    if (!current || current.pending || (allowed && !usable())) return;
    current.pending = true;
    current.message = '';
    if (!allowed) {
      // Revoking stops every outgoing video frame immediately, before the network call.
      current.allowed = false;
      stopMedia();
    }
    draw();
    try {
      const value = await current.request('spectator_consent', {enabled:allowed});
      if (current !== room) return;
      current.allowed = !!(allowed && value.spectator?.enabled && value.spectator?.consented);
      current.lastRevoke = allowed ? 0 : Date.now();
      if (value.code === current.state.code) current.accept(value);
    } catch (e) {
      if (current === room) {
        current.allowed = false;
        current.message = allowed ? 'تعذّر تفعيل المشاركة. حاول مرة أخرى.' : 'توقّف إرسال لعبتك.';
      }
    } finally {
      if (current === room) {
        current.pending = false;
        syncMedia();
        draw();
      }
    }
  }

  function draw() {
    const app = document.getElementById('liveApp');
    if (!room || !app) return;
    let panel = document.getElementById('spectatorConsentPanel');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'spectatorConsentPanel';
      panel.className = 'spectator-consent';
      const button = document.createElement('button');
      button.id = 'spectatorConsent';
      button.type = 'button';
      button.className = 'quiet';
      button.setAttribute('aria-describedby','spectatorConsentStatus');
      button.addEventListener('click', () => consent(!room?.allowed));
      const status = document.createElement('span');
      status.id = 'spectatorConsentStatus';
      status.setAttribute('role','status');
      panel.append(button,status);
      const spot = app.querySelector('.room-head');
      if (spot) spot.append(panel);
      else app.append(panel);
    }
    const button = panel.querySelector('button');
    const status = panel.querySelector('span');
    button.textContent = room.allowed ? 'إيقاف مشاركة لعبتي' : 'أسمح بعرض لعبتي';
    button.setAttribute('aria-pressed',String(room.allowed));
    button.disabled = room.pending || !usable();
    const message = room.message || (!usable() ? 'مشاركة اللعبة غير متاحة على هذا الجهاز.' :
      active?.error ? 'تعذّر عرض اللعبة حاليًا.' :
      active && (active.peer?.connectionState === 'connected' || active.relay) ? 'حان دور لعبتك على سبورة الصف.' :
      room.allowed ? 'مشاركة اللعبة مفعّلة · بانتظار دورك.' : 'تظهر لعبتك فقط على سبورة الصف، بلا صوت.');
    if (status.textContent !== message) status.textContent = message;
  }

  function videoOnlyOffer(sdp) {
    if (typeof sdp !== 'string' || sdp.length > 32768) return false;
    const media = sdp.match(/^m=[^\r\n]+/gm) || [];
    return media.length === 1 && /^m=video\s/.test(media[0]) && /^a=recvonly\r?$/m.test(sdp);
  }

  async function answerOffer(session, offer) {
    const state = room.state;
    const rtc = window.LiveSpectatorRTC;
    const stream = session.surface?.stream;
    if (!rtc || !window.RTCPeerConnection || !stream || !videoOnlyOffer(offer)) return;
    let peer;
    try {
      peer = rtc.create();
      session.peer = peer;
      peer.onconnectionstatechange = () => {
        if (active !== session || session.peer !== peer) return;
        if (peer.connectionState === 'failed') stopPeer(session);
        draw();
      };
      await peer.setRemoteDescription({type:'offer', sdp:offer});
      if (!isCurrent(session) || session.peer !== peer) return;
      const track = stream.getVideoTracks()[0];
      if (!track) { stopPeer(session); return; }
      peer.addTrack(track, stream);
      const sdp = await rtc.localSDP(peer, await peer.createAnswer());
      if (!isCurrent(session) || session.peer !== peer) return;
      const value = await room.request('spectator_answer', {epoch:state.spectator.epoch,sdp});
      if (isCurrent(session) && value.code === room.state.code) room.accept(value);
    } catch {
      if (active === session && session.peer === peer) {
        stopPeer(session);
        // The encrypted classroom relay can continue to carry the same game surface.
        session.error = !session.relay;
        draw();
      }
    }
  }

  function syncMedia() {
    const state = room?.state;
    const cfg = state?.spectator;
    if (!sharing() || !cfg?.enabled || cfg.player !== state.me || state.phase !== 'question' ||
        (!cfg.relay_key && !cfg.offer) || Date.now() - lastUpdate >= 12000) {
      stopMedia();
      return;
    }
    if (!active || active.epoch !== cfg.epoch || active.key !== cfg.relay_key) {
      stopMedia();
      const session = {epoch:cfg.epoch,key:cfg.relay_key};
      active = session;
      try {
        session.surface = window.LiveSpectatorSurface.open(() => room?.state);
        if (cfg.relay_key && window.LiveSpectatorRelay) {
          session.relay = window.LiveSpectatorRelay.send(cfg.relay_key,
            () => session.surface.hasContent() ? session.surface.canvas : null, () => isCurrent(session));
        }
      } catch {
        session.error = true;
        return;
      }
    }
    if (cfg.offer && active.offer !== cfg.offer && active.surface?.hasContent()) {
      stopPeer(active);
      active.offer = cfg.offer;
      void answerOffer(active,cfg.offer);
    }
  }

  function update(state, request, accept) {
    if (!state?.me || state.host || !state.spectator?.enabled || state.phase === 'finished') {
      close();
      return;
    }
    if (!room || room.state.code !== state.code || room.state.me !== state.me) {
      close();
      room = {allowed:false, pending:false, lastRevoke:0, message:'', state, request, accept};
    }
    room.state = state;
    room.request = request;
    room.accept = accept;
    lastUpdate = Date.now();
    clearTimeout(expiryTimer);
    expiryTimer = setTimeout(() => { stopMedia(); draw(); }, 12000);
    if (!room.pending && state.spectator.consented === false && room.allowed) {
      room.allowed = false;
      room.message = 'انتهت المشاركة. يمكنك تفعيلها من جديد.';
    }
    if (!room.pending && !room.allowed && state.spectator.consented && lastUpdate - room.lastRevoke > 12000) {
      room.lastRevoke = lastUpdate;
      void consent(false);
    }
    syncMedia();
    draw();
  }

  window.addEventListener('pagehide', close);
  window.LiveSpectatorSender = {update,close,sharing};
})();
