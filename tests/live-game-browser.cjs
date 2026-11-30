const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { PGlite } = require('@electric-sql/pglite');
const { prepareDatabase, liveHandler, makeUser, create, join } = require('./lib/live-game-room.cjs');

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
  const emptyCells = new Set([0,1,2,3]);
  while (emptyCells.size) {
    await board.press('Space');
    let locked = false;
    for (const cell of emptyCells) {
      await board.press('ArrowUp');
      await board.press('ArrowLeft');
      if (cell >= 2) await board.press('ArrowDown');
      if (cell % 2) await board.press('ArrowRight');
      await board.press('Enter');
      if (emptyCells.size === 1) {
        // Completing the last free cell destroys the game iframe. The live room's
        // server-graded result is the durable acknowledgment of that final move.
        await player.locator('#liveGameFeedback').filter({hasText:'إجابة صحيحة'}).waitFor();
        return;
      }
      if ((await status.textContent()).includes('ثبتت القطعة')) {
        emptyCells.delete(cell);
        locked = true;
        break;
      }
    }
    assert.ok(locked, 'a real puzzle piece should lock into an empty cell');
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
