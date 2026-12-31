import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { strategy } from '../src/strategy.js';
import { Coach, replay } from '../src/coach.js';

const plan = (fen, ...pv) => strategy(new Chess(fen), { pv });

test('a plan connects a blocked bishop, a sample reply and a new target without changing the game', () => {
  const board = new Chess();
  const result = strategy(board, { pv:['e2e4','e7e5','g1f3'] });
  assert.match(result.text, /bishop on f1/);
  assert.match(result.follow, /If they play e5, consider Nf3.*pawn on e5/);
  assert.equal(result.steps[2].fen, replay(result.steps.map(s => s.uci)).fen());
  assert.deepEqual(board.history(), []);
});

test('an outpost needs pawn support and no opposing pawn that can challenge it', () => {
  const safe = plan('6k1/pp3ppp/8/8/4P3/2N5/PP3PPP/6K1 w - - 0 1','c3d5');
  assert.match(safe.text,/knight.*d5.*e4/);
  const unsafe = plan('6k1/ppp2ppp/8/8/4P3/2N5/PP3PPP/6K1 w - - 0 1','c3d5');
  assert.doesNotMatch(unsafe.title,/outpost/);
  const black = plan('6k1/pp3ppp/2n5/4p3/8/8/PP3PPP/6K1 b - - 0 1','c6d4');
  assert.match(black.text,/knight.*d4.*e5/);
});

test('distinguishes open files, pawn targets and passed pawns', () => {
  assert.match(plan('6k1/pp3pp1/7p/8/8/8/PP3PPP/R5K1 w - - 0 1','a1d1').title,/open file/);
  assert.match(plan('6k1/pp1p1pp1/7p/8/8/8/PP3PPP/R5K1 w - - 0 1','a1d1').text,/half-open.*d7/);
  assert.match(plan('6k1/7p/8/3P4/8/8/8/6K1 w - - 0 1','d5d6').title,/passed pawn/);
});

test('a second attacker and a defender get concrete explanations', () => {
  const italian = replay(['e2e4','e7e5','g1f3','b8c6','f1c4','f8c5','d2d3','d7d6']);
  assert.match(strategy(italian,{pv:['f3g5']}).text,/bishop on c4.*f7/);
  const spanish = replay(['e2e4','e7e5','g1f3','b8c6']);
  assert.match(strategy(spanish,{pv:['f1b5']}).text,/knight on c6.*guards e5/);
});

test('live planning skips immediate threats and terminal states', async () => {
  const coach = new Coach({ analyse: () => assert.fail('unnecessary engine search') });
  assert.equal(await coach.plan(['e2e4','e7e5','g1f3']), null);
  assert.equal(await coach.plan(['f2f3','e7e5','g2g4']), null);
  assert.equal(await coach.plan(['f2f3','e7e5','g2g4','d8h4']), null);
});

test('a preferred opening is set aside if the line is substantially weaker', async () => {
  const engine = { analyse: async (_, opts) => opts.searchmoves
    ? [{move:'d2d4',cp:-95,pv:['d2d4']}]
    : [{move:'e2e4',cp:30,pv:['e2e4']}] };
  assert.equal((await new Coach(engine).plan([],'London System')).steps[0].san,'e4');
});

test('connects a knight route and a supporting move to a longer goal', () => {
  const reroute = plan('6k1/pp3ppp/8/8/8/8/PP3PPP/1N4K1 w - - 0 1','b1d2','h7h6','d2f3');
  assert.match(reroute.goal,/knight on b1.*d2 to f3.*e5/);
  const support = strategy(new Chess(),{pv:['g1f3','d7d5','d2d4']});
  assert.match(support.goal,/push to d4.*knight on g1.*f3/);
});
