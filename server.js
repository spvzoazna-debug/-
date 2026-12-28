// PHONE TYCOON, этап 1. Без зависимостей: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const catalog = require('./catalog (4)');
const chat = require('./chat');
const TOKEN = process.env.BOT_TOKEN || '';
const DEV = process.env.DEV === '1';           // только для локальной проверки
const PORT = process.env.PORT || 3000;
const DB = path.join(__dirname, 'db.json'), IMG = path.join(__dirname, 'img'), AVITO = path.join(__dirname, 'avito');
const OWNER = String(process.env.OWNER_ID || '').trim();   // Telegram ID владельца
const ROLES = { owner: 'Владелец', admin: 'Админ', junior: 'Младший админ', tester: 'Тестер' };
const BUSINESS = {
  kiosk: { name: 'Киоск аксессуаров', price: 40000, income: 1500 },
  service: { name: 'Сервисный центр', price: 120000, income: 5000 },
  shop: { name: 'Магазин смартфонов', price: 300000, income: 13000 },
  stock: { name: 'Оптовый склад', price: 700000, income: 32000 },
  premium: { name: 'Премиальный салон', price: 2000000, income: 100000 },
  carwash: { name: 'Автомойка', price: 180000, income: 7000 },
  coffee: { name: 'Кофейня', price: 250000, income: 9500 },
  pickup: { name: 'Пункт выдачи заказов', price: 350000, income: 14000 },
  computer: { name: 'Компьютерный магазин', price: 550000, income: 24000 },
  autosalon: { name: 'Автосалон', price: 1200000, income: 58000 },
};
const used = u => u.inv.length + u.parcels.length + db.lots.filter(l => l.seller === u.id).length;
const today = () => new Date().toISOString().slice(0, 10);
const staffBonus = u => u.staff.reduce((s, x) => s + (x.role === 'manager' ? .1 : .05), 0);
const roleOf = u => OWNER && u.id === OWNER ? 'owner' : u.role || null;
const need = (u, ...roles) => { if (!roles.includes(roleOf(u))) fail('Нет доступа'); };
const audit = (u, text) => { (db.adminLog ??= []).unshift({ t: Date.now(), who: u.name, text }); db.adminLog.length = Math.min(db.adminLog.length, 200); };
const player = id => Object.hasOwn(db.users, String(id)) ? db.users[String(id)] : fail('Игрок не найден');
const CONDITIONS = { 'Новый': 1, 'Как новый': .9, 'Отличное': .8, 'Хорошее': .7, 'Удовлетворительное': .55, 'Плохое': .4 };

const db = fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB)) : { users: {}, lots: [], ops: {} };
const save = () => { fs.writeFileSync(DB + '.tmp', JSON.stringify(db)); fs.renameSync(DB + '.tmp', DB); };
const uid = () => crypto.randomUUID();
const rnd = (a, b) => a + Math.random() * (b - a);
const model = id => catalog.find(m => m.id === id);
// Рыночная цена меняется раз в час, в пределах ±8%
const EVENTS = [
  { text: 'На рынке спокойно' },
  { text: 'Вышел новый iPhone: прежние Apple дешевле на 15%', hit: m => m.brand === 'Apple', k: .85 },
  { text: 'Мода на складные: Fold и Flip дороже на 25%', hit: m => /fold|flip/i.test(m.name), k: 1.25 },
  { text: 'Распродажа на ВБ: новые телефоны дешевле на 12%', wb: .88 },
];
const eventOf = day => EVENTS[crypto.createHash('md5').update('ev' + Math.floor((day - 1) / 3)).digest()[0] % EVENTS.length];
const holiday = () => { const d = new Date().toISOString().slice(5, 10); return d >= '12-20' || d <= '01-10'; };
const market = (m, cond, day = 1) => {
  const e = eventOf(day), k = e.hit?.(m) ? e.k : 1;
  const h = crypto.createHash('md5').update(m.id + ':' + day).digest()[0];
  return Math.round((holiday() ? 1.1 : 1) * k * m.price * CONDITIONS[cond] * (0.92 + h / 255 * 0.16) / 100) * 100;
};
function shopOffers(u) {
  const names = Object.keys(CONDITIONS), h = x => crypto.createHash('md5').update(x + ':' + u.day).digest();
  return avitoOnSale().filter(m => !u.bought.includes(m.id)).map(m => {
    const d = h('shop' + m.id), cond = names[d[0] % names.length];
    const k = 0.72 + d[1] / 255 * 0.36; // продавцы просят по-разному: бывают выгодные
    const defects = breakage(`${m.id}:${u.day}`, cond);
    const ref = worth({ model: m.id, cond, defects }, u.day), price = Math.round(ref * k / 100) * 100;
    return { model: m.id, cond, defects, price, ref, isNew: d[2] < 50 };
  });
}

// Поломки: drop снижает цену, fix стоимость ремонта (доли от базовой цены модели)
const DEFECTS = {
  screen: { name: 'Разбит экран', drop: .35, fix: .18 },
  speaker: { name: 'Не работают динамики', drop: .12, fix: .05 },
  battery: { name: 'Плохой аккумулятор', drop: .1, fix: .05 },
  camera: { name: 'Не работает камера', drop: .18, fix: .09 },
  dead: { name: 'Не включается', drop: .55, fix: .3 },
};
const worth = (item, day) => Math.round(market(model(item.model), item.cond, day) * (item.defects || []).reduce((s, k) => s * (1 - DEFECTS[k].drop), 1) * (1 + 0.04 * (item.acc || []).length) / 100) * 100;
const fixCost = (m, key) => Math.max(300, Math.round(m.price * DEFECTS[key].fix / 100) * 100);
// Поломки б/у телефона: одинаковы в пределах игрового дня
function breakage(seed, cond) {
  if (cond === 'Новый') return [];
  const d = crypto.createHash('md5').update('def:' + seed).digest(), keys = Object.keys(DEFECTS);
  if (d[0] > 115) return [];
  const list = [keys[d[1] % keys.length]];
  if (d[2] < 50 && list[0] !== 'dead') { const k = keys[d[3] % 4]; if (k !== list[0]) list.push(k); }
  return list;
}

