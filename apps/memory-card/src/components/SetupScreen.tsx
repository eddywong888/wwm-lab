import React from 'react';
import type { GameTheme } from '../App';
import type { CustomImage } from '../utils/db';
import { UploadManager } from './UploadManager';
import { getFlagUrl } from '../data/countries';
import { ANIMALS } from '../data/emojis';
import { toggleMute, getMuteState, playFlip } from '../utils/audio';
import { getBest } from '../utils/storage';
import { formatTime } from '../utils/format';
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
  customImages: CustomImage[];
  setCustomImages: React.Dispatch<React.SetStateAction<CustomImage[]>>;
  onStartGame: () => void;
}

// Pairs per game; the buttons show the card count (pairs x 2).
// eslint-disable-next-line react-refresh/only-export-components
export const LEVELS = [6, 8, 12, 16, 20, 24];

// eslint-disable-next-line react-refresh/only-export-components
export const THEMES: { value: GameTheme; label: string }[] = [
  { value: 'flags', label: 'Flags' },
  { value: 'emojis', label: 'Animals' },
  { value: 'uploads', label: 'Your photos' },
];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  playerCount,
  setPlayerCount,
  playerNames,
  setPlayerNames,
  level,
  setLevel,
  theme,
  setTheme,
  customImages,
  setCustomImages,
  onStartGame,
}) => {
  const [muted, setMuted] = React.useState(getMuteState());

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

  const isUploadThemeValid = theme === 'flags' || theme === 'emojis' || customImages.length >= level;

  const cardCount = level * 2;
  const soloBest = playerCount === 1 ? getBest(theme, cardCount) : null;
  const cols = cardCount <= 16 ? 4 : cardCount === 24 ? 6 : 8;
  const rows = cardCount / cols;
  // Two diagonal neighbours near the middle of the board are shown face up.
  const faceUpA = (Math.floor(rows / 2) - 1) * cols + (cols / 2 - 1);
  const faceUpB = faceUpA + cols + 1;

  const previewFace =
    theme === 'flags' ? (
      <img src={getFlagUrl('my')} alt="" className="preview-flag" />
    ) : theme === 'emojis' ? (
      <span className="preview-emoji">{ANIMALS[5].emoji}</span>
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
            <div className="choice-row choice-row--3">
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

            {theme === 'uploads' && (
              <div className="theme-upload-container">
                <UploadManager
                  customImages={customImages}
                  onImagesChanged={setCustomImages}
                  requiredPairs={level}
                />
              </div>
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
