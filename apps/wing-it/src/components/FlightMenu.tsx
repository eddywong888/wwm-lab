import { useState } from 'react'
import { canBuzz, canSpeak, isBuzzing, isMuted, isSpeaking, setBuzzing, setMuted, setSpeaking } from '../sound.ts'

interface Props {
  /** What the way out is called here: "Leave room" in a race, "Quit run" when flying solo. */
  exitLabel: string
  onExit: () => void
}

/** The small menu in the corner while flying: sound, voice and vibration on or off, and the way out. */
export default function FlightMenu({ exitLabel, onExit }: Props) {
  const [open, setOpen] = useState(false)
  const [muted, setMutedState] = useState(isMuted)
  const [buzz, setBuzzState] = useState(isBuzzing)
  const [voice, setVoiceState] = useState(isSpeaking)
  return (
    <div className="fmenu" data-noflap>
      <button type="button" className="fmenu__btn" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
        <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </button>
      {open && (
        <div className="fmenu__list">
          <button
            type="button"
            className="btn"
            onClick={() => {
              setMuted(!muted)
              setMutedState(!muted)
            }}
          >
            {muted ? 'Turn sound on' : 'Turn sound off'}
          </button>
          {canSpeak() && !muted && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setSpeaking(!voice)
                setVoiceState(!voice)
              }}
            >
              {voice ? 'Turn voice off' : 'Turn voice on'}
            </button>
          )}
          {canBuzz() && (
            <button
              type="button"
              className="btn"
              onClick={() => {
                setBuzzing(!buzz)
                setBuzzState(!buzz)
              }}
            >
              {buzz ? 'Turn vibration off' : 'Turn vibration on'}
            </button>
          )}
          <button type="button" className="btn" onClick={onExit}>
            {exitLabel}
          </button>
          <button type="button" className="btn btn--text" onClick={() => setOpen(false)}>
            Keep flying
          </button>
        </div>
      )}
    </div>
  )
}
