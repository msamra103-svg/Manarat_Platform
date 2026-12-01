/* A broadcast surface built only from the current game's framebuffer and visible game prompts. */
(() => {
  'use strict';
  const width = 960, height = 540, fps = 15;
  const games = {
    football: '#pitch', basketball: '#pitch', volleyball: '#pitch', fishing: '#pitch',
    bowling: '#lane', 'target-shooting': '#scene', 'qatar-runner': '#view', 'qatar-hero': '#view',
    race: '#webgl-container canvas', 'qatar-camel-race': '#qcr-stage canvas',
    'horse-jumping-race': '#qcr-stage canvas', 'muhimmat-almaarifa': '#view', puzzle: '#puzzleCanvas'
  };
  function visible(element) {
    if (!element || !element.getClientRects().length) return false;
    if (element.checkVisibility) return element.checkVisibility({checkVisibilityCSS:true, checkOpacity:true});
    return element.ownerDocument.defaultView.getComputedStyle(element).visibility !== 'hidden';
  }
  // Both the browsing context AND its current document must be part of this game.
  // Never follow an iframe into a dashboard, external page or another participant's room.
  function frameDocument(frame, relative, gameShell = false) {
    if (!frame) return null;
    try {
      const doc = frame.contentDocument;
      if (!doc) return null;
      const url = new URL(doc.URL);
      if (url.origin !== location.origin || url.pathname !== new URL(relative, location.href).pathname ||
          (gameShell && url.searchParams.get('liveGame') !== '1')) return null;
      return doc;
    } catch { return null; }
  }

  function readQuestion(doc, headingSelector, optionSelector) {
    const heading = doc?.querySelector(headingSelector);
    if (!visible(heading)) return null;
    const question = heading.textContent.trim();
    if (!question) return null;
    const options = Array.from(doc.querySelectorAll(optionSelector)).filter(visible).slice(0,6)
      .map(option => option.textContent.trim());
    return {question, options};
  }
  function findScene(state) {
    const textView = document.getElementById('liveGameText');
    if (visible(textView)) {
      return {card:readQuestion(document, '#liveGameQuestion', '#liveGameChoices button')};
    }
    if (state?.game_mode === 'knowledge-race')
      return {card:readQuestion(document, '#liveApp .question', '#liveApp [data-choice] span')};
    const shell = frameDocument(document.getElementById('liveGameFrame'), 'index.html', true);
    if (!shell) return {};
    const mode = state?.game_mode;
    const box = mode === 'puzzle' ? 'originalPuzzle' : mode === 'race' ? 'originalRace' :
      mode === 'qatar-camel-race' ? 'camelRaceFrame' : mode === 'horse-jumping-race' ? 'horseRaceFrame' :
      mode === 'muhimmat-almaarifa' ? 'missionKnowledgeFrame' : mode + 'Game';
    const frame = Object.hasOwn(games,mode) ? shell.getElementById(box) : null;
    const folder = mode === 'race' ? 'champions-race' : mode;
    const engine = frameDocument(frame, mode === 'puzzle' ? 'games/puzzle.html' : 'games/' + folder + '/index.html');
    const canvas = engine?.querySelector(games[mode]);
    // Puzzle's parent always labels its board with a question; show the actual pieces.
    const shellCard = readQuestion(shell, '#modal[open] .question',
      '#modal[open] [data-action="answer"], #modal[open] #liveMissionChoices button') ||
      (!engine ? readQuestion(shell,'#app .game-layout .question','#app .game-layout [data-action="answer"]') : null);
    const card = shellCard || readQuestion(engine,'#questionText, #qText, #qcr-q-text, #q-text-el',
      '#choices button, #qOptions button, #qBody button, .qcr-choices button, #q-answers-container button');
    const result = shell.querySelector('.live-round-result h2');
    const status = shellCard || card ? '' : visible(result) ? result.textContent.trim() : firstVisibleText(engine,
      ['#momentTitle', '#resultTitle', '#welcomeTitle', '#introGameTitle', '#qcr-start h1', '#stageTitle',
       '#victoryMsg1Text', '#center-banner', '#instruction', '#question', '#hud-checkpoint-txt', '#qcr-toast', '#toast']);
    const indicator = engine?.querySelector('#reticle, #crosshair');
    return {canvas:visible(canvas) ? canvas : null, card, status, indicator:visible(indicator) ? indicator : null};
  }
  function firstVisibleText(doc, selectors) {
    if (doc) for (const selector of selectors) {
      const item = doc.querySelector(selector);
      if (visible(item) && item.textContent.trim()) return item.textContent.trim();
    }
    return '';
  }
  function wrapText(ctx, text, maxWidth) {
    const lines = [];
    let line = '';
    for (const word of text.trim().split(/\s+/)) {
      const next = line ? line + ' ' + word : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    return lines;
  }

  function cardLayout(ctx, card) {
    // Try classroom-sized type first. Longer prompts can use the full card height.
    let layout;
    const available = height - 112;
    for (const titleSize of [32, 28, 24, 20]) {
      const answerSize = Math.round(titleSize * 0.75);
      const titleStep = Math.ceil(titleSize * 1.35);
      const answerStep = Math.ceil(answerSize * 1.3);
      ctx.font = 'bold ' + titleSize + 'px Tahoma, Arial, sans-serif';
      const title = wrapText(ctx, card.question, width - 116);
      ctx.font = answerSize + 'px Tahoma, Arial, sans-serif';
      const answers = card.options.map(option => wrapText(ctx, option, 378));
      const rows = [];
      for (let index = 0; index < answers.length; index += 2) {
        const count = Math.max(answers[index].length, answers[index + 1]?.length || 0);
        rows.push(Math.max(54, count * answerStep + 16));
      }
      const required = title.length * titleStep + 12 + rows.reduce((sum, row) => sum + row + 8, 0);
      layout = {titleSize, answerSize, titleStep, answerStep, title, answers, rows, required};
      if (required <= available) break;
    }
    return layout;
  }

  function paintCard(ctx, layout) {
    ctx.fillStyle = 'rgba(12,22,39,.95)';
    ctx.fillRect(24,36,width-48,height-72);
    ctx.save();
    const available = height - 112;
    const scale = Math.min(1, available / layout.required);
    ctx.translate(width * (1 - scale) / 2, 56);
    ctx.scale(scale, scale);
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold ' + layout.titleSize + 'px Tahoma, Arial, sans-serif';
    ctx.fillStyle = '#fff';
    layout.title.forEach((line, i) => ctx.fillText(line, width-58, (i+0.5)*layout.titleStep, width-116));
    ctx.font = layout.answerSize + 'px Tahoma, Arial, sans-serif';
    let y = layout.title.length * layout.titleStep + 12;
    const extra = Math.min(26, Math.max(0, available-layout.required) / Math.max(1,layout.rows.length));
    layout.rows.forEach((row, i) => {
      const h = row + extra;
      for (let col = 0; col < 2; col++) {
        const answer = layout.answers[i*2 + col];
        if (!answer) continue;
        const x = col ? 56 : 487;
        ctx.fillStyle = '#243951';
        ctx.fillRect(x, y, 417, h);
        ctx.fillStyle = '#fff';
        answer.forEach((line, n) => ctx.fillText(line, x+398, y+h/2+(n-(answer.length-1)/2)*layout.answerStep, 378));
      }
      y += h + 8;
    });
    ctx.restore();
  }

  function supported() {
    return typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.getContext === 'function';
  }
  // A video track can be live while its WebGL framebuffer is clear.
  function pixelProbe() {
    const tile = document.createElement('canvas');
    tile.width = 32; tile.height = 18;
    const probe = tile.getContext('2d', {willReadFrequently:true});
    return image => {
      try {
        probe.clearRect(0,0,32,18);
        probe.drawImage(image,0,0,32,18);
        const pixels = probe.getImageData(0,0,32,18).data;
        let lit = 0;
        for (let i=0; i<pixels.length; i+=4) {
          if (pixels[i+3] > 16 && Math.max(pixels[i],pixels[i+1],pixels[i+2]) > 12 && ++lit >= 3) return true;
        }
      } catch { /* Unreadable or not yet decoded. */ }
      return false;
    };
  }
  function open(getState) {
    if (!supported()) throw new Error('هذا المتصفح لا يدعم بثّ اللعبة.');
    const surface=document.createElement('canvas');
    surface.width=width; surface.height=height;
    const ctx=surface.getContext('2d',{alpha:false});
    if (!ctx) throw new Error('تعذّر تجهيز صورة اللعبة.');
    let stream=null;
    try {stream=surface.captureStream?.(fps) || null;} catch { /* A transport can still send game-only images from the surface. */ }
    const video=document.createElement('video');
    video.muted=true; video.autoplay=true; video.playsInline=true;
    let source=null, scene={}, timer, lastScan=-Infinity, isClosed=false, hasContent=false;
    const visiblePixels=pixelProbe();
    let cardKey=null, layout=null, published=false;
    let directFrame=null, directView=null, attachedAt=0, canSample=false;
    const snapshot=document.createElement('canvas');
    let snapshotContext=null, lastSnapshot=-Infinity, goodVideoAt=-Infinity, restoreAnimation=null;
    function detach() {
      const input=video.srcObject;
      video.pause(); video.srcObject=null;
      input?.getTracks().forEach(track=>track.stop());
      if (directFrame!==null) directView?.cancelAnimationFrame(directFrame);
      restoreAnimation?.(); restoreAnimation=null;
      directFrame=null; directView=null; lastSnapshot=-Infinity; goodVideoAt=-Infinity; source=null; canSample=false;
    }
    function sampleSource(canvas) {
      if (!canvas || source!==canvas || directFrame!==null) return;
      directView=canvas.ownerDocument.defaultView;
      const view=directView;
      const original=view.requestAnimationFrame;
      let lastAttempt=-Infinity;
      function copy(afterGameCallback) {
        const now=performance.now();
        if (source!==canvas || isClosed || now-goodVideoAt<180 || now-lastSnapshot<1000/fps ||
            (!afterGameCallback && now-lastAttempt<1000/fps) || !canvas.width || !canvas.height) return;
        // The independent sampler also covers static boards and timer-driven engines.
        lastAttempt=now;
        if (!visiblePixels(canvas)) return;
        const scale=Math.min(1,width/canvas.width,height/canvas.height);
        const w=Math.max(1,Math.round(canvas.width*scale)), h=Math.max(1,Math.round(canvas.height*scale));
        if (snapshot.width!==w || snapshot.height!==h) { snapshot.width=w; snapshot.height=h; }
        try {
          snapshotContext ||= snapshot.getContext('2d');
          snapshotContext.clearRect(0,0,w,h);
          snapshotContext.drawImage(canvas,0,0,w,h);
          lastSnapshot=now;
        } catch { /* The engine can lose or replace its context during a round. */ }
      }
      // With preserveDrawingBuffer=false some browsers discard WebGL pixels
      // before an independent timer gets to read them. Copy after the game's draw
      // in its own callback, before the browser presents and clears the buffer.
      const wrapped=function(callback) {
        return original.call(view,function(time) {
          try { return callback.call(this,time); }
          finally { if (view.requestAnimationFrame===wrapped && source===canvas && !isClosed) copy(true); }
        });
      };
      view.requestAnimationFrame=wrapped;
      restoreAnimation=()=>{ if (view.requestAnimationFrame===wrapped) view.requestAnimationFrame=original; };
      function sample() {
        if (source!==canvas || isClosed) return;
        copy(false);
        directFrame=original.call(view,sample);
      }
      directFrame=original.call(view,sample);
    }
    function attach(canvas) {
      if (source === canvas) return;
      detach();
      source=canvas;
      if (!source) return;
      attachedAt=performance.now(); canSample=true;
      try {
        // Capturing the rendered canvas avoids copying a cleared WebGL backbuffer.
        const input=source.captureStream(fps);
        video.srcObject=input;
        const current=source;
        video.play()?.catch(()=>{ if (source === current) sampleSource(current); });
      } catch (error) { canSample=error.name !== 'SecurityError'; if (canSample) sampleSource(source); }
    }
    function render() {
      if (isClosed) return;
      const now=performance.now();
      const state=getState();
      if (now-lastScan>=180) {
        scene = state?.phase==='question' ? findScene(state) : {};
        const key = scene.card ? JSON.stringify(scene.card) : null;
        if (key !== cardKey) {
          cardKey = key;
          layout = scene.card ? cardLayout(ctx,scene.card) : null;
        }
        attach(scene.canvas || null); lastScan=now;
      }
      const decoded = source && video.readyState>=2 && visiblePixels(video);
      if (decoded) goodVideoAt=now;
      if (source && !decoded && canSample && now-attachedAt>300 && directFrame===null) sampleSource(source);
      const input = decoded ? video : now-lastSnapshot<900 ? snapshot : null;
      const w=input && (input.videoWidth || input.width), h=input && (input.videoHeight || input.height);
      hasContent = false;
      // No new frames while the game is loading. The projector keeps its question visible.
      if (!(w && h) && !scene.card) {
        // Clear the outgoing track once so an encoder repeating its last frame
        // cannot keep an old student's action or prompt on the board.
        if (published) { ctx.fillStyle='#000'; ctx.fillRect(0,0,width,height); stream?.getVideoTracks()[0]?.requestFrame?.(); }
        published=false;
        return;
      }
      ctx.fillStyle='#122134'; ctx.fillRect(0,0,width,height);
      let drawn=false;
      if (w && h) {
        const scale=Math.min(width/w,height/h), x=(width-w*scale)/2, y=(height-h*scale)/2;
        try {
          ctx.drawImage(input,x,y,w*scale,h*scale); drawn=true;
          if (scene.indicator && !scene.card) {
            const bounds=source.getBoundingClientRect(), reticle=scene.indicator.getBoundingClientRect();
            const rx=x+w*scale*(reticle.x+reticle.width/2-bounds.x)/bounds.width;
            const ry=y+h*scale*(reticle.y+reticle.height/2-bounds.y)/bounds.height;
            if (Number.isFinite(rx) && Number.isFinite(ry) && rx>=x && rx<=width-x && ry>=y && ry<=height-y) {
              ctx.beginPath(); ctx.arc(rx,ry,11,0,2*Math.PI);
              ctx.moveTo(rx-16,ry); ctx.lineTo(rx-6,ry); ctx.moveTo(rx+6,ry); ctx.lineTo(rx+16,ry);
              ctx.moveTo(rx,ry-16); ctx.lineTo(rx,ry-6); ctx.moveTo(rx,ry+6); ctx.lineTo(rx,ry+16);
              ctx.lineWidth=4; ctx.strokeStyle='#142538'; ctx.stroke();
              ctx.lineWidth=2; ctx.strokeStyle='#fff'; ctx.stroke();
            }
          }
        } catch { /* Game loading / frame replacement. */ }
      }
      if (layout) paintCard(ctx,layout);
      else if (scene.status) {
        const title=scene.status;
        ctx.font='bold 23px Tahoma, Arial, sans-serif'; ctx.direction='rtl'; ctx.textAlign='center'; ctx.textBaseline='middle';
        const y=drawn ? height-41 : height/2;
        ctx.fillStyle='rgba(12,22,39,.85)'; ctx.fillRect(35,y-25,width-70,50);
        ctx.fillStyle='#fff'; ctx.fillText(title,width/2,y,width-104);
      }
      hasContent = Boolean(drawn || scene.card);
      published=hasContent;
      if (hasContent) stream?.getVideoTracks()[0]?.requestFrame?.();
    }
    render(); timer=setInterval(render,1000/fps);
    return {stream, canvas:surface, hasContent:() => hasContent && !isClosed, close() {
      if (isClosed) return;
      isClosed=true; clearInterval(timer); detach(); stream?.getTracks().forEach(track=>track.stop());
      surface.width=1; surface.height=1; snapshot.width=1; snapshot.height=1;
    }};
  }
  window.LiveSpectatorSurface={supported,open,pixelProbe};
})();
