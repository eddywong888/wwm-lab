// Picture sets with real images, bundled from src/assets/sets/<set>/<key>.jpg.
// Sources and licences: see CREDITS.md in the app folder.

export interface PictureItem {
  key: string;
  name: string;
  ms?: string;
  zh?: string;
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

// Portraits from China, Korea, Japan, India and South-East Asia
export const ASIA: PictureItem[] = [
  { key: 'qianlong', name: 'Qianlong', zh: '乾隆帝' },
  { key: 'cixi', name: 'Empress Cixi', zh: '慈禧太后' },
  { key: 'genghis', name: 'Genghis Khan', zh: '成吉思汗' },
  { key: 'xiaoxian', name: 'Empress Xiaoxian', zh: '孝贤皇后' },
  { key: 'wuzetian', name: 'Wu Zetian', zh: '武则天' },
  { key: 'taejo', name: 'King Taejo', zh: '朝鲜太祖' },
  { key: 'yeongjo', name: 'King Yeongjo', zh: '朝鲜英祖' },
  { key: 'yichae', name: 'Yi Chae', zh: '李采' },
  { key: 'mitsuyoshi', name: 'Mitsuyoshi', zh: '藤原光能' },
  { key: 'nobunaga', name: 'Nobunaga', zh: '织田信长' },
  { key: 'kabuki', name: 'Kabuki Actor', zh: '歌舞伎演员' },
  { key: 'utamaro', name: 'Utamaro Beauty', zh: '歌麿美人' },
  { key: 'meiji', name: 'Emperor Meiji', zh: '明治天皇' },
  { key: 'mumtaz', name: 'Mumtaz Mahal', zh: '慕塔芝·玛哈' },
  { key: 'jahangir', name: 'Jahangir', zh: '贾汉吉尔' },
  { key: 'tipu', name: 'Tipu Sultan', zh: '蒂普苏丹' },
  { key: 'varma-lady', name: 'Varma Lady', zh: '瓦尔马仕女' },
  { key: 'expectation', name: 'Expectation', zh: '期盼' },
  { key: 'tagore', name: 'Tagore', zh: '泰戈尔' },
  { key: 'rama5', name: 'King Rama V', zh: '拉玛五世' },
  { key: 'mongkut', name: 'King Mongkut', zh: '蒙固王' },
  { key: 'saleh', name: 'Raden Saleh', zh: '拉登·萨利赫' },
  { key: 'bulaquena', name: 'La Bulaqueña', zh: '布拉干姑娘' },
  { key: 'rizal', name: 'José Rizal', zh: '黎刹' },
];

export const PLACES: PictureItem[] = [
  { key: 'night-city', name: 'Night city', ms: 'Bandar waktu malam', zh: '城市夜景' },
  { key: 'mountain', name: 'Mountain', ms: 'Gunung', zh: '雪山' },
  { key: 'waterfall', name: 'Waterfall', ms: 'Air terjun', zh: '瀑布' },
  { key: 'lake', name: 'Mountain lake', ms: 'Tasik gunung', zh: '高山湖' },
  { key: 'canyon', name: 'Canyon', ms: 'Ngarai', zh: '峡谷' },
  { key: 'volcano', name: 'Volcano', ms: 'Gunung berapi', zh: '火山' },
  { key: 'glacier', name: 'Iceberg', ms: 'Bongkah ais', zh: '冰山' },
  { key: 'harbour', name: 'Harbour', ms: 'Pelabuhan', zh: '港口' },
  { key: 'rice', name: 'Rice fields', ms: 'Sawah padi', zh: '稻田' },
  { key: 'savanna', name: 'Savanna', ms: 'Savana', zh: '草原' },
  { key: 'cave', name: 'Cave', ms: 'Gua', zh: '洞穴' },
  { key: 'lighthouse', name: 'Lighthouse', ms: 'Rumah api', zh: '灯塔' },
  { key: 'reef', name: 'Coral reef', ms: 'Terumbu karang', zh: '珊瑚礁' },
  { key: 'street', name: 'Old street', ms: 'Jalan lama', zh: '老街' },
  { key: 'market', name: 'Market', ms: 'Pasar', zh: '市场' },
  { key: 'city', name: 'City', ms: 'Bandar', zh: '城市' },
  { key: 'jungle', name: 'Jungle', ms: 'Hutan', zh: '丛林' },
  { key: 'desert', name: 'Desert', ms: 'Gurun', zh: '沙漠' },
  { key: 'beach', name: 'Beach', ms: 'Pantai', zh: '海滩' },
  { key: 'island', name: 'Island', ms: 'Pulau', zh: '岛屿' },
  { key: 'village', name: 'Village', ms: 'Kampung', zh: '村庄' },
  { key: 'castle', name: 'Castle', ms: 'Istana kota', zh: '城堡' },
  { key: 'temple', name: 'Temple', ms: 'Kuil', zh: '寺庙' },
  { key: 'pyramid', name: 'Pyramids', ms: 'Piramid', zh: '金字塔' },
];

// Bundled rather than served from public/, so the paths also resolve when the
// app runs under the root dev server.
const urls = import.meta.glob<string>('../assets/sets/*/*.jpg', {
  query: '?url',
  import: 'default',
  eager: true,
});

export function pictureUrl(set: 'faces' | 'asia' | 'places', key: string): string {
  return urls[`../assets/sets/${set}/${key}.jpg`] ?? '';
}
