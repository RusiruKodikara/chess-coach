import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { Engine } from '../src/engine.js';
import { Coach } from '../src/coach.js';
import { LESSONS, solutions, meetsGoal } from '../src/lessons.js';
import { winChance } from '../src/explain.js';
import { narrate } from '../src/story.js';

const engine = new Engine();
const coach = new Coach(engine);
after(() => engine.quit());

const exercises = LESSONS.flatMap((l) => l.exercises);

test('every exercise has a right and a wrong move', () => {
  for (const e of exercises) {
    const all = new Chess(e.fen).moves().length;
    const good = solutions(e).length;
    assert.ok(good > 0 && good < all, `${e.id}: ${good} of ${all}`);
  }
});

test('the engine agrees with the answer shown', async () => {
  for (const e of exercises) {
    const { uci, san } = coach.answer(e.id);
    const after = new Chess(e.fen);
    after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    if (after.isCheckmate()) continue;
    const opts = { fen: e.fen, depth: 14, movetime: 1500 };
    const [best] = await engine.analyse([], opts);
    const [mine] = await engine.analyse([], { ...opts, searchmoves: [uci] });
    assert.ok(winChance(best) - winChance(mine) < 10, `${e.id}: ${san} is worse than ${best.move}`);
  }
});

test('a wrong answer shows what it costs', async () => {
  const res = await coach.tryExercise('free-2', 'd1d5');
  assert.equal(res.correct, false);
  assert.equal(res.title, 'That was a stupid move');
  assert.match(res.story.steps[1].text, /takes your queen/);
  assert.equal(meetsGoal(exercises.find((e) => e.id === 'free-2'), 'd1g4'), true);
});

test('tells a line move by move with a running total', () => {
  const chess = new Chess('4k3/8/4p3/3n4/8/8/8/3QK3 w - - 0 1');
  const story = narrate(chess, { pv: ['d1d5', 'e6d5'] });
  assert.deepEqual(story.steps.map((s) => s.balance), [3, -6]);
  assert.equal(story.tone, 'bad');
  assert.match(story.summary, /6 points/);
});

test('advice includes the plan, the line ahead and moves to avoid', async () => {
  const a = await coach.advise(['e2e4', 'e7e5', 'd1h5', 'b8c6']);
  assert.match(a.plan, /Opening/);
  assert.equal(a.story.steps[0].uci, a.suggestions[0].uci);
  assert.ok(a.avoid.length > 0);
});