// Каталоги площадок разделены: модель закреплена только за одной площадкой.
// WB_MODELS — модели, для которых в архиве есть фото Wildberries; остальные модели идут на Авито.
const WB_MODELS = new Set(["apple-iphone-11-pro", "apple-iphone-12-pro", "apple-iphone-13-pro-max", "apple-iphone-14-pro", "apple-iphone-15", "apple-iphone-15-pro-max", "apple-iphone-16", "apple-iphone-16-pro", "apple-iphone-xr", "asus-rog-phone-7", "asus-rog-phone-8-pro", "asus-zenfone-10", "google-pixel-pixel-4", "google-pixel-pixel-6-pro", "google-pixel-pixel-7-pro", "google-pixel-pixel-8-pro", "google-pixel-pixel-8a", "google-pixel-pixel-9", "google-pixel-pixel-9-pro-xl", "google-pixel-pixel-fold", "honor-honor-200-pro", "honor-honor-90", "honor-honor-x9b", "honor-magic-v3", "honor-magic6-pro", "huawei-mate-50-pro", "huawei-p50-pro", "huawei-pura-70-ultra", "infinix-gt-20-pro", "infinix-note-40-pro", "motorola-edge-40-neo", "motorola-edge-50-pro", "motorola-edge-50-ultra", "motorola-razr-50", "nothing-phone-1", "nothing-phone-2", "oneplus-oneplus-10-pro", "oneplus-oneplus-11", "oneplus-oneplus-12", "oneplus-oneplus-9", "oneplus-oneplus-nord-4", "oppo-find-n3-flip", "oppo-find-x7-ultra", "oppo-reno11-pro", "oppo-reno12-pro", "poco-poco-f6-pro", "poco-poco-x5-pro", "poco-poco-x6-pro", "realme-realme-12-pro-plus", "realme-realme-gt-6", "redmi-redmi-k70", "redmi-redmi-note-12-pro", "redmi-redmi-note-13-pro-plus", "redmi-redmi-note-14-pro-plus", "samsung-galaxy-a55", "samsung-galaxy-a71", "samsung-galaxy-note20-ultra", "samsung-galaxy-s21-ultra", "samsung-galaxy-s22-ultra", "samsung-galaxy-s23-ultra", "samsung-galaxy-s24-ultra", "samsung-galaxy-s25", "samsung-galaxy-z-flip6", "samsung-galaxy-z-fold6", "sony-xperia-1-vi", "sony-xperia-5-v", "tecno-phantom-v-fold", "tecno-phantom-v-fold2", "tecno-pova-6", "vivo-vivo-v30", "vivo-vivo-x-fold3-pro", "vivo-vivo-x100-pro", "xiaomi-mi-11-ultra", "xiaomi-xiaomi-13-ultra", "xiaomi-xiaomi-14-civi", "xiaomi-xiaomi-14-ultra", "xiaomi-xiaomi-14t-pro"]);
const onSale = () => catalog.filter(m => WB_MODELS.has(m.id) && fs.existsSync(path.join(IMG, m.id + '.jpg')));
// На Авито показываем только модели, не закреплённые за WB, с доступным фото Авито.
const avitoOnSale = () => catalog.filter(m => !WB_MODELS.has(m.id) && (m.avitoImage ? fs.existsSync(path.join(AVITO, m.avitoImage + '.jpg')) : fs.existsSync(path.join(AVITO, m.id + '.jpg'))));

// Предложения скупки и аукциона обновляются по игровому дню
function specialOffers(u, kind) {
  const count = kind === 'buyback' ? 6 : 4;
  return onSale().sort((a,b) => {
    const ha = crypto.createHash('md5').update(`${kind}:${u.id}:${u.day}:${a.id}`).digest().readUInt32BE(0);
    const hb = crypto.createHash('md5').update(`${kind}:${u.id}:${u.day}:${b.id}`).digest().readUInt32BE(0);
    return ha-hb;
  }).slice(0,count).map((m,i) => {
    const cond = kind === 'buyback' ? ['Хорошее','Отличное','Как новый'][i%3] : ['Отличное','Как новый','Новый'][i%3];
    const defects = kind === 'buyback' ? breakage(`${u.id}:${u.day}:${m.id}`, cond) : [];
    const ref = worth({ model: m.id, cond, defects }, u.day);
    const factor = kind === 'buyback' ? 0.62 + i*0.025 : 0.88 + i*0.035;
    return { id:`${kind}-${u.day}-${i}`, model:m.id, cond, defects, ref, price:Math.round(ref*factor/100)*100 };
  }).filter(o => !u.taken.includes(o.id));
}
// Заполняет поля у старых и новых игроков
const prepare = u => {
  u.parcels ??= []; u.biz ??= {}; u.slept ??= 0; u.day ??= 1; u.bought ??= []; u.ratings ??= {}; u.canRate ??= [];
  u.chats ??= {}; u.staff ??= []; u.warehouseCap ??= 10; u.stores ??= [];
  u.taken ??= [];
  if (u.transfers?.length) u.inv.push(...u.transfers.map(({ destination, days, sentAt, ...item }) => item)); // перевозок больше нет, товар возвращается на склад
  delete u.transfers;
  u.code ??= crypto.randomBytes(4).toString('hex');
  return u;
};
const rating = u => { const r = Object.values(u.ratings || {}); return r.length ? +(r.reduce((a, b) => a + b, 0) / r.length).toFixed(1) : null; };

function auth(initData) {
  if (DEV && initData.startsWith('dev:')) return { id: initData.slice(4), first_name: initData.slice(4) };
  if (!TOKEN) return null;
  const p = new URLSearchParams(initData), hash = p.get('hash') || '';
  p.delete('hash');
  const str = [...p].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(TOKEN).digest();
  const good = crypto.createHmac('sha256', secret).update(str).digest('hex');
  if (hash.length !== good.length || !crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(good))) return null;
  if (Date.now() / 1000 - Number(p.get('auth_date')) > 86400) return null;
  return JSON.parse(p.get('user'));
}

const log = (u, text, sum) => {
  u.history.unshift({ t: Date.now(), text, sum });
  // должники: 30% с продаж и дохода бизнеса сразу уходит в долг
  const take = sum > 0 && u.debt && /^(Продал|Доход с бизнесов|Заказ клиента)/.test(text) ? Math.min(u.debt, u.balance, Math.floor(sum * 0.3)) : 0;
  if (take) { u.balance -= take; u.debt -= take; if (!u.debt) u.debtDays = 0; u.history.unshift({ t: Date.now(), text: 'Автосписание по кредиту', sum: -take }); }
  u.history.length = Math.min(u.history.length, 100);
};
const OVERDUE = 10; // через столько снов долг становится просроченным
const checkOverdue = u => { if (u.debt && (u.debtDays || 0) >= OVERDUE) fail('Кредит просрочен. Сначала погаси долг в банке'); };
const fail = msg => { throw Object.assign(new Error(msg), { user: true }); };
const xp = (u, n) => { u.xp += n; u.level = 1 + Math.floor(Math.sqrt(u.xp / 100)); };

