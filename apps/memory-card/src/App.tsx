import { useState, useEffect } from 'react';
import { SetupScreen, LEVELS, THEMES } from './components/SetupScreen';
import { GameBoard } from './components/GameBoard';
import { COUNTRIES, getFlagUrl } from './data/countries';
import { ANIMALS, FOOD, VEHICLES, LETTERS } from './data/emojis';
import { getCustomImages } from './utils/db';
import type { CustomImage } from './utils/db';
import { loadSetup, saveSetup } from './utils/storage';
import './App.css';

export type GameTheme = 'flags' | 'uploads' | 'emojis' | 'food' | 'vehicles' | 'letters';
/** Solo only: free play, a time limit, a move limit, or a computer opponent. */
export type SoloMode = 'free' | 'timed' | 'moves' | 'cpu';
export type CpuLevel = 'easy' | 'normal' | 'hard';
/** 'same': two identical cards. 'name': one card shows the picture, its pair shows the name. */
export type MatchStyle = 'same' | 'name';
export type Challenge = 'none' | 'timed' | 'moves';

const EMOJI_SETS: Partial<Record<GameTheme, { emoji: string; name: string }[]>> = {
  emojis: ANIMALS,
  food: FOOD,
  vehicles: VEHICLES,
  letters: LETTERS,
};

/** Board key for solo records: picture-to-name is a different, harder game. */
// eslint-disable-next-line react-refresh/only-export-components
export function recordKey(theme: GameTheme, matchStyle: MatchStyle): string {
  return matchStyle === 'name' ? `${theme}+name` : theme;
}

export interface Player {
  id: number;
  name: string;
  score: number;
  /** Games won since this group started playing (multiplayer). */
  wins: number;
  isComputer?: boolean;
}

export interface CardItem {
  id: string;
  pairKey: string;
  name: string;
  image: string;
  /** What the face shows. Picture-to-name pairs split into a 'picture' and a 'name' card. */
  face: 'both' | 'picture' | 'name';
}

