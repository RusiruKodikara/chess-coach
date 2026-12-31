import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { drill, replay, state } from '../src/coach.js';
import { findExercise } from '../src/lessons.js';
import { BOOK, bookInfo, PRACTICE } from '../src/openings.js';
import { scan } from '../src/tactics.js';

test('scan separates winning and losing captures and leaves the board intact', () => {
  const { fen } = findExercise('free-2');
  const chess = new Chess(fen);
  const { captures } = scan(chess);
  assert.deepEqual(captures.map(m => [m.uci, m.gain]), [['d1g4', 3], ['d1d5', -6]]);
  assert.equal(chess.fen(), fen);
  assert.equal(chess.history().length, 0);
});

test('scan spots the attack, mate threat and checks for either color', () => {
  const opening = new Chess(findExercise('safety-bishop').fen);
  assert.ok(scan(opening).threats.some(m => m.uci === 'h6g5'));
  const mate = new Chess(findExercise('mate-3').fen);
  assert.ok(scan(mate).threats.some(m => m.uci === 'h5f7' && m.text.includes('checkmate')));
  const rank = new Chess(findExercise('rank-1').fen);
  assert.ok(scan(rank).checks.some(m => m.uci === 'c8c1'));
  assert.match(scan(replay(['e2e4','d7d5','f1b5'])).threats[0].text, /in check/);
});

test('opening choices are unique and shared starts do not imply a specific variation', () => {
  assert.equal(new Set(PRACTICE.w).size, BOOK.length);
  assert.deepEqual(PRACTICE.b, PRACTICE.w);
  assert.equal(bookInfo(['e4','e5']).name, null);
  for (const line of BOOK) {
    for (let i=0; i<line.moves.length; i++) {
      assert.equal(bookInfo(line.moves.slice(0,i), line.name).next[0].san, line.moves[i]);
    }
  }
});

test('opening training connects consecutive positions and gives reasons for each side', () => {
  const steps = drill(BOOK[0]);
  for (const [i,step] of steps.entries()) {
    assert.equal(step.turn, i%2 ? 'b' : 'w');
    assert.ok(step.legal.includes(step.uci));
    assert.ok(step.why.length);
    if (i) assert.equal(steps[i-1].after, step.fen);
  }
});


test('live coaching follows the user’s position and prioritizes mate over material', () => {
  assert.equal(state([]).focus.title,'Control the centre');
  assert.match(state(['e2e4','e7e5','g1f3']).focus.text,/e5/);
  const moves = ['e2e4','e7e5','f1c4','b8c6','d1h5'];
  assert.match(state(moves).focus.text,/Qxf7#/);
  moves.push('g8f6');
  assert.equal(state(moves).focus.title,'Mate in one');
  assert.equal(state([...moves,'h5f7']).focus,null);
});