// NPC-покупатели: чем выше цена к рынку, тем реже приходят
function visit(lot, boost = 1) {
  if (lot.offer) return;
  const seller = prepare(db.users[lot.seller]);
  const ref = worth(lot.item, seller.day), ratio = lot.price / ref;
  const chance = ratio < .85 ? .85 : ratio <= 1.05 ? .6 : ratio <= 1.25 ? .3 : .02;
  if (Math.random() > 1 - (1 - chance) ** boost) return;
  const [type, lo, hi] = [['Торопливый', 1, 1.1], ['Экономный', .92, 1.02], ['Богатый', 1.12, 1.28], ['Коллекционер', 1.08, 1.32], ['Обычный', 1, 1.15]][Math.floor(Math.random() * 5)];
  lot.offer = { id: uid(), type, price: Math.round(Math.min(lot.price, ref * rnd(lo, hi)) / 100) * 100, max: ref * hi };
  if (TOKEN && APP_URL.startsWith('https://') && Date.now() - (seller.seen || 0) > 3e5 && Date.now() - (seller.pinged || 0) > 36e5) {
    seller.pinged = Date.now();
    tgApi('sendMessage', { chat_id: seller.id, text: `📱 Пришёл покупатель на ${model(lot.item.model).name}`, reply_markup: { inline_keyboard: [[{ text: '🎮 Открыть', web_app: { url: APP_URL } }]] } }).catch(e => console.error(e.message));
  }
}
function tick() {
  for (const lot of db.lots) {
    const steps = Math.min(Math.floor((Date.now() - lot.checked) / 30000), 3);
    if (steps < 1) continue;
    lot.checked = Date.now(); visit(lot, steps);
  }
}

function closeSale(lot, price) {
  const seller = db.users[lot.seller], profit = price - lot.item.paid;
  seller.balance += price; seller.deals++; seller.profit += profit; xp(seller, 20); count(seller, 'sell');
  log(seller, `Продал ${model(lot.item.model).name}`, price);
  db.lots.splice(db.lots.indexOf(lot), 1);
}

