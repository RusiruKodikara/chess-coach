# Chess Coach

Play against the computer on your own machine and get coached move by move.
Everything runs locally: no accounts, no internet once installed.

## Start

Double-click `start.command`, or:

```bash
npm start
```

Then open <http://localhost:3000>. Close the terminal window to stop.

## While you play

- **Best move** is shown with a green arrow and the reason for it. Tick
  *Let me think first* to guess before you look (the better way to learn).
- **Look before you move** lists your pieces that can be won, their loose
  pieces, and mate threats.
- After each move you get a grade. On a mistake or blunder the game stops:
  the red arrow is their reply, the green one is what was better. Take it back
  or keep it.
- **Practise opening** makes the coach and the computer follow that opening.
- **Your recurring mistakes** counts what you keep doing wrong across games.
  Delete `data/habits.json` to reset it.

## How it works

| File | Job |
| --- | --- |
| `src/engine.js` | Runs Stockfish and reads its lines |
| `src/tactics.js` | Hanging pieces, exchanges, forks, pins |
| `src/explain.js` | Grades moves and writes the explanations |
| `src/openings.js` | Opening book and each opening's plan |
| `src/coach.js` | Advice, move judging, computer opponent |
| `src/habits.js` | Mistake counts |
| `src/server.js` | Local web server |

The moves and grades come from Stockfish. The explanations are rules written
in `explain.js`, so they are reliable on concrete things (a hung piece, a fork,
a mate) and vague on long-term positional ideas.

`npm test` runs the checks. Stockfish is GPLv3 and chess.js is BSD-2-Clause.
