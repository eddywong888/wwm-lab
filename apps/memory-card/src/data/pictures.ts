// Picture sets with real images, bundled from src/assets/sets/<set>/<key>.jpg.
// Sources and licences: see CREDITS.md in the app folder.

export interface PictureItem {
  key: string;
  name: string;
}

export const FACES: PictureItem[] = [
  { key: 'mona-lisa', name: 'Mona Lisa' },
  { key: 'pearl-earring', name: 'Pearl Earring' },
  { key: 'van-gogh', name: 'Van Gogh' },
  { key: 'rembrandt', name: 'Rembrandt' },
  { key: 'durer', name: 'Dürer' },
  { key: 'ermine', name: 'Ermine Lady' },
  { key: 'cavalier', name: 'The Cavalier' },
  { key: 'vigee', name: 'Vigée Le Brun' },
  { key: 'desperate', name: 'Courbet' },
  { key: 'shakespeare', name: 'Shakespeare' },
  { key: 'henry', name: 'Henry VIII' },
  { key: 'mozart', name: 'Mozart' },
  { key: 'beethoven', name: 'Beethoven' },
  { key: 'pareja', name: 'Pareja' },
  { key: 'castiglione', name: 'Castiglione' },
  { key: 'ginevra', name: 'Ginevra' },
  { key: 'morisot', name: 'Morisot' },
  { key: 'washington', name: 'Washington' },
  { key: 'fayum', name: 'Fayum Lady' },
  { key: 'rubens', name: 'Rubens' },
  { key: 'turban', name: 'Red Turban' },
  { key: 'ferronniere', name: 'La Belle' },
  { key: 'napoleon', name: 'Napoleon' },
  { key: 'grandfather', name: 'Grandfather' },
];

export const PLACES: PictureItem[] = [
  { key: 'night-city', name: 'Night city' },
  { key: 'mountain', name: 'Mountain' },
  { key: 'waterfall', name: 'Waterfall' },
  { key: 'lake', name: 'Mountain lake' },
  { key: 'canyon', name: 'Canyon' },
  { key: 'volcano', name: 'Volcano' },
  { key: 'glacier', name: 'Iceberg' },
  { key: 'harbour', name: 'Harbour' },
  { key: 'rice', name: 'Rice fields' },
  { key: 'savanna', name: 'Savanna' },
  { key: 'cave', name: 'Cave' },
  { key: 'lighthouse', name: 'Lighthouse' },
  { key: 'reef', name: 'Coral reef' },
  { key: 'street', name: 'Old street' },
  { key: 'market', name: 'Market' },
  { key: 'city', name: 'City' },
  { key: 'jungle', name: 'Jungle' },
  { key: 'desert', name: 'Desert' },
  { key: 'beach', name: 'Beach' },
  { key: 'island', name: 'Island' },
  { key: 'village', name: 'Village' },
  { key: 'castle', name: 'Castle' },
  { key: 'temple', name: 'Temple' },
  { key: 'pyramid', name: 'Pyramids' },
];

// Bundled rather than served from public/, so the paths also resolve when the
// app runs under the root dev server.
const urls = import.meta.glob<string>('../assets/sets/*/*.jpg', {
  query: '?url',
  import: 'default',
  eager: true,
});

export function pictureUrl(set: 'faces' | 'places', key: string): string {
  return urls[`../assets/sets/${set}/${key}.jpg`] ?? '';
}
