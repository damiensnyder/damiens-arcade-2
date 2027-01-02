# Mutant Manager

Football for teams of mutants, on a field of 40 yards. The player runs one city's team: buys body parts under a cap, calls the plays, and draws new ones. Everything here runs in the browser. Online play is planned but not built (see the end).

This was ported from the prototype page, version 1798496466-da4b. It reads what that version exports, both careers and playbooks.

## Rules

- 9 a side is the main game. 7v7 and 11v11 are there too, for a career or for practice.
- Each team gets nine drives of four downs, starting 30 yards out. The visitors start. There are no kicks.
- A mutant's first touchdown is worth 3, the second 4, and so on. A safety costs the team of whoever was downed what his next touchdown would have been worth, and makes that worth 1 less, though never less than 0. So a mutant's footballs can go below zero, and so can a team's score.
- The game is over early once the team that's behind can't catch up in what's left of its nine drives, even if its best scorer gets into the end zone on every one. Safeties don't count for that. It goes on while it's tied after nine drives.
- That is with the mercy rule on, as it usually is. With it off, a game only ends when the team that's behind has had at least nine drives, no fewer than the other team, and didn't score on its last one. It's a rule of the game (`Rules` in `sim/game.ts`), which a career takes from the settings.
- Nine body parts have a level from 1 to 9. The higher ones cost much more to service. The cap is $50M in Tier III, $200M in Tier II and $1B in Tier I at 9 a side, and in proportion to the number of players otherwise.
- A part costs 2.5 times its service, and the one it replaces brings in twice its own. A career starts with 10% of the cap.
- Every week of the season pays half of the cap divided by the weeks. The year's service is paid in equal parts, one with each game of the season. Every game pays half of the cap divided by the games a team plays, times 1 + Z at home and 1 + Z/2 on the road. Z is the share of its last ten games the team had won before it, from any season, with 0.3 of a win for each one a new team hasn't played yet. A playoff game pays a fifth of the cap times the same, and so does one for the Solar System Cup, which counts as at home.
- A title pays 50% of the cap, moving up 10% of the new league's, and the Cup $1B at 9 a side.
- Money is never rounded, only shown to the nearest $0.1M. A part can be bought when its price as shown is no more than the funds as shown. Funds below zero, after that or after paying for service, show as $0.
- A play gives every player a script. Each part of it takes some of his Brains. For every 2 he has left, one thing in it can be changed at the line.

How men move and throw:

- A man follows the lines drawn for him. He slows down for a cut by as much as the turn and his Feet ask for, and comes out of it within about half a yard of the point (`sim/route.ts`).
- The passer knows his men's routes, so he throws to where a man will be after his cut. The receiver finishes the cut before he goes to the ball.
- The man who takes the snap can move, hand off or toss the ball 0.2 seconds after it, however far back he is. A throw takes longer: at least 0.9 seconds from the snap, or 0.3 from getting the ball later in the play, and he sets his feet for a quarter of a second first unless a free rusher is on him. The longer the ball will hang, the more room he wants to see. Moving away from the target costs him speed and range, and moving any way costs him accuracy.
- He leads a receiver by his own speed. A man at full speed can slow down for a ball but can't speed up for it, so a deep ball to one who is wide open comes down slightly behind him. If a defender could contest it there, he aims right at him.
- He takes his reads in order, at the same pace with or without a rusher. A read "if pressured" (`p4?` in a `RawPlay`) is a hot route: it costs no time while nobody is after him, and counts once a free rusher is within `HOT_SPACE`.
- A man step names its player by his place among everybody on the offense, left to right as they line up. With `switch` ("pass off as receivers cross") the defender stays on whoever is in that place, so he changes men when two of them cross. Linemen and the passer count too, or the count would tell who runs a route.
- A defender in man on a back watches him until he leaves the backfield. One who is outside of the back stays up to `BACK_OUTSIDE` yards outside instead of coming in over him, and he goes by where a back moving sideways will be in half a second (`besideBack` in `sim/defense.ts`).
- A defender who lines up over somebody stands a fixed distance to that man's side, whatever the formation. When two such defenders would be past each other because their men are close together, each keeps to his own man's side of the middle between them (`keepSides` in `sim/spots.ts`).
- He fakes to the back as soon as they are close, on his drop too, and goes on with it. He may drop to meet him, but never follows him toward the line. On a reverse, the ball changes hands as the two men pass each other, even short of the point drawn.
- A chip block (`block R2 chip`) knocks a defender off his stride: he stands still for about 0.3 seconds, longer if the blocker's Abs are better than his. The blocker goes straight on to his next step, and also does when he can't get to anyone. A man somebody else is blocking is held for that much longer. Push and guard blocks used to have a time to let go instead, and a play from then is read with chip blocks.
- A runner with one man on him, beside or behind him, falls forward for about a yard more than one who is met head-on or by several (`FIGHT` in `sim/constants.ts`). He scores once the ball is over the goal line, `BALL_AHEAD` in front of him. The pictures lay a man down with the ball where he was tackled, and not with his feet there, so that what shows is where it is spotted.
- A fumble is a live ball (`sim/loose.ts`), and so is a toss nobody catches. It bounces any which way, nobody can have it for the first 0.5 seconds, and the nearest four from each team go for it. Whoever gets it runs if nobody from the other team is within `LOOSE_SPACE`, and otherwise falls on it. The offense goes on with the play when it was one of theirs, but only to run. Over a sideline it stays theirs, no farther on than where it was lost, and out of the end zone they were going for it's a touchback for the other team.
- An interception or a lost fumble goes on with a return (`sim/returns.ts`): the same men at the same moment, seen from the other side. It is `then` in the `SnapResult`, and the first thing on the other team's drive, so drives still take turns. Practice stops at the turnover.

