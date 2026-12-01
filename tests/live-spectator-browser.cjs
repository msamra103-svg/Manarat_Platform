const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { chromium } = require('playwright');
const { PGlite } = require('@electric-sql/pglite');
const { prepareDatabase, liveHandler, makeUser, create, join } = require('./lib/live-game-room.cjs');

// RFC 5389 Binding success on loopback only. This lets real Chromium peers discover
// a candidate in CI containers without depending on a public STUN or TURN service.
async function localStun() {
  const server = dgram.createSocket('udp4');
  server.on('message', (packet, remote) => {
    if (packet.length < 20 || packet.readUInt16BE(0) !== 1 || packet.readUInt32BE(4) !== 0x2112a442) return;
    const response = Buffer.alloc(32);
    response.writeUInt16BE(0x0101,0);
    response.writeUInt16BE(12,2);
    packet.copy(response,4,4,20); // magic cookie and transaction id
    response.writeUInt16BE(0x0020,20); // XOR-MAPPED-ADDRESS
    response.writeUInt16BE(8,22);
    response.writeUInt16BE(1,24);
    response.writeUInt16BE(remote.port ^ 0x2112,26);
    const ipv4 = remote.address.split('.').reduce((n, byte) => (n * 256 + Number(byte)) >>> 0, 0);
    response.writeUInt32BE((ipv4 ^ 0x2112a442) >>> 0,28);
    server.send(response,remote.port,remote.address);
  });
  await new Promise((resolve,reject) => {
    server.once('error', reject);
    server.bind(0,'127.0.0.1',resolve);
  });
  return server;
}

async function observeMedia(page, stunPort) {
  await page.addInitScript(port => {
    // Observe real WebRTC connections; do not replace the sender, media or signaling.
    const NativePeer = window.RTCPeerConnection;
    window.__testPeers = [];
    window.RTCPeerConnection = class extends NativePeer {
      constructor(config) {
        super({...config, iceServers:[{urls:'stun:127.0.0.1:' + port}]});
        window.__testPeers.push(this);
      }
    };
    window.__captureRequests = [];
    for (const kind of ['getUserMedia', 'getDisplayMedia']) {
      if (!navigator.mediaDevices?.[kind]) continue;
      navigator.mediaDevices[kind] = () => {
        window.__captureRequests.push(kind);
        return Promise.reject(new Error('This scenario only permits the native game surface'));
      };
    }
  },stunPort);
}

async function seeQuestion(projector, text) {
  const question = projector.locator('.question-panel').filter({hasText:text});
  await question.waitFor({state:'visible',timeout:20000});
  await projector.locator('#spectatorVideo').waitFor({state:'hidden',timeout:12000});
}

async function seeStream(projector, name) {
  const stage = projector.locator('#spectatorStage[data-showing="video"][data-transport="peer"]').filter({hasText:name});
  await stage.waitFor({state:'visible',timeout:60000});
  await projector.waitForFunction(() => {
    const video = document.getElementById('spectatorVideo');
    return video && video.readyState >= 2 && video.videoWidth >= 100 &&
      video.srcObject?.getVideoTracks().some(t => !t.muted && t.readyState === 'live');
  },null,{timeout:30000});
  assert.equal(await projector.locator('#spectatorVideo').evaluate(v => v.srcObject.getAudioTracks().length),0);
}

async function sampleView(projector) {
  return projector.locator('#spectatorRelayCanvas').evaluate(video => {
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data);
  });
}

async function waitForChangedView(projector, before) {
  await projector.waitForFunction(baseline => {
    const video = document.getElementById('spectatorRelayCanvas');
    if (!video?.width) return false;
    const canvas = document.createElement('canvas');
    canvas.width = 24;
    canvas.height = 16;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, 24, 16);
    const frame = ctx.getImageData(0, 0, 24, 16).data;
    let changed = 0;
    for (let i = 0; i < frame.length; i += 4) {
      if (Math.abs(frame[i] - baseline[i]) + Math.abs(frame[i+1] - baseline[i+1]) +
          Math.abs(frame[i+2] - baseline[i+2]) > 32) changed++;
    }
    return changed > 12;
  }, before, {timeout:30000});
}

async function noActiveVideo(page) {
  await page.waitForFunction(() => window.__testPeers.every(peer =>
    peer.connectionState === 'closed' || !peer.getSenders().some(s => s.track?.readyState === 'live')
  ), null, {timeout:20000});
}

