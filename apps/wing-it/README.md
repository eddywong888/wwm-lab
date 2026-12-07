# Wing It

A tap-to-flap bird race through a Malaysian rainforest at dawn, for 2 to 6 players. Everyone flies on their own phone or computer: one person creates a room, the others join by scanning a QR code or typing a 4-letter code. Any seat can be a bot, and there is a solo mode.

An original game. The artwork (eight birds, the forest, the gates) is drawn in code on a canvas; there are no image or sound files.

## Rules

- Tap, click, or press Space (also Up or W) to flap. Stop flapping and the bird sinks.
- Fly through the gap in each gate. Touching a gate or the riverbank is a crash. The leaves along the top of the screen are safe.
- Race: everyone flies the same course at the same time, 20, 30 or 50 gates (the host chooses). A crash costs 2 seconds; the bird comes back just before the gate it missed and cannot be knocked down for 1.5 seconds. The first bird through the garland wins. Once one bird is home the rest have 15 seconds to finish; anyone still flying is ranked by gates passed.
- Gaps narrow and gates draw closer together as a course goes on.
- Solo: an endless course where one crash ends the run. The device remembers the most gates cleared.
- Each player picks one of eight birds (hornbill, kingfisher, bee-eater, oriole, sunbird, broadbill, fish owl, fairy-bluebird). A bird can only be flown by one player in a room.
- Bots fly at one of three levels (Easy, Normal, Sharp); the host taps a bot's level in the lobby to change it.

## How multiplayer works

