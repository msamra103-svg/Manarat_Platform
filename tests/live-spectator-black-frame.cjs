const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');

async function verifyBoard(page) {
  await page.setContent('<main><div id="liveApp"><div class="room-head"></div></div><figure id="spectatorStage" hidden><span id="spectatorName"></span><video id="spectatorVideo" muted playsinline></video><canvas id="spectatorRelayCanvas"></canvas></figure></main>');
  await page.evaluate(()=>{
    window.LiveGameCatalog={projector:true};
    window.LiveSpectatorRTC={create:()=>window.peer={
      addTransceiver(){},createOffer:async()=>({}),close(){},getStats:async()=>new Map()
    },localSDP:async()=>''};
    window.LiveSpectatorRelay={receive:(_key,cb)=>{
      window.relay=cb;
      return {close(){window.relay=null;}};
    }};
  });
  await page.addScriptTag({content:fs.readFileSync('js/live-spectator-viewer.js','utf8')});
  await page.evaluate(()=>{
    const model={code:'room',index:0,phase:'question',starts_at:new Date(Date.now()-20000).toISOString(),
      deadline:new Date(Date.now()+120000).toISOString(),players:[{id:'one',name:'طالب'}],
      spectator:{enabled:true,viewer:true,player:'one',epoch:1,relay_key:'key',available:1}};
    const poll=()=>LiveSpectatorViewer.update(model,async()=>{},Date.now);
    poll();window.poll=setInterval(poll,200);
    const input=document.createElement('canvas');input.width=64;input.height=36;
    const ctx=input.getContext('2d');
    window.color='black';
    window.frame=setInterval(()=>{ctx.fillStyle=color;ctx.fillRect(0,0,64,36);},80);
    peer.ontrack({track:input.captureStream(12).getVideoTracks()[0]});
    window.sendRelay=async color=>{
      const c=document.createElement('canvas');c.width=64;c.height=36;
      const ctx=c.getContext('2d');ctx.fillStyle=color;ctx.fillRect(0,0,64,36);
      relay(await createImageBitmap(c));
    };
    window.transport=()=>spectatorStage.hidden?'question':spectatorStage.dataset.transport;
    window.boardColor=()=>Array.from(spectatorRelayCanvas.getContext('2d').getImageData(5,5,1,1).data);
  });
  await page.waitForFunction(()=>window.relay && spectatorVideo.videoWidth>0);
  assert.equal(await page.evaluate(()=>transport()),'question','decoded black video must not displace the question');
  await page.evaluate(()=>sendRelay('red'));
  await page.waitForFunction(()=>transport()==='relay' && boardColor()[0]>200);
  await page.evaluate(()=>sendRelay('black'));
  assert(await page.evaluate(()=>boardColor()[0]>200),'black relay frame must not overwrite the board');
  await page.evaluate(()=>window.color='lime');
  await page.waitForFunction(()=>transport()==='peer' && boardColor()[1]>180);
  await page.evaluate(()=>window.color='black');
  await page.waitForFunction(()=>transport()==='question' && !!window.relay);
  await page.evaluate(()=>sendRelay('blue'));
  await page.waitForFunction(()=>transport()==='relay' && boardColor()[2]>200);
  await page.evaluate(()=>{clearInterval(poll);clearInterval(frame);LiveSpectatorViewer.close();});
  console.log('PASS decoded black peer cannot mask fallback; board recovers from relay to peer and back');
}

(async () => {
  const browser = await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage();
    const shell = '<iframe id="footballGame" src="/games/football/index.html"></iframe>';
    const game = `<canvas id="pitch" width="160" height="90"></canvas><div id="instruction">استعد للتسديد</div>
      <script>
        const pitch=document.querySelector('#pitch'), gl=pitch.getContext('webgl',{preserveDrawingBuffer:false});
        const empty=document.createElement('canvas'), black=empty.getContext('2d');
        pitch.captureStream=()=>empty.captureStream(12);
        window.color=[0,0,0];
        function draw() {
          gl.clearColor(...color,1); gl.clear(gl.COLOR_BUFFER_BIT);
          black.fillStyle='black';black.fillRect(0,0,empty.width,empty.height);
          requestAnimationFrame(draw);
        }
        draw();
      </script>`;
    await page.route('https://board.test/**',route=>{
      const url=new URL(route.request().url());
      const body=url.pathname==='/games/football/index.html'?game:url.pathname==='/index.html'?shell:
        '<iframe id="liveGameFrame" src="/index.html?liveGame=1"></iframe>';
      return route.fulfill({contentType:'text/html',body});
    });
    await page.goto('https://board.test/live.html');
    await page.addScriptTag({content:fs.readFileSync('js/live-spectator-surface.js','utf8')});
    await page.evaluate(()=>{
      window.engine=document.getElementById('liveGameFrame').contentDocument.getElementById('footballGame').contentWindow;
      window.original=engine.requestAnimationFrame;
      window.surface=LiveSpectatorSurface.open(()=>({phase:'question',game_mode:'football'}));
      window.pixel=()=>Array.from(surface.canvas.getContext('2d').getImageData(480,230,1,1).data);
    });
    await page.waitForFunction(()=>engine.requestAnimationFrame!==original);
    assert.equal(await page.evaluate(()=>surface.hasContent()),false,'a black capture with a status caption is not gameplay');
    await page.evaluate(()=>engine.color=[0.02,0.74,0.18]);
    await page.waitForFunction(()=>surface.hasContent() && pixel()[1]>120);
    await page.evaluate(()=>engine.color=[0.78,0.05,0.02]);
    await page.waitForFunction(()=>surface.hasContent() && pixel()[0]>140 && pixel()[1]<80);
    await page.evaluate(()=>engine.color=[0,0,0]);
    await page.waitForFunction(()=>!surface.hasContent());
    await page.evaluate(()=>surface.close());
    assert(await page.evaluate(()=>engine.requestAnimationFrame===original));
    console.log('PASS black decoded track and status-only frames suppressed; changing real WebGL recovered, stale frames cleared, engine hook released');
    await verifyBoard(page);
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
