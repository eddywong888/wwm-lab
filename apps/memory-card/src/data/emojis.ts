// Emoji picture sets. Each row: picture, English name, Malay name, Chinese name.

export interface EmojiItem {
  emoji: string;
  name: string;
  ms?: string;
  zh?: string;
}

type Row = [emoji: string, name: string, ms: string, zh: string];
const toItems = (rows: Row[]): EmojiItem[] => rows.map(([emoji, name, ms, zh]) => ({ emoji, name, ms, zh }));

export const ANIMALS: EmojiItem[] = toItems([
  ['🐶', 'Dog', 'Anjing', '狗'],
  ['🐱', 'Cat', 'Kucing', '猫'],
  ['🐭', 'Mouse', 'Tikus', '老鼠'],
  ['🐹', 'Hamster', 'Hamster', '仓鼠'],
  ['🐰', 'Rabbit', 'Arnab', '兔子'],
  ['🦊', 'Fox', 'Rubah', '狐狸'],
  ['🐻', 'Bear', 'Beruang', '熊'],
  ['🐼', 'Panda', 'Panda', '熊猫'],
  ['🐨', 'Koala', 'Koala', '考拉'],
  ['🐯', 'Tiger', 'Harimau', '老虎'],
  ['🦁', 'Lion', 'Singa', '狮子'],
  ['🐮', 'Cow', 'Lembu', '牛'],
  ['🐷', 'Pig', 'Babi', '猪'],
  ['🐸', 'Frog', 'Katak', '青蛙'],
  ['🐵', 'Monkey', 'Monyet', '猴子'],
  ['🐔', 'Chicken', 'Ayam', '鸡'],
  ['🐧', 'Penguin', 'Penguin', '企鹅'],
  ['🦆', 'Duck', 'Itik', '鸭子'],
  ['🦅', 'Eagle', 'Helang', '老鹰'],
  ['🦉', 'Owl', 'Burung hantu', '猫头鹰'],
  ['🦇', 'Bat', 'Kelawar', '蝙蝠'],
  ['🐺', 'Wolf', 'Serigala', '狼'],
  ['🐗', 'Boar', 'Babi hutan', '野猪'],
  ['🐴', 'Horse', 'Kuda', '马'],
  ['🦄', 'Unicorn', 'Unikorn', '独角兽'],
  ['🐝', 'Bee', 'Lebah', '蜜蜂'],
  ['🦋', 'Butterfly', 'Rama-rama', '蝴蝶'],
  ['🐢', 'Turtle', 'Kura-kura', '乌龟'],
  ['🦎', 'Lizard', 'Cicak', '蜥蜴'],
  ['🐬', 'Dolphin', 'Ikan lumba-lumba', '海豚'],
]);

export const FOOD: EmojiItem[] = toItems([
  ['🍎', 'Apple', 'Epal', '苹果'],
  ['🍌', 'Banana', 'Pisang', '香蕉'],
  ['🍇', 'Grapes', 'Anggur', '葡萄'],
  ['🍉', 'Watermelon', 'Tembikai', '西瓜'],
  ['🍓', 'Strawberry', 'Strawberi', '草莓'],
  ['🍍', 'Pineapple', 'Nanas', '菠萝'],
  ['🥭', 'Mango', 'Mangga', '芒果'],
  ['🍊', 'Orange', 'Oren', '橙子'],
  ['🍋', 'Lemon', 'Lemon', '柠檬'],
  ['🍒', 'Cherries', 'Ceri', '樱桃'],
  ['🥥', 'Coconut', 'Kelapa', '椰子'],
  ['🥕', 'Carrot', 'Lobak merah', '胡萝卜'],
  ['🌽', 'Corn', 'Jagung', '玉米'],
  ['🥦', 'Broccoli', 'Brokoli', '西兰花'],
  ['🍅', 'Tomato', 'Tomato', '番茄'],
  ['🍄', 'Mushroom', 'Cendawan', '蘑菇'],
  ['🍞', 'Bread', 'Roti', '面包'],
  ['🧀', 'Cheese', 'Keju', '奶酪'],
  ['🥚', 'Egg', 'Telur', '鸡蛋'],
  ['🍚', 'Rice', 'Nasi', '米饭'],
  ['🍜', 'Noodles', 'Mi', '面条'],
  ['🍕', 'Pizza', 'Piza', '披萨'],
  ['🍔', 'Burger', 'Burger', '汉堡'],
  ['🍟', 'Fries', 'Kentang goreng', '薯条'],
  ['🍗', 'Chicken', 'Ayam goreng', '炸鸡'],
  ['🍦', 'Ice cream', 'Aiskrim', '冰淇淋'],
  ['🍩', 'Doughnut', 'Donat', '甜甜圈'],
  ['🍪', 'Cookie', 'Biskut', '饼干'],
  ['🎂', 'Cake', 'Kek', '蛋糕'],
  ['🍫', 'Chocolate', 'Coklat', '巧克力'],
]);

