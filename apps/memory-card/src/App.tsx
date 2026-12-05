import { useState, useEffect, useRef } from 'react';
import { SetupScreen, LEVELS, THEMES } from './components/SetupScreen';
import { GameBoard } from './components/GameBoard';
import { COUNTRIES, getFlagUrl } from './data/countries';
import { ANIMALS, FOOD, VEHICLES, LETTERS, NUMBERS, YOUNG } from './data/emojis';
import type { EmojiItem } from './data/emojis';
import { styleFor, langFor, nameIn } from './data/options';
import type { NameLang } from './utils/speech';
import { FACES, ASIA, PLACES, pictureUrl } from './data/pictures';
import { getCustomImages } from './utils/db';
import type { CustomImage } from './utils/db';
import { loadSetup, saveSetup, recordKey } from './utils/storage';
import { DAILY_PAIRS, dailyRandom, dailyTheme, todayKey } from './utils/daily';
import './App.css';

export type GameTheme = 'flags' | 'uploads' | 'emojis' | 'food' | 'vehicles' | 'letters' | 'numbers' | 'faces' | 'asia' | 'places';
/** How a card front is dressed: plain paper, a full-card portrait over a name plaque, or a full-bleed postcard. */
export type CardLook = 'plain' | 'cameo' | 'postcard';
/** Solo only: free play, a time limit, a move limit, or a computer opponent. */
export type SoloMode = 'free' | 'timed' | 'moves' | 'cpu';
export type CpuLevel = 'easy' | 'normal' | 'hard';
/**
 * 'same': two identical cards. 'name': one card shows the picture, its pair shows the name.
 * 'alt': the pair shows a fact instead (a flag's capital, an animal's young); only some sets have it.
 */
export type MatchStyle = 'same' | 'name' | 'alt';
export type Challenge = 'none' | 'timed' | 'moves';