export default function App() {
  const [gameState, setGameState] = useState<'setup' | 'playing'>('setup');
  // The last setup played is remembered between visits
  const [saved] = useState(() => loadSetup(LEVELS, THEMES.map((t) => t.value)));
  const [playerCount, setPlayerCount] = useState<number>(saved?.playerCount ?? 1);
  const [playerNames, setPlayerNames] = useState<string[]>(saved?.playerNames ?? ['Player 1']);
  const [level, setLevel] = useState<number>(saved?.level ?? 8); // pairs count
  const [theme, setTheme] = useState<GameTheme>((saved?.theme as GameTheme | undefined) ?? 'flags');
  const [soloMode, setSoloMode] = useState<SoloMode>((saved?.soloMode as SoloMode | undefined) ?? 'free');
  const [cpuLevel, setCpuLevel] = useState<CpuLevel>((saved?.cpuLevel as CpuLevel | undefined) ?? 'normal');
  const [matchStyle, setMatchStyle] = useState<MatchStyle>((saved?.matchStyle as MatchStyle | undefined) ?? 'same');
  const [customImages, setCustomImages] = useState<CustomImage[]>([]);
  const [imagesLoaded, setImagesLoaded] = useState<boolean>(false);
  const [players, setPlayers] = useState<Player[]>([]);
  const [cards, setCards] = useState<CardItem[]>([]);

  // Load custom images from DB on mount
  useEffect(() => {
    async function loadImages() {
      const images = await getCustomImages();
      setCustomImages(images);
      setImagesLoaded(true);
    }
    loadImages();
  }, []);

  // Fisher-Yates Shuffling algorithm
  const shuffle = <T,>(array: T[]): T[] => {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  };

  const generateGameBoard = () => {
    let selectedPairs: { pairKey: string; name: string; image: string }[] = [];

    if (theme === 'flags') {
      // Shuffle the list of countries first, then pick the requested number of pairs
      const shuffledCountries = shuffle(COUNTRIES).slice(0, level);
      selectedPairs = shuffledCountries.map((c) => ({
        pairKey: c.code,
        name: c.name,
        image: getFlagUrl(c.code),
      }));
    } else if (theme !== 'uploads') {
      const picked = shuffle(EMOJI_SETS[theme] ?? ANIMALS).slice(0, level);
      selectedPairs = picked.map((a) => ({
        pairKey: a.emoji,
        name: a.name,
        image: a.emoji,
      }));
    } else {
      // custom uploads theme
      // Random pick, so a library bigger than the board rotates its pictures
      const selectedUploads = shuffle(customImages).slice(0, level);
      selectedPairs = selectedUploads.map((img, idx) => ({
        pairKey: img.id,
        // A name card needs something to show even if the photo was left unnamed
        name: img.name.trim() || `Photo ${idx + 1}`,
        image: img.dataUrl,
      }));
    }

    // Create two cards for each pair
    const boardCards: CardItem[] = [];
    selectedPairs.forEach((pair) => {
      boardCards.push({
        id: `${pair.pairKey}-card-1`,
        pairKey: pair.pairKey,
        name: pair.name,
        image: pair.image,
        face: matchStyle === 'name' ? 'picture' : 'both',
      });
      boardCards.push({
        id: `${pair.pairKey}-card-2`,
        pairKey: pair.pairKey,
        name: pair.name,
        image: pair.image,
        face: matchStyle === 'name' ? 'name' : 'both',
      });
    });

    // Shuffle the final board cards
    setCards(shuffle(boardCards));
  };

  const vsComputer = playerCount === 1 && soloMode === 'cpu';
  const challenge: Challenge = playerCount === 1 && (soloMode === 'timed' || soloMode === 'moves') ? soloMode : 'none';

  const handleStartGame = () => {
    // Generate initial players list
    const initialPlayers: Player[] = Array.from({ length: playerCount }).map((_, idx) => ({
      id: idx + 1,
      name: playerNames[idx]?.trim() || `Player ${idx + 1}`,
      score: 0,
      wins: 0,
    }));

    saveSetup({
      playerCount,
      playerNames: initialPlayers.map((p) => p.name),
      level,
      theme,
      soloMode,
      cpuLevel,
      matchStyle,
    });

    if (vsComputer) {
      initialPlayers.push({ id: 2, name: 'Computer', score: 0, wins: 0, isComputer: true });
    }

    // The same group coming back through settings keeps its tally of games won
    const sameGroup =
      players.length === initialPlayers.length &&
      players.every((p, i) => p.name === initialPlayers[i].name && !!p.isComputer === !!initialPlayers[i].isComputer);
    setPlayers(sameGroup ? initialPlayers.map((p, i) => ({ ...p, wins: players[i].wins })) : initialPlayers);
    generateGameBoard();
    setGameState('playing');
  };

  const handleRestartGame = () => {
    generateGameBoard();
  };

  const handleNewGame = () => {
    setGameState('setup');
  };

  return (
    <main className="app-main-layout">
      <div className="container">
        {gameState === 'setup' ? (
          <SetupScreen
            playerCount={playerCount}
            setPlayerCount={setPlayerCount}
            playerNames={playerNames}
            setPlayerNames={setPlayerNames}
            level={level}
            setLevel={setLevel}
            theme={theme}
            setTheme={setTheme}
            soloMode={soloMode}
            setSoloMode={setSoloMode}
            cpuLevel={cpuLevel}
            setCpuLevel={setCpuLevel}
            matchStyle={matchStyle}
            setMatchStyle={setMatchStyle}
            customImages={customImages}
            imagesLoaded={imagesLoaded}
            setCustomImages={setCustomImages}
            onStartGame={handleStartGame}
          />
        ) : (
          <GameBoard
            cards={cards}
            players={players}
            recordBoard={recordKey(theme, matchStyle)}
            challenge={challenge}
            cpuLevel={cpuLevel}
            setPlayers={setPlayers}
            onNewGame={handleNewGame}
            onRestartGame={handleRestartGame}
          />
        )}
      </div>
    </main>
  );
}
