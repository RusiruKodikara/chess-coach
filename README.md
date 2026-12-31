# Chess Coach

Play against the computer on your own machine and get coached move by move.
Everything runs locally: no accounts, no internet once installed. The first
start downloads the voice model (about 90 MB) into `data/models`.

## Start

Double-click `start.command`, or:

```bash
npm start
```

Then open <http://localhost:3000>. Close the terminal window to stop.

## Understanding the opponent

**Move first** is the default. Choose your move without previews, automatic suggestions or board scans. Ask coach gives a clue on request. Show best move then reveals an annotated suggestion. Once you commit, the coach reviews your choice and the position you faced. Mistakes can be retried or kept.

In Live coach, read the two notes after the computer moves. The first explains what changed. The second recommends whether to respond, compare trades, counterattack or continue your plan. A possible continuation is an inference from the board. The threat check looks for immediate checks, mate, material gains and selected knight forks. It cannot rule out deeper tactics.

In Play, the analysis board follows each sentence while the live game stays playable. Orange shows their idea, red marks danger or an attack, green shows a suggestion or support and blue shows control of an empty square. Use Previous, Next or Replay to revisit a sentence. Turn on **Wait after each step** to advance at your own pace. **Live position** resets the diagram. The rapid clock keeps running during analysis.

Select a piece and hover over a legal destination for a quick engine preview. Blue shows your candidate, violet marks lost protection and red warns of danger. Tap a destination twice on touchscreens to preview and then play. Promotion previews assume a queen. Toggle **3D** for a modeled board on WebGL-capable devices.

## Reading a plan during play

Live coach checks for immediate danger and loose material first. In quiet positions, **Your plan** explains what an engine move changes for a specific piece. Select any move under **One possible line** to preview it. Choose **Live position** to return. Previewing a line leaves the game unchanged and uses time on a running clock.

The first three half-moves show your move, a possible reply and a follow-up. When a longer line includes a piece maneuver or support for a central pawn push, the coach can explain that goal too. The plan is recalculated after the actual reply. These explanations use board rules to interpret a short Stockfish search and can miss strategic tradeoffs.

## A rapid practice session

1. Start in **Play** with **Move first**. Try a move, listen to the explanation, then compare your choice with the suggested alternative when the coach pauses. For targeted practice in **Learn**, start with piece safety and free material. Try a five-position mixed warm-up once you know the basics. Use Board vision to check your own calculation. Threats assumes the other side could move now. Captures estimates trades on one square and can miss a stronger reply elsewhere.
2. In **Openings**, choose a color and repeat one line. The library includes 41 sample lines. A move outside the line may be perfectly playable. The repetition counter includes assisted runs.
3. In **Play**, choose Guided for automatic suggestions, Practice for help on demand, or Independent to play without hints or interruptions. Choose opponent strength separately. Set the color, time and opening before starting a new game. The computer follows a chosen opening as long as your moves fit it.
4. Try 15+10 for rapid practice. Each accepted move adds ten seconds to that player's clock. 10+0, 30+0 and untimed games are also available. Grading, retry decisions and time outside Play are excluded. Reviewing history during a live game uses your clock.
5. Select moves in the history to inspect earlier positions. After a game, revisit **Retry mistakes** in Learn. It keeps up to 30 distinct positions and asks for the engine's preferred move from the original analysis.

The current game, exercise progress, saved positions and opening repetitions stay in the browser for the address used to open the app. Recurring mistake counts are stored in `data/habits.json`. No rating is computed.

## Voice

The coach reads out verdicts, moves, hints and lessons with
[Kokoro](https://github.com/hexgrad/kokoro), an Apache-2.0 voice model running
on this computer. Turn it off with the **Voice** switch.

## How it works

| File | Job |
| --- | --- |
| `src/engine.js` | Runs Stockfish and reads its lines |
| `src/tactics.js` | Hanging pieces, exchanges, forks, pins |
| `src/opponent.js` | Interprets the opponent’s last move and checks urgency |
| `src/strategy.js` | Explains positional changes and longer goals in engine lines |
| `src/explain.js` | Grades moves and writes the explanations |
| `src/story.js` | Tells a line move by move |
| `src/lessons.js` | The learning route and its exercises |
| `src/speech.js` | Words moves aloud and runs the voice |
| `src/openings.js` | Opening book and each opening's plan |
| `src/coach.js` | Advice, move judging, computer opponent |
| `src/habits.js` | Mistake counts |
| `src/server.js` | Local web server |

The moves and grades come from Stockfish. The explanations are rules written
in `explain.js`, so they are reliable on concrete things (a hung piece, a fork,
a mate) and vague on long-term positional ideas.

`npm test` runs the checks. Stockfish is GPLv3 and chess.js is BSD-2-Clause.
