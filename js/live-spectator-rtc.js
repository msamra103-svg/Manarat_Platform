// A complete offer/answer is exchanged through the classroom's authenticated signaling endpoint.
(() => {
  'use strict';
  function create(iceServers = []) {
    return new RTCPeerConnection({iceServers});
  }
  async function localSDP(peer, description) {
    await peer.setLocalDescription(description);
    if (peer.iceGatheringState !== 'complete') {
      await new Promise(resolve => {
        function finish() {
          clearTimeout(timeout);
          peer.removeEventListener('icegatheringstatechange', stateChanged);
          peer.removeEventListener('signalingstatechange', stateChanged);
          resolve();
        }
        function stateChanged() {
          if (peer.iceGatheringState === 'complete' || peer.signalingState === 'closed') finish();
        }
        const timeout = setTimeout(finish, 2500);
        peer.addEventListener('icegatheringstatechange', stateChanged);
        peer.addEventListener('signalingstatechange', stateChanged);
        stateChanged();
      });
    }
    if (peer.signalingState === 'closed' || !peer.localDescription?.sdp) throw new Error('انتهى اتصال العرض.');
    return peer.localDescription.sdp;
  }
  window.LiveSpectatorRTC = {create, localSDP};
})();
