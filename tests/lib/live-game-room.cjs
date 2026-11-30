const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { transformSync } = require('esbuild');

const root = path.resolve(__dirname, '../..');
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

async function create(host, mode, { projectorMode } = {}) {
  await host.goto(origin + '/live.html?host=1');
  await host.locator('#assignment').selectOption(assignment);
  await host.locator('#gameMode').selectOption(mode);
  if (projectorMode) await host.locator('#projectorMode').selectOption(projectorMode);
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

module.exports = { origin, prepareDatabase, liveHandler, makeUser, create, join };
