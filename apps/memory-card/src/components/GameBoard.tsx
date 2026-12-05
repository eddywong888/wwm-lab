import React, { useState, useEffect, useRef } from 'react';
import type { CardItem, Challenge, CpuLevel, Player } from '../App';
import { Card } from './Card';
import { playFlip, playMatch, playMismatch, playSoftMiss, playVictory, getMuteState, toggleMute } from '../utils/audio';
import { buzz } from '../utils/haptics';
import { formatTime } from '../utils/format';
import { recordResult } from '../utils/storage';
import type { RecordOutcome } from '../utils/storage';
import { timeLimitFor, moveLimitFor } from '../utils/limits';
import { speak, canSpeak, getSpeakState, toggleSpeak } from '../utils/speech';
import { CPU_RECALL, chooseCard, observe } from '../utils/cpu';
import type { CpuMemory } from '../utils/cpu';
import { copyText, dailyStreak, formatDay, recordDaily, shareText } from '../utils/daily';
import type { DailyResult } from '../utils/daily';
import './GameBoard.css';

const SHOUTOUTS = {
  1: ['Well done!', 'Nice!', 'Correct!', 'Match!', 'Good job!'],
  2: ['Awesome!', 'Great job!', 'Spot on!', 'On a roll!', 'Sweet!'],
  3: ['Fantastic!', 'Unstoppable!', 'Brilliant!', 'Memory Master!', 'Sharp!'],
  4: ['Incredible!', 'Mind-blowing!', 'Flawless!', 'Legendary!', 'Phenomenal!']
};

const MISMATCH_SHOUTOUTS = [
  'Not that one!',
  'Nice try!',
  'Ah, so close!',
  'Keep looking!',
  'Peek-a-boo!',
  'Oops!',
  'Almost!',
  'Try again!',
  'Where was it?'
];

const CONFETTI_COLORS = ['#e8960a', '#2b7de9', '#1aa053', '#a01a91', '#e84a4a', '#f5a623'];

interface GameBoardProps {
  cards: CardItem[];
  players: Player[];
  /** Key the solo record is kept under: picture set, plus the match style. */
  recordBoard: string;
  /** Solo limit that can end the game in a loss. */
  challenge: Challenge;
  /** Set when this is the daily board: its date, and the name of the picture set. */
  daily?: { date: string; setLabel: string };
  cpuLevel: CpuLevel;
  setPlayers: React.Dispatch<React.SetStateAction<Player[]>>;
  onNewGame: () => void;
  onRestartGame: () => void;
}

const MISMATCH_SHOW_MS = 1200;
// A tap this soon after a miss is the tail of the flip itself, not a skip
const SKIP_GUARD_MS = 300;
// With several people at one screen, everyone gets to see the miss first
const SKIP_GUARD_SHARED_MS = 800;
const TURN_FLASH_MS = 1000;
// The computer pauses before each card so its turn can be followed
const CPU_FIRST_CARD_MS = 900;
const CPU_SECOND_CARD_MS = 700;

// Solo rating from moves per pair. A perfect game is one move per pair.
function starsFor(moves: number, pairs: number): 1 | 2 | 3 {
  const ratio = moves / pairs;
  if (ratio <= 1.5) return 3;
  if (ratio <= 2.25) return 2;
  return 1;
}

// Bigger boards get a longer look: 3s up to 16 cards, then 1s more per 8 cards.
function peekSecondsFor(cardCount: number): number {
  return Math.max(3, Math.round(cardCount / 8) + 1);
}

const PRELOAD_LIMIT_MS = 4000;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

// Fetch every card picture before the peek, so no card shows blank while the
// countdown runs. Gives up after PRELOAD_LIMIT_MS; a failed picture never blocks.
function preloadImages(deck: CardItem[]): Promise<void> {
  const urls = [...new Set(deck.map((c) => c.image).filter((src) => /^(https?:|data:|\/)/.test(src)))];
  if (urls.length === 0) return Promise.resolve();
  const all = Promise.all(
    urls.map(
      (src) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.src = src;
          // decode() waits for the picture to be ready to paint, not just downloaded
          img.decode().then(resolve, () => resolve());
        }),
    ),
  );
  return Promise.race([all, wait(PRELOAD_LIMIT_MS)]).then(() => undefined);
}

function generateConfetti() {
  return Array.from({ length: 24 }, (_, i) => ({
    id: i,
    left: 4 + (i / 24) * 92 + (Math.random() * 4 - 2),
    delay: Math.random() * 1.4,
    duration: 2.2 + Math.random() * 1.8,
    color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
    size: 7 + Math.random() * 8,
    rotate: Math.random() * 360,
  }));
}

