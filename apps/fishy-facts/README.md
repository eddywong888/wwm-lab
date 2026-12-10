# Fishy Facts

A bluffing quiz for 2 to 8 players, made for 10 to 12 year olds and their families. Everyone plays on their own phone or computer: one person creates a room, the others join by scanning a QR code or typing a 4-letter code.

An original game. The fish are drawn in code; there are no image or sound files.

## Rules

Each question goes through four steps:

1. **Read the question.** It is an odd one that most players will not know ("What is the dot over the letter i called?").
2. **Write a fib.** Everyone types a made-up answer that sounds real, up to 40 characters.
3. **Find the fact.** All the fibs are shown, mixed up with the real answer and in capitals. Everyone picks the one they think is real. You cannot pick your own fib.
4. **See who got hooked.** The answers turn over one at a time, the real one last, with who wrote each fib and who picked it. A one-line explanation of the real answer follows.

Points:

| For | Points |
|---|---|
| Picking the real answer | 2 |
| Each player who picks your fib | 1 |
| Writing the real answer yourself | 3 (and you do not vote that round) |

Other rules:

- Two players who write the same fib share it: it is shown once and both score for everyone it fools.
- Capital letters, punctuation, "a" and "the", a plural "s" and "three" against "3" do not make two answers different.
- There are always at least 4 answers to choose from. With few players the game adds fibs of its own; nobody scores for those.
- Writing and voting are on a clock (the host picks Quick, Normal or Relaxed). The round moves on early once everyone is done, and the host can stop waiting.
- A fib with a rude word in it is refused (`src/game/text.ts`). The list is short and covers English and Malay; it is a filter for a family table, not moderation.
- The host chooses 5, 8 or 12 questions and which of the ten topics to use. A room does not see a question twice until it has been through all the others in its topics.
- Up to 3 bots can fill seats. They write the fibs that come with the question and find the real answer about a third of the time.
- A player can join in the middle of a game. A player who drops out keeps their seat and points, and the round stops waiting for them after 7 seconds.

## Questions

`src/game/questions.ts` holds 191 questions in ten topics: animals, plants, human body, space, science, around the world, Malaysia, odd words, history and inventions, food. Each has the real answer, other spellings that count as knowing it, three fibs for the game to use, and a one-sentence explanation.

To add a question: the real answer should be a few words, most 10 to 12 year olds should not know it, and a made-up answer should look just as likely. Check the answer against more than one source. `npm run test:sim` then checks the bank: no fib may count as the real answer, nothing may be longer than a player could type, and nothing may trip the word filter.

## How multiplayer works

The room plumbing is adapted from [Last Card](../last-card): host-authoritative WebRTC via [PeerJS](https://peerjs.com) and its free public broker, which is used only to introduce peers. This site runs no game server. The host peer id is `wwmlab-fishyfacts-<CODE>`.

- The host's page holds the whole game, runs the clock and the bots, and works out the points.
- Each guest is sent only what that player may see (`src/game/view.ts`). Until the reveal that leaves out which answer is real and who wrote which fib, so looking at what the page received does not help.
- Guests keep a per-room player id in `localStorage` and reconnect on their own. The host's room is saved in `sessionStorage`, so a host who reloads goes back to the same game.
- If the host goes away, the first guest in seat order takes the room over after about 10 seconds (it is sent a full copy of the game for this).
- A guest whose network will not open a direct link to the host (no TURN relay is used) cannot join; putting both devices on the same Wi-Fi fixes it.

## Layout

- `src/game/`: the rules with no browser code (`rules.ts`, `questions.ts`, `text.ts`, `bot.ts`, `view.ts`).
- `src/net/`: the room (host, guest, message checks).
- `src/components/`: the screens.

## Commands

- Dev: `npm run dev` at the repo root, then open `/apps/fishy-facts/`.
- Check the rules and the question bank: `npm run test:sim` (from this folder). It plays 2,000 rooms with random players, fibs, dropouts and late joiners, and checks the points, that nothing secret is sent before the reveal, and that every question can come up. The build runs a shorter version first.
- For automated browser tests the page exposes `window.__fishy` (`host`, `guest`).