const actions = {
  buyShop(u, { model: id }) {
    const o = shopOffers(u).find(x => x.model === id) || fail('Нет такого товара');
    if (used(u) >= u.warehouseCap) fail('Склад заполнен. Расширь его или освободи место.');
    if (u.balance < o.price) fail('Не хватает денег');
    u.balance -= o.price; u.bought.push(id); u.inv.push({ id: uid(), model: id, cond: o.cond, defects: [...o.defects], paid: o.price });
    xp(u, 10); log(u, `Купил ${model(id).name}`, -o.price);
  },
  list(u, { item, price }) {
    price = Number(price);
    if (!Number.isSafeInteger(price) || price < 100 || price > 1e7) fail('Цена от 100 до 10 000 000');
    const i = u.inv.findIndex(x => x.id === item); if (i < 0) fail('Телефон не найден');
    db.lots.push({ id: uid(), seller: u.id, item: u.inv.splice(i, 1)[0], price, checked: Date.now(), offer: null });
  },
  cancel(u, { lot }) {
    const l = db.lots.find(x => x.id === lot && x.seller === u.id) || fail('Объявление не найдено');
    u.inv.push(l.item); db.lots.splice(db.lots.indexOf(l), 1);
  },
  answer(u, { lot, choice, price }) {
    const l = db.lots.find(x => x.id === lot && x.seller === u.id) || fail('Объявление не найдено');
    if (!l.offer) fail('Предложения уже нет');
    if (choice === 'accept') return closeSale(l, l.offer.price);
    if (choice === 'counter') {
      price = Number(price);
      if (!Number.isSafeInteger(price) || price <= 0) fail('Неверная цена');
      if (price <= l.offer.max) return closeSale(l, price);
      l.offer = null; return 'Покупатель ушёл';
    }
    l.offer = null;
  },
  buyPlayer(u, { lot, price }) {
    const l = db.lots.find(x => x.id === lot) || fail('Уже продано');
    if (l.seller === u.id) fail('Это твоё объявление');
    if (l.price !== Number(price)) fail('Цена изменилась');
    if (used(u) >= u.warehouseCap) fail('Склад заполнен. Расширь его или освободи место.');
    if (u.balance < l.price) fail('Не хватает денег');
    u.balance -= l.price; u.inv.push({ ...l.item, paid: l.price });
    log(u, `Купил у игрока ${model(l.item.model).name}`, -l.price);
    const seller = prepare(db.users[l.seller]);
    if (!u.canRate.some(x => x.code === seller.code)) u.canRate.push({ code: seller.code, name: seller.name });
    xp(u, 10); closeSale(l, l.price);
  },
  buyWB(u, { model: id, price }) {
    const m = onSale().find(x => x.id === id) || fail('Нет такого товара');
    const real = wbPrice(m, u.day);
    if (real !== Number(price)) fail('Цена изменилась');
    if (u.balance < real) fail('Не хватает денег');
    if (used(u) >= u.warehouseCap) fail('Склад заполнен. Расширь его или освободи место.');
    u.balance -= real; u.parcels.push({ id: uid(), model: id, cond: 'Новый', paid: real });
    xp(u, 10); log(u, `Заказ на ВБ: ${m.name}`, -real);
    return 'Заказ оформлен. Придёт после сна.';
  },
  buyBiz(u, { key, count }) {
    checkOverdue(u);
    const b = Object.hasOwn(BUSINESS, key) ? BUSINESS[key] : fail('Нет такого бизнеса');
    const start = u.biz[key] || 0; let lvl = start, spent = 0;
    if (lvl >= 100) fail('Уже максимальный уровень');
    // сразу несколько уровней: сколько просили и на сколько хватает денег
    for (let n = count === 10 ? 10 : 1; n > 0 && lvl < 100 && u.balance >= b.price * (lvl + 1); n--) {
      const cost = b.price * ++lvl; u.balance -= cost; spent += cost; xp(u, 50);
    }
    if (lvl === start) fail('Не хватает денег');
    u.biz[key] = lvl; log(u, `${start ? 'Улучшил' : 'Купил'}: ${b.name} (ур. ${lvl})`, -spent);
  },
  chatOpen(u, { model: id, lot }) {
    const key = lot ? 's:' + lot : `b:${id}:${u.day}`;
    const now = lot && db.lots.find(x => x.id === lot)?.offer;
    if (u.chats[key] && (!now || u.chats[key].oid === now.id)) return;
    let chat;
    if (lot) {
      const l = db.lots.find(x => x.id === lot && x.seller === u.id) || fail('Объявление не найдено');
      if (!l.offer) fail('Покупателя уже нет');
      chat = { side: 'buyer', oid: l.offer.id, lot, model: l.item.model, name: `${l.offer.type} покупатель`, price: l.offer.price, limit: Math.round(Math.max(l.offer.price, l.offer.max) / 100) * 100, cond: l.item.cond,
        msgs: [{ text: `Привет! Увидел ${model(l.item.model).name}. Дам ${l.offer.price} ₽` }] };
    } else {
      const o = shopOffers(u).find(x => x.model === id) || fail('Объявление уже снято');
      const h = crypto.createHash('md5').update(`hag:${id}:${u.day}`).digest();
      const names = ['Артём', 'Даша', 'Руслан', 'Марина', 'Игорь', 'Алина', 'Тимур', 'Олег', 'Света', 'Денис'];
      chat = { side: 'seller', model: id, name: names[h[1] % names.length], price: o.price, limit: Math.ceil(o.price * (0.82 + h[0] / 255 * 0.15) / 100) * 100, cond: o.cond, defects: o.defects,
        msgs: [{ text: `Объявление: ${model(id).name}, ${o.price} ₽. Пиши, отвечу` }] };
    }
    u.chats[key] = { ...chat, day: u.day, tries: 0, rude: 0, at: Date.now() };
    for (const old of Object.keys(u.chats).sort((x, y) => u.chats[y].at - u.chats[x].at).slice(20)) delete u.chats[old];
  },
  chatSend(u, { key, text }) {
    const c = Object.hasOwn(u.chats, key) ? u.chats[key] : fail('Чат не найден');
    text = String(text || '').trim().slice(0, 200);
    if (!text) fail('Напиши сообщение');
    if (c.closed) fail('Диалог уже закончен');
    let offer, l;
    if (c.side === 'seller') {
      offer = c.day === u.day && shopOffers(u).find(x => x.model === c.model);
      if (!offer) { c.closed = true; return 'Объявление уже неактуально'; }
    } else {
      l = db.lots.find(x => x.id === c.lot && x.seller === u.id);
      if (!l?.offer || l.offer.id !== c.oid) { c.closed = true; return 'Покупатель уже ушёл'; }
    }
    const before = { price: c.price, tries: c.tries };
    const res = chat.answer(c, text, (c.defects || []).map(k => DEFECTS[k].name.toLowerCase()).join(', '));
    if (res.deal && offer) {
      if (u.balance < res.deal || used(u) >= u.warehouseCap) { Object.assign(c, before); fail(u.balance < res.deal ? 'Не хватает денег' : 'Склад заполнен'); }
      u.balance -= res.deal; u.bought.push(c.model); u.inv.push({ id: uid(), model: c.model, cond: offer.cond, defects: [...offer.defects], paid: res.deal });
      xp(u, 12); log(u, `Сторговал ${model(c.model).name}`, -res.deal);
    }
    c.msgs.push({ me: true, text, t: Date.now() }, { text: res.reply, t: Date.now() }); c.msgs.splice(0, c.msgs.length - 40); c.at = Date.now();
    if (res.deal) c.msgs.push({ system: true, t: Date.now(), text: offer ? 'Сделка! Телефон в «Мои тел.»' : 'Сделка! Деньги на счёте' });
    if (res.deal || res.end) c.closed = true;
    if (l) {
      if (res.deal) closeSale(l, res.deal);
      else if (res.end) l.offer = null;
      else l.offer.price = c.price;
    } else if (res.end) u.bought.push(c.model);
    u.pending = { key, text, draft: res.reply };
  },
  bid(u, { lot, price }) {
    const l = db.lots.find(x => x.id === lot) || fail('Уже продано');
    price = Number(price);
    if (l.seller === u.id) fail('Это твоё объявление');
    if (!Number.isSafeInteger(price) || price < 100 || price >= l.price) fail('Предложи от 100 ₽ и меньше цены продавца');
    if (u.balance < price) fail('Не хватает денег');
    if (l.bid && l.bid.by !== u.id && price <= l.bid.price) fail('Кто-то уже предложил не меньше. Предложи больше');
    l.bid = { by: u.id, price };
    return 'Предложение отправлено продавцу';
  },
  answerBid(u, { lot, accept, price }) {
    const l = db.lots.find(x => x.id === lot && x.seller === u.id) || fail('Объявление не найдено');
    if (!l.bid || l.bid.price !== Number(price)) fail('Предложение изменилось, посмотри ещё раз');
    const buyer = prepare(player(l.bid.by)), sum = l.bid.price;
    l.bid = null;
    if (!accept) return;
    if (buyer.balance < sum || used(buyer) >= buyer.warehouseCap) return 'У покупателя нет денег или места. Предложение снято';
    buyer.balance -= sum; buyer.inv.push({ ...l.item, paid: sum }); log(buyer, `Сторговал у игрока ${model(l.item.model).name}`, -sum); xp(buyer, 12);
    if (!buyer.canRate.some(x => x.code === u.code)) buyer.canRate.push({ code: u.code, name: u.name });
    closeSale(l, sum);
    return `Продано за ${sum} ₽`;
  },
  fixDefect(u, { item, key }) {
    const i = u.inv.find(x => x.id === item) || fail('Телефон не найден');
    if (!i.defects?.includes(key)) fail('Эта поломка уже исправлена');
    const cost = fixCost(model(i.model), key);
    if (u.balance < cost) fail('Не хватает денег на ремонт');
    u.balance -= cost; i.defects = i.defects.filter(k => k !== key); xp(u, 8);
    log(u, `Ремонт ${model(i.model).name}: ${DEFECTS[key].name}`, -cost);
  },
  repairItem(u, { item }) {
    const i = u.inv.find(x => x.id === item) || fail('Телефон не найден');
    const order = ['Плохое','Удовлетворительное','Хорошее','Отличное','Как новый','Новый'];
    const at = order.indexOf(i.cond);
    if (at < 0 || at >= order.length-1) fail('Этот телефон уже в идеальном состоянии');
    const cost = Math.max(500, Math.round(model(i.model).price * 0.12 / 100) * 100);
    if (u.balance < cost) fail('Не хватает денег на ремонт');
    u.balance -= cost; i.cond = order[at+1]; log(u, `Ремонт ${model(i.model).name}: ${i.cond}`, -cost); xp(u, 8);
    return `Ремонт завершён. Новое состояние: ${i.cond}`;
  },
  buybackItem(u, { offer }) {
    const o = specialOffers(u,'buyback').find(x=>x.id===offer) || fail('Предложение уже закончилось');
    if (used(u) >= u.warehouseCap) fail('Склад заполнен. Расширь его.');
    if (u.balance < o.price) fail('Не хватает денег');
    u.balance -= o.price; u.inv.push({ id:uid(), model:o.model, cond:o.cond, defects:[...o.defects], paid:o.price });
    u.taken.push(o.id); log(u, `Скупка: ${model(o.model).name}`, -o.price); xp(u, 12);
  },
  hireStaff(u, { role }) {
    if (!['seller','manager'].includes(role)) fail('Неизвестная должность');
    const cost = role==='manager' ? 90000 : 25000, wage = role==='manager' ? 1800 : 500;
    if (u.balance < cost) fail('Не хватает денег на найм');
    if (u.staff.length >= 20) fail('В команде максимум 20 сотрудников');
    u.balance -= cost; u.staff.push({id:uid(),role,wage}); log(u, `Нанят ${role==='manager'?'менеджер':'продавец'}`, -cost);
    return 'Сотрудник принят в команду';
  },
  fireStaff(u, { id }) {
    const i=u.staff.findIndex(x=>x.id===id); if(i<0) fail('Сотрудник не найден');
    const x=u.staff.splice(i,1)[0]; log(u, `Уволен ${x.role==='manager'?'менеджер':'продавец'}`, 0);
  },
  expandWarehouse(u) {
    const cost = 50000 + Math.floor((u.warehouseCap-10)/10)*35000;
    if(u.balance<cost) fail('Не хватает денег на расширение');
    u.balance-=cost; u.warehouseCap+=10; log(u,`Склад расширен до ${u.warehouseCap} мест`,-cost); xp(u,20);
  },
  buyAuction(u, { id }) {
    const o=specialOffers(u,'auction').find(x=>x.id===id) || fail('Аукционный лот завершён');
    if(used(u)>=u.warehouseCap) fail('Склад заполнен. Расширь его.');
    if(u.balance<o.price) fail('Не хватает денег');
    u.balance-=o.price; u.inv.push({id:uid(),model:o.model,cond:o.cond,paid:o.price});
    u.taken.push(o.id); log(u,`Аукцион: ${model(o.model).name}`,-o.price); xp(u,18);
    return 'Лот выигран и добавлен на склад';
  },
  buyStore(u) {
    checkOverdue(u);
    const cost=250000 + u.stores.length*175000;
    if(u.balance<cost) fail('Не хватает денег на открытие филиала');
    if(u.stores.length>=20) fail('Максимум 20 филиалов');
    u.balance-=cost; u.stores.push({id:uid(),name:`Магазин техники №${u.stores.length+1}`});
    log(u,'Открыт новый филиал',-cost); xp(u,60);
  },
  setRole(u, { id, role }) {
    need(u, 'owner');
    const p = player(id);
    if (p.id === OWNER) fail('Роль владельца не меняется');
    if (!['admin', 'junior', 'tester', 'none'].includes(role)) fail('Нет такой роли');
    p.role = role === 'none' ? null : role; audit(u, `${p.name}: роль ${ROLES[role] || 'снята'}`);
  },
  money(u, { id, sum }) {
    need(u, 'owner', 'admin');
    const p = player(id); sum = Number(sum);
    if (!Number.isSafeInteger(sum) || !sum || Math.abs(sum) > 1e9) fail('Неверная сумма');
    p.balance = Math.max(0, p.balance + sum); log(p, 'Изменение от администрации', sum); audit(u, `${p.name}: ${sum} ₽`);
  },
  testMoney(u) { need(u, 'owner', 'tester'); u.balance += 100000; log(u, 'Тестовые деньги', 100000); audit(u, 'взял тестовые 100000 ₽'); },
  photo(u, { model: id, data }) {
    need(u, 'owner', 'admin', 'junior');
    const m = model(id) || fail('Нет такой модели');
    const buf = Buffer.from(String(data), 'base64');
    if (buf.length > 250000 || buf[0] !== 0xff || buf[1] !== 0xd8) fail('Нужна картинка поменьше');
    fs.mkdirSync(IMG, { recursive: true }); fs.writeFileSync(path.join(IMG, m.id + '.jpg'), buf); audit(u, `фото: ${m.name}`);
    return 'Фото сохранено';
  },
  premium(u) {
    if (u.premium) fail('Премиум уже активен');
    if (u.balance < 50000) fail('Не хватает денег');
    u.balance -= 50000; u.premium = true; log(u, 'Премиум', -50000);
  },
  bonus(u) {
    if (u.bonusDay === today()) fail('Подарок уже получен. Приходи завтра.');
    const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
    u.streak = u.bonusDay === yesterday ? (u.streak || 0) + 1 : 1;
    u.bonusDay = today(); const gift = (u.premium ? 2000 : 1000) * Math.min(u.streak, 7); u.balance += gift; log(u, 'Ежедневный подарок', gift);
    return `Подарок получен: ${gift} ₽. Дней подряд: ${u.streak}`;
  },
  sleep(u) {
    const got = u.parcels.length; u.inv.push(...u.parcels.splice(0));
    const food = Math.min(u.balance, 300);
    if (u.debt) u.debt = Math.ceil(u.debt * 1.03);
    u.day++; u.bought = []; u.taken = []; u.balance -= food; log(u, `День ${u.day}: еда и жильё`, -food);
    let came = 0;
    const wages = u.staff.reduce((s,x)=>s+x.wage,0);
    const payroll = Math.min(u.balance,wages); if(payroll){u.balance-=payroll;log(u,'Зарплата сотрудникам',-payroll);}
    const baseIncome = Object.entries(u.biz).reduce((s, [k, l]) => s + BUSINESS[k].income * l, 0);
    const income = Math.round(baseIncome * (1 + staffBonus(u))) + u.stores.length*18000;
    if (income) { u.balance += income; u.profit += income; log(u, 'Доход с бизнесов', income); }
    u.debtDays = u.debt ? (u.debtDays || 0) + 1 : 0;
    let seized = 0; // коллекторы: забирают телефоны за 70% цены, пока не закроют долг
    if (u.debtDays >= OVERDUE) {
      const seize = item => { const v = Math.round(worth(item, u.day) * 0.7); u.balance += Math.max(0, v - u.debt); u.debt = Math.max(0, u.debt - v); seized++; log(u, `Коллекторы забрали ${model(item.model).name} в счёт долга`, 0); };
      while (u.debt && u.inv.length) seize(u.inv.shift());
      for (let n = db.lots.length - 1; n >= 0 && u.debt; n--) if (db.lots[n].seller === u.id) seize(db.lots.splice(n, 1)[0].item);
      if (!u.debt) u.debtDays = 0;
    }
    for (const lot of db.lots.filter(l => l.seller === u.id)) {
      const had = lot.offer; lot.offer = null; visit(lot, 3); lot.checked = Date.now();
      if (lot.offer) came++; else lot.offer = had;
    }
    return `Наступил день ${u.day}. Новых предложений: ${came}` + (got ? `. Посылок получено: ${got}` : '') + (income ? `. Бизнес принёс ${income} ₽` : '') + (seized ? `. Коллекторы забрали телефонов: ${seized}` : '');
  },
  transfer(u, { to, sum }) {
    sum = Number(sum);
    if (u.debt) fail('Сначала погаси кредит');
    if (u.deals < 3 && !roleOf(u)) fail('Переводы откроются после 3 продаж');
    if (!Number.isSafeInteger(sum) || sum < 1) fail('Неверная сумма');
    const r = Object.values(db.users).find(x => x.code === String(to).trim().toLowerCase()) || fail('Получатель не найден');
    if (r.id === u.id) fail('Это твой счёт');
    if (u.balance < sum) fail('Не хватает денег');
    u.balance -= sum; r.balance += sum;
    log(u, `Перевод: ${r.name}`, -sum); log(r, `Перевод от ${u.name}`, sum);
    return 'Перевод отправлен';
  },
  rate(u, { code, stars }) {
    stars = Number(stars);
    const i = u.canRate.findIndex(x => x.code === code);
    if (i < 0 || ![1, 2, 3, 4, 5].includes(stars)) fail('Оценить нельзя');
    const r = Object.values(db.users).find(x => x.code === code) || fail('Продавец не найден');
    prepare(r).ratings[u.id] = stars; u.canRate.splice(i, 1);
  },
};

