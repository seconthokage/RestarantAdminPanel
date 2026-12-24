// Demo catalog seed: categories, products and customers for every active restaurant. Deterministic (own rng).
import type { Category, Customer, Product, Restaurant } from '@/types/db'
import { mulberry32 } from './rng'

type Pool = [name: string, description: string, price: number][]

const POOLS: Record<string, Pool> = {
  'Milliy taomlar': [
    ['Palov', 'Guruch, sabzi, goʻsht va nohat', 45000], ['Lagʻmon', 'Qoʻlda choʻzilgan xamir, goʻsht va sabzavot', 38000],
    ['Manti (5 dona)', 'Bugʻda pishirilgan goʻshtli manti', 35000], ['Shashlik (qoʻy goʻshti)', 'Mangalda pishirilgan, piyoz bilan', 22000],
    ['Somsa', 'Tandirda pishirilgan goʻshtli somsa', 12000], ['Norin', 'Ot goʻshtidan, qoʻlda kesilgan xamir bilan', 52000],
    ['Mastava', 'Guruchli goʻshtli sho‘rva', 32000], ['Dimlama', 'Goʻsht va sabzavotlar, past olovda', 55000],
  ],
  'Fast food': [
    ['Burger klassik', 'Mol goʻshti kotleti, pishloq, sabzavotlar', 38000], ['Chizburger', 'Ikki qavat pishloq, maxsus sous', 42000],
    ['Hot-dog', 'Sosiska, xantal, ketchup', 22000], ['Kartoshka fri', 'Qarsildoq kartoshka', 15000], ['Lavash tovuqli', 'Tovuq goʻshti, sabzavot, sous', 32000],
    ['Pitsa Margarita', 'Pomidor, mozzarella, rayhon', 65000], ['Pitsa Pepperoni', 'Pepperoni, mozzarella, pomidor sousi', 75000], ['Pasta Karbonara', 'Spagetti, bekon, qaymoqli sous', 52000],
  ],
  Ichimliklar: [
    ['Qora choy', 'Choynakda, limon bilan', 8000], ['Kofe amerikano', 'Qora kofe', 18000], ['Kapuchino', 'Espresso va sutli koʻpik', 24000],
    ['Uy limonadi', 'Limon, yalpiz, muz', 20000], ['Coca-Cola 0.5 L', 'Sovitilgan', 10000], ['Yangi sharbat', 'Mavsumiy mevalardan', 22000], ['Ayron', 'Tabiiy, sovuq', 9000],
  ],
  Desertlar: [
    ['Chizkeyk', 'Klassik Nyu-York uslubida', 32000], ['Tiramisu', 'Mascarpone va kofe', 36000], ['Medovik', 'Asalli qatlamli tort', 28000],
    ['Muzqaymoq', 'Uch xil sharik', 18000], ['Napoleon', 'Qaymoqli qatlamli tort', 30000], ['Baklava', 'Yong‘oqli, asalli', 24000],
  ],
  Salatlar: [
    ['Sezar', 'Tovuq, parmezan, kruton', 42000], ['Yunon salati', 'Pomidor, bodring, feta, zaytun', 38000], ['Achichuk', 'Pomidor va piyoz', 18000],
    ['Olivye', 'Klassik retsept', 28000], ['Vinegret', 'Lavlagi va sabzavotlar', 22000],
  ],
  Nonushta: [
    ['Omlet', 'Uch tuxumdan, ukrop bilan', 22000], ['Sirniki', 'Tvorogli, smetana bilan', 26000], ['Bliniy', 'Asal yoki murabbo bilan', 24000],
    ['Granola', 'Yogurt va mevalar bilan', 28000], ['Tuxumli tost', 'Avokado va tuxum', 30000],
  ],
}

/** Photos in public/food/dishes (sources in docs/PHOTOS.md). */
const PHOTOS: Record<string, string> = {
  'Palov': 'palov', 'Lagʻmon': 'lagmon', 'Manti (5 dona)': 'manti', 'Shashlik (qoʻy goʻshti)': 'shashlik', 'Somsa': 'somsa',
  'Norin': 'norin', 'Mastava': 'mastava', 'Dimlama': 'dimlama', 'Burger klassik': 'burger', 'Chizburger': 'chizburger',
  'Hot-dog': 'hot-dog', 'Kartoshka fri': 'kartoshka-fri', 'Lavash tovuqli': 'lavash-tovuqli', 'Pitsa Margarita': 'pitsa-margarita', 'Pitsa Pepperoni': 'pitsa-pepperoni',
  'Pasta Karbonara': 'pasta-karbonara', 'Qora choy': 'qora-choy', 'Kofe amerikano': 'kofe-amerikano', 'Kapuchino': 'kapuchino', 'Uy limonadi': 'limonad',
  'Coca-Cola 0.5 L': 'coca-cola', 'Yangi sharbat': 'sharbat', 'Ayron': 'ayron', 'Chizkeyk': 'chizkeyk', 'Tiramisu': 'tiramisu',
  'Medovik': 'medovik', 'Muzqaymoq': 'muzqaymoq', 'Napoleon': 'napoleon', 'Baklava': 'baklava', 'Sezar': 'sezar',
  'Yunon salati': 'yunon-salati', 'Achichuk': 'achichuk', 'Olivye': 'olivye', 'Vinegret': 'vinegret', 'Omlet': 'omlet',
  'Sirniki': 'sirniki', 'Bliniy': 'bliniy', 'Granola': 'granola', 'Tuxumli tost': 'tuxumli-tost',
}