async function checkExpandedMission(db, host, student) {
  const text = 'يدرس فريقان من الطلاب أثر الضوء في نمو النباتات. زرع الفريقان بذورًا من النوع نفسه، واستخدما الكمية نفسها من الماء والتربة. وضع الفريق الأول أصيصه بجوار النافذة ووضع الفريق الثاني أصيصه داخل خزانة مظلمة، ثم سجّلا الملاحظات طوال أسبوع. أي عامل غيّره الطلاب في هذه التجربة؟';
  const options = ['نوع البذور', 'كمية الماء', 'نوع التربة', 'مدة التجربة', 'حجم الأصيص', 'كمية الضوء'];
  const question = {type:'multiple_choice', text, options, correct:5, points:10};
  await db.query('update manarat_games set data=$1 where id=$2', [JSON.stringify({questions:[question]}), 'game']);
  // Simulate picking the first sign at the native game's normal message boundary.
  // The live room, school adapter, expanded dialog, grade and projected canvas are real.
  await student.route('**/games/muhimmat-almaarifa/index.html*', route => route.fulfill({
    contentType:'text/html',
    body:`<button disabled>فتح سؤال الجولة</button><script>
      const game = {protocol:'mm-school/1',game:'muhimmat-almaarifa'};
      const button = document.querySelector('button');
      addEventListener('message', ({data}) => {
        if (data.type !== 'config') return;
        button.disabled = false;
        button.onclick = () => parent.postMessage({...game, type:'answer', channel:data.channel,
          index:0, questionId:data.questions[0].id, value:0, requestId:'test-sign'},location.origin);
      });
      parent.postMessage({...game,type:'ready'},location.origin);
    </script>`
  }));
  const code = await create(host,'muhimmat-almaarifa');
  await join(student,code,'طالب المختبر');
  await host.locator('[data-action=start]').click();
  const shell = student.frameLocator('#liveGameFrame');
  await shell.frameLocator('#missionKnowledgeFrame').getByRole('button').click();
  const dialog = shell.locator('#modal[open]');
  assert.equal(await dialog.getByRole('heading').innerText(),text);
  assert.deepEqual(await dialog.locator('#liveMissionChoices button').allTextContents(),options);
  const painted = await student.evaluate(() => {
    const prototype = CanvasRenderingContext2D.prototype;
    const fillText = prototype.fillText;
    const words = [];
    prototype.fillText = function(label,x,y,...rest) {
      const point = this.getTransform().transformPoint({x,y});
      if (point.y >= 0 && point.y < this.canvas.height && point.x >= 0 && point.x <= this.canvas.width) words.push(label);
      return fillText.call(this,label,x,y,...rest);
    };
    try {
      const surface = LiveSpectatorSurface.open(() => ({phase:'question', game_mode:'muhimmat-almaarifa'}));
      surface.close();
      return words.join(' ');
    } finally {
      prototype.fillText = fillText;
    }
  });
  assert.ok(painted.includes(text),'the complete long question is drawn on the projected canvas');
  for (const option of options) assert.ok(painted.includes(option),'missing projected choice: ' + option);
  await dialog.getByRole('button',{name:options[5],exact:true}).click();
  await student.locator('#liveGameFeedback').filter({hasText:'إجابة صحيحة'}).waitFor();
  console.log('PASS the expanded mission question and all six choices reach the projected canvas and submit one grade');
}

