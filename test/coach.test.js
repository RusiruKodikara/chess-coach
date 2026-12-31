import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { Engine } from '../src/engine.js';
import { Coach, replay, BadRequest } from '../src/coach.js';
import { hanging, lineTactics } from '../src/tactics.js';
import { ideas } from '../src/explain.js';
import { BOOK } from '../src/openings.js';

const engine = new Engine();
const coach = new Coach(engine);
after(() => engine.quit());

const uci = (sans) => {
  const c = new Chess();
  return sans.split(' ').map((s) => {
    const m = c.move(s);
    return m.from + m.to + (m.promotion || '');
  });
};

test('every book line is legal', () => {
  for (const { name, moves } of BOOK) {
    const c = new Chess();
    for (const san of moves) assert.doesNotThrow(() => c.move(san), `${name}: ${san}`);
  }
});

test('finds hanging pieces but not defended ones', () => {
  const c = replay(uci('e4 e5 Nf3'));
  assert.deepEqual(hanging(c, 'b').map((h) => h.square), ['e5']);
  c.move('Nc6');
  assert.deepEqual(hanging(c, 'b'), []);
});

test('names forks and pins', () => {
  const fork = new Chess('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1');
  assert.match(ideas(fork, 'd5c7').join(' '), /Fork!/);
  const pin = new Chess('4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1');
  assert.equal(lineTactics(pin, 'b5')[0].kind, 'pin');
});

test('rejects illegal and malformed moves', () => {
  assert.throws(() => replay(['e2e5']), BadRequest);
  assert.throws(() => replay(['quit']), BadRequest);
});

test('flags a hung queen as a blunder and says why', async () => {
  const v = await coach.judge(uci('e4 e5'), 'd1h5');
  assert.notEqual(v.grade, 'blunder', 'Qh5 is early but hangs nothing');
  const bad = await coach.judge(uci('e4 e5 Qh5 Nc6'), 'h5h7');
  assert.equal(bad.grade, 'blunder');
  assert.match(bad.reasons.join(' '), /queen/);
  assert.equal(bad.theme, 'hung-piece');
  assert.ok(bad.best && bad.punish);
});

test('names the piece that actually takes the hung one', async () => {
  const v = await coach.judge(uci('e4 c6 Qh5 Nf6'), 'h5h7');
  assert.match(v.reasons[0], /rook on h8 can take it \(Rxh7\)/);
});

test('flags a move that allows mate', async () => {
  const v = await coach.judge(uci('f3 e5'), 'g2g4');
  assert.equal(v.grade, 'blunder');
  assert.equal(v.theme, 'allowed-mate');
  assert.match(v.reasons[0], /checkmate in 1: Qh4#/);
});

test('suggests the mate and warns about threats', async () => {
  const a = await coach.advise(uci('e4 e5 Bc4 Nc6 Qh5 Nf6'));
  assert.equal(a.suggestions[0].san, 'Qxf7#');
  const w = await coach.advise(uci('e4 e5 Bc4 Nc6 Qh5'));
  assert.ok(w.warnings.some((x) => /checkmate with Qxf7#/.test(x.text)));
});

test('opening practice and computer replies are legal', async () => {
  const a = await coach.advise([], 'London System');
  assert.equal(a.suggestions[0].san, 'd4');
  for (const level of ['beginner', 'full']) {
    const moves = uci('a3 a6 h3');
    const r = await coach.reply(moves, level);
    assert.doesNotThrow(() => replay([...moves, r.uci]));
    assert.ok(r.why.length);
  }
});