The room plumbing is adapted from [Last Card](../last-card): host-authoritative WebRTC via [PeerJS](https://peerjs.com) and its free public broker, which is used only to introduce peers. This site runs no game server. The host peer id is `wwmlab-wingit-<CODE>`.

A card game can wait for the network; a flapping bird cannot. So:

- **The course is a seed.** The host picks a random seed at the start of each race, and every device builds the identical course from it (`src/game/course.ts`).
- **Each device flies its own bird.** The simulation runs locally in fixed 1/60 s steps, so a tap is felt at once and phones with different refresh rates fly the same.
- **Positions are relayed.** Each device reports its bird about 12 times a second; the host sends everyone one small list of all birds at the same rate. Other birds are drawn about 130 ms in the past, between the last two reports, so they move smoothly.
- **Positions use a second channel** that does not hold newer messages back while an older one is re-sent. If it fails to open, positions travel on the main channel.
- **The host is the referee.** It starts the countdown, runs the bots, records finish times and ends the race. It ignores reports that are not believable (further along than flying flat out allows, a gate count ahead of the bird's position, a finish faster than the course can be flown). There is no deeper cheat protection: this is a game for friends.
- **Take-off is synchronised** without comparing clocks: the host says how long ago (or how soon) take-off is, and each guest allows for half its measured round trip.

Dropping and coming back works as in Last Card: guests keep a per-room player id in `localStorage` and reconnect on their own; the host's room is saved in `sessionStorage`. A guest who reloads mid-race picks its bird up near where it was. A host who reloads mid-race goes straight back into it: the race is written to `sessionStorage` about once a second, guests keep flying and reconnect on their own, and the race is not ended while they are still finding the room again. A guest whose network will not open a direct link to the host (no TURN relay is used) is told to put both phones on the same Wi-Fi. Someone who joins while a race is on watches it and flies in the next one.

## Layout

- `src/game/`: the rules with no browser code (course, physics, bots, ranking). `npm run test:sim` flies them headlessly.
- `src/render/`: the canvas (`scene.ts` the forest, `gates.ts`, `birds.ts`, `stage.ts` the animation loop and the on-screen race strip).
- `src/play/`: `flight.ts` ties one device's bird, the other birds and the canvas together; `attract.ts` is the scene behind the menus.
- `src/net/`: the room (host, guest, message checks).
- `src/components/`: the screens.

## Commands

- Dev: `npm run dev` at the repo root, then open `/apps/wing-it/`.
- Check the game core: `npm run test:sim` (from this folder). It checks that a seed always builds the same course, that every course can be flown without a crash, and that a race between bots always ends with a full ranking. The build runs it first.
- For automated browser tests the page exposes `window.__wingit` (`host`, `guest`, `flight`, `stage`).

## Bird types

Every bird flies forward at the same speed. They differ in weight (gravity), flap strength, body size and what a crash costs; the values are in `FLIGHT_TYPES` in `src/game/physics.ts`, in the same order as the birds in `src/render/birds.ts`. The build's simulation flies every type through every test course (all must be flyable) and fails if bots on any two types differ by more than 10% in pace. Bots tap a little late, like people, so the comparison means something; it is still no substitute for people playing. The host can switch a room to "Same for all", which flies every bird with the Broadbill's values for that race.

## Series, course themes, pickups and specials

- **Series**: the host can set single races or a best of 3 or 5. The host keeps the score (`match` in the room state); between races anyone can change bird from the results screen.
- **Course themes** (`THEMES` in `src/game/course.ts`): Classic, Tight squeeze, Roller coaster and Long glide change gap size, gate spacing and how far gaps move up and down. "Surprise" picks a different one each race.
- **Catch-up wind** (`HostRoom.placeBirds`): the host puts a tailwind (10% more speed, with flap and fall quickened to match so no gate becomes impossible) behind the last bird still in the race once it is 400 units behind the next one, and takes it away at 150. The flag travels with the positions, so each device still flies its own bird. The host can turn it off.
- **Places and awards**: the host works out each bird's place and sends it with the positions for the "2nd of 4" line. It also notes the worst place each bird held, which the results screen uses for the comeback award.
- **Feathers and seeds** (`Course.item`): worked out from the seed and the gate number, so every device sees the same ones. Each bird has its own to take. A feather makes the next crash not count; a seed halves the wait after the next crash. They are in solo runs too.
- **Specials** (`special` in `FLIGHT_TYPES`): one per bird, for example the Kingfisher dives while a finger is held down and the Oriole gets a short burst of speed after 5 clean gates. Only the burst and the catch-up wind change forward speed, and the host's check of what is possible allows for both. "Same for all" turns specials off.

The build's simulation also flies every bird through every theme, and fails if any theme leaves more than 15% between the fastest and slowest bird.

## Weather and vibration

Each course theme has its own sky (`src/render/weather.ts`): Classic is a clear morning, Tight squeeze is rain, Roller coaster is dusk and Long glide is snow. Rain and snow start light and are heavy by the end of the race. A solo run takes any of the four, from its seed.

Each sky comes with its own place (`PLACES` in `src/render/scene.ts`, the three newer ones in `src/render/places.ts`): the rainforest for a clear morning, a mangrove river for rain, a kampung by the sea for dusk (where the sun sets during the race instead of rising) and a highland tea estate for snow. A place is a set of painters for the same parallax strips, plus its sky, water and small touches; only the place in use is kept painted. Weather also leaves its mark: snow settles on the land, the bank and the tops of the gate posts as it thickens, and rain makes rings on the water and splashes along the bank. None of this changes the flying. It is looks only, and is drawn behind the gates, birds and pickups. On phones that can vibrate (Android; not iPhones), a flap, a crash, a pickup and the finish each give a short buzz, which the in-flight menu can turn off.

## Gate kinds

After the first three gates, some gates are not plain, and more of them late in a race (`build` in `src/game/course.ts`): a **sliding** gap that moves up and down (marked with a yellow band; it moves by the race clock, so it is in the same place on every phone), a long **tunnel**, a **pair** of gates set close together, a **low bough** with only the riverbank under it (and more room before and after it), and a **swinging vine**: a post with a spiky fruit on a vine above it (`vineAt`). Hanging straight down, the fruit's underside is the top of the gap, so the gap is never smaller than it looks; the gate reaches as far back as the fruit swings, so the next gate starts clear of it. The last two fifths of a race also tighten faster than before. Endless solo runs use the same gates and level off a little below a race's hardest.

## Bird calls

(`CALLS` in `src/sound.ts`): each bird has its own short synthesised call, played at take-off and at the garland. Other birds reaching the garland are heard faintly.

## Narrow gates and praise

About three gates in ten are narrow (`NARROW_ODDS`, `NARROW_KEEP` in `src/game/course.ts`): they keep 74% of the usual gap, never less than the smallest gap any gate may have, and the climb or drop into one is gentler. Sliding gaps, tunnels and low boughs are never narrowed.

Words of praise flash on the screen with a short sound (`gateCheer` in `src/play/flight.ts`): Keep it up! (5 clean gates), On a roll! (10), Unstoppable! (20), Flawless! (30 and every 10 after), Threaded it! (a narrow gate), Halfway!, Last gate!, New best! (solo), Close one! (a feather took the knock) and Shake it off! (back after a crash). When nothing else has been said for eight seconds, a gate brings a word on how the race stands: Neck and neck! (another bird within 45 units), Out in front!, Catch them up! or Don't give up! (last place). Taking the lead says You're in front! These banners are also read aloud in the device's own voice (`say` in `src/sound.ts`, the browser's speech synthesis), where the browser has one; place changes such as "Up to 3rd" are not. The voice follows the sound switch and has its own in the in-flight menu.

## Bird facts and photographs

The bird picker shows a few facts about the real bird (`src/birdFacts.ts`) and a photograph of it. The photographs in `src/assets/birds/` are from Wikimedia Commons under Creative Commons licences, cropped to 4:3 and shrunk to 640 by 480; each one's author, licence and source page are in `birdFacts.ts` and are shown as a credit under the picture, which the licences require. The rest of the game's art is drawn in code.

## Grammar race

The host can switch a room from a race of gates to a grammar race (`src/game/quiz.ts`). The course goes answers, gate, answers, gate: each question has a blank, and its answers hang as boards in lanes one above the other (gate kind 6); the lane a bird is in as it passes is its answer. Then comes an ordinary gate (plain, sliding, tunnel or swinging vine) before the next question, so a race of 20 questions has 40 gates (`Course.asked` and `Course.total`). A wrong answer knocks the bird down for `WRONG_PENALTY` seconds, like a crash, though it is not counted as one. Every bird flies alike, and there are no pickups or wind. The race goes to the most right answers; birds level on answers are placed in the order they came home. Once one bird is home the rest have 45 seconds, not 15, because the questions still ahead of them are worth points. The answer is shown and read aloud after every question, right or wrong, and everyone's score so far is listed down the right of the screen (the host relays it with each bird's position).

