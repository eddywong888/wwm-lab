/** The faces a player can pick as their picture. The image files live in src/assets/avatars/<id>.jpg. */
export const AVATARS: ReadonlyArray<{ id: string; name: string }> = [
  { id: 'mona-lisa', name: 'Mona Lisa' },
  { id: 'van-gogh', name: 'Van Gogh' },
  { id: 'pearl-earring', name: 'Pearl Earring' },
  { id: 'mozart', name: 'Mozart' },
  { id: 'napoleon', name: 'Napoleon' },
  { id: 'henry', name: 'Henry VIII' },
  { id: 'qianlong', name: 'Qianlong' },
  { id: 'cixi', name: 'Empress Cixi' },
  { id: 'genghis', name: 'Genghis Khan' },
  { id: 'xiaoxian', name: 'Empress Xiaoxian' },
  { id: 'meiji', name: 'Emperor Meiji' },
  { id: 'tagore', name: 'Tagore' },
]

export function isAvatar(x: unknown): x is string {
  return typeof x === 'string' && AVATARS.some((a) => a.id === x)
}

/** A face none of `used` has, or any face when all are taken. */
export function freeAvatar(used: Iterable<string>, rand: () => number = Math.random): string {
  const taken = new Set(used)
  const free = AVATARS.filter((a) => !taken.has(a.id))
  const pool = free.length > 0 ? free : AVATARS
  return pool[Math.floor(rand() * pool.length)].id
}
