import React from 'react';
import './Card.css';

interface CardProps {
  id: string;
  name: string;
  image: string;
  face: 'both' | 'picture' | 'name';
  look: 'plain' | 'cameo' | 'postcard';
  /** Language of the name, so it is set and read out correctly. */
  lang: string;
  isFlipped: boolean;
  isMatched: boolean;
  onClick: () => void;
  disabled: boolean;
  /** The one card Tab lands on; the arrow keys move between the rest. */
  tabStop: boolean;
}

export const Card: React.FC<CardProps> = ({
  name,
  image,
  face,
  look,
  lang,
  isFlipped,
  isMatched,
  onClick,
  disabled,
  tabStop,
}) => {
  const handleClick = () => {
    if (!isFlipped && !isMatched && !disabled) {
      onClick();
    }
  };

  return (
    <div
      className={`memory-card-wrapper ${isFlipped ? 'flipped' : ''} ${
        isMatched ? 'matched' : ''
      }`}
      onClick={handleClick}
      role="button"
      tabIndex={tabStop ? 0 : -1}
      aria-disabled={isMatched || disabled || undefined}
      aria-label={`Card: ${isFlipped || isMatched ? name : 'hidden'}`}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          handleClick();
        }
      }}
    >
      <div className="memory-card-inner">
        {/* Card Back */}
        <div className="memory-card-back">
          <div className="card-back-pattern">
            <div className="card-back-logo">WWM</div>
            <div className="card-back-sub">wwm-lab</div>
          </div>
        </div>

        {/* Card Front */}
        <div className="memory-card-front">
          <div className={`card-front-content card-look--${look}${face === 'name' ? ' card-front-content--name' : ''}`}>
            {face === 'name' ? (
              <div className="card-name-only" lang={lang}>{name}</div>
            ) : image.startsWith('http') || image.startsWith('data:') || image.startsWith('/') ? (
              <img src={image} alt={name} className="card-image" />
            ) : (
              <div className="card-emoji" aria-label={name}>{image}</div>
            )}
            {face === 'both' && name && <div className="card-label" title={name} lang={lang}>{name}</div>}
          </div>
        </div>
      </div>
    </div>
  );
};