// Задания на день, заказы клиентов, шаги обучения
const QUESTS = [['buy', 'Купи 2 телефона', 2, 1500], ['repair', 'Отремонтируй телефон', 1, 1000], ['sell', 'Продай 2 телефона', 2, 3000]];
function quests(u) {
  if (u.q?.date !== today()) u.q = { date: today(), n: {}, got: [] };
  return u.q;
}
function count(u, k) {
  const q = quests(u); q.n[k] = (q.n[k] || 0) + 1;
  (u.ever ??= {})[k] = 1;
}
for (const [name, k] of [['buyShop', 'buy'], ['buyAuction', 'buy'], ['buyPlayer', 'buy'], ['buybackItem', 'buy'], ['buyWB', 'buy'], ['repairItem', 'repair']]) {
  const run = actions[name];
  actions[name] = (u, d) => { const note = run(u, d); count(u, k); return note; };
}
const CONDS = Object.keys(CONDITIONS);
function orders(u) {
  const block = Math.floor((u.day - 1) / 3);
  const brands = [...new Set(avitoOnSale().map(m => m.brand))].filter(b => b !== 'Авито');
  if (!brands.length) return [];
  return [0, 1, 2].map(n => {
    const h = crypto.createHash('md5').update(`${u.id}:${block}:${n}`).digest(), id = `${block}-${n}`;
    return { id, brand: brands[h[0] % brands.length], cond: CONDS[1 + h[1] % 3], days: block * 3 + 4 - u.day, done: (u.ordersDone || []).includes(id) };
  });
}
const fits = (i, o) => model(i.model).brand === o.brand && CONDS.indexOf(i.cond) <= CONDS.indexOf(o.cond) && !i.defects?.length;
actions.claim = (u, { id }) => {
  const q = quests(u), t = QUESTS.find(x => x[0] === id);
  if (!t || q.got.includes(id) || (q.n[id] || 0) < t[2]) fail('Задание ещё не выполнено');
  q.got.push(id); u.balance += t[3]; xp(u, 30); log(u, `Задание: ${t[1]}`, t[3]);
  return `Награда: ${t[3]} ₽ и 30 XP`;
};
actions.fill = (u, { order, item }) => {
  const o = orders(u).find(x => x.id === order && !x.done) || fail('Заказ уже закрыт');
  const n = u.inv.findIndex(i => i.id === item && fits(i, o));
  if (n < 0) fail('Этот телефон не подходит');
  const [i] = u.inv.splice(n, 1), price = Math.round(worth(i, u.day) * 1.2 / 100) * 100;
  u.ordersDone = [...(u.ordersDone || []), o.id].slice(-10);
  u.balance += price; u.profit += price - i.paid; u.deals++; xp(u, 30); count(u, 'sell');
  log(u, `Заказ клиента: ${model(i.model).name}`, price);
  return `Клиент заплатил ${price} ₽`;
};
actions.loan = (u, { sum }) => {
  sum = Number(sum);
  if (!Number.isSafeInteger(sum) || sum < 100 || sum > 1e9) fail('Сумма от 100 до 1 000 000 000');
  checkOverdue(u);
  const free = 50000 * u.level - (u.debt || 0);
  if (sum > free) fail(free >= 100 ? `Лимит по уровню: можно взять ещё ${free} ₽` : 'Кредитный лимит исчерпан');
  u.debt = (u.debt || 0) + sum; u.balance += sum; log(u, 'Кредит', sum);
};
// чинит все поломки разом (одного телефона или всех), на что хватает денег
actions.fixAll = (u, { item }) => {
  let fixed = 0, left = 0;
  for (const i of u.inv) {
    if (item && i.id !== item) continue;
    for (const key of [...(i.defects || [])]) {
      const cost = fixCost(model(i.model), key);
      const fromParts = Math.min(u.parts || 0, cost); // сначала тратим запчасти
      if (u.balance < cost - fromParts) { left++; continue; }
      u.parts = (u.parts || 0) - fromParts; u.balance -= cost - fromParts; i.defects = i.defects.filter(k => k !== key); fixed++; xp(u, 8);
      log(u, `Ремонт ${model(i.model).name}: ${DEFECTS[key].name}`, fromParts - cost);
    }
  }
  if (!fixed) fail(left ? 'Не хватает денег на ремонт' : 'Чинить нечего');
  if (left) return `На часть поломок не хватило денег: ${left}`;
};
// разбор на запчасти: телефон пропадает, 30% его цены идёт в оплату ремонта
actions.scrap = (u, { item }) => {
  const n = u.inv.findIndex(x => x.id === item); if (n < 0) fail('Телефон не найден');
  const [i] = u.inv.splice(n, 1), gain = Math.round(worth(i, u.day) * 0.3 / 100) * 100;
  u.parts = (u.parts || 0) + gain; log(u, `Разобрал ${model(i.model).name}: запчасти на ${gain} ₽`, 0);
};
// аксессуары: стоят 2,5% цены модели, поднимают цену телефона на 4%
actions.accessory = (u, { item, kind }) => {
  const i = u.inv.find(x => x.id === item) || fail('Телефон не найден');
  const names = { case: 'Чехол', glass: 'Стекло', box: 'Коробка' };
  if (!Object.hasOwn(names, kind)) fail('Нет такого аксессуара');
  if (i.acc?.includes(kind)) fail('Уже есть');
  const cost = Math.max(100, Math.round(model(i.model).price * 0.025 / 100) * 100);
  if (u.balance < cost) fail('Не хватает денег');
  u.balance -= cost; (i.acc ||= []).push(kind); log(u, `${names[kind]} для ${model(i.model).name}`, -cost);
};
// сброс аккаунта: всё с нуля, не чаще раза в сутки
actions.resetMe = u => {
  if (u.resetDay === today()) fail('Сбросить аккаунт можно раз в сутки');
  db.lots = db.lots.filter(l => l.seller !== u.id);
  for (const l of db.lots) if (l.bid?.by === u.id) delete l.bid;
  // роль, премиум, оценки и ежедневный подарок остаются, чтобы сброс нельзя было использовать для накрутки
  const keep = ['id', 'name', 'code', 'role', 'premium', 'ratings', 'bonusDay', 'streak'];
  for (const k of Object.keys(u)) if (!keep.includes(k)) delete u[k];
  Object.assign(u, { balance: 50000, xp: 0, level: 1, deals: 0, profit: 0, inv: [], history: [], resetDay: today() });
  prepare(u);
  return 'Аккаунт сброшен';
};
actions.repay = u => {
  const sum = Math.min(u.balance, u.debt || 0); if (!sum) fail('Нечем гасить');
  u.balance -= sum; u.debt -= sum; if (!u.debt) u.debtDays = 0; log(u, 'Погашение кредита', -sum);
};
// коллекция: награда за 5 разных моделей одного бренда
function album(u) {
  u.album = [...new Set([...(u.album || []), ...u.inv.map(i => i.model)])];
  const n = {};
  for (const id of u.album) { const b = model(id)?.brand; if (b && b !== 'Авито') n[b] = (n[b] || 0) + 1; }
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([brand, have]) => ({ brand, have, got: (u.albumGot || []).includes(brand) }));
}
actions.albumClaim = (u, { brand }) => {
  const a = album(u).find(x => x.brand === brand);
  if (!a || a.have < 5 || a.got) fail('Награда пока недоступна');
  (u.albumGot ??= []).push(brand); u.balance += 10000; log(u, `Коллекция ${brand}`, 10000);
};
actions.nyGift = u => {
  if (!holiday()) fail('Праздники закончились');
  if (u.nyDay === today()) fail('Коробка уже открыта. Приходи завтра.');
  u.nyDay = today(); const sum = 1000 * (1 + Math.floor(Math.random() * 10));
  u.balance += sum; log(u, 'Новогодняя коробка', sum);
  return `🎄 В коробке ${sum} ₽`;
};
const board = u => ({
  ny: holiday() ? { open: u.nyDay !== today() } : null,
  event: eventOf(u.day).text, loan: 50000 * u.level, album: album(u),
  quests: QUESTS.map(([id, name, need, pay]) => ({ id, name, need, pay, have: Math.min(need, quests(u).n[id] || 0), got: quests(u).got.includes(id) })),
  orders: orders(u).map(o => ({ ...o, fit: u.inv.filter(i => fits(i, o)).map(i => ({ id: i.id, name: model(i.model).name, price: Math.round(worth(i, u.day) * 1.2 / 100) * 100 })) })),
  guide: u.deals ? null : [['buy', 'Купи телефон на Авито'], ['repair', 'Отремонтируй его в «Ремонте»'], ['sell', 'Выстави в «Мои тел.» и продай']].map(([k, t]) => ({ t, done: !!u.ever?.[k] })),
});