export const GameBoard: React.FC<GameBoardProps> = ({
  cards,
  players,
  recordBoard,
  challenge,
  daily,
  cpuLevel,
  setPlayers,
  onNewGame,
  onRestartGame,
}) => {
  const [flippedIndices, setFlippedIndices] = useState<number[]>([]);
  const [matchedKeys, setMatchedKeys] = useState<string[]>([]);
  const [currentPlayerIdx, setCurrentPlayerIdx] = useState<number>(0);
  const [boardLocked, setBoardLocked] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(getMuteState());
  const [speakOn, setSpeakOn] = useState<boolean>(getSpeakState());
  const [showVictory, setShowVictory] = useState<boolean>(false);
  const [currentStreak, setCurrentStreak] = useState<number>(0);
  const [shoutout, setShoutout] = useState<{ text: string; level: number; streak: number } | null>(null);

  // New state for game refinements
  const [moves, setMoves] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [peekActive, setPeekActive] = useState<boolean>(false);
  const [peekCountdown, setPeekCountdown] = useState<number>(() => peekSecondsFor(cards.length));
  const [dealing, setDealing] = useState<boolean>(true);
  const [showFirstPlayerDraw, setShowFirstPlayerDraw] = useState<boolean>(false);
  const [firstPlayerName, setFirstPlayerName] = useState<string>('');
  const [confettiPieces] = useState(generateConfetti);

  // A miss stays face up until its timer ends or the player taps to move on
  const [mismatchShowing, setMismatchShowing] = useState<boolean>(false);
  const [turnFlash, setTurnFlash] = useState<{ idx: number; text: string; key: number } | null>(null);
  // Set when a solo challenge ends in a loss; the game-over screen then shows it
  const [lostReason, setLostReason] = useState<'time' | 'moves' | null>(null);
  const [firstPlayerReason, setFirstPlayerReason] = useState<'draw' | 'last'>('draw');
  const [soloResult, setSoloResult] = useState<{
    stars: 1 | 2 | 3;
    time: number;
    /** Best scores for an ordinary board; the daily board keeps its own result instead. */
    record: RecordOutcome | null;
    daily: { first: boolean; kept: DailyResult; streak: number } | null;
  } | null>(null);
  const [shareNote, setShareNote] = useState<'copied' | 'failed' | null>(null);

  const shoutoutTimeoutRef = useRef<number | null>(null);
  const turnFlashTimeoutRef = useRef<number | null>(null);
  const mismatchPendingRef = useRef<boolean>(false);
  // False for the first moment of a miss, so the tap that caused it cannot skip it
  const skipArmedRef = useRef<boolean>(false);
  const skipArmTimeoutRef = useRef<number | null>(null);
  const turnFlashKeyRef = useRef<number>(0);
  // Card positions turned over during play (the opening peek does not count)
  const seenRef = useRef<Set<number>>(new Set());
  // Mirrors elapsedSeconds so the finishing move reads the current value
  const elapsedRef = useRef<number>(0);
  const movesRef = useRef<number>(0);
  // True while a matching pair is face up and about to be scored
  const matchPendingRef = useRef<boolean>(false);
  // True once the game has been decided, so a late timer tick cannot overturn it
  const decidedRef = useRef<boolean>(false);
  // What the computer opponent remembers of the board
  const cpuMemoryRef = useRef<CpuMemory>(new Map());
  // Set by "Play again": who starts the next game (last place), else a random draw
  const nextStarterRef = useRef<number | null>(null);
  const turnTimeoutRef = useRef<number | null>(null);
  // Bumped on every deal; a sequence that finds a newer number has been replaced.
  const sequenceRunRef = useRef<number>(0);

  const pairCount = cards.length / 2;
  const timeLimit = timeLimitFor(pairCount);
  const moveLimit = moveLimitFor(pairCount);
  const cpuIdx = players.findIndex((p) => p.isComputer);
  const isCpuTurn = cpuIdx >= 0 && currentPlayerIdx === cpuIdx;
  const sharedScreen = players.filter((p) => !p.isComputer).length > 1;

  // Wide screens lay the board out landscape; phones held upright get the
  // same board turned on its side (see the portrait rule in GameBoard.css).
  let columns = 4;
  if (cards.length === 24) columns = 6;
  else if (cards.length >= 32) columns = 8;
  const rows = cards.length / columns;

  let portraitColumns = 4;
  if (cards.length === 12) portraitColumns = 3;
  else if (cards.length === 40) portraitColumns = 5;
  else if (cards.length === 48) portraitColumns = 6;
  const portraitRows = cards.length / portraitColumns;

  // Keyboard play: Tab reaches one card, the arrow keys move from card to card
  const [focusIdx, setFocusIdx] = useState<number>(0);
  const handleGridFocus = (e: React.FocusEvent<HTMLDivElement>) => {
    const card = (e.target as HTMLElement).closest('.memory-card-wrapper');
    if (!card) return;
    const idx = Array.prototype.indexOf.call(e.currentTarget.children, card);
    if (idx >= 0) setFocusIdx(idx);
  };
  const handleGridKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const grid = e.currentTarget;
    const items = Array.from(grid.children) as HTMLElement[];
    const from = items.findIndex((el) => el === document.activeElement);
    if (from < 0) return;
    // The board has a different shape on an upright phone, so read the columns off the page
    const perRow = items.filter((el) => el.offsetTop === items[0].offsetTop).length || 1;
    const rowStart = from - (from % perRow);
    const rowEnd = Math.min(rowStart + perRow, items.length) - 1;
    let to: number;
    if (e.key === 'ArrowRight') to = Math.min(from + 1, rowEnd);
    else if (e.key === 'ArrowLeft') to = Math.max(from - 1, rowStart);
    else if (e.key === 'ArrowDown') to = from + perRow < items.length ? from + perRow : from;
    else if (e.key === 'ArrowUp') to = from - perRow >= 0 ? from - perRow : from;
    else if (e.key === 'Home') to = rowStart;
    else if (e.key === 'End') to = rowEnd;
    else return;
    // Arrow keys must not scroll the page while a card has the focus
    e.preventDefault();
    if (to !== from) items[to].focus();
  };

  const clearTurnTimers = () => {
    if (turnTimeoutRef.current !== null) window.clearTimeout(turnTimeoutRef.current);
    if (shoutoutTimeoutRef.current !== null) window.clearTimeout(shoutoutTimeoutRef.current);
    if (turnFlashTimeoutRef.current !== null) window.clearTimeout(turnFlashTimeoutRef.current);
    turnTimeoutRef.current = null;
    shoutoutTimeoutRef.current = null;
    if (skipArmTimeoutRef.current !== null) window.clearTimeout(skipArmTimeoutRef.current);
    turnFlashTimeoutRef.current = null;
    skipArmTimeoutRef.current = null;
    mismatchPendingRef.current = false;
    matchPendingRef.current = false;
  };

  // Opening sequence for a deck: pick who starts (multiplayer), load the
  // pictures, then show every card for the peek.
  const startSequence = (playerList: Player[], deck: CardItem[]) => {
    const run = ++sequenceRunRef.current;
    setPeekActive(false);
    setDealing(true);
    setPeekCountdown(peekSecondsFor(deck.length));
    seenRef.current = new Set();
    // The computer gets the same opening peek, and keeps only some of it
    const memory: CpuMemory = new Map();
    if (playerList.some((p) => p.isComputer)) {
      deck.forEach((card, i) => observe(memory, i, card.pairKey, CPU_RECALL[cpuLevel].peek));
    }
    cpuMemoryRef.current = memory;

    let drawMs = 0;
    if (playerList.length > 1) {
      const chosen = nextStarterRef.current;
      nextStarterRef.current = null;
      const randomIdx = chosen ?? Math.floor(Math.random() * playerList.length);
      setFirstPlayerReason(chosen === null ? 'draw' : 'last');
      setCurrentPlayerIdx(randomIdx);
      setFirstPlayerName(playerList[randomIdx].name);
      setShowFirstPlayerDraw(true);
      drawMs = 1800;
    } else {
      setCurrentPlayerIdx(0);
    }

    Promise.all([preloadImages(deck), wait(drawMs)]).then(() => {
      if (sequenceRunRef.current !== run) return;
      setShowFirstPlayerDraw(false);
      setDealing(false);
      setPeekActive(true);
    });
  };

  // Every new deck (first deal and each restart) gets the opening sequence
  useEffect(() => {
    // A new deck resets the board in one go; that is what this effect is for
    // eslint-disable-next-line react-hooks/set-state-in-effect
    startSequence(players, cards);
    return () => {
      // A plain counter, not a DOM node: reading the latest value is the point
      // eslint-disable-next-line react-hooks/exhaustive-deps
      sequenceRunRef.current++;
      clearTurnTimers();
    };
  }, [cards]); // eslint-disable-line react-hooks/exhaustive-deps

  // Peek countdown tick
  useEffect(() => {
    if (!peekActive) return;
    const tid = window.setTimeout(() => {
      // The last second ends the peek
      if (peekCountdown <= 1) setPeekActive(false);
      setPeekCountdown(peekCountdown - 1);
    }, 1000);
    return () => window.clearTimeout(tid);
  }, [peekActive, peekCountdown]);

  // Elapsed timer — runs only when game is active
  useEffect(() => {
    if (peekActive || showVictory || dealing) return;
    const id = setInterval(() => {
      elapsedRef.current += 1;
      setElapsedSeconds(elapsedRef.current);
      // A pair already turned and about to score is allowed to land first
      if (challenge === 'timed' && elapsedRef.current >= timeLimit && !matchPendingRef.current && !decidedRef.current) {
        decidedRef.current = true;
        clearTurnTimers();
        setLostReason('time');
        setShowVictory(true);
        playMismatch();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [peekActive, showVictory, dealing, challenge, timeLimit]);

  const clearShoutout = () => {
    if (shoutoutTimeoutRef.current !== null) window.clearTimeout(shoutoutTimeoutRef.current);
    shoutoutTimeoutRef.current = null;
    setShoutout(null);
  };

  const showShoutout = (text: string, level: number, streak: number, ms: number) => {
    if (shoutoutTimeoutRef.current !== null) window.clearTimeout(shoutoutTimeoutRef.current);
    setShoutout({ text, level, streak });
    shoutoutTimeoutRef.current = window.setTimeout(() => {
      setShoutout(null);
      shoutoutTimeoutRef.current = null;
    }, ms);
  };

  // Turn the two missed cards back and pass the turn. Runs once per miss:
  // from the timer, or early when the player taps the board.
  // Returns true if that miss ended the game (move limit).
  const finishMismatch = (): boolean => {
    if (!mismatchPendingRef.current) return false;
    mismatchPendingRef.current = false;
    if (turnTimeoutRef.current !== null) window.clearTimeout(turnTimeoutRef.current);
    turnTimeoutRef.current = null;

    clearShoutout();
    setMismatchShowing(false);
    setFlippedIndices([]);
    setCurrentStreak(0);
    setBoardLocked(false);

    // Move limit: over as soon as the moves left cannot cover the pairs left
    if (challenge === 'moves' && moveLimit - movesRef.current < pairCount - matchedKeys.length) {
      decidedRef.current = true;
      clearTurnTimers();
      setLostReason('moves');
      setShowVictory(true);
      playMismatch();
      return true;
    }

    if (players.length > 1) {
      const next = (currentPlayerIdx + 1) % players.length;
      setCurrentPlayerIdx(next);
      // Say whose turn it is, in their colour, for a phone being passed around
      if (turnFlashTimeoutRef.current !== null) window.clearTimeout(turnFlashTimeoutRef.current);
      setTurnFlash({
        idx: next,
        text: players[next].isComputer ? `${players[next].name}'s turn` : `${players[next].name}, your turn`,
        key: ++turnFlashKeyRef.current,
      });
      turnFlashTimeoutRef.current = window.setTimeout(() => {
        setTurnFlash(null);
        turnFlashTimeoutRef.current = null;
      }, TURN_FLASH_MS);
    }
    return false;
  };

  const canSkipMismatch = () => mismatchPendingRef.current && skipArmedRef.current;

  // A tap anywhere on the board while a miss is showing moves the game on
  const handleBoardTap = () => {
    if (canSkipMismatch()) finishMismatch();
  };

  // fromCpu marks the computer's own picks; a person cannot play on its turn
  const handleCardClick = (index: number, fromCpu = false) => {
    if (peekActive || dealing || showVictory) return;

    let flipped = flippedIndices;
    if (mismatchPendingRef.current) {
      // Tapping the next card skips the wait and turns that card in one go
      if (fromCpu || !canSkipMismatch()) return;
      const nextIsComputer = players[(currentPlayerIdx + 1) % players.length].isComputer === true;
      if (finishMismatch()) return;
      // ...unless the turn now belongs to the computer, which picks for itself,
      // or to another person, who should make their own first pick
      if (nextIsComputer || sharedScreen) return;
      flipped = [];
    } else if (boardLocked) {
      return;
    } else if (isCpuTurn && !fromCpu) {
      return;
    }

    if (flipped.includes(index) || matchedKeys.includes(cards[index].pairKey)) return;

    playFlip();
    speak(cards[index].say, cards[index].lang);

    const byComputer = players[currentPlayerIdx].isComputer === true;
    const seen = seenRef.current;
    const seenBefore = seen.has(index);
    seen.add(index);
    if (cpuIdx >= 0) observe(cpuMemoryRef.current, index, cards[index].pairKey, CPU_RECALL[cpuLevel].play);

    const newFlipped = [...flipped, index];
    setFlippedIndices(newFlipped);

    if (newFlipped.length === 2) {
      setBoardLocked(true);
      const movesNow = moves + 1;
      setMoves(movesNow);
      movesRef.current = movesNow;
      const [firstIdx, secondIdx] = newFlipped;
      const firstCard = cards[firstIdx];
      const secondCard = cards[secondIdx];

      if (firstCard.pairKey === secondCard.pairKey) {
        // MATCH
        matchPendingRef.current = true;
        turnTimeoutRef.current = window.setTimeout(() => {
          turnTimeoutRef.current = null;
          matchPendingRef.current = false;
          const nextStreak = currentStreak + 1;
          const isLastPair = matchedKeys.length + 1 === cards.length / 2;
          setCurrentStreak(nextStreak);
          playMatch(byComputer ? 1 : nextStreak);
          if (!byComputer) buzz(40);
          setMatchedKeys((prev) => [...prev, firstCard.pairKey]);
          setFlippedIndices([]);

          const levelKey = Math.min(nextStreak, 4) as 1 | 2 | 3 | 4;
          const options = SHOUTOUTS[levelKey];
          const randomText = options[Math.floor(Math.random() * options.length)];
          // Praise is for the person playing, not for the computer's pairs
          if (byComputer) clearShoutout();
          else showShoutout(randomText, levelKey, nextStreak, 1600);

          setPlayers((prevPlayers) => {
            const scored = prevPlayers.map((player, idx) =>
              idx === currentPlayerIdx ? { ...player, score: player.score + 1 } : player,
            );
            if (!isLastPair || scored.length === 1) return scored;
            // Game over: an outright winner gets a win on the tally; a tie gives none
            const top = Math.max(...scored.map((p) => p.score));
            const leaders = scored.filter((p) => p.score === top);
            if (leaders.length !== 1) return scored;
            return scored.map((p) => (p.id === leaders[0].id ? { ...p, wins: p.wins + 1 } : p));
          });
          setBoardLocked(false);

          // The clock held off for this pair; if time is up and pairs remain, it ends here
          if (!isLastPair && challenge === 'timed' && elapsedRef.current >= timeLimit && !decidedRef.current) {
            decidedRef.current = true;
            setLostReason('time');
            setShowVictory(true);
            playMismatch();
            return;
          }

          if (isLastPair) {
            decidedRef.current = true;
            if (players.length === 1) {
              const stars = starsFor(movesNow, cards.length / 2);
              // The time that goes on record is the time the win screen shows
              const time = elapsedRef.current;
              if (daily) {
                const filed = recordDaily(daily.date, { time, moves: movesNow, stars });
                setSoloResult({ stars, time, record: null, daily: { ...filed, streak: dailyStreak(daily.date) } });
              } else {
                setSoloResult({
                  stars,
                  time,
                  record: recordResult(recordBoard, cards.length, time, movesNow),
                  daily: null,
                });
              }
            }
            setShowVictory(true);
            // No fanfare when the computer takes the game
            const finalScores = players.map((p, idx) => p.score + (idx === currentPlayerIdx ? 1 : 0));
            const computerWon =
              cpuIdx >= 0 && finalScores.every((score, idx) => idx === cpuIdx || score < finalScores[cpuIdx]);
            if (computerWon) {
              playSoftMiss();
            } else {
              playVictory();
              buzz([60, 40, 60, 40, 120]);
            }
          }
        }, 500);
      } else {
        // MISMATCH. It only counts as a slip if the player had something to go
        // on: the second card was turned before, or the first card's partner was.
        const partnerSeen = cards.some(
          (c, k) => k !== firstIdx && c.pairKey === firstCard.pairKey && seen.has(k),
        );
        if ((seenBefore || partnerSeen) && !byComputer) {
          playMismatch();
          buzz([30, 50, 30]);
          const randomText = MISMATCH_SHOUTOUTS[Math.floor(Math.random() * MISMATCH_SHOUTOUTS.length)];
          showShoutout(randomText, 0, 0, 1100);
        } else {
          playSoftMiss();
          clearShoutout();
        }

        mismatchPendingRef.current = true;
        skipArmedRef.current = false;
        if (skipArmTimeoutRef.current !== null) window.clearTimeout(skipArmTimeoutRef.current);
        skipArmTimeoutRef.current = window.setTimeout(() => {
          skipArmedRef.current = true;
          skipArmTimeoutRef.current = null;
        }, sharedScreen ? SKIP_GUARD_SHARED_MS : SKIP_GUARD_MS);
        setMismatchShowing(true);
        turnTimeoutRef.current = window.setTimeout(finishMismatch, MISMATCH_SHOW_MS);
      }
    }
  };

  // The computer's turn: one card per pause, through the same path as a tap
  useEffect(() => {
    if (!isCpuTurn || boardLocked || mismatchShowing || peekActive || dealing || showVictory) return;
    const id = window.setTimeout(
      () => {
        const pick = chooseCard(cpuMemoryRef.current, cards.map((c) => c.pairKey), matchedKeys, flippedIndices);
        if (pick >= 0) handleCardClick(pick, true);
      },
      flippedIndices.length === 0 ? CPU_FIRST_CARD_MS : CPU_SECOND_CARD_MS,
    );
    return () => window.clearTimeout(id);
  }, [isCpuTurn, boardLocked, mismatchShowing, peekActive, dealing, showVictory, flippedIndices, matchedKeys, cards]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMuteToggle = () => {
    const muted = toggleMute();
    setIsMuted(muted);
    if (!muted) playFlip();
  };

  const handleRestartClick = () => {
    // Drop any turn still resolving, so it cannot land on the new board
    clearTurnTimers();
    // After a finished multiplayer game, last place starts the next one
    // (a random pick among those tied for last). Mid-game restarts draw at random.
    if (showVictory && players.length > 1) {
      const low = Math.min(...players.map((p) => p.score));
      const last = players.map((p, idx) => (p.score === low ? idx : -1)).filter((idx) => idx >= 0);
      // Everyone level means nobody is last: leave it to the normal draw
      nextStarterRef.current = last.length === players.length ? null : last[Math.floor(Math.random() * last.length)];
    }
    setMismatchShowing(false);
    setTurnFlash(null);
    setSoloResult(null);
    setShareNote(null);
    setLostReason(null);
    decidedRef.current = false;
    elapsedRef.current = 0;
    movesRef.current = 0;
    setFlippedIndices([]);
    setMatchedKeys([]);
    setCurrentStreak(0);
    setShoutout(null);
    setBoardLocked(false);
    setShowVictory(false);
    setMoves(0);
    setElapsedSeconds(0);
    setPlayers((prev) => prev.map((p) => ({ ...p, score: 0 })));
    onRestartGame();
  };

  const finalTime = soloResult?.time ?? elapsedSeconds;

  const getWinnersInfo = () => {
    const found = `${matchedKeys.length} of ${pairCount} pairs found.`;
    if (lostReason === 'time') return { text: "Time's up!", scores: found };
    if (lostReason === 'moves') return { text: 'Too many misses!', scores: `${found} The moves left cannot cover the rest.` };
    if (players.length === 1) {
      const spare =
        challenge === 'timed'
          ? `You beat the clock with ${formatTime(Math.max(0, timeLimit - finalTime))} to spare.`
          : challenge === 'moves'
            ? `Done with ${moveLimit - moves} ${moveLimit - moves === 1 ? 'move' : 'moves'} to spare.`
            : daily
              ? `Daily board, ${formatDay(daily.date)}.`
              : '';
      return { text: 'Congratulations! You matched all pairs!', scores: spare };
    }

    let maxScore = -1;
    let winners: Player[] = [];
    players.forEach((p) => {
      if (p.score > maxScore) {
        maxScore = p.score;
        winners = [p];
      } else if (p.score === maxScore) {
        winners.push(p);
      }
    });

    if (winners.length === players.length && players.every((p) => p.score === players[0].score)) {
      return { text: "It's a tie!", scores: `All players scored ${maxScore} points.` };
    }
    if (winners.length > 1) {
      const names = winners.map((w) => w.name).join(' & ');
      return { text: `It's a tie between ${names}!`, scores: `With ${maxScore} points each.` };
    }
    return { text: `${winners[0].name} wins the match!`, scores: `Scored ${maxScore} points.` };
  };

  const winners = getWinnersInfo();
  // Move limit: how many more misses the player can afford
  // A pair turned face up but not yet scored (it lands 500ms later) already counts as found
  const pairLanding =
    flippedIndices.length === 2 && cards[flippedIndices[0]]?.pairKey === cards[flippedIndices[1]]?.pairKey ? 1 : 0;
  const spareMoves = Math.max(0, moveLimit - moves - (pairCount - matchedKeys.length - pairLanding));
  const computerWon =
    showVictory && cpuIdx >= 0 && players.every((p, idx) => idx === cpuIdx || p.score < players[cpuIdx].score);
  const totalPairs = cards.length / 2;
  const gamesWon = players.reduce((sum, p) => sum + p.wins, 0);

  // What gets shared is the result that stands for the day, not a practice round
  const dailyOutcome = soloResult?.daily ?? null;
  const dailyShare =
    daily && dailyOutcome
      ? shareText(
          daily.date,
          daily.setLabel,
          dailyOutcome.kept,
          dailyOutcome.streak,
          `${window.location.origin}${window.location.pathname}`,
        )
      : '';
  const handleCopyResult = async () => {
    setShareNote((await copyText(dailyShare)) ? 'copied' : 'failed');
  };
  const handleShareResult = () => {
    // Closing the share sheet is not an error
    navigator.share({ text: dailyShare }).catch(() => undefined);
  };
  const winsLabel = (wins: number) => `${wins} ${wins === 1 ? 'win' : 'wins'}`;

  return (
    <div className="game-board-container">
      {/* HUD Header */}
      <header className="game-hud">
        <button type="button" className="hud-brand" onClick={onNewGame} aria-label="Memory Card Match, back to settings">
          Memory Card Match
        </button>

        <div className="hud-actions">
          <button
            type="button"
            className="hud-btn mute-hud-btn"
            onClick={handleMuteToggle}
            aria-label={isMuted ? 'Turn sound on' : 'Turn sound off'}
          >
            {isMuted ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
              </svg>
            )}
          </button>
          {canSpeak && (
            <button
              type="button"
              className="hud-btn mute-hud-btn"
              onClick={() => setSpeakOn(toggleSpeak())}
              aria-pressed={speakOn}
              aria-label="Say names aloud"
              title="Say names aloud"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />
                {speakOn ? <path d="M9 12h.01M13 12h.01M17 12h.01" strokeLinecap="round" /> : <path d="M9 9l8 6M17 9l-8 6" />}
              </svg>
            </button>
          )}
          <button type="button" className="hud-btn" onClick={handleRestartClick}>
            Restart
          </button>
          <button type="button" className="hud-btn primary" onClick={onNewGame}>
            New game
          </button>
        </div>
      </header>

      {/* Scoreboard */}
      <div className="game-scoreboard">
        {players.map((player, idx) => {
          const isActive = idx === currentPlayerIdx && players.length > 1 && !showVictory;
          return (
            <div
              key={player.id}
              className={`score-card ${isActive ? 'active' : ''}`}
            >
              <div className="score-card-header">
                <span className="player-indicator-dot" style={{ backgroundColor: `var(--player-${idx + 1}, var(--amber))` }} />
                <span className="player-name">{player.name}</span>
                {gamesWon > 0 && <span className="player-wins">{winsLabel(player.wins)}</span>}
              </div>
              <div className="player-score">{player.score}</div>
              {isActive && <div className="active-turn-indicator">{player.isComputer ? 'Thinking…' : 'Your turn'}</div>}
            </div>
          );
        })}
      </div>

      {/* Game Status + Stats Bar */}
      <div className="game-status-bar">
        {players.length > 1 && !showVictory ? (
          <p className="game-status-text">
            <span className="active-player-name">{players[currentPlayerIdx].name}</span>
            {isCpuTurn ? ' is playing.' : ', your turn.'} {matchedKeys.length} of {totalPairs} pairs found.
          </p>
        ) : (
          <p className="game-status-text">
            {daily && <span className="daily-tag">Daily board, {formatDay(daily.date)}. </span>}
            {matchedKeys.length} of {totalPairs} pairs found.
          </p>
        )}
        {!showVictory && !peekActive && !dealing && (
          <div className="game-stats-row">
            {challenge === 'timed' ? (
              <span className={timeLimit - elapsedSeconds <= 10 ? 'stat-item stat-item--low' : 'stat-item'}>
                {formatTime(Math.max(0, timeLimit - elapsedSeconds))} left
              </span>
            ) : (
              <span className="stat-item">{formatTime(elapsedSeconds)}</span>
            )}
            {challenge === 'moves' ? (
              <span className={spareMoves <= 1 ? 'stat-item stat-item--low' : 'stat-item'}>
                {moves} of {moveLimit} moves, {spareMoves} {spareMoves === 1 ? 'miss' : 'misses'} to spare
              </span>
            ) : (
              <span className="stat-item">{moves} {moves === 1 ? 'move' : 'moves'}</span>
            )}
          </div>
        )}
      </div>

      {/* Card Grid Container */}
      <div className="card-grid-wrapper" onClick={handleBoardTap}>
        {dealing && !showFirstPlayerDraw && (
          <div className="peek-banner dealing-banner">
            <span className="peek-text">Dealing…</span>
          </div>
        )}
        {peekActive && (
          <div className="peek-banner">
            <span className="peek-text">Memorise!</span>
            <span className="peek-countdown">{peekCountdown}</span>
          </div>
        )}
        <p id="card-grid-keys" className="sr-only">
          Use the arrow keys to move between cards, and Enter or Space to turn one over.
        </p>
        <div
          className="card-grid"
          role="group"
          aria-label="Cards"
          aria-describedby="card-grid-keys"
          onFocus={handleGridFocus}
          onKeyDown={handleGridKeyDown}
          style={{
            '--cols': columns,
            '--rows': rows,
            '--cols-p': portraitColumns,
            '--rows-p': portraitRows,
          } as React.CSSProperties}
        >
          {cards.map((card, index) => {
            const isFlipped = flippedIndices.includes(index);
            const isMatched = matchedKeys.includes(card.pairKey);
            return (
              <Card
                key={card.id}
                id={card.id}
                name={card.name}
                image={card.image}
                face={card.face}
                look={card.look}
                lang={card.lang}
                isFlipped={isFlipped || peekActive}
                isMatched={isMatched}
                onClick={() => handleCardClick(index)}
                disabled={((boardLocked || isCpuTurn) && !mismatchShowing) || isMatched || peekActive || dealing}
                tabStop={index === Math.min(focusIdx, cards.length - 1)}
              />
            );
          })}
        </div>
      </div>

      {/* Shoutout Badge Overlay */}
      {shoutout && (
        <div className={`streak-badge streak-level-${shoutout.level}`} key={`${shoutout.streak}-${shoutout.text}`}>
          <div className="streak-badge-title">{shoutout.text}</div>
          {shoutout.level > 0 && (
            <div className="streak-badge-sub">
              <span className="streak-fire-icon">🔥</span> Streak x{shoutout.streak}
            </div>
          )}
        </div>
      )}

      {/* Always present, so screen readers announce each hand-over */}
      <div className="sr-only" role="status">{turnFlash && !showVictory ? turnFlash.text : ''}</div>

      {/* Whose turn it is now, shown briefly after the turn passes */}
      {turnFlash && !showVictory && (
        <div
          className="turn-flash"
          key={turnFlash.key}
          style={{ '--turn-color': `var(--player-${turnFlash.idx + 1}, var(--amber))` } as React.CSSProperties}
          aria-hidden="true"
        >
          <span className="turn-flash-dot" aria-hidden="true" />
          {turnFlash.text}
        </div>
      )}

      {/* Who Goes First overlay (multiplayer only) */}
      {showFirstPlayerDraw && (
        <div className="first-player-overlay">
          <div className="first-player-modal">
            <div className="first-player-dice">{firstPlayerReason === 'last' ? '🔁' : '🎲'}</div>
            <p className="first-player-text">
              <strong>{firstPlayerName}</strong> goes first!
            </p>
            {firstPlayerReason === 'last' && (
              <p className="first-player-note">Last place starts the rematch.</p>
            )}
          </div>
        </div>
      )}

      {/* Victory Overlay Modal */}
      {showVictory && (
        <>
          <div className="confetti-container" aria-hidden="true" hidden={lostReason !== null || computerWon}>
            {confettiPieces.map((piece) => (
              <span
                key={piece.id}
                className="confetti-piece"
                style={{
                  left: `${piece.left}%`,
                  animationDelay: `${piece.delay}s`,
                  animationDuration: `${piece.duration}s`,
                  backgroundColor: piece.color,
                  width: `${piece.size}px`,
                  height: `${piece.size}px`,
                  '--rotate': `${piece.rotate}deg`,
                } as React.CSSProperties}
              />
            ))}
          </div>
          <div className="victory-overlay">
            <div className="victory-modal">
              <div className="victory-logo">{lostReason === 'time' ? '⌛' : lostReason === 'moves' ? '🃏' : computerWon ? '🤖' : '🏆'}</div>
              <h2 className="victory-title">{winners.text}</h2>
              <p className="victory-scores">{winners.scores}</p>

              {soloResult && (
                <div
                  className="victory-stars"
                  role="img"
                  aria-label={`${soloResult.stars} of 3 stars`}
                >
                  {[1, 2, 3].map((n) => (
                    <span key={n} className={n <= soloResult.stars ? 'star star--on' : 'star'}>★</span>
                  ))}
                </div>
              )}

              <div className="victory-game-stats">
                <div className="victory-stat">
                  <span className="victory-stat-value">{formatTime(finalTime)}</span>
                  <span className="victory-stat-label">time</span>
                </div>
                <div className="victory-stat">
                  <span className="victory-stat-value">{moves}</span>
                  <span className="victory-stat-label">moves</span>
                </div>
              </div>

              {dailyOutcome && (
                <div className="victory-daily">
                  <p className="victory-best">
                    {!dailyOutcome.first
                      ? `Practice round. Your result for today stays ${formatTime(dailyOutcome.kept.time)} · ${dailyOutcome.kept.moves} moves.`
                      : dailyOutcome.streak > 1
                        ? `That is your result for today. ${dailyOutcome.streak} days in a row.`
                        : 'That is your result for today. A new board comes tomorrow.'}
                  </p>
                  <div className="victory-share">
                    <button type="button" className="victory-btn primary" onClick={handleCopyResult}>
                      {shareNote === 'copied' ? 'Copied' : 'Copy result'}
                    </button>
                    {typeof navigator.share === 'function' && (
                      <button type="button" className="victory-btn primary" onClick={handleShareResult}>
                        Share
                      </button>
                    )}
                  </div>
                  <p className="sr-only" role="status">{shareNote === 'copied' ? 'Result copied.' : ''}</p>
                  {shareNote === 'failed' && (
                    <>
                      <p className="victory-share-note">Copying is blocked here. Select the text below instead.</p>
                      <textarea
                        className="victory-share-text"
                        readOnly
                        rows={5}
                        value={dailyShare}
                        aria-label="Your daily result"
                        onFocus={(e) => e.currentTarget.select()}
                      />
                    </>
                  )}
                </div>
              )}

              {soloResult?.record && (
                <p className="victory-best">
                  {soloResult.record.previous === null
                    ? 'First game on this board. That is the score to beat.'
                    : soloResult.record.newBestTime && soloResult.record.newBestMoves
                      ? 'New best time and fewest moves!'
                      : soloResult.record.newBestTime
                        ? `New best time! Fewest moves is still ${soloResult.record.best.moves}.`
                        : soloResult.record.newBestMoves
                          ? `Fewest moves yet! Best time is still ${formatTime(soloResult.record.best.time)}.`
                          : `Your best: ${formatTime(soloResult.record.best.time)} · ${soloResult.record.best.moves} moves`}
                </p>
              )}

              <div className="victory-scoreboard">
                <h3>Final standings</h3>
                {players
                  .slice()
                  .sort((a, b) => b.score - a.score)
                  .map((p, idx) => (
                    <div key={p.id} className="victory-rank-row">
                      <span className="rank-num">#{idx + 1}</span>
                      <span className="rank-name">{p.name}</span>
                      <span className="rank-score">
                        {p.score} pairs{players.length > 1 && gamesWon > 0 ? ` · ${winsLabel(p.wins)}` : ''}
                      </span>
                    </div>
                  ))}
              </div>
              <div className="victory-actions">
                <button type="button" className="victory-btn" onClick={handleRestartClick}>
                  {lostReason ? 'Try again' : 'Play again'}
                </button>
                <button type="button" className="victory-btn primary" onClick={onNewGame}>
                  {daily ? 'Back to start' : 'Change settings'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
