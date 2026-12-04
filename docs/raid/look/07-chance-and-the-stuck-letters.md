# 07. The chance of a raid, and the stuck letters

These two are not about the look. They are small, they ship first (step W1), and they are kept apart from everything else in this pack.

## 1. A chance, not once a round

### 1.1 The rule in one line

**At the start of each round the game flips a coin. Heads: a wolf comes once, somewhere in that round. Tails: no wolf this round.**

*An example.* A game of three rounds. Round 1: tails, no wolf. Round 2: heads, and the wolf howls after the third turn. Round 3: tails. That game had one raid. The next game might have none, or three. Nobody at the table can tell which.

### 1.2 What changes

| Setting | Today | Now |
|---|---|---|
| Off | No raids | No raids. The game plays exactly as it does today |
| Normal | One raid in every round | **1 chance in 2, each round** |
| Rare (if the lobby has it) | One raid in the whole game | 1 chance in 4, each round |

In W0, report which settings the lobby really has. If it has only on and off, "on" is 1 in 2.

### 1.3 What a game of three rounds looks like

| Raids in the game | Normal (1 in 2) | Rare (1 in 4) | Today, Normal |
|---|---|---|---|
| None | 12.5% | 42.2% | never |
| One | 37.5% | 42.2% | never |
| Two | 37.5% | 14.1% | never |
| Three | 12.5% | 1.6% | always |
| On average | 1.5 | 0.75 | 3 |

So a raid comes half as often as today, and it is a surprise again.

### 1.4 How it is done

| Part | Rule |
|---|---|
| The flip | At the start of each round, one draw from the game's seeded random source (the one the twists use): a number from 0 up to 1. There is a raid if it is under the chance |
| The gap | Then a second draw picks the gap, as today: after turn 2, 3 or 4. **Make both draws in every round, in this order, even when no raid comes.** A recording then replays the same, and nothing after them shifts |
| Never | `Math.random()`. Two raids in a round. A raid before turn 1 or after turn 5. A raid with fewer than two sheep alive (it is skipped, as today) |
| The numbers | One constant beside the raid's other settings: `RAID_CHANCE = { off: 0, rare: 0.25, normal: 0.5 }` |
| Rooms | The server makes the draws |
| On screen | Nothing says whether a wolf will come this round |

**The fence.** The raid's engine files are fenced. This opens the fence for one function: the one that decides whether a round has a raid, its constant and its tests. Nothing else in the engine changes.

### 1.5 The lobby's hint

Under the choice, in place of today's hint (Nunito 800, 12, `--frost`). Add the French; list both in the pull request.

| Choice | English | French |
|---|---|---|
| Off | No wolf | Pas de loup |
| Rare | A wolf may come: 1 chance in 4 each round | Un loup peut venir : 1 chance sur 4 à chaque manche |
| Normal | A wolf may come: 1 chance in 2 each round | Un loup peut venir : 1 chance sur 2 à chaque manche |

### 1.6 Checks

1. **Off means unchanged.** With raids off, a recorded game (fixed words, fixed seed, fixed clock) gives the same record as before, to the millisecond.
2. **The same seed gives the same raids:** the same rounds, the same gaps, the same letters.
3. **The share.** Over 20,000 seeded rounds: on Normal between 49% and 51% have a raid; on Rare between 24% and 26%.
4. Unit tests: never two in a round; never outside the three gaps; skipped under two sheep; both draws are made every round.
5. Recordings made with raids on before this change will no longer replay the same. Record them again, and say which.

## 2. The stuck letters (a short note)

**What happens today (Brian, 4 December).** Letters you typed in the raid and did not enter, or just left there, stay in the word bar when the normal round returns. You cannot delete them. They are stuck.

**What must happen.**

1. When the race ends, whatever is typed and not entered is thrown away. On screen the letters fall out of the bar (file 06, section 2).
2. The normal round starts with an empty bar.
3. What the bar shows is always what the keys act on: Backspace removes the last letter you can see.

**Where to look.** The cause was not seen for this plan. These are guesses, most likely first:

- **Two stores of typed text.** The raid (or its "type ahead") keeps its own text and the normal round keeps another. When the race ends the bar goes on showing the raid's text, while the keys go to the round's. That would explain "cannot delete": Backspace is working, on text you cannot see.
- **Cleared only on Enter.** The text is emptied when a word is sent, and the path "time ran out with letters still typed" never empties it.

**The shape of the fix.** One owner of the typed text for the word bar; the raid borrows it and gives it back. Every way out of the race runs the same clearing step: time up, a raid with no winner, a raid that is skipped, the player leaving, the tab hidden and shown again. Check the way in as well: letters typed ahead before the warning must not be stuck either.

**The test.** In the browser run the build already uses to play a full raid: type three letters in the race and send none; let the time run out. At the next normal turn the bar is empty. Type "a", press Backspace: the bar is empty. Repeat for a raid nobody wins, for a raid this player wins (the choice comes between), for a player with letters typed ahead before the warning, and on a phone.

Add it to `CLAUDE.md` as a standing check: after any raid, the word bar is empty and takes keys.