const wbPrice = (m, day) => Math.round(market(m, 'Новый', day) * 1.12 * (eventOf(day).wb || 1) / 100) * 100;
function state(u) {
  const role = roleOf(u);
  return {
    role, roles: ROLES, business: BUSINESS, board: board(u),
    defectNames: Object.fromEntries(Object.entries(DEFECTS).map(([k, d]) => [k, d.name])), warehouseCost: 50000 + Math.floor((u.warehouseCap - 10) / 10) * 35000,
    staffPrices: { seller:25000, wage:500, manager:90000, managerWage:1800 },
    staff: role && role !== 'tester' ? {
      players: Object.values(db.users).map(p => ({ id: p.id, name: p.name, balance: p.balance, role: roleOf(p) })),
      log: role === 'junior' ? [] : (db.adminLog || []).slice(0, 30),
    } : null,
    me: { ...u, used: used(u), bonusReady: u.bonusDay !== today(), bonusPct: Math.round(staffBonus(u) * 100), chats: Object.fromEntries(Object.entries(u.chats).map(([k, { limit, ...c }]) => [k, c])), haggle: undefined, pending: undefined, warehouseCost: 50000 + Math.floor((u.warehouseCap - 10) / 10) * 35000, staffCount:u.staff.length, inv: u.inv.map(i => ({ ...i, value: worth(i, u.day), fixes: (i.defects || []).map(k => ({ key: k, cost: fixCost(model(i.model), k) })) })) },
    buyback:specialOffers(u,'buyback'), auctions:specialOffers(u,'auction'), storePrice:250000+u.stores.length*175000, shop: shopOffers(u), wb: onSale().map(m => ({ model: m.id, price: wbPrice(m, u.day) })), myRating: rating(u),
    lots: db.lots.map(l => ({ id: l.id, price: l.price, model: l.item.model, cond: l.item.cond,
      mine: l.seller === u.id, seller: db.users[l.seller].name, rating: rating(db.users[l.seller]), ref: worth(l.item, u.day), defects: l.item.defects || [], bid: l.seller === u.id && l.bid ? { price: l.bid.price, name: db.users[l.bid.by]?.name } : null, myBid: l.bid?.by === u.id ? l.bid.price : null, offer: l.seller === u.id && l.offer ? { type: l.offer.type, price: l.offer.price } : null })),
    top: Object.values(db.users).sort((a, b) => b.profit - a.profit).slice(0, 20).map(x => ({ name: x.name, profit: x.profit })),
    catalog: catalog.map(m => ({ ...m, photo: fs.statSync(path.join(IMG, m.id + '.jpg'), { throwIfNoEntry: false })?.mtimeMs | 0 })),
  };
}