After a grammar race the results screen lists the questions this device's bird got wrong, each with its right answer and the answer chosen (`src/play/misses.ts`, kept in session storage on the device; the host never sees them). **Practise English and maths** on the home screen is the same race alone, with no room: pick a topic and 10 or 20 questions, and the best score for each topic and length is kept on the device (`src/components/Practice.tsx`).

Subjects and topics (`TOPICS` in `src/game/quiz.ts`): English has In, on, at (from the owner's chart, less the phrases that can take more than one of the three), A or an, Is, am, are, Much or many, Do or does, Past tense, Spelling, Plurals and Opposites; Maths has Addition, Subtraction, Multiplication, Division, Fractions, Money, Time and Rounding, whose questions are worked out in code at three levels. For the four operations: level 1 is one-digit sums and the 2, 3, 4, 5 and 10 times tables; level 2 is two-digit adding and taking away and every table to 12 × 12; level 3 is decimals to one place, two digits times one digit, and bigger numbers divided by one digit. Fractions go from half, a quarter or a third of a number, to simplest form and same-denominator sums, to a fraction of an amount and fractions as decimals. Money (ringgit and sen) goes from adding sen and whole ringgit, to prices and change, to several at one price and change from a bigger note. Time goes from hours and half hours later, to minutes before and after, to how long between two times and the 24-hour clock. Rounding goes from the nearest ten, to the nearest hundred or thousand, to decimals. A number answer is built by `near()`, which also moves the wrong answers about so the right one is not always the middle value. Each subject also has a mix of all its topics (for maths, at the chosen level). A room's choice is one number, the topic plus `LEVEL_STEP` for each level above the first (`topicOf`, `levelOf`). The questions of a race are shuffled from the course seed, so every device asks the same ones in the same lanes. To add a topic, add an entry to `TOPICS`; the build checks that every question has one right answer among two or three distinct options. Each device counts its own score and the host caps it at the number of questions passed.

**Hats.** Finishing a practice of at least five questions counts that day towards a practice streak, kept on the device (`src/play/streak.ts`). The longest streak reached opens hats (`src/game/hats.ts`: 1 day Leaf, 2 Hibiscus, 3 Straw hat, 5 Party hat, 7 Scholar cap, 10 Crown), and a hat once opened stays. A hat is chosen on the home screen or in the lobby, is drawn over the bird (`src/render/hats.ts`, with a head position for each bird) and is sent to the room with the player, so everyone sees it. It changes nothing about flight. The host does not check that a guest has earned the hat it says it wears.

A question answered wrong comes round again three questions later on that device only (`Course.askAgain`), in place of the one that was due there, so after a miss a player's questions differ from the others'. Wrong answers are also remembered on the device from one visit to the next (`rememberedMisses`, at most 40) until they are answered right; **My misses** in practice asks up to ten of them.

The question is drawn as a paper card with a slot where the answer goes, floating on the line between two lanes so it never covers an answer, and behind the birds. The answers are paper tiles in the same letters. When answered, the slot fills green, or red with the right answer.
