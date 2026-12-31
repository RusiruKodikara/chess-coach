import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spoken } from '../src/speech.js';

test('reads chess notation as words', () => {
  assert.equal(spoken('They play Nxd7+.'), 'They play knight takes D 7, check.');
  assert.equal(spoken('You play O-O.'), 'You play castles king side.');
  assert.equal(spoken('Qxf7#'), 'queen takes F 7, checkmate');
  assert.equal(spoken('exd4, e8=Q and Nbd2'), 'E takes D 4, E 8 promotes to queen and knight B D 2');
});

test('leaves ordinary words alone', () => {
  const text = 'Keep a knight safe. Count attackers and defenders.';
  assert.equal(spoken(text), text);
});