`sim/game.ts` has the rules around a snap, `career/rules.ts` those of a season, and `career/finances.ts` the money. `career/upgrade.ts` reads careers saved before these rules. The schedules of their seasons were made another way, so `evenFrom` says from which year on the present one holds, and `threesFrom` and `reachFrom` the same for touchdowns worth 3 and the mercy rule in the leagues that are settled without playing.

## Where things are

In `src/lib/games/mutant-manager/`:

| Folder | What it does |
| --- | --- |
| `sim/` | The simulator: one snap from two plays, two teams and a seed, and the rules of a game around it. The same seed always gives the same snap. `coordinator.ts` is how a defense is called. |
| `plays/` | A play as the editor has it (`model.ts`), what the editor needs to know about it, the routes to draw, and playbooks. |
| `teams/` | Leagues, rosters, and the playbooks and habits of the other teams. |
| `career/` | A career as plain data, and the rules that turn one into the next. |
| `match/` | A game with someone in it, Mack's lesson and replays. `team.ts` is what a team brings to a game. |
| `editor/` | Changing scripts, on the field and as a list. Used by practice and for changes at the line. |
| `practice/` | Practice. |
| `field/` | The field in three views. `stadium.ts` is what's on it, `flat.ts` and `solid.ts` draw it, and `ready.ts` makes it ahead of a game and keeps it. |
| `files/` | Exports and imports, checked with zod. |
| `worker/` | The simulator in a web worker, so the screen never waits for it. |
| `ui/` | Colors, the pictures of mutants, and parts of screens. |
| `data/` | The playbooks and tables the game comes with. |

`sim`, `plays`, `teams`, `career`, `files` and `match/team.ts` don't touch the browser, so the server can import them as they are.

The pages are in `src/routes/(mutant)/mutant-manager/`. They are laid out on a stage that is scaled to fit the window: 1440 by 810, or wider or taller where the window is, up to 20:9 and 4:3 (`ui/stage.svelte.ts`). They aren't rendered on the server, since everything they show is in the player's browser.

## Two forms of a play

- `PlayModel` is what the editor changes and what is saved. Positions are in yards from the ball.
- `RawPlay` is text, one line a step. The simulator, tapes and playbook data use it. `toRaw` and `fromRaw` go between them, and `parsePlay` checks it and gets it ready to run.

## Saves

- Careers, playbooks and practice teams are in IndexedDB (`storage.ts`). Settings are in localStorage.
- A career is never changed in place. Each rule hands back a new one, and `state.svelte.ts` writes down the latest.
- Every snap of the current season is kept as its two plays and its seed. A replay runs them again, so a change to the simulator would change old replays. Raise `ENGINE` in `sim/game.ts` with every such change: games from before then keep their score and stats but can't be watched. Rosters and playbooks of the other teams are worked out from the career's seed for the same reason: a change to `teams/` changes them in careers that already exist. What the player has comes from there too until it's changed, so their own playbook is made by `plainBook`, which has to go on giving what it gives now. Formations added since are marked `later` in the data, and only opponents have them. Each opponent is built around one of the kinds of lineup in `teams/plans.ts` for the whole career, and its playbook goes by that too: `teams/worth.ts` has what levels are worth, which decides who the plays are for and keeps teams about as good as each other for the same money. `teamRoster` is for what the player starts with, so it also has to go on giving what it gives now. Careers from before that have `keptFrom`, the year whose names their opponents kept.
- A playbook that nobody has changed is saved as a reference to the game's own. An import that has the same plays as a playbook that's already here uses that one, whatever either is called, so copies don't pile up.

