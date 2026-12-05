import React from 'react';
import type { CpuLevel, GameTheme, MatchStyle, SoloMode } from '../App';
import type { CustomImage } from '../utils/db';
import { UploadManager } from './UploadManager';
import { getFlagUrl } from '../data/countries';
import { ANIMALS, FOOD, VEHICLES } from '../data/emojis';
import { ALT_STYLES, NAME_LANGS, styleFor, langsFor, langFor } from '../data/options';
import { canSpeak, getSpeakState, toggleSpeak, hasVoiceFor } from '../utils/speech';
import type { NameLang } from '../utils/speech';
import { pictureUrl } from '../data/pictures';
import { toggleMute, getMuteState, playFlip } from '../utils/audio';
import { getBest, recordKey } from '../utils/storage';
import { formatTime } from '../utils/format';
import { timeLimitFor, moveLimitFor } from '../utils/limits';
import {
  DAILY_PAIRS,
  copyText,
  dailyStreak,
  dailyTheme,
  dayOfMonth,
  formatDay,
  getDaily,
  monthName,
  shareText,
  todayKey,
} from '../utils/daily';
import './SetupScreen.css';

interface SetupScreenProps {
  playerCount: number;
  setPlayerCount: (count: number) => void;
  playerNames: string[];
  setPlayerNames: (names: string[]) => void;
  level: number;
  setLevel: (level: number) => void;
  theme: GameTheme;
  setTheme: (theme: GameTheme) => void;
  soloMode: SoloMode;
  setSoloMode: (mode: SoloMode) => void;
  cpuLevel: CpuLevel;
  setCpuLevel: (level: CpuLevel) => void;
  matchStyle: MatchStyle;
  setMatchStyle: (style: MatchStyle) => void;
  nameLang: NameLang;
  setNameLang: (lang: NameLang) => void;
  customImages: CustomImage[];
  /** False until the saved photo library has been read. */
  imagesLoaded: boolean;
  setCustomImages: React.Dispatch<React.SetStateAction<CustomImage[]>>;
  onStartGame: () => void;
  onStartDaily: () => void;
}

// Pairs per game; the buttons show the card count (pairs x 2).
// eslint-disable-next-line react-refresh/only-export-components
export const LEVELS = [6, 8, 12, 16, 20, 24];

// eslint-disable-next-line react-refresh/only-export-components
export const THEMES: { value: GameTheme; label: string }[] = [
  { value: 'flags', label: 'Flags' },
  { value: 'emojis', label: 'Animals' },
  { value: 'food', label: 'Food' },
  { value: 'vehicles', label: 'Vehicles' },
  { value: 'letters', label: 'ABC' },
  { value: 'numbers', label: '123' },
  { value: 'faces', label: 'Faces' },
  { value: 'asia', label: 'Asian faces' },
  { value: 'places', label: 'Places' },
  { value: 'uploads', label: 'Your photos' },
];

const SOLO_MODES: { value: SoloMode; label: string }[] = [
  { value: 'free', label: 'Free play' },
  { value: 'timed', label: 'Beat the clock' },
  { value: 'moves', label: 'Move limit' },
  { value: 'cpu', label: 'vs Computer' },
];

const CPU_LEVELS: { value: CpuLevel; label: string }[] = [
  { value: 'easy', label: 'Easy' },
  { value: 'normal', label: 'Normal' },
  { value: 'hard', label: 'Hard' },
];

const PREVIEW_EMOJI: Partial<Record<GameTheme, string>> = {
  emojis: ANIMALS[5].emoji,
  food: FOOD[0].emoji,
  vehicles: VEHICLES[0].emoji,
  letters: 'A',
  numbers: '7',
};

