import { AVATARS } from '../game/avatars.ts'
import { IconBot } from './Icons.tsx'
import { avatarUrl } from '../avatarUrl.ts'

interface Props {
  player: { name: string; isBot: boolean; avatar: string }
  className?: string
}

/** A player's round picture. Falls back to the first letter (or the bot icon) when the host sent no face. */
export default function Avatar({ player, className }: Props) {
  const url = avatarUrl(player.avatar)
  return (
    <span className={`avatar${url ? ' avatar--face' : ''}${className ? ` ${className}` : ''}`} aria-hidden="true">
      {url ? (
        <>
          <img src={url} alt="" width="128" height="128" draggable={false} />
          {player.isBot && (
            <span className="avatar__bot">
              <IconBot size={12} />
            </span>
          )}
        </>
      ) : player.isBot ? (
        <IconBot size={18} />
      ) : (
        (Array.from(player.name)[0] ?? '').toUpperCase()
      )}
    </span>
  )
}

interface PickerProps {
  value: string
  onChange: (id: string) => void
}

/** The row of faces on the home screen. */
export function AvatarPicker({ value, onChange }: PickerProps) {
  return (
    <div className="faces" role="group" aria-labelledby="lc-faces">
      {AVATARS.map((a) => (
        <button key={a.id} type="button" className="faces__btn" aria-pressed={a.id === value} aria-label={a.name} title={a.name} onClick={() => onChange(a.id)}>
          <img src={avatarUrl(a.id)} alt="" width="128" height="128" draggable={false} />
        </button>
      ))}
    </div>
  )
}
