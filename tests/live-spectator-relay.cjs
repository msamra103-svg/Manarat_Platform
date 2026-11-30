const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {randomBytes}=require('node:crypto');
const fs=require('node:fs');

(async () => {
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--no-sandbox']});
  const channels=new Map();
  const traffic=[];
  const script=fs.readFileSync('js/live-spectator-relay.js','utf8');
  async function client() {
    const ctx=await browser.newContext();
    await ctx.route('https://class.test/**',route=>route.fulfill({contentType:'text/html',body:'<canvas width="200" height="120"></canvas>'}));
    await ctx.routeWebSocket('**/realtime/v1/websocket*',socket=>{
      let topic;
      socket.onMessage(data=>{
        const m=JSON.parse(data);
        if(m.event==='phx_join'){
          topic=m.topic;
          if(!channels.has(topic)) channels.set(topic,new Set());
          channels.get(topic).add(socket);
          socket.send(JSON.stringify({topic,event:'phx_reply',ref:m.ref,payload:{status:'ok',response:{}}}));
        } else if(m.event==='broadcast'){
          traffic.push(m);
          for(const other of channels.get(topic)||[]) if(other!==socket) other.send(data);
        }
      });
      socket.onClose(()=>channels.get(topic)?.delete(socket));
    });
    const page=await ctx.newPage();await page.goto('https://class.test/');
    await page.addScriptTag({content:script});
    await page.evaluate(()=>LiveSpectatorRelay.configure('https://class.test/functions/v1/','publishable-test'));
    return page;
  }
  try {
    const [student,board]=await Promise.all([client(),client()]);
    const secret=randomBytes(32).toString('hex');
    await student.evaluate(key=>{
      window.allowed=true;
      const canvas=document.querySelector('canvas'), context=canvas.getContext('2d');
      window.paint=color=>{context.fillStyle=color;context.fillRect(0,0,200,120);};paint('red');
      window.feed=LiveSpectatorRelay.send(key,()=>canvas,()=>window.allowed);
    },secret);
    await board.evaluate(key=>{
      window.colors=[];
      const context=document.querySelector('canvas').getContext('2d');
      window.feed=LiveSpectatorRelay.receive(key,bitmap=>{
        context.drawImage(bitmap,0,0);bitmap.close();
        const [red,,blue]=context.getImageData(10,10,1,1).data;
        colors.push(red>180?'red':blue>180?'blue':'other');
      });
    },secret);
    await board.waitForFunction(()=>window.colors.includes('red'));
    await student.evaluate(()=>paint('blue'));
    await board.waitForFunction(()=>window.colors.includes('blue'));
    assert(traffic.some(m=>m.payload.event==='watch') && traffic.some(m=>m.payload.event==='frame'));
    assert(!JSON.stringify(traffic).includes(secret));
    assert(traffic.every(m=>!m.payload.payload.data.startsWith('/9j/')),'JPEG must be encrypted in transport');
    await student.evaluate(()=>{window.allowed=false;window.feed.close();});
    const before=traffic.filter(m=>m.payload.event==='frame').length;
    await new Promise(resolve=>setTimeout(resolve,750));
    assert.equal(traffic.filter(m=>m.payload.event==='frame').length,before);
    await board.evaluate(()=>window.feed.close());
    console.log('PASS restricted-network relay delivers changing game pixels, encrypts frames, stops on consent withdrawal');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
