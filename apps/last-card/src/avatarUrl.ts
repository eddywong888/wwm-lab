// Bundled, so the paths also resolve when the app runs under the root dev server.
const urls = import.meta.glob<string>('./assets/avatars/*.jpg', { query: '?url', import: 'default', eager: true })

/** The image for a face id, or '' when there is none. */
export function avatarUrl(id: string): string {
  return urls[`./assets/avatars/${id}.jpg`] ?? ''
}