export const SetupScreen: React.FC<SetupScreenProps> = ({
  playerCount,
  setPlayerCount,
  playerNames,
  setPlayerNames,
  level,
  setLevel,
  theme,
  setTheme,
  soloMode,
  setSoloMode,
  cpuLevel,
  setCpuLevel,
  matchStyle,
  setMatchStyle,
  nameLang,
  setNameLang,
  customImages,
  imagesLoaded,
  setCustomImages,
  onStartGame,
  onStartDaily,
}) => {
  // Today's board: which set it uses, and this player's result if they have one
  const today = todayKey();
  const dailySet = THEMES.find((t) => t.value === dailyTheme(today))?.label ?? '';
  const dailyResult = getDaily(today);
  const streak = dailyStreak(today);
  const [dailyCopied, setDailyCopied] = React.useState<'copied' | 'failed' | null>(null);
  const handleCopyDaily = async () => {
    if (!dailyResult) return;
    const text = shareText(today, dailySet, dailyResult, streak, `${window.location.origin}${window.location.pathname}`);
    setDailyCopied((await copyText(text)) ? 'copied' : 'failed');
  };

  const [muted, setMuted] = React.useState(getMuteState());
  const [speakOn, setSpeakOn] = React.useState(getSpeakState());
  // Browsers list their voices a moment after the page loads
  const [, setVoicesTick] = React.useState(0);
  React.useEffect(() => {
    if (!canSpeak) return;
    const onVoices = () => setVoicesTick((n) => n + 1);
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
  }, []);

  const playedStyle = styleFor(theme, matchStyle);
  const altStyle = ALT_STYLES[theme];
  const languages = langsFor(theme, matchStyle);
  const playedLang = langFor(theme, matchStyle, nameLang);

  const handlePlayerCountChange = (count: number) => {
    playFlip();
    setPlayerCount(count);
    // Adjust player names array size
    const newNames = [...playerNames];
    if (newNames.length < count) {
      for (let i = newNames.length; i < count; i++) {
        newNames.push(`Player ${i + 1}`);
      }
    } else if (newNames.length > count) {
      newNames.splice(count);
    }
    setPlayerNames(newNames);
  };

  const handlePlayerNameChange = (index: number, val: string) => {
    const newNames = [...playerNames];
    newNames[index] = val;
    setPlayerNames(newNames);
  };

  const handleLevelChange = (pairs: number) => {
    playFlip();
    setLevel(pairs);
  };

  const handleThemeChange = (newTheme: GameTheme) => {
    playFlip();
    setTheme(newTheme);
  };

  const handleMuteToggle = () => {
    const isMuted = toggleMute();
    setMuted(isMuted);
    if (!isMuted) playFlip();
  };

  const isUploadThemeValid = theme !== 'uploads' || customImages.length >= level;

  const cardCount = level * 2;
  const soloBest =
    playerCount === 1 && soloMode !== 'cpu' ? getBest(recordKey(theme, playedStyle), cardCount) : null;

  const soloHint =
    soloMode === 'timed'
      ? `Clear the board in ${formatTime(timeLimitFor(level))}.`
      : soloMode === 'moves'
        ? `Clear the board in ${moveLimitFor(level)} moves.`
        : soloMode === 'cpu'
          ? 'Take turns with the computer. Most pairs wins.'
          : 'No limits. Go for three stars.';
  const cols = cardCount <= 16 ? 4 : cardCount === 24 ? 6 : 8;
  const rows = cardCount / cols;
  // Two diagonal neighbours near the middle of the board are shown face up.
  const faceUpA = (Math.floor(rows / 2) - 1) * cols + (cols / 2 - 1);
  const faceUpB = faceUpA + cols + 1;

  const previewFace =
    theme === 'flags' ? (
      <img src={getFlagUrl('my')} alt="" className="preview-flag" />
    ) : theme === 'faces' ? (
      <img src={pictureUrl('faces', 'pearl-earring')} alt="" className="preview-photo preview-photo--cameo" />
    ) : theme === 'asia' ? (
      <img src={pictureUrl('asia', 'expectation')} alt="" className="preview-photo preview-photo--cameo" />
    ) : theme === 'places' ? (
      <img src={pictureUrl('places', 'lighthouse')} alt="" className="preview-photo preview-photo--postcard" />
    ) : theme !== 'uploads' ? (
      <span className="preview-emoji">{PREVIEW_EMOJI[theme]}</span>
    ) : customImages[0] ? (
      <img src={customImages[0].dataUrl} alt="" className="preview-photo" />
    ) : (
      <span className="preview-emoji preview-emoji--empty">?</span>
    );

  return (
    <div className="setup">
      <div className="setup-main">
        <header className="setup-header">
          <h1 className="setup-title">
            Memory
            <br />
            Card
            <br />
            Match
          </h1>
          <p className="setup-subtitle">Flip two cards, find the pair. Most pairs wins.</p>
        </header>

        <section className="daily" aria-labelledby="daily-title">
          <div className="daily-leaf" aria-hidden="true">
            <span className="daily-leaf-month">{monthName(today)}</span>
            <span className="daily-leaf-day">{dayOfMonth(today)}</span>
          </div>
          <div className="daily-body">
            <h2 className="daily-title" id="daily-title">
              Daily board
            </h2>
            <p className="daily-line">
              <span className="sr-only">{formatDay(today)}: </span>
              {dailySet}, {DAILY_PAIRS * 2} cards. The same board for everyone today.
            </p>
            {dailyResult ? (
              <p className="daily-result">
                <span role="img" aria-label={`${dailyResult.stars} of 3 stars`}>
                  {'★'.repeat(dailyResult.stars)}
                  {'☆'.repeat(3 - dailyResult.stars)}
                </span>{' '}
                {formatTime(dailyResult.time)}, {dailyResult.moves} moves
                {streak > 1 ? `, ${streak} days in a row` : ''}
              </p>
            ) : (
              streak > 0 && (
                <p className="daily-result">
                  {streak} {streak === 1 ? 'day' : 'days'} in a row so far. Play today to keep it going.
                </p>
              )
            )}
            <div className="daily-actions">
              <button type="button" className="daily-btn" onClick={onStartDaily}>
                {dailyResult ? 'Play again for practice' : 'Play today’s board'}
              </button>
              {dailyResult && (
                <button type="button" className="daily-btn daily-btn--quiet" onClick={handleCopyDaily}>
                  {dailyCopied === 'copied' ? 'Copied' : dailyCopied === 'failed' ? 'Could not copy' : 'Copy result'}
                </button>
              )}
            </div>
            <p className="sr-only" role="status">
              {dailyCopied === 'copied' ? 'Result copied.' : dailyCopied === 'failed' ? 'Could not copy the result.' : ''}
            </p>
          </div>
        </section>

        <div className="setup-form">
          <fieldset className="setup-field">
            <legend className="setup-legend">Players</legend>
            <div className="choice-row choice-row--4">
              {[1, 2, 3, 4].map((num) => (
                <button
                  key={num}
                  type="button"
                  className="choice"
                  aria-pressed={playerCount === num}
                  onClick={() => handlePlayerCountChange(num)}
                >
                  {num === 1 ? 'Solo' : `${num} players`}
                </button>
              ))}
            </div>

            <div className="player-names">
              {Array.from({ length: playerCount }).map((_, idx) => (
                <label key={idx} className="player-name">
                  <span
                    className="player-dot"
                    style={{ background: `var(--player-${idx + 1})` }}
                    aria-hidden="true"
                  />
                  <span className="sr-only">Player {idx + 1} name</span>
                  <input
                    type="text"
                    value={playerNames[idx] || ''}
                    onChange={(e) => handlePlayerNameChange(idx, e.target.value)}
                    className="player-name-input"
                    placeholder={`Player ${idx + 1}`}
                    maxLength={15}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          {playerCount === 1 && (
            <fieldset className="setup-field">
              <legend className="setup-legend">Solo game</legend>
              <div className="choice-row choice-row--4">
                {SOLO_MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    className="choice"
                    aria-pressed={soloMode === m.value}
                    onClick={() => {
                      playFlip();
                      setSoloMode(m.value);
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              {soloMode === 'cpu' && (
                <div className="choice-row choice-row--3 choice-row--sub">
                  {CPU_LEVELS.map((l) => (
                    <button
                      key={l.value}
                      type="button"
                      className="choice"
                      aria-pressed={cpuLevel === l.value}
                      aria-label={`Computer level: ${l.label}`}
                      onClick={() => {
                        playFlip();
                        setCpuLevel(l.value);
                      }}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              )}
              <p className="setup-hint">{soloHint}</p>
            </fieldset>
          )}

          <fieldset className="setup-field">
            <legend className="setup-legend">Cards</legend>
            <div className="choice-row choice-row--6">
              {LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  className="choice"
                  aria-pressed={level === lvl}
                  aria-label={`${lvl * 2} cards, ${lvl} pairs`}
                  onClick={() => handleLevelChange(lvl)}
                >
                  {lvl * 2}
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="setup-field">
            <legend className="setup-legend">Pictures</legend>
            <div className="choice-row choice-row--themes">
              {THEMES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className="choice"
                  aria-pressed={theme === t.value}
                  onClick={() => handleThemeChange(t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {theme === 'uploads' && imagesLoaded && (
              <div className="theme-upload-container">
                <UploadManager
                  customImages={customImages}
                  onImagesChanged={setCustomImages}
                  requiredPairs={level}
                />
              </div>
            )}
          </fieldset>

          <fieldset className="setup-field">
            <legend className="setup-legend">Match</legend>
            <div className={altStyle ? 'choice-row choice-row--3' : 'choice-row choice-row--2'}>
              <button
                type="button"
                className="choice"
                aria-pressed={playedStyle === 'same'}
                onClick={() => {
                  playFlip();
                  setMatchStyle('same');
                }}
              >
                Same picture
              </button>
              <button
                type="button"
                className="choice"
                aria-pressed={playedStyle === 'name'}
                onClick={() => {
                  playFlip();
                  setMatchStyle('name');
                }}
              >
                Picture to name
              </button>
              {altStyle && (
                <button
                  type="button"
                  className="choice"
                  aria-pressed={playedStyle === 'alt'}
                  onClick={() => {
                    playFlip();
                    setMatchStyle('alt');
                  }}
                >
                  {altStyle.label}
                </button>
              )}
            </div>
            {playedStyle === 'name' && (
              <p className="setup-hint">Harder: one card shows the picture, its pair shows only the name.</p>
            )}
            {playedStyle === 'alt' && altStyle && <p className="setup-hint">Harder: {altStyle.hint}</p>}
          </fieldset>

          <fieldset className="setup-field">
            <legend className="setup-legend">Names</legend>
            <div className="choice-row choice-row--3">
              {NAME_LANGS.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  className="choice"
                  lang={l.value}
                  aria-pressed={playedLang === l.value}
                  disabled={!languages.includes(l.value)}
                  onClick={() => {
                    playFlip();
                    setNameLang(l.value);
                  }}
                >
                  {l.label}
                </button>
              ))}
            </div>
            {languages.length < NAME_LANGS.length && (
              <p className="setup-hint">
                {playedStyle === 'alt'
                  ? 'Capitals and baby names are in English only.'
                  : languages.includes('zh')
                    ? 'Chinese names are for the Chinese faces only; the others stay in English.'
                    : 'This set has English names only.'}
              </p>
            )}
            {canSpeak && (
              <>
                <button
                  type="button"
                  className="choice choice--switch"
                  role="switch"
                  aria-checked={speakOn}
                  onClick={() => {
                    playFlip();
                    setSpeakOn(toggleSpeak());
                  }}
                >
                  <span>Say names aloud</span>
                  <span className="switch-state">{speakOn ? 'On' : 'Off'}</span>
                </button>
                {speakOn && muted && <p className="setup-hint">Sound is off, so names stay silent too.</p>}
                {speakOn && !muted && !hasVoiceFor(playedLang) && (
                  <p className="setup-hint">This device has no voice for this language, so these names stay silent.</p>
                )}
              </>
            )}
          </fieldset>

          {soloBest && (
            <p className="setup-best">
              Your best on this board: {formatTime(soloBest.time)} · {soloBest.moves} moves
            </p>
          )}

          <div className="setup-actions">
            <button
              type="button"
              disabled={!isUploadThemeValid}
              onClick={onStartGame}
              className="start-game-btn"
            >
              Start match
            </button>
            <button
              type="button"
              onClick={handleMuteToggle}
              className="mute-btn"
              aria-label={muted ? 'Turn sound on' : 'Turn sound off'}
            >
              {muted ? (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5zM23 9l-6 6M17 9l6 6" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 5L6 9H2v6h4l5 4V5zM19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Live preview of the board about to be dealt */}
      <div className="setup-board" aria-hidden="true">
        <div
          className="preview-grid"
          style={{ '--cols': cols, '--gap': cols === 4 ? '5%' : cols === 6 ? '3%' : '2.2%' } as React.CSSProperties}
        >
          {Array.from({ length: cardCount }).map((_, idx) =>
            idx === faceUpA || idx === faceUpB ? (
              <div key={`${idx}-${theme}`} className="preview-card preview-card--up">
                {previewFace}
              </div>
            ) : (
              <div key={idx} className="preview-card">
                <span className="preview-mark">WWM</span>
              </div>
            ),
          )}
        </div>
      </div>
    </div>
  );
};