const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type }); res.end(body); };

http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && url === '/') return send(res, 200, fs.readFileSync(path.join(__dirname, 'index.html')), 'text/html; charset=utf-8');
  const img = url.match(/^\/img\/([a-z0-9-]+)\.jpg$/);
  if (req.method === 'GET' && img) {
    return fs.readFile(path.join(IMG, img[1] + '.jpg'), (e, d) => e ? send(res, 404, '') : send(res, 200, d, 'image/jpeg'));
  }
  const avitoImg = url.match(/^\/avito\/([a-z0-9-]+)\.jpg$/);
  if (req.method === 'GET' && avitoImg) {
    const generated = avitoImg[1].match(/^avito-phone-(\d{3})$/);
    const imageName = generated ? String(((Number(generated[1]) - 1) % 240) + 1).padStart(3, '0') : avitoImg[1];
    return fs.readFile(path.join(AVITO, imageName + '.jpg'), (e, d) => e ? send(res, 404, '') : send(res, 200, d, 'image/jpeg'));
  }
  const wall = url.match(/^\/wall\/([1-4])\.jpg$/);
  if (req.method === 'GET' && wall) return send(res, 200, fs.readFileSync(path.join(__dirname, 'wall', wall[1] + '.jpg')), 'image/jpeg');
  if (req.method !== 'POST' || url !== '/api') return send(res, 404, '');
  let raw = '';
  req.on('data', c => { raw += c; if (raw.length > 4e5) req.destroy(); });
  req.on('end', async () => {
    try {
      const { initData = '', action, data = {}, opId } = JSON.parse(raw);
      const tg = auth(String(initData));
      if (!tg) return send(res, 401, JSON.stringify({ error: 'Открой игру через Telegram' }));
      const id = String(tg.id);
      const u = Object.hasOwn(db.users, id) ? db.users[id] : (db.users[id] = { id, name: String(tg.first_name || 'Игрок').slice(0, 40), balance: 50000, xp: 0, level: 1, deals: 0, profit: 0, inv: [], history: [] });
      prepare(u); u.seen = Date.now(); tick();
      let note;
      if (action !== 'state') {
        if (!Object.hasOwn(actions, action)) fail('Неизвестное действие');
        const key = id + ':' + opId;
        if (!opId) fail('Нет opId');
        if (!Object.hasOwn(db.ops, key)) { note = actions[action](u, data); db.ops[key] = Date.now(); }
        for (const k in db.ops) if (Date.now() - db.ops[k] > 864e5) delete db.ops[k];
      }
      const p = u.pending; delete u.pending;
      if (p) { // ответ нейросетью, если она настроена
        const c = u.chats[p.key], said = await chat.rephrase(c, p.text, p.draft);
        const m = c.msgs.findLast(x => !x.me && x.text === p.draft); if (m) m.text = said;
      }
      save();
      send(res, 200, JSON.stringify({ ...state(u), note }));
    } catch (e) {
      if (!e.user) console.error(e);
      send(res, 400, JSON.stringify({ error: e.user ? e.message : 'Ошибка сервера' }));
    }
  });
}).listen(PORT, () => console.log(`PHONE TYCOON на порту ${PORT}, игроков в базе: ${Object.keys(db.users).length}, владелец ${OWNER ? 'задан' : 'не задан'}`));

