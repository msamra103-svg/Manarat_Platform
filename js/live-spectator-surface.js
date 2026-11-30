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
    const shellCard = readQuestion(shell, '#modal[open] .question', '#modal[open] [data-action="answer"]') ||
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
  function lines(ctx, text, maxWidth, maxLines) {
    const words = String(text).trim().split(/\s+/);
    const result = [];
    let line = '';
    for (const word of words) {
      const next = line ? line+' '+word : word;
      if (!line || ctx.measureText(next).width <= maxWidth) { line = next; continue; }
      if (result.length === maxLines-1) { line += '…'; break; }
      result.push(line); line = word;
    }
    if (line) result.push(line);
    return result;
  }
  function paintCard(ctx, card) {
    ctx.fillStyle = 'rgba(12,22,39,.95)'; ctx.fillRect(24,36,width-48,height-72);
    ctx.direction='rtl'; ctx.textAlign='right'; ctx.textBaseline='middle';
    ctx.font='bold 32px Tahoma, Arial, sans-serif'; ctx.fillStyle='#fff';
    const title = lines(ctx,card.question,width-116,3);
    title.forEach((line,i)=>ctx.fillText(line,width-58,85+i*41,width-116));
    const top=104+(title.length-1)*41;
    const rows=Math.ceil(card.options.length/2);
    const h=Math.min(88, (height-78-top)/Math.max(1,rows)-9);
    card.options.forEach((option,i)=>{
      const x=i%2 ? 56 : 487, y=top+14+Math.floor(i/2)*(h+9);
      ctx.fillStyle='#243951'; ctx.fillRect(x,y,417,h);
      ctx.fillStyle='#fff'; ctx.font='24px Tahoma, Arial, sans-serif';
      const answer=lines(ctx,option,378,h>=78 ? 3 : 2);
      answer.forEach((str,n)=>ctx.fillText(str,x+398,y+h/2+(n-(answer.length-1)/2)*25,378));
    });
  }

  function supported() {
    return typeof HTMLCanvasElement !== 'undefined' && typeof HTMLCanvasElement.prototype.getContext === 'function';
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
    let directFrame=null, directView=null, attachedAt=0, canSample=false;
    const snapshot=document.createElement('canvas');
    let snapshotContext=null, snapshotReady=false;
    function detach() {
      const input=video.srcObject;
      video.pause(); video.srcObject=null;
      input?.getTracks().forEach(track=>track.stop());
      if (directFrame!==null) directView?.cancelAnimationFrame(directFrame);
      directFrame=null; directView=null; snapshotReady=false; source=null; canSample=false;
    }
    function sampleSource(canvas) {
      if (!canvas || source!==canvas || directFrame!==null) return;
      directView=canvas.ownerDocument.defaultView;
      // Sample in the engine's own animation callbacks, before its WebGL buffer is presented.
      let last=-Infinity;
      function sample(time) {
        if (source!==canvas || isClosed) return;
        if (time-last>=1000/fps && canvas.width && canvas.height) {
          last=time;
          const scale=Math.min(1,width/canvas.width,height/canvas.height);
          const w=Math.max(1,Math.round(canvas.width*scale)), h=Math.max(1,Math.round(canvas.height*scale));
          if (snapshot.width!==w || snapshot.height!==h) { snapshot.width=w; snapshot.height=h; }
          snapshotContext ||= snapshot.getContext('2d');
          try {
            snapshotContext.drawImage(canvas,0,0,w,h);
            if (!snapshotReady) snapshotContext.getImageData(0,0,1,1);
            snapshotReady=true;
          } catch {
            snapshotReady=false; snapshot.width=w; directFrame=null; return;
          }
        }
        directFrame=directView.requestAnimationFrame(sample);
      }
      directFrame=directView.requestAnimationFrame(sample);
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
        attach(scene.canvas || null); lastScan=now;
      }
      if (canSample && video.readyState<2 && now-attachedAt>1200 && directFrame===null) sampleSource(source);
      const input = source && (snapshotReady ? snapshot : (video.readyState>=2 ? video : null));
      const w=input && (input.videoWidth || input.width), h=input && (input.videoHeight || input.height);
      hasContent = false;
      // No new frames while the game is loading. The projector keeps its question visible.
      if (!(w && h) && !scene.card && !scene.status) return;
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
      if (scene.card) paintCard(ctx,scene.card);
      else if (scene.status) {
        const title=scene.status;
        ctx.font='bold 23px Tahoma, Arial, sans-serif'; ctx.direction='rtl'; ctx.textAlign='center'; ctx.textBaseline='middle';
        const y=drawn ? height-41 : height/2;
        ctx.fillStyle='rgba(12,22,39,.85)'; ctx.fillRect(35,y-25,width-70,50);
        ctx.fillStyle='#fff'; ctx.fillText(title,width/2,y,width-104);
      }
      hasContent = Boolean(drawn || scene.card || scene.status);
      if (hasContent) stream?.getVideoTracks()[0]?.requestFrame?.();
    }
    render(); timer=setInterval(render,1000/fps);
    return {stream, canvas:surface, hasContent:() => hasContent && !isClosed, close() {
      if (isClosed) return;
      isClosed=true; clearInterval(timer); detach(); stream?.getTracks().forEach(track=>track.stop());
      surface.width=1; surface.height=1; snapshot.width=1; snapshot.height=1;
    }};
  }
  window.LiveSpectatorSurface={supported,open};
})();
