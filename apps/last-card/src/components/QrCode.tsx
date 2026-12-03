import { useMemo } from 'react'
import qrcode from 'qrcode-generator'
import { INK, PAPER } from '../suits.ts'

interface Props {
  text: string
  size?: number
  label: string
}

/** A QR code drawn as one SVG path on a paper tile, with the quiet zone a scanner needs. */
export default function QrCode({ text, size = 148, label }: Props) {
  const { d, n } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const count = qr.getModuleCount()
    let path = ''
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`
      }
    }
    return { d: path, n: count }
  }, [text])
  const quiet = 4
  return (
    <svg
      className="qr"
      width={size}
      height={size}
      viewBox={`${-quiet} ${-quiet} ${n + quiet * 2} ${n + quiet * 2}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect x={-quiet} y={-quiet} width={n + quiet * 2} height={n + quiet * 2} rx={2} fill={PAPER} />
      <path d={d} fill={INK} />
    </svg>
  )
}