const SETS: Record<string, string[]> = {
  Milliy: ['Milliy taomlar', 'Salatlar', 'Ichimliklar', 'Desertlar'],
  Mangal: ['Milliy taomlar', 'Salatlar', 'Ichimliklar', 'Desertlar'],
  'Fast food': ['Fast food', 'Ichimliklar', 'Desertlar', 'Salatlar'],
  Pitsa: ['Fast food', 'Ichimliklar', 'Desertlar', 'Salatlar'],
  Kafe: ['Nonushta', 'Desertlar', 'Ichimliklar', 'Salatlar'],
  Kofexona: ['Nonushta', 'Desertlar', 'Ichimliklar'],
  Nonvoyxona: ['Nonushta', 'Desertlar', 'Ichimliklar'],
  Salatlar: ['Salatlar', 'Ichimliklar', 'Desertlar'],
}
const DEFAULT_SET = ['Fast food', 'Salatlar', 'Ichimliklar', 'Desertlar', 'Nonushta']

const FIRST = ['Aziz', 'Dilshod', 'Jasur', 'Sardor', 'Bekzod', 'Otabek', 'Rustam', 'Timur', 'Nodir', 'Sherzod', 'Malika', 'Dilnoza', 'Nigora', 'Madina', 'Zilola', 'Shahlo', 'Sevara', 'Lola']
const LAST = ['Karimov', 'Rahimov', 'Yusupov', 'Tursunov', 'Abdullayev', 'Ismoilov', 'Saidov', 'Nazarov', 'Umarov', 'Sodiqov']

/** Customers start with zero stats: the seed fills them from the generated orders. */
export function buildCatalog(restaurants: Restaurant[], now = Date.now()) {
  const rnd = mulberry32(4242)
  const uuid = () => 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(rnd() * 16).toString(16))
  const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1))
  const categories: Category[] = []
  const products: Product[] = []
  const customers: Customer[] = []
  for (const r of restaurants) {
    if (r.status !== 'active') continue
    const names = SETS[r.category] ?? DEFAULT_SET
    const cats = names.map((name, i): Category => ({ id: uuid(), restaurant_id: r.id, name, sort_order: i, is_active: true }))
    categories.push(...cats)
    const wanted = int(8, 15)
    const chosen: { cat: Category; item: Pool[number] }[] = []
    for (let round = 0; chosen.length < wanted && round < 6; round++) {
      for (const cat of cats) {
        const pool = POOLS[cat.name]
        const used = new Set(chosen.filter((c) => c.cat === cat).map((c) => c.item[0]))
        const left = pool.filter((p) => !used.has(p[0]))
        if (left.length && chosen.length < wanted) chosen.push({ cat, item: left[int(0, left.length - 1)] })
      }
    }
    for (const { cat, item } of chosen) {
      const created = new Date(now - int(5, 200) * 86_400_000).toISOString()
      products.push({
        id: uuid(), restaurant_id: r.id, category_id: cat.id, name: item[0], description: item[1],
        price: Math.round((item[2] * (0.92 + rnd() * 0.25)) / 1000) * 1000, image_url: `/food/dishes/${PHOTOS[item[0]]}.webp`,
        is_available: rnd() > 0.1, is_popular: rnd() < 0.28, created_at: created, updated_at: created,
      })
    }
    const n = int(10, 30)
    const stats = Array.from({ length: n }, () => ({ count: 0, spent: 0, last: '' }))
    stats.forEach((s) => {
      customers.push({
        id: uuid(), restaurant_id: r.id, name: `${FIRST[int(0, FIRST.length - 1)]} ${LAST[int(0, LAST.length - 1)]}`,
        phone: `+9989${int(0, 9)}${int(1000000, 9999999)}`, orders_count: s.count, total_spent: s.spent, last_order_at: s.last || null,
      })
    })
  }
  return { categories, products, customers }
}
