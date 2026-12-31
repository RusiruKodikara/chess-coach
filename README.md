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

## Learn and play

- **Learn** is a route of lessons: why it matters, what to do, what not to do,
  then positions to solve.
- **Play** is a game with the coach beside the board. It is quiet until you move,
  unless you switch on **Show best moves and why**.
- A stupid move stops the game and shows, step by step, what it costs and what
  you should have played.
- **Your recurring mistakes** counts what you keep doing wrong. Delete
  `data/habits.json` to reset it.

The full description is in [REQUIREMENTS.md](REQUIREMENTS.md).

## Voice

The coach reads out verdicts, moves, hints and lessons with
[Kokoro](https://github.com/hexgrad/kokoro), an Apache-2.0 voice model running
on this computer. Turn it off with the **Voice** switch.

## How it works

| File | Job |
| --- | --- |
| `src/engine.js` | Runs Stockfish and reads its lines |
| `src/tactics.js` | Hanging pieces, exchanges, forks, pins |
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
