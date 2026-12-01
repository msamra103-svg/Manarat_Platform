/* A classroom can still project the current game if its Wi-Fi blocks peer connections.
   Only the selected pair receives the single-use channel secret from the classroom API. */
(() => {
  'use strict';
  let endpoint;
  const MAX_FRAME = 24000;
  const FRAME_INTERVAL = 300;
  const REQUEST_INTERVAL = 1800;
  const encoder = new TextEncoder();

  function configure(base, apiKey) {
    const url = new URL('/realtime/v1/websocket', base);
    if (url.protocol !== 'https:') return;
    url.protocol = 'wss:';
    url.searchParams.set('vsn', '1.0.0');
    url.searchParams.set('apikey', apiKey);
    endpoint = url.href;
  }
  const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, '0')).join('');
  const base64 = bytes => btoa(String.fromCharCode(...bytes));
  const unpack = str => Uint8Array.from(atob(str), char => char.charCodeAt(0));
  const random = n => crypto.getRandomValues(new Uint8Array(n));

  function link(secret, isViewer, getCanvas, permitted, onFrame) {
    let closed = false, joined = false, socket, key, channel;
    let ref = 0, sequence = 0, joinRef = '', requestId = '', lastFrame = -1;
    let activeUntil = 0, sending = false, decoding = false, frameTimer, ping, retry, heartbeat;
    let previousRequest = '', previousFrame = -1;
    const thumbnail = isViewer ? null : document.createElement('canvas');
    const ctx = thumbnail?.getContext('2d', {alpha:false});
    function message(topic, event, payload) {
      if (closed || socket?.readyState !== WebSocket.OPEN || socket.bufferedAmount > 90000) return '';
      const id = String(++ref);
      socket.send(JSON.stringify({topic,event,payload,ref:id}));
      return id;
    }
    function stopTimers() {
      clearInterval(frameTimer); clearInterval(ping); clearInterval(heartbeat);
    }
    function close() {
      closed = true;
      stopTimers();
      clearTimeout(retry);
      socket?.close();
      key = null;
      activeUntil = 0;
    }
    function header(kind, ticket, n) { return encoder.encode(kind + '/' + ticket + '/' + n); }

    async function transmit(kind, ticket, n, bytes) {
      if (!joined || closed || !key) return;
      const iv = random(12);
      const cipher = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header(kind,ticket,n)},key,bytes);
      if (!joined || closed || (!isViewer && (!permitted() || ticket !== requestId || performance.now() >= activeUntil))) return;
      message(channel,'broadcast',{type:'broadcast',event:kind,payload:{ticket,n,iv:base64(iv),data:base64(new Uint8Array(cipher))}});
    }
    function demand() {
      if (!joined || closed) return;
      previousRequest = requestId; previousFrame = lastFrame;
      requestId = hex(random(12)); lastFrame = -1;
      transmit('watch',requestId,0,new Uint8Array()).catch(() => {});
    }
    async function capture() {
      if (closed || !joined || sending || !permitted() || performance.now() >= activeUntil) return;
      const canvas = getCanvas();
      if (!canvas?.width || !canvas.height || !ctx) return;
      const ticket = requestId;
      sending = true;
      try {
        // Detailed pitches and crowds can exceed the channel budget even when
        // text cards fit. Downsample this same frame until it fits.
        let blob;
        for (const [maxWidth, maxHeight, quality] of [[640,384,0.52],[448,252,0.45],[320,180,0.36],[192,108,0.3]]) {
          const scale = Math.min(1,maxWidth/canvas.width,maxHeight/canvas.height);
          const w = Math.max(1, Math.round(canvas.width*scale)), h = Math.max(1, Math.round(canvas.height*scale));
          if (thumbnail.width !== w || thumbnail.height !== h) { thumbnail.width=w; thumbnail.height=h; }
          ctx.drawImage(canvas,0,0,w,h);
          blob = await new Promise(resolve => thumbnail.toBlob(resolve,'image/jpeg',quality));
          if (closed || !permitted()) return;
          if (blob?.size && blob.size <= MAX_FRAME) break;
        }
        if (blob?.size && blob.size <= MAX_FRAME && !closed && permitted()) {
          await transmit('frame',ticket,++sequence,await blob.arrayBuffer());
        }
      } catch { /* A blocked canvas leaves the projector on its question. */ }
      finally { sending=false; }
    }
    async function receive(packet) {
      if (closed || !joined || !key) return;
      const kind = packet.event, data = packet.payload;
      if (kind !== (isViewer?'frame':'watch') || !data || !/^[0-9a-f]{24}$/.test(data.ticket) ||
          !Number.isSafeInteger(data.n) || data.n < 0 || typeof data.iv!=='string' || data.iv.length!==16 ||
          typeof data.data!=='string' || data.data.length > (MAX_FRAME+16)*4/3+4) return;
      if (isViewer && (decoding || ![requestId,previousRequest].includes(data.ticket) ||
          data.n <= (data.ticket===requestId?lastFrame:previousFrame))) return;
      if (!isViewer && (data.n!==0 || data.data.length!==24 || !permitted())) return;
      if (isViewer) decoding=true;
      try {
        const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:unpack(data.iv),additionalData:header(kind,data.ticket,data.n)},key,unpack(data.data));
        if (closed || !joined) return;
        if (!isViewer) {
          if (!bytes.byteLength && data.ticket!==requestId && permitted()) {
            requestId=data.ticket; activeUntil=performance.now()+REQUEST_INTERVAL*2;
            capture();
          }
          return;
        }
        if (!bytes.byteLength) return;
        const blob=new Blob([bytes],{type:'image/jpeg'});
        const bitmap=await createImageBitmap(blob);
        if (closed || ![requestId,previousRequest].includes(data.ticket) || bitmap.width>640 || bitmap.height>384) {
          bitmap.close(); return;
        }
        if (data.ticket===requestId) lastFrame=data.n;
        else previousFrame=data.n;
        onFrame(bitmap);
      } catch { /* Frames from a different classroom epoch cannot be opened. */ }
      finally { if (isViewer) decoding=false; }
    }
    function connect() {
      if (closed) return;
      const ws=new WebSocket(endpoint);
      socket=ws;
      ws.onopen=() => {
        if (closed) { ws.close(); return; }
        joinRef=message(channel,'phx_join',{config:{broadcast:{self:false,ack:false},presence:{enabled:false},postgres_changes:[],private:false}});
        heartbeat=setInterval(()=>message('phoenix','heartbeat',{}),20000);
      };
      ws.onmessage=e => {
        if (closed || typeof e.data!=='string' || e.data.length>35000) return;
        try {
          const p=JSON.parse(e.data);
          if(p.topic!==channel) return;
          if(p.event==='phx_reply' && p.ref===joinRef) {
            if(p.payload.status!=='ok') { ws.close(); return; }
            joined=true;
            if(isViewer) {demand();ping=setInterval(demand,REQUEST_INTERVAL);}
            else frameTimer=setInterval(capture,FRAME_INTERVAL);
          } else if(p.event==='broadcast') receive(p.payload);
          else if(p.event==='phx_error'||p.event==='phx_close') ws.close();
        } catch { /* Unknown protocol message. */ }
      };
      ws.onclose=() => {
        joined=false; activeUntil=0; stopTimers();
        if(!closed) retry=setTimeout(connect,2000);
      };
    }
    if (endpoint && /^[a-f0-9]{64}$/.test(secret) && window.crypto?.subtle && window.WebSocket) {
      const raw=Uint8Array.from(secret.match(/../g),v=>parseInt(v,16));
      (async()=>{
        const digest=await crypto.subtle.digest('SHA-256',raw);
        const imported=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
        raw.fill(0);
        if (closed) return;
        key=imported;channel='realtime:school-screen-'+hex(new Uint8Array(digest));
        connect();
      })().catch(close);
    }
    return {close};
  }
  window.LiveSpectatorRelay={configure,
    receive:(secret,onFrame)=>link(secret,true,null,null,onFrame),
    send:(secret,getCanvas,permitted)=>link(secret,false,getCanvas,permitted,null)
  };
})();