const EMOJI_SETS: Partial<Record<GameTheme, EmojiItem[]>> = {
  emojis: ANIMALS,
  food: FOOD,
  vehicles: VEHICLES,
  letters: LETTERS,
  numbers: NUMBERS,
};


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
  look: CardLook;
  /** What is said aloud when the card is turned (empty: nothing), and in which language. */
  say: string;
  lang: NameLang;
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
  const [nameLang, setNameLang] = useState<NameLang>((saved?.nameLang as NameLang | undefined) ?? 'en');
  const [customImages, setCustomImages] = useState<CustomImage[]>([]);
  const [imagesLoaded, setImagesLoaded] = useState<boolean>(false);
  // Who was playing last time (names, and the computer's level): the tally of wins belongs to them
  const groupKeyRef = useRef<string>('');
  const [players, setPlayers] = useState<Player[]>([]);
  const [cards, setCards] = useState<CardItem[]>([]);
  // Set while the daily board is being played: the date it was dealt for
  const [dailyDate, setDailyDate] = useState<string | null>(null);

  // Load custom images from DB on mount
  useEffect(() => {
    async function loadImages() {
      try {
        setCustomImages(await getCustomImages());
      } catch (e) {
        console.error('Could not read saved photos:', e);
      } finally {
        // Loaded or not, the uploader must show so photos can be added
        setImagesLoaded(true);
      }
    }
    loadImages();
  }, []);

  // What to deal. The daily board fixes all of it from the date, random numbers included.
  interface Deal {
    theme: GameTheme;
    level: number;
    matchStyle: MatchStyle;
    random: () => number;
  }

  const setupDeal = (): Deal => ({ theme, level, matchStyle, random: Math.random });
  const dailyDeal = (date: string): Deal => ({
    theme: dailyTheme(date),
    level: DAILY_PAIRS,
    matchStyle: 'same',
    random: dailyRandom(date),
  });

  const generateGameBoard = ({ theme, level, matchStyle, random }: Deal) => {
    // Fisher-Yates Shuffling algorithm
    const shuffle = <T,>(array: T[]): T[] => {
      const arr = [...array];
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };

    // name: what the picture is called. answer: what its name card shows, when
    // that is something else (a capital, a baby name). say: empty for silence.
    let selectedPairs: {
      pairKey: string;
      name: string;
      image: string;
      answer?: string;
      say?: string;
      // Set when this name is not in the chosen language (it fell back to English)
      lang?: NameLang;
      pictureOnly?: boolean;
    }[];
    const style = styleFor(theme, matchStyle);
    const lang = langFor(theme, matchStyle, nameLang);

    if (theme === 'flags') {
      // Shuffle the list of countries first, then pick the requested number of pairs
      const shuffledCountries = shuffle(COUNTRIES).slice(0, level);
      selectedPairs = shuffledCountries.map((c) => ({
        pairKey: c.code,
        name: nameIn(c, lang),
        answer: style === 'alt' ? c.capital : undefined,
        image: getFlagUrl(c.code),
      }));
    } else if (theme === 'faces' || theme === 'asia' || theme === 'places') {
      const set = theme;
      selectedPairs = shuffle(set === 'faces' ? FACES : set === 'asia' ? ASIA : PLACES)
        .slice(0, level)
        .map((p) => ({
          pairKey: `${set}-${p.key}`,
          name: nameIn(p, lang),
          lang: lang !== 'en' && !p[lang] ? 'en' : undefined,
          image: pictureUrl(set, p.key),
        }));
    } else if (theme === 'emojis' && style === 'alt') {
      selectedPairs = shuffle(YOUNG)
        .slice(0, level)
        .map((a) => ({ pairKey: a.emoji, name: a.name, answer: a.young, image: a.emoji }));
    } else if (theme !== 'uploads') {
      const picked = shuffle(EMOJI_SETS[theme] ?? ANIMALS).slice(0, level);
      selectedPairs = picked.map((a) => ({
        pairKey: a.emoji,
        name: nameIn(a, lang),
        // "Aa" is how the letter is written, not how it is said
        say: theme === 'letters' ? a.emoji : undefined,
        image: a.emoji,
      }));
    } else {
      // custom uploads theme
      // Random pick, so a library bigger than the board rotates its pictures
      const selectedUploads = shuffle(customImages).slice(0, level);
      // A photo with no name, or a name shared with another photo, cannot be
      // found from a name card: that pair stays picture to picture.
      const nameCount = new Map<string, number>();
      selectedUploads.forEach((img) => {
        const n = img.name.trim().toLowerCase();
        nameCount.set(n, (nameCount.get(n) ?? 0) + 1);
      });
      selectedPairs = selectedUploads.map((img, idx) => ({
        pairKey: img.id,
        pictureOnly: !img.name.trim() || (nameCount.get(img.name.trim().toLowerCase()) ?? 0) > 1,
        // An unnamed photo still needs something to be called on the board
        name: img.name.trim() || `Photo ${idx + 1}`,
        say: img.name.trim(),
        image: img.dataUrl,
      }));
    }

    const look: CardLook = theme === 'faces' || theme === 'asia' ? 'cameo' : theme === 'places' ? 'postcard' : 'plain';

    // Create two cards for each pair
    const boardCards: CardItem[] = [];
    selectedPairs.forEach((pair) => {
      boardCards.push({
        id: `${pair.pairKey}-card-1`,
        pairKey: pair.pairKey,
        name: pair.name,
        image: pair.image,
        face: style !== 'same' && !pair.pictureOnly ? 'picture' : 'both',
        look,
        say: pair.say ?? pair.name,
        lang: pair.lang ?? lang,
      });
      boardCards.push({
        id: `${pair.pairKey}-card-2`,
        pairKey: pair.pairKey,
        name: pair.answer ?? pair.name,
        image: pair.image,
        face: style !== 'same' && !pair.pictureOnly ? 'name' : 'both',
        look,
        say: pair.answer ?? pair.say ?? pair.name,
        lang: pair.lang ?? lang,
      });
    });

    // Shuffle the final board cards
    setCards(shuffle(boardCards));
  };

  const vsComputer = playerCount === 1 && soloMode === 'cpu';
  // The daily board is always a plain solo game, with no limit
  const challenge: Challenge =
    !dailyDate && playerCount === 1 && (soloMode === 'timed' || soloMode === 'moves') ? soloMode : 'none';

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
      nameLang,
    });

    if (vsComputer) {
      initialPlayers.push({ id: 2, name: 'Computer', score: 0, wins: 0, isComputer: true });
    }

    // The same group coming back through settings keeps its tally of games won
    const groupKey = JSON.stringify([initialPlayers.map((p) => p.name), vsComputer ? cpuLevel : null]);
    const sameGroup = groupKey === groupKeyRef.current && players.length === initialPlayers.length;
    groupKeyRef.current = groupKey;
    setPlayers(sameGroup ? initialPlayers.map((p, i) => ({ ...p, wins: players[i].wins })) : initialPlayers);
    setDailyDate(null);
    generateGameBoard(setupDeal());
    setGameState('playing');
  };

  // Today's board: solo, no limits, and nothing about the saved setup changes
  const handleStartDaily = () => {
    const date = todayKey();
    groupKeyRef.current = '';
    setPlayers([{ id: 1, name: playerNames[0]?.trim() || 'Player 1', score: 0, wins: 0 }]);
    setDailyDate(date);
    generateGameBoard(dailyDeal(date));
    setGameState('playing');
  };

  const handleRestartGame = () => {
    // A daily board deals the same cards again, even past midnight
    generateGameBoard(dailyDate ? dailyDeal(dailyDate) : setupDeal());
  };

  const handleNewGame = () => {
    setDailyDate(null);
    setGameState('setup');
  };

  // Records are filed by what was actually dealt: a picture-to-name board where
  // some photos could not be split is an easier game than a fully split one.
  const split = cards.some((c) => c.face === 'name');
  const whole = cards.some((c) => c.face === 'both');
  const recordBoard = split && whole ? `${theme}+mixed` : recordKey(theme, split ? styleFor(theme, matchStyle) : 'same');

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
            nameLang={nameLang}
            setNameLang={setNameLang}
            customImages={customImages}
            imagesLoaded={imagesLoaded}
            setCustomImages={setCustomImages}
            onStartGame={handleStartGame}
            onStartDaily={handleStartDaily}
          />
        ) : (
          <GameBoard
            cards={cards}
            players={players}
            recordBoard={recordBoard}
            challenge={challenge}
            daily={
              dailyDate
                ? { date: dailyDate, setLabel: THEMES.find((t) => t.value === dailyTheme(dailyDate))?.label ?? '' }
                : undefined
            }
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
