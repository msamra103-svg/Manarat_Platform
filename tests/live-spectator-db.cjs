const assert = require('node:assert/strict');
const {readFileSync, readdirSync} = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');
const {randomUUID} = require('node:crypto');

(async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table profiles(id uuid primary key, role text, status text);
      create table school_assignments(id uuid primary key,teacher_id uuid,game_id text,title text,settings jsonb,active boolean);
      create table manarat_games(id text primary key,teacher_id uuid,data jsonb);
      create table platform_state(id text);
      create schema storage; create table storage.objects(bucket_id text,name text);
    `);
    const dir = 'supabase/migrations';
    for(const file of readdirSync(dir).filter(name=>name.includes('_live_')).sort()){
      await db.exec(readFileSync(dir+'/'+file,'utf8'));
    }
    const teacher=randomUUID(), outsider=randomUUID(), assignment=randomUUID(), viewer=randomUUID(), viewerTwo=randomUUID();
    await db.query("insert into profiles values($1,'teacher','نشط'),($2,'teacher','نشط')",[teacher,outsider]);
    const questions=[1,2,3].map(n=>({text:'سؤال '+n, type:'multiple_choice',options:['أ','ب'],correct:0}));
    await db.query("insert into manarat_games values('g',$1,$2)",[teacher, JSON.stringify({questions})]);
    await db.query("insert into school_assignments values($1,$2,'g','اختبار','{}',true)",[assignment,teacher]);
    let code;
    const call = async (action, data={}, actor=null, secret='a'.repeat(64)) =>
      (await db.query('select live_session($1,$2,$3,$4) as s',[action,JSON.stringify({code,...data}),actor,secret])).rows[0].s;
    const host=(a,d)=>call(a,d,teacher);
    const guest=(who,a,d)=>call(a,d,null,who.repeat(64));
    code=(await host('create',{assignment,game_mode:'football',spectator_mode:true,auto:false})).code;
    const players={};
    for(const k of ['a','b','c']) players[k]=(await guest(k,'join',{name:'طالب '+k})).me;
    let s=await host('state',{viewer_id:viewer});
    assert(s.spectator.viewer); assert.equal(s.spectator.player,null);
    assert.equal((await host('state',{viewer_id:viewerTwo})).spectator.viewer,false);
    await assert.rejects(()=>call('spectator_mode',{enabled:false,version:0},outsider));
    await assert.rejects(()=>guest('c','spectator_mode',{enabled:false,version:0}));
    await assert.rejects(()=>host('spectator_consent',{enabled:true}));
    await assert.rejects(()=>guest('z','spectator_consent',{enabled:true}));
    for(const k of ['a','b']) await guest(k,'spectator_consent',{enabled:true});
    s=await host('start',{version:s.version});
    assert.equal(s.spectator.available,2);
    const initial=s.spectator.player, speaker=Object.keys(players).find(k=>players[k]===initial),other=speaker==='a'?'b':'a';
    let epoch=s.spectator.epoch;
    const controller=await host('state'), display=await host('state',{viewer_id:viewer});
    assert.equal(controller.spectator.relay_key,null);
    const key=display.spectator.relay_key;
    assert.match(key,/^[0-9a-f]{64}$/);
    assert.equal((await guest(speaker,'state',{sharing:true})).spectator.relay_key,key);
    assert.equal((await guest(other,'state',{sharing:true})).spectator.player,null);
    assert.equal((await guest('c','state',{viewer_id:viewer})).spectator.relay_key,null);
    const sdp='v=0\r\no=- 12 2 IN IP4 127.0.0.1\r\ns=-\r\nt=0 0\r\nm=video 9 UDP/TLS/RTP/SAVPF 96\r\na=recvonly\r\n';
    const answer=sdp.replace('recvonly','sendonly');
    await assert.rejects(()=>host('spectator_offer',{viewer_id:viewerTwo,epoch,sdp}));
    await assert.rejects(()=>host('spectator_offer',{viewer_id:viewer,epoch,sdp:sdp+'m=audio 8 RTP/AVP 0\r\n'}));
    await assert.rejects(()=>host('spectator_offer',{viewer_id:viewer,epoch,sdp:sdp+'m=video 9 UDP/TLS/RTP/SAVPF 96\r\n'}));
    await host('spectator_offer',{viewer_id:viewer,epoch,sdp});
    assert.equal((await guest(speaker,'state',{sharing:true})).spectator.offer,sdp);
    assert.equal((await guest(other,'state',{sharing:true})).spectator.offer,null);
    await assert.rejects(()=>guest(other,'spectator_answer',{epoch,sdp:answer}));
    await guest(speaker,'spectator_answer',{epoch,sdp:answer});
    assert.equal((await host('state',{viewer_id:viewer})).spectator.answer,answer);
    assert.equal((await host('state')).spectator.answer,null);
    await db.query("update live_rooms set starts_at=now()-interval '1 second' where code=$1",[code]);
    const graded=await guest(speaker,'answer',{index:0,choice:0});
    assert.equal(graded.spectator.relay_key,key);
    assert.equal(graded.spectator.offer,sdp);
    s=await host('spectator_next',{epoch});
    assert.equal(s.spectator.player,players[other]);
    assert.notEqual(s.spectator.epoch,epoch);
    assert.equal((await host('spectator_next',{epoch})).spectator.epoch,s.spectator.epoch);
    await assert.rejects(()=>guest(speaker,'spectator_answer',{epoch,sdp:answer}));
    const newDisplay=(await host('state',{viewer_id:viewer})).spectator;
    assert.notEqual(key,newDisplay.relay_key); assert.equal(newDisplay.answer,null);
    assert.equal((await guest(speaker,'state')).spectator.relay_key,null);
    s=await host('reveal',{version:s.version});assert.equal(s.spectator.player,null);
    s=await host('next',{version:s.version});assert.equal(s.spectator.player,players[speaker]);
    await db.query("update live_rooms set starts_at=now()-interval '1 second' where code=$1",[code]);
    const beforePause=s.spectator.epoch;
    s=await host('pause',{version:s.version});
    assert.equal(s.spectator.player,null);
    s=await host('resume',{version:s.version});
    assert(s.spectator.player);
    assert(s.spectator.epoch>beforePause);
    // Resume may select the other student; pick the original speaker before withdrawal.
    if(s.spectator.player!==players[speaker])s=await host('spectator_next',{epoch:s.spectator.epoch});
    s=await guest(speaker,'spectator_consent',{enabled:false});assert(!s.spectator.consented);
    assert.equal((await host('state')).spectator.player,players[other]);
    assert(!(await guest(speaker,'state',{sharing:true})).spectator.consented);
    await db.query("update live_spectator_links set viewer_until=now()-interval '1 second'");
    s=await host('state',{viewer_id:viewerTwo});assert(s.spectator.viewer);assert(s.spectator.epoch>newDisplay.epoch);
    await db.query("update live_spectator_presence set ready_until=now()-interval '1 second'");
    s=await host('state',{viewer_id:viewerTwo});assert.equal(s.spectator.player,null);assert.equal(s.spectator.available,0);
    await guest(other,'spectator_consent',{enabled:true});
    s=await host('spectator_mode',{version:s.version,enabled:false});
    assert.equal(s.spectator.enabled,false);assert.equal((await db.query('select * from live_spectator_links')).rows.length,0);
    assert.equal((await db.query('select * from live_spectator_presence')).rows.length,0);
    s=await host('spectator_mode',{version:s.version,enabled:true});
    assert.equal(s.spectator.available,0);
    s=await host('finish',{version:s.version});assert.equal(s.spectator.enabled,false);
    assert.equal((await host('report')).spectator,undefined);
    for(const role of ['anon','authenticated']){
      await db.exec('set role '+role);
      await assert.rejects(()=>db.query('select * from live_spectator_links'));
      await assert.rejects(()=>db.query('select * from live_spectator_presence'));
      await assert.rejects(()=>host('state'));
      await db.exec('reset role');
    }
    console.log('PASS spectator opt-in, private signaling, single viewer, video-only offers, rotation, stale epochs, reconnect, cleanup and grants');
  } finally {await db.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