// Бот: отвечает на сообщения кнопкой запуска мини-аппа. Нужна переменная WEBAPP_URL (https-адрес игры)
const APP_URL = process.env.WEBAPP_URL || '';
const tgApi = (method, body) => fetch(`https://api.telegram.org/bot${TOKEN}/${method}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  signal: AbortSignal.timeout(40000),
}).then(r => r.json()).then(j => { if (!j.ok) throw new Error(method + ': ' + j.description); return j.result; });

async function bot() {
  if (!TOKEN) return console.log('Бот выключен: нет BOT_TOKEN');
  if (!APP_URL.startsWith('https://')) console.log('Задай WEBAPP_URL, чтобы у бота появилась кнопка «Играть»');
  else await tgApi('setChatMenuButton', { menu_button: { type: 'web_app', text: 'Играть', web_app: { url: APP_URL } } }).catch(e => console.error(e.message));
  const hook = await tgApi('getWebhookInfo', {}).catch(() => null);
  if (hook?.url) { console.log('Отключаю старый webhook на ' + new URL(hook.url).host); await tgApi('deleteWebhook', {}).catch(e => console.error(e.message)); }
  let offset = 0;
  for (;;) {
    try {
      for (const up of await tgApi('getUpdates', { offset, timeout: 30, allowed_updates: ['message'] })) {
        offset = up.update_id + 1;
        const chat = up.message?.chat;
        if (chat?.type !== 'private') continue;
        await tgApi('sendMessage', APP_URL.startsWith('https://')
          ? { chat_id: chat.id, text: 'PHONE TYCOON 📱 Покупай, продавай, богатей.', reply_markup: { inline_keyboard: [[{ text: '🎮 Играть', web_app: { url: APP_URL } }]] } }
          : { chat_id: chat.id, text: 'Игра настраивается, загляни чуть позже.' }).catch(e => console.error(e.message));
      }
    } catch (e) { console.error(e.message); await new Promise(r => setTimeout(r, 5000)); }
  }
}
bot();
setInterval(() => { tick(); save(); }, 60000);
