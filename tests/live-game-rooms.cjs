// Exercise the persisted classroom contract through the same RPC as the Edge handler.
async function testLiveGameRooms({db, call, teacher, other, assignment, gameId}) {
 const assert = require('node:assert/strict');
 const create = (settings) => call('create', {assignment, ...settings}, teacher);
 const first = '5'.repeat(64);
 const second = '6'.repeat(64);
 const setClock = (code) => db.query(
  "update live_rooms set starts_at=now()-interval '1 second',deadline=now()+interval '30 seconds' where code=$1",
  [code]);
 const modes = ['race','football','basketball','volleyball','bowling','fishing','target-shooting',
  'qatar-runner','qatar-hero','qatar-camel-race','horse-jumping-race','muhimmat-almaarifa','classic','puzzle'];
 for (const game_mode of modes) {
  const created = await create({game_mode});
  const state = await call('state', {code:created.code}, teacher);
  assert.equal(state.game_mode, game_mode);
  await call('finish', {code:created.code,version:state.version}, teacher);
 }
 await assert.rejects(() => create({game_mode:'unknown'}));
 const {code} = await create({game_mode:'football', team_mode:true, show_ranking:false});
 const join = (name, secret) => call('join',{code,name},null,secret);
 const a = await join('سامر',first);
 const b = await join('سالم',second);
 const get = (s,id) => s.players.find(p=>p.id===id);
 assert.equal(get(a,a.me).team,1);
 assert.equal(get(b,b.me).team,2);
 assert.equal((await join('سامر',first)).me,a.me);
 let state = await call('start',{code,version:0},teacher);
 await setClock(code);
 state = await call('answer',{code,index:0,choice:0,points:99999},null,first);
 assert.equal(state.answer.correct,true);
 assert.equal(state.answer.points,1000);
 assert.equal(state.question.correct,null);
 assert.equal(get(state,b.me).points,null);
 assert.equal(get(state,a.me).rank,null);
 assert.deepEqual(state.teams,[]);
 state = await call('answer',{code,index:0,choice:1},null,first);
 assert.equal(state.answer.choice,0);
 state = await call('state',{code},teacher);
 assert.equal(state.teams[0].id,1);
 assert.equal(state.teams[0].points,1000);
 await assert.rejects(()=>call('set_ranking',{code,version:state.version,show_ranking:true},null,first));
 await assert.rejects(()=>call('set_ranking',{code,version:state.version,show_ranking:true},other));
 state = await call('set_ranking',{code,version:state.version,show_ranking:true},teacher);
 assert.equal(state.show_ranking,true);
 const publicState = await call('state',{code},null,second);
 assert.equal(publicState.teams[0].points,1000);
 state = await call('finish',{code,version:state.version},teacher);
 assert.equal((await call('report',{code},teacher)).report[0].team,1);

 const img = 'assets/game-covers/puzzle.svg';
 await db.query("update manarat_games set data=$1 where id=$2", [
  JSON.stringify({questions:[{type:'puzzle_image',text:'ركّب الصورة',image:img,puzzle_grid:2,show_reference:false}]}),gameId]);
 const puzzle = await create({game_mode:'puzzle'});
 const pcode = puzzle.code;
 await call('join',{code:pcode,name:'لاعب البازل'},null,first);
 await assert.rejects(()=>call('puzzle_asset',{code:pcode,index:0},null,first));
 state = await call('start',{code:pcode,version:0},teacher);
 assert.equal(state.question.type,'puzzle_image');
 assert.equal(state.question.puzzle_grid,2);
 assert.equal(state.question.show_reference,false);
 assert.deepEqual(state.question.options,[]);
 assert(!JSON.stringify(state).includes(img),'image omitted from repeated state messages');
 await db.query("update manarat_games set data='{}' where id=$1",[gameId]);
 assert.equal((await call('puzzle_asset',{code:pcode,index:0},null,first)).image,img);
 await assert.rejects(()=>call('puzzle_asset',{code:pcode,index:0},null,second));
 await setClock(pcode);
 const submit = payload => call('answer',{code:pcode,index:0,...payload},null,first);
 await assert.rejects(()=>submit({choice:0}));
 await assert.rejects(()=>submit({tiles:[1,0,2,3]}));
 state = await submit({tiles:[0,1,2,3]});
 assert.equal(state.answer.correct,true);
 assert.equal(state.answer.points,1000);
 state = await call('finish',{code:pcode,version:state.version},teacher);
 assert.equal((await call('report',{code:pcode},teacher)).report[0].type,'puzzle_image');
 console.log('PASS live game modes, team scores, hidden standings, reconnect and frozen puzzle grading');
}
module.exports = testLiveGameRooms;
