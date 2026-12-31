import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { replay, state } from '../src/coach.js';
import { opponentPlan } from '../src/opponent.js';
import { passTurn, uciOf } from '../src/tactics.js';
import { BOOK } from '../src/openings.js';

const plan = moves => opponentPlan(replay(moves.split(' ')));

test('explains development and gives a legal conditional continuation', () => {
  const board = replay(['e2e4','e7e5']);
  const result = opponentPlan(board);
  assert.equal(result.priority,'continue');
  assert.match(result.why,/bishop on f8/);
  assert.ok(passTurn(board).moves({verbose:true}).map(uciOf).includes(result.arrow));
  assert.deepEqual(board.history(), ['e4','e5']);
});

test('warns about a loose pawn and recognizes the added defender', () => {
  const result = plan('e2e4 e7e5 g1f3');
  assert.equal(result.priority, 'stop');
  assert.equal(result.arrow,'f3e5');
  assert.match(plan('e2e4 e7e5 g1f3 b8c6').why,/defender.*e5/);
});

test('prioritizes stopping mate, then recognizes a winning counterattack', () => {
  const moves = 'e2e4 e7e5 f1c4 b8c6 d1h5';
  const danger = plan(moves);
  assert.equal(danger.priority,'stop');
  assert.match(danger.why,/bishop on c4.*f7/);
  assert.equal(danger.arrow,'h5f7');
  assert.match(danger.text,/mate/);
  assert.equal(plan(moves+' g8f6').priority,'counter');
  assert.equal(plan(moves+' g8f6 h5f7'),null);
});

test('check takes priority, including a discovered check', () => {
  const board = new Chess('4k3/8/8/8/8/8/4B3/K3R3 w - - 0 1');
  board.move('Bd3+');
  assert.equal(opponentPlan(board).arrow,'e1e8');
});

test('the game can request only the human player’s perspective', () => {
  assert.equal(state(['e2e4'],undefined,'w').opponent,null);
  assert.equal(state(['e2e4'],undefined,'b').opponent.move,'e2e4');
});

test('opponent notes leave the board intact across the repertoire', () => {
  for (const line of BOOK) {
    const board = new Chess();
    for (const san of line.moves) board.move(san);
    const fen = board.fen();
    const result = opponentPlan(board);
    assert.ok(result.why && result.text && result.decision);
    assert.equal(board.fen(),fen);
  }
});