export const VEHICLES: EmojiItem[] = toItems([
  ['🚗', 'Car', 'Kereta', '汽车'],
  ['🚕', 'Taxi', 'Teksi', '出租车'],
  ['🚌', 'Bus', 'Bas', '巴士'],
  ['🚓', 'Police car', 'Kereta polis', '警车'],
  ['🚑', 'Ambulance', 'Ambulans', '救护车'],
  ['🚒', 'Fire engine', 'Kereta bomba', '消防车'],
  ['🚚', 'Lorry', 'Lori', '卡车'],
  ['🚜', 'Tractor', 'Traktor', '拖拉机'],
  ['🏎️', 'Racing car', 'Kereta lumba', '赛车'],
  ['🏍️', 'Motorbike', 'Motosikal', '摩托车'],
  ['🛵', 'Scooter', 'Skuter', '小摩托'],
  ['🚲', 'Bicycle', 'Basikal', '自行车'],
  ['🚂', 'Steam train', 'Kereta api wap', '蒸汽火车'],
  ['🚄', 'Fast train', 'Kereta api laju', '高铁'],
  ['🚇', 'Metro', 'Metro', '地铁'],
  ['🚠', 'Cable car', 'Kereta kabel', '缆车'],
  ['✈️', 'Aeroplane', 'Kapal terbang', '飞机'],
  ['🚁', 'Helicopter', 'Helikopter', '直升机'],
  ['🚀', 'Rocket', 'Roket', '火箭'],
  ['🛸', 'Flying saucer', 'Piring terbang', '飞碟'],
  ['🎈', 'Balloon', 'Belon', '气球'],
  ['⛵', 'Sailboat', 'Perahu layar', '帆船'],
  ['🚤', 'Speedboat', 'Bot laju', '快艇'],
  ['🚢', 'Ship', 'Kapal', '轮船'],
  ['⛴️', 'Ferry', 'Feri', '渡轮'],
  ['🛶', 'Canoe', 'Kanu', '独木舟'],
  ['🛴', 'Kick scooter', 'Skuter tolak', '滑板车'],
  ['🛹', 'Skateboard', 'Papan luncur', '滑板'],
]);

// Capital letter on the card; the name shows both cases, so I and L stay apart
export const LETTERS: EmojiItem[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  .split('')
  .map((letter) => ({ emoji: letter, name: `${letter}${letter.toLowerCase()}` }));

// Numbers 1 to 30: the numeral is the picture, the word is the name
const EN_ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
const EN_TEENS = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const MS_ONES = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Lapan', 'Sembilan'];
const ZH_ONES = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

function numberWords(n: number): { name: string; ms: string; zh: string } {
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const name =
    n < 10 ? EN_ONES[n] : n < 20 ? EN_TEENS[n - 10] : `${tens === 2 ? 'Twenty' : 'Thirty'}${ones ? `-${EN_ONES[ones].toLowerCase()}` : ''}`;
  const ms =
    n < 10
      ? MS_ONES[n]
      : n === 10
        ? 'Sepuluh'
        : n === 11
          ? 'Sebelas'
          : n < 20
            ? `${MS_ONES[ones]} belas`
            : `${MS_ONES[tens]} puluh${ones ? ` ${MS_ONES[ones].toLowerCase()}` : ''}`;
  const zh = n < 10 ? ZH_ONES[n] : `${tens > 1 ? ZH_ONES[tens] : ''}十${ZH_ONES[ones]}`;
  return { name, ms, zh };
}

export const NUMBERS: EmojiItem[] = Array.from({ length: 30 }, (_, i) => ({ emoji: String(i + 1), ...numberWords(i + 1) }));

// Animal to baby pairs. Every baby name is used once, so a name card fits one picture only.
export const YOUNG: { emoji: string; name: string; young: string }[] = (
  [
    ['🐶', 'Dog', 'Puppy'],
    ['🐱', 'Cat', 'Kitten'],
    ['🐰', 'Rabbit', 'Bunny'],
    ['🐻', 'Bear', 'Cub'],
    ['🐨', 'Koala', 'Joey'],
    ['🐮', 'Cow', 'Calf'],
    ['🐷', 'Pig', 'Piglet'],
    ['🐸', 'Frog', 'Tadpole'],
    ['🐔', 'Chicken', 'Chick'],
    ['🦆', 'Duck', 'Duckling'],
    ['🦅', 'Eagle', 'Eaglet'],
    ['🦉', 'Owl', 'Owlet'],
    ['🐴', 'Horse', 'Foal'],
    ['🦋', 'Butterfly', 'Caterpillar'],
    ['🐢', 'Turtle', 'Hatchling'],
    ['🐝', 'Bee', 'Larva'],
    ['🦊', 'Fox', 'Kit'],
    ['🐵', 'Monkey', 'Infant'],
    ['🐑', 'Sheep', 'Lamb'],
    ['🐐', 'Goat', 'Kid'],
    ['🦌', 'Deer', 'Fawn'],
    ['🦢', 'Swan', 'Cygnet'],
    ['🐟', 'Fish', 'Fry'],
    ['🕷️', 'Spider', 'Spiderling'],
  ] as [string, string, string][]
).map(([emoji, name, young]) => ({ emoji, name, young }));