## Online play (not built yet)

What it has to do: a public queue for each cap, where you pick a team and a playbook from anything you can practice with. Private rooms by code, like Auction Tic-Tac-Toe's. Team and playbook can be changed between games, and both kinds have a rematch. The play clock is always on in public games, and on by default in private ones.

It should start from the Mayhem Manager branch once that is merged, because it needs what was added to the rooms there: `clientId` with a grace period, so that a refresh isn't leaving, a view of the state for each viewer, events to one viewer, `guard`, `dispose` and timers.

### Who knows what

The server is the referee. Clients send what they want to do and show what comes back.

| | The server | The one who called it | The other one |
| --- | --- | --- | --- |
| Playbook | yes | own | never, not even its names |
| Call | yes | own | that it has been made |
| Where they line up | yes | yes | once both can see it on the field |
| Changes at the line | yes | own | never |
| The snap | runs it | the frames | the frames |

1. The offense calls a play. The server keeps it and tells the defense only how the offense lines up.
2. The defense calls. Both now see where everyone stands.
3. Both can make changes until the clock runs out or both are ready. Neither is told that the other changed anything.
4. The server runs the snap and sends both the same `SnapResult`. It holds positions, not plays, about 9 kB of JSON or 3 kB compressed. A snap takes about 4 ms.

So a client that has been tampered with has nothing to show that the player couldn't see anyway. A formation where a player stands somewhere else in one of the plays gives that play away, as it would on a real field. The editor moves him in all of them for that reason.

### What the server checks

When a team is picked:

- its size, names and levels, with the schemas in `files/schema.ts`
- that `payroll` is within `capOf` for the room's tier. Custom teams have no cap in practice, so the page should only offer the ones that fit
- the playbook: at most nine formations of nine plays, players in legal places (`legalSpot`), each play readable (`parsePlay`)
- that there's at least one play on each side that the team can run (`matchTeam` does this and the next one)

When a play is called: that it's in the playbook and `canRun`, which covers the snap and everyone's Brains. The client sends its number, not the play, and whether a defense is turned around (`mirror`).

When something is changed at the line: that the script has the same steps in the same order, and that `changesBetween` is within what the player's spare Brains allow (`Editor.changesFor` has the sum, and should move to `plays/edit.ts` then).

Messages need a size limit. A whole playbook is about 60 kB.

### On the server

- `src/server/games/mutant-manager/index.ts` extends the base class for game logic. It has a `GameState` from `newGame` and goes through lobby, offense calling, defense calling, line, snap and over. After a snap it waits as long as the snap takes to watch before the next clock starts.
- `recordSnap` counts each snap, the same function the browser uses.
- If the clock runs out on a call, the server makes it: a weighted pick from the usable plays on offense, `callDefense` on defense. At the line it just snaps.
- Someone who is gone for longer than the grace period has Mack call for them the same way. Whoever is left can wait or take the win.
- The state for a viewer has the score, the drives so far, the phase, when the clock runs out, and that viewer's own call, so a page that's reloaded can go on.

### Queues and rooms

- A queue is a list of who is waiting for each tier. When there are two, the server makes a room for them with fixed settings (9v9, that tier, clock on, mercy rule on) and sends both its code. There's no rating.
- The room is the same thing as a private one. Private rooms can also be 7v7 or 11v11, have the clock or the mercy rule off (`Rules`, handed to `newGame`), and have no cap if both want that.
- Between games, each player can pick another team or playbook and says when they're ready. Two who are ready are a rematch, with home and away swapped.
- Rooms are only in memory now, so a game is lost when the server restarts. That's fine for a start.

### On the page

`MatchScreen` only reads the public fields of `Match` and calls its methods. The part of `Match` that plays referee (`callDefense`, `snap`, `whistle`, `next`) moves behind an interface with two versions: the one there is, and one that sends messages and takes phases from the server. The field, the editor at the line, the scoreboard and the drive list stay as they are.
