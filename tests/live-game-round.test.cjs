const test = require('node:test');
const assert = require('node:assert/strict');
const bridge = require('../js/live-game-round');
const clock = require('../js/live-game-clock');

function mount(question, gameMode = 'football') {
  const messages = [], states = [], grades = [];
  const parent = {postMessage(payload, origin){ assert.equal(origin, 'https://school.test'); messages.push(payload); }};
  let listener;
  const environment = {parent, location:new URL('https://school.test/index.html?liveGame=1'), addEventListener(event, fn){ listener=fn; }};
  const api = bridge.create({environment, games:{football:[], puzzle:[]}, start:r=>states.push(r), announce(){}, showResult:r=>grades.push(r)});
  function send(type, data = {}, source = parent) {
    listener({source, origin:environment.location.origin, data:{type, token:'channel', roundKey:'room-round', ...data}});
  }
  send('live-game-round', {gameMode, question});
  return {api, messages, states, grades, send};
}
test('the engine waits for its own parent and current round to grade the selected option',async()=>{
  const f=mount({text:'عدد الأضلاع',options:['أربعة','ثلاثة']});
  const response=f.api.answer(1);
  assert.equal(f.api.answer(1),response);
  f.send('live-game-grade',{correct:false,points:77},{});
  f.send('live-game-grade',{roundKey:'previous',correct:false,points:4});
  assert.throws(()=>f.api.finish());
  assert.equal(f.messages.filter(x=>x.type==='live-game-answer').length,1);
  f.send('live-game-grade',{correct:true,points:80});
  assert.equal((await response).points,80);
  await assert.rejects(f.api.answer(0));
  assert.equal(f.api.finish().score,100);
});
test('image puzzle submissions carry the completed board only and accept a stored SVG image',async()=>{
  const f=mount({type:'puzzle_image',text:'رتّب الصورة',puzzle_grid:2,image:'data:image/svg+xml,<svg/>'},'puzzle');
  assert.equal(f.states[0].question.type,'puzzle_image');
  await assert.rejects(f.api.answer([0,0,2,3]));
  const response=f.api.answer([0,1,2,3]);
  assert.deepEqual(f.messages.at(-1).tiles,[0,1,2,3]);
  assert.equal(f.messages.at(-1).option,undefined);
  f.send('live-game-grade',{correct:true,points:10});
  await response;
});
test('pausing a native game preserves remaining deadlines and elapsed animation time',()=>{
  let now=0, next=0;const tasks=new Map(),fired=[];
  const win={
    performance:{now:()=>now}, Date:{now:()=>10000+now}, document:{querySelectorAll:()=>[]},
    setTimeout:(fn,ms)=>{const id=++next;tasks.set(id,{fn,due:now+ms});return id;},
    clearTimeout:id=>tasks.delete(id),
    requestAnimationFrame:fn=>win.nativeFrame(fn),nativeFrame:fn=>{const id=++next;tasks.set(id,{fn,due:now+16});return id;},
    cancelAnimationFrame:id=>tasks.delete(id), addEventListener(){}
  };
  function tick(ms) { now+=ms;for(const [id,t] of [...tasks])if(t.due<=now){tasks.delete(id);t.fn();} }
  const c=clock.create();c.attach(win);
  win.setTimeout(()=>fired.push('timer'),100);tick(40);
  c.pause(true);tick(500);assert.equal(win.performance.now(),40);assert.equal(fired.length,0);
  win.requestAnimationFrame(time=>fired.push(time));
  c.pause(false);tick(16);assert.deepEqual(fired,[56]);tick(43);assert.equal(fired.length,1);
  tick(1);assert.deepEqual(fired,[56,'timer']);
});
