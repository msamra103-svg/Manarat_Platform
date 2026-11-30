const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { chromium } = require('playwright');
const { transformSync } = require('esbuild');
const { PGlite } = require('@electric-sql/pglite');

const root = path.resolve(__dirname, '..');
const origin = 'https://school.test';
const teacher = '11111111-1111-4111-8111-111111111111';
const assignment = '33333333-3333-4333-8333-333333333333';
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };

async function prepareDatabase(db) {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table profiles(id uuid primary key,role text,status text);
    create table school_assignments(id uuid primary key,teacher_id uuid,game_id text,title text,settings jsonb,active boolean);
    create table manarat_games(id text primary key,teacher_id uuid,data jsonb);
    create table platform_state(id text);
    create schema storage;
    create table storage.objects(bucket_id text,name text);
  `);
  const folder = path.join(root, 'supabase/migrations');
  for (const file of fs.readdirSync(folder).filter(name => name.includes('_live_')).sort()) {
    await db.exec(fs.readFileSync(path.join(folder, file), 'utf8'));
  }
  await db.query("insert into profiles values ($1, 'teacher', 'نشط')", [teacher]);
  const questions = [
    { type:'puzzle_image', text:'ركّب صورة قطر', image:'assets/game-covers/puzzle.svg', puzzle_grid:2, points:10 },
    { type: 'multiple_choice', text: 'ما عاصمة قطر؟', options: ['الدوحة', 'الخور'], correct: 0, points: 10 },
    { type: 'multiple_choice', text: 'كم عدد أضلاع المثلث؟', options: ['أربعة', 'ثلاثة'], correct: 1, points: 10 }
  ];
  await db.query('insert into manarat_games values ($1, $2, $3)', ['game', teacher, JSON.stringify({questions})]);
  await db.query("insert into school_assignments values ($1, $2, 'game', 'تحدي الصف', '{}', true)", [assignment, teacher]);
}

// Run the shipped Edge handler and database function together. Only the network
// transport, Supabase authentication, and the teacher's assignment list are local fixtures.
function liveHandler(db) {
  let handle;
  const endpoints = {
    Deno: { env: {get: key => key === 'SUPABASE_URL' ? 'https://db.test' : 'unit-key'}, serve: fn => { handle = fn; }},
    crypto: crypto.webcrypto, Request, Response, TextEncoder, console,
    fetch: async (url, init) => {
      if (url.endsWith('/auth/v1/user')) return init.headers.Authorization === 'Bearer teacher-token'
        ? Response.json({id: teacher}) : Response.json({}, {status: 401});
      if (url.endsWith('/school_rate_limit')) return Response.json(true);
      assert.ok(url.endsWith('/live_session'), 'unexpected endpoint ' + url);
      const {p_action, p_data, p_actor, p_secret} = JSON.parse(init.body);
      try {
        const result = await db.query('select live_session($1,$2,$3,$4) as result', [p_action, JSON.stringify(p_data), p_actor, p_secret]);
        return Response.json(result.rows[0].result);
      } catch (error) {
        return Response.json({message: error.message}, {status: 400});
      }
    }
  };
  const source = fs.readFileSync(path.join(root, 'supabase/functions/live-api/index.ts'), 'utf8');
  vm.runInNewContext(transformSync(source, {loader: 'ts', format:'iife'}).code, endpoints);
  return handle;
}

async function makeUser(browser, edge, isTeacher=false) {
  const context = await browser.newContext({viewport: {width: 1100, height: 800}});
  await context.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.pathname.endsWith('/functions/v1/live-api')) {
      const response = await edge(new Request(url, {method: 'POST', headers: request.headers(), body: request.postData()}));
      return route.fulfill({status: response.status, contentType: 'application/json', body: await response.text()});
    }
    if (url.pathname.endsWith('/functions/v1/school-api')) return route.fulfill({json: {assignments: [{id: assignment, title:'تحدي الصف',active:true}]}});
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/js/core.js' && request.frame().url().includes('/live.html')) {
      const session = isTeacher ? "{access_token:'teacher-token'}" : 'null';
      return route.fulfill({contentType:'text/javascript',body:`window.Manarat = {esc: value => String(value ?? '').replaceAll('<', '&lt;'), ensureFreshSession:async()=>{}, authSession:()=> (${session})};`});
    }
    const file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile()) return route.fulfill({status:404, body:'Missing test asset'});
    return route.fulfill({contentType: types[path.extname(file)] || 'application/octet-stream', path:file});
  });
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  return page;
}

async function create(host, mode) {
  await host.goto(origin + '/live.html?host=1');
  await host.locator('#assignment').selectOption(assignment);
  await host.locator('#gameMode').selectOption(mode);
  if (mode === 'classic') await host.locator('#teamMode').check();
  await host.locator('#auto').uncheck();
  await host.locator('#duration').selectOption('120');
  await host.locator('#hostForm .form-submit').click();
  const code = (await host.locator('.join-code').textContent()).trim();
  assert.match(code, /^\d{6}$/);
  return code;
}

async function join(student, code, name) {
  await student.goto(origin + '/live.html?code=' + code);
  await student.locator('#studentName').fill(name);
  await student.locator('#joinForm button').click();
  await student.locator('.chips').waitFor();
}

const templates = ['classic', 'football', 'basketball', 'volleyball', 'bowling', 'fishing', 'target-shooting',
  'qatar-runner', 'qatar-hero', 'race', 'qatar-camel-race', 'horse-jumping-race', 'muhimmat-almaarifa', 'puzzle'];
const engineSelectors = {race:'#originalRace', 'qatar-camel-race':'#camelRaceFrame', 'horse-jumping-race':'#horseRaceFrame',
  'muhimmat-almaarifa':'#missionKnowledgeFrame', puzzle:'#originalPuzzle'};
const stage = player => player.frameLocator('#liveGameFrame');
async function nativeGame(player, mode) {
  await player.locator('#liveGameFrame').waitFor();
  const wrapper = stage(player);
  if (mode === 'classic') {
    await wrapper.locator('[data-action=answer]').first().waitFor();
    return;
  }
  const renderer = wrapper.locator(engineSelectors[mode] || '#' + mode + 'Game');
  await renderer.waitFor();
  const engine = renderer.contentFrame();
  await engine.locator('body').waitFor();
  assert.ok((await engine.locator('body').innerHTML()).length > 200, mode + ' must load the real game document');
  const folder = mode === 'race' ? 'champions-race' : mode;
  const expected = mode === 'puzzle' ? '/games/puzzle.html' : '/games/' + folder + '/';
  const loaded = await engine.locator('body').evaluate(body => body.ownerDocument.location.pathname);
  assert.ok(loaded.includes(expected), mode + ' opened ' + loaded);
  return engine;
}

async function solvePuzzle(player, engine) {
  await engine.locator('#startChallengeBtn').click();
  const board = engine.locator('#puzzleCanvas');
  const status = engine.locator('#puzzleKeyStatus');
  for (let piece = 0; piece < 4; piece++) {
    await board.press('Space');
    let locked = false;
    for (const cell of [0, 1, 2, 3]) {
      await board.press('ArrowUp');
      await board.press('ArrowLeft');
      if (cell >= 2) await board.press('ArrowDown');
      if (cell % 2) await board.press('ArrowRight');
      await board.press('Enter');
      if (piece === 3 && await player.locator('#liveGameFeedback').textContent().then(text => text.includes('إجابة صحيحة'))) return;
      if (!await status.count() && piece === 3) return;
      locked = (await status.textContent()).includes('ثبتت القطعة');
      if (locked) break;
    }
    assert.ok(locked, 'a real puzzle piece should lock into the board');
  }
}

async function twoPlayerRound(host, first, second, db) {
  const code = await create(host, 'classic');
  await Promise.all([join(first, code, 'الطالب الأول'),join(second, code, 'الطالب الثاني')]);
  await host.locator('[data-action=start]').click();
  await Promise.all([nativeGame(first, 'classic'),nativeGame(second, 'classic')]);
  await host.locator('[data-action=pause]').click();
  await first.waitForFunction(() => document.querySelector('#liveGameClock')?.textContent === 'متوقفة');
  assert.ok(await first.locator('#liveGameMask').isVisible(), 'pause shields game input');
  await host.locator('[data-action=resume]').click();
  await first.locator('#liveGameMask').waitFor({state:'hidden'});
  await Promise.all([stage(first).locator('[data-action=answer]').nth(0).click(),
    stage(second).locator('[data-action=answer]').nth(1).click()]);
  await host.getByText('2 / 2 أجابوا', {exact:false}).waitFor();
  const firstPoints = (await db.query('select a.correct, a.points from live_answers a join live_rooms r on r.id=a.room_id where r.code=$1 order by a.points desc',[code])).rows;
  assert.equal(firstPoints.length,2);
  assert.equal(firstPoints[0].correct,true);
  assert.ok(firstPoints[0].points > firstPoints[1].points);
  await first.locator('#liveGameBoard').click();
  await first.locator('#liveGameLeaders').getByText('الطالب الثاني', {exact:false}).waitFor();
  await first.reload();
  await first.locator('#liveGameFrame').waitFor();
  assert.equal((await db.query('select count(*) from live_players p join live_rooms r on p.room_id=r.id where r.code=$1',[code])).rows[0].count,2);
  await host.locator('[data-action=set_ranking]').click();
  await first.locator('#liveGameBoard').waitFor({state:'hidden'});
  await host.locator('[data-action=reveal]').click();
  await host.locator('[data-action=next]').click();
  await stage(first).getByText('كم عدد أضلاع المثلث؟',{exact:true}).waitFor();
  await stage(first).locator('[data-action=answer]').nth(1).click();
  await host.getByText('1 / 2 أجابوا',{exact:false}).waitFor();
  await host.locator('[data-action=reveal]').click();
  await host.locator('[data-action=next]').click();
  await host.locator('#skipCeremony').click();
  await Promise.all([first.locator('#finalResults').waitFor(),second.locator('#finalResults').waitFor()]);
  const winners = await db.query('select p.name,sum(a.points) as total from live_players p join live_answers a on a.player_id=p.id join live_rooms r on r.id=p.room_id where r.code=$1 group by p.name order by total desc',[code]);
  assert.equal(winners.rows[0].name,'الطالب الأول');
  console.log('PASS native game answers, simultaneous start/score, teams, two distinct devices, pause/resume, reconnect, rank visibility, final results');
}

(async () => {
  const db = new PGlite();
  const browser = await chromium.launch({headless:true, executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try {
    await prepareDatabase(db);
    const edge = liveHandler(db);
    const host = await makeUser(browser, edge, true);
    const first = await makeUser(browser, edge);
    const second = await makeUser(browser, edge);
    await twoPlayerRound(host, first, second, db);
    await second.context().close();
    for (const mode of templates.filter(mode => mode !== 'classic')) {
      const code = await create(host, mode);
      await join(first, code, 'طالب التجربة');
      await host.locator('[data-action=start]').click();
      const engine = await nativeGame(first, mode);
      if (mode === 'football') {
        await engine.locator('#modePenalties').click();
        await engine.locator('#skip').click();
        await engine.locator('#shoot').click();
        const answer = stage(first).locator('#modal [data-action=answer]').first();
        await answer.click({timeout:30000});
        await first.locator('#liveGameFeedback').filter({hasText:'إجابة صحيحة'}).waitFor();
        await host.getByText('1 / 1 أجابوا',{exact:false}).waitFor();
        console.log('PASS penalty shot, in-game question and server-graded goal');
      }
      if (mode === 'puzzle') {
        await solvePuzzle(first, engine);
        await first.locator('#liveGameFeedback').filter({hasText:'إجابة صحيحة'}).waitFor();
        await host.getByText('1 / 1 أجابوا',{exact:false}).waitFor();
        console.log('PASS 4-piece picture assembled with keyboard, credited by the server');
      }
      host.once('dialog', dialog => dialog.accept());
      await host.locator('[data-action=finish]').click();
      await host.locator('#awardStage').waitFor();
      await first.goto('about:blank');
      console.log('PASS live room opens native engine:', mode);
    }
  } finally {
    await browser.close();
    await db.close();
  }
})().catch(error => {console.error(error);process.exitCode=1;});