(async () => {
  const db = new PGlite();
  const stun = await localStun();
  const browser = await chromium.launch({headless:true,
    executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
      '--disable-background-timer-throttling','--disable-renderer-backgrounding',
      '--allow-loopback-in-peer-connection','--disable-features=WebRtcHideLocalIpsWithMdns',
      '--force-webrtc-ip-handling-policy=default_public_and_private_interfaces']});
  try {
    await prepareDatabase(db);
    const edge = liveHandler(db);
    const [host, projector, first, second] = await Promise.all([true,true,false,false]
      .map(teacher => makeUser(browser,edge,teacher)));
    await Promise.all([first,second,projector].map(page=>observeMedia(page,stun.address().port)));
    for (const student of [first,second]) await student.setViewportSize({width:540,height:430});
    const code = await create(host, 'classic', {projectorMode:'students'});
    const firstName = 'سالم', secondName = 'فهد';
    await join(first, code, firstName);
    await first.locator('#spectatorConsent').click();
    await join(second, code, secondName);
    await second.locator('#spectatorConsent').click();
    await projector.goto(await host.locator('#projectorLink').getAttribute('href'));
    await host.locator('[data-action=start]').click();
    await seeQuestion(projector,'ما عاصمة قطر');
    await projector.locator('#spectatorStage[data-showing="video"]').waitFor({timeout:60000});
    const label = await projector.locator('#spectatorStage').innerText();
    assert.ok(label.includes(firstName) || label.includes(secondName), 'the projected game identifies its player');
    const selected = label.includes(firstName) ? first : second;
    const standby = selected === first ? second : first;
    const selectedName = selected === first ? firstName : secondName;
    const standbyName = selected === first ? secondName : firstName;
    await seeStream(projector,selectedName);
    await noActiveVideo(standby);
    // With one long question open, the projector rotates without a teacher click.
    await seeStream(projector,standbyName);
    await noActiveVideo(selected);
    assert.equal(await projector.locator('#liveApp').getAttribute('data-phase'),'question');
    await host.locator('[data-action=reveal]').click();
    await host.locator('[data-action=next]').click();
    await seeQuestion(projector,'كم عدد أضلاع المثلث');
    await seeStream(projector,selectedName);
    await noActiveVideo(standby);
    await host.locator('[data-action=spectator_next]').click();
    await seeStream(projector,standbyName);
    await noActiveVideo(selected);
    console.log('PASS timed rotation, new question and teacher control change the displayed student');

    // Withdrawing a live stream immediately releases its track and rotates to another participant.
    await standby.locator('#spectatorConsent').click();
    await noActiveVideo(standby);
    await seeStream(projector,selectedName);
    await host.locator('[data-action=spectator_mode]').click();
    await seeQuestion(projector,'كم عدد أضلاع المثلث');
    await Promise.all([first,second].map(noActiveVideo));
    assert.deepEqual(await first.evaluate(() => window.__captureRequests),[]);
    assert.deepEqual(await second.evaluate(() => window.__captureRequests),[]);
    console.log('PASS withdrawing a live feed and switching off an active projector restores the question and releases tracks');

    // End the two-device room, then exercise the much heavier 3D football renderer
    // with one player. This keeps CI performance independent of shared GPU load.
    host.once('dialog', dialog => dialog.accept());
    await host.locator('[data-action=finish]').click();
    await host.locator('#awardStage').waitFor();
    await second.goto('about:blank');
    await projector.goto('about:blank');
    const footballCode=await create(host,'football',{projectorMode:'students'});
    await join(first,footballCode,firstName);
    await first.locator('#spectatorConsent').click();
    await projector.goto(await host.locator('#projectorLink').getAttribute('href'));
    await host.locator('[data-action=start]').click();
    await seeQuestion(projector,'ما عاصمة قطر');
    const nativeGame = first.frameLocator('#liveGameFrame').frameLocator('#footballGame');
    await nativeGame.locator('#modePenalties').click();
    await nativeGame.locator('#skip').click();
    await seeStream(projector,firstName);
    const before = await sampleView(projector);
    await nativeGame.locator('#shoot').click();
    await first.frameLocator('#liveGameFrame').locator('#modal [data-action=answer]').first().waitFor();
    await waitForChangedView(projector,before);
    // An actual decoded, changing video track must be arriving through the peer.
    const receiverStats = await projector.evaluate(async () => {
      for (const pc of window.__testPeers) {
        const reports = Array.from((await pc.getStats()).values());
        const video = reports.find(r => r.type === 'inbound-rtp' && r.kind === 'video' && r.framesDecoded > 1);
        if (video) return {frames:video.framesDecoded, bytes:video.bytesReceived};
      }
      return null;
    });
    assert.ok(receiverStats?.bytes > 0);
    console.log('PASS question appears first, the named student sends real changing football video and the shot opens its question');

    await first.context().close();
    await seeQuestion(projector,'ما عاصمة قطر');
    console.log('PASS a disconnected football device gives the projector back its question');
    await projector.goto('about:blank');
    await checkExpandedMission(db,host,second);
  } finally {
    stun.close();
    await browser.close();
    await db.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
