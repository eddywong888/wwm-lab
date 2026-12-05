// Each row: country code, English name, capital, Malay name, Chinese name.
export interface CountryData {
  code: string;
  name: string;
  capital: string;
  ms: string;
  zh: string;
}

export const COUNTRIES: CountryData[] = (
  [
    ['us', 'United States', 'Washington, D.C.', 'Amerika Syarikat', '美国'],
    ['ca', 'Canada', 'Ottawa', 'Kanada', '加拿大'],
    ['gb', 'United Kingdom', 'London', 'United Kingdom', '英国'],
    ['jp', 'Japan', 'Tokyo', 'Jepun', '日本'],
    ['de', 'Germany', 'Berlin', 'Jerman', '德国'],
    ['fr', 'France', 'Paris', 'Perancis', '法国'],
    ['it', 'Italy', 'Rome', 'Itali', '意大利'],
    ['au', 'Australia', 'Canberra', 'Australia', '澳大利亚'],
    ['br', 'Brazil', 'Brasília', 'Brazil', '巴西'],
    ['cn', 'China', 'Beijing', 'China', '中国'],
    ['in', 'India', 'New Delhi', 'India', '印度'],
    ['ru', 'Russia', 'Moscow', 'Rusia', '俄罗斯'],
    ['kr', 'South Korea', 'Seoul', 'Korea Selatan', '韩国'],
    ['es', 'Spain', 'Madrid', 'Sepanyol', '西班牙'],
    ['mx', 'Mexico', 'Mexico City', 'Mexico', '墨西哥'],
    ['ar', 'Argentina', 'Buenos Aires', 'Argentina', '阿根廷'],
    ['za', 'South Africa', 'Pretoria', 'Afrika Selatan', '南非'],
    ['nl', 'Netherlands', 'Amsterdam', 'Belanda', '荷兰'],
    ['se', 'Sweden', 'Stockholm', 'Sweden', '瑞典'],
    ['ch', 'Switzerland', 'Bern', 'Switzerland', '瑞士'],
    ['sg', 'Singapore', 'Singapore City', 'Singapura', '新加坡'],
    ['my', 'Malaysia', 'Kuala Lumpur', 'Malaysia', '马来西亚'],
    ['nz', 'New Zealand', 'Wellington', 'New Zealand', '新西兰'],
    ['tr', 'Turkey', 'Ankara', 'Turki', '土耳其'],
    ['sa', 'Saudi Arabia', 'Riyadh', 'Arab Saudi', '沙特阿拉伯'],
    ['eg', 'Egypt', 'Cairo', 'Mesir', '埃及'],
    ['ng', 'Nigeria', 'Abuja', 'Nigeria', '尼日利亚'],
    ['id', 'Indonesia', 'Jakarta', 'Indonesia', '印度尼西亚'],
    ['th', 'Thailand', 'Bangkok', 'Thailand', '泰国'],
    ['vn', 'Vietnam', 'Hanoi', 'Vietnam', '越南'],
    ['no', 'Norway', 'Oslo', 'Norway', '挪威'],
    ['dk', 'Denmark', 'Copenhagen', 'Denmark', '丹麦'],
    ['fi', 'Finland', 'Helsinki', 'Finland', '芬兰'],
    ['ie', 'Ireland', 'Dublin', 'Ireland', '爱尔兰'],
    ['pt', 'Portugal', 'Lisbon', 'Portugal', '葡萄牙'],
    ['gr', 'Greece', 'Athens', 'Greece', '希腊'],
    ['at', 'Austria', 'Vienna', 'Austria', '奥地利'],
    ['be', 'Belgium', 'Brussels', 'Belgium', '比利时'],
    ['ua', 'Ukraine', 'Kyiv', 'Ukraine', '乌克兰'],
    ['pl', 'Poland', 'Warsaw', 'Poland', '波兰'],
  ] as [string, string, string, string, string][]
).map(([code, name, capital, ms, zh]) => ({ code, name, capital, ms, zh }));

export function getFlagUrl(code: string): string {
  return `https://flagcdn.com/w160/${code.toLowerCase()}.png`;
}
