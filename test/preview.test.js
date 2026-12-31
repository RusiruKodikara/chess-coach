import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { Coach, BadRequest, replay } from '../src/coach.js';
import { previewMove } from '../src/preview.js';
import { strategy } from '../src/strategy.js';
import { parseUci } from '../src/tactics.js';

const mock = move => ({ analyse: async ()=> [{move}] });

test('preview detects loss of a sole defender, including a piece that can be won', async () => {
  const board = new Chess('r5k1/8/8/8/8/8/8/B2R2K1 w - - 0 1');
  const result = await previewMove(board,parseUci('d1d3'),mock('a8a1'));
  assert.deepEqual(result.lost,[{piece:'bishop',square:'a1',left:0,attacked:true}]);
  assert.equal(result.reply.danger,true);
  assert.match(result.reply.text,/takes your bishop/);
});

test('preview distinguishes a reduction in support from losing the last defender', async () => {
  const moves=['f2f3','e7e5'];
  const result=await new Coach(mock(null)).preview({moves,move:'g2g4'});
  assert.equal(result.reply.san,'Qh4#');
  assert.match(result.reply.text,/Checkmate/);
  assert.equal(result.lost[0].left,2);
  assert.deepEqual(moves,['f2f3','e7e5']);
});

test('a mating preview does not call the engine or play the move', async () => {
  const moves=['f2f3','e7e5','g2g4'];
  const result=await new Coach({}).preview({moves,move:'d8h4'});
  assert.equal(result.reply,null);
  assert.match(result.outcome,/checkmate/);
  assert.equal(replay(moves).isGameOver(),false);
});

test('preview refuses illegal moves and unknown lesson IDs', async () => {
  const c = new Coach({});
  await assert.rejects(c.preview({moves:[],move:'a1h8'}),BadRequest);
  await assert.rejects(c.preview({id:'bogus',move:'e2e4'}),BadRequest);
});

test('long strategy explanations keep a position for every intervening move', () => {
  const board = new Chess();
  const pv=['g1f3','d7d5','e2e3','g8f6','d2d4'];
  const plan=strategy(board,{pv});
  assert.match(plan.goal,/d4/);
  assert.equal(plan.steps.length,5);
  for (const [i,step] of plan.steps.entries()) {
    board.move(parseUci(pv[i]));
    assert.equal(step.fen,board.fen());
    assert.equal(step.you,i%2===0);
  }
});
