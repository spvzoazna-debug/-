// PHONE TYCOON, этап 1. Без зависимостей: node server.js
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const catalog = require('./catalog');
const chat = require('./chat');
const TOKEN = process.env.BOT_TOKEN || '';
const DEV = process.env.DEV === '1';           // только для локальной проверки
const PORT = process.env.PORT || 3000;
const DB = path.join(__dirname, 'db.json'), IMG = path.join(__dirname, 'img');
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
const market = (m, cond, day = 1) => {
  const h = crypto.createHash('md5').update(m.id + ':' + day).digest()[0];
  return Math.round(m.price * CONDITIONS[cond] * (0.92 + h / 255 * 0.16) / 100) * 100;
};
const CITIES = ['Москва', 'Санкт-Петербург', 'Екатеринбург', 'Казань', 'Новосибирск'];
const SELLERS = ['DreamTech', 'TechMarket', 'Артём', 'МобиДом', 'Даша', 'Гаджет Плюс', 'Руслан', 'Марина', 'Телефоныч', 'Игорь', 'Алина', 'SmartPoint'];
function shopOffers(u) {
  const names = Object.keys(CONDITIONS), h = x => crypto.createHash('md5').update(x + ':' + u.day).digest();
  return onSale().filter(m => !u.bought.includes(m.id)).map(m => {
    const d = h('shop' + m.id), cond = names[d[0] % names.length];
    const k = 0.82 + d[1] / 255 * 0.36; // продавцы просят по-разному: бывают выгодные
    const defects = breakage(`${m.id}:${u.day}`, cond, m);
    const ref = worth({ model: m.id, cond, defects }, u.day), price = Math.round(ref * k / 100) * 100;
    const seller = SELLERS[d[3] % SELLERS.length], city = CITIES[d[4] % CITIES.length];
    return { model: m.id, cond, defects, price, ref, isNew: d[2] < 50, seller, city, stars: (4 + d[5] % 11 / 10).toFixed(1), reviews: 5 + d[6] + d[7] % 90, km: (5 + d[8] % 90) / 10 };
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
const worth = (item, day) => Math.round(market(model(item.model), item.cond, day) * (item.defects || []).reduce((s, k) => s * (1 - DEFECTS[k].drop), 1) / 100) * 100;
const fixCost = (m, key) => Math.max(300, Math.round(m.price * DEFECTS[key].fix / 100) * 100);
// Поломки б/у телефона: одинаковы в пределах игрового дня
function breakage(seed, cond, m) {
  if (cond === 'Новый') return [];
  const d = crypto.createHash('md5').update('def:' + seed).digest(), keys = Object.keys(DEFECTS);
  if (d[0] > 115) return [];
  if (m.category === 'gpu') return ['dead']; // у видеокарты нет экрана, динамиков и камеры
  const list = [keys[d[1] % keys.length]];
  if (d[2] < 50 && list[0] !== 'dead') { const k = keys[d[3] % 4]; if (k !== list[0]) list.push(k); }
  return list;
}

// В продаже только телефоны с фото (видеокартам хватает значка). Остальные остаются в каталоге, чтобы не пропали уже купленные телефоны
const onSale = () => catalog.filter(m => m.category === 'gpu' || fs.existsSync(path.join(IMG, m.id + '.jpg')));

// Предложения скупки и аукциона обновляются по игровому дню
function specialOffers(u, kind) {
  const count = kind === 'buyback' ? 6 : 4;
  return onSale().sort((a,b) => {
    const ha = crypto.createHash('md5').update(`${kind}:${u.id}:${u.day}:${a.id}`).digest().readUInt32BE(0);
    const hb = crypto.createHash('md5').update(`${kind}:${u.id}:${u.day}:${b.id}`).digest().readUInt32BE(0);
    return ha-hb;
  }).slice(0,count).map((m,i) => {
    const cond = kind === 'buyback' ? ['Хорошее','Отличное','Как новый'][i%3] : ['Отличное','Как новый','Новый'][i%3];
    const defects = kind === 'buyback' ? breakage(`${u.id}:${u.day}:${m.id}`, cond, m) : [];
    const ref = worth({ model: m.id, cond, defects }, u.day);
    const factor = kind === 'buyback' ? 0.62 + i*0.025 : 0.88 + i*0.035;
    return { id:`${kind}-${u.day}-${i}`, model:m.id, cond, defects, ref, price:Math.round(ref*factor/100)*100 };
  });
}
// Заполняет поля у старых и новых игроков
const prepare = u => {
  u.parcels ??= []; u.biz ??= {}; u.slept ??= 0; u.day ??= 1; u.bought ??= []; u.ratings ??= {}; u.canRate ??= [];
  u.chats ??= {}; u.staff ??= []; u.warehouseCap ??= 10; u.stores ??= []; u.transfers ??= [];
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

const log = (u, text, sum) => { u.history.unshift({ t: Date.now(), text, sum }); u.history.length = Math.min(u.history.length, 100); };
const fail = msg => { throw Object.assign(new Error(msg), { user: true }); };
const xp = (u, n) => { u.xp += n; u.level = 1 + Math.floor(Math.sqrt(u.xp / 100)); };

// NPC-покупатели: чем выше цена к рынку, тем реже приходят
function visit(lot, boost = 1) {
  if (lot.offer) return;
  const seller = prepare(db.users[lot.seller]);
  const ref = worth(lot.item, seller.day), ratio = lot.price / ref;
  const chance = ratio < .85 ? .7 : ratio <= 1.05 ? .3 : ratio <= 1.25 ? .08 : .01;
  if (Math.random() > 1 - (1 - chance) ** boost) return;
  const [type, lo, hi] = [['Торопливый', .93, 1.02], ['Экономный', .75, .9], ['Богатый', 1, 1.15], ['Коллекционер', .95, 1.2], ['Обычный', .85, 1.03]][Math.floor(Math.random() * 5)];
  lot.offer = { type, price: Math.round(Math.min(lot.price, ref * rnd(lo, hi)) / 100) * 100, max: ref * hi };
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
  seller.balance += price; seller.deals++; seller.profit += profit; xp(seller, 20);
  seller.revenue = (seller.revenue || 0) + price; seller.tradeProfit = (seller.tradeProfit || 0) + profit;
  log(seller, `Продал ${model(lot.item.model).name}`, price);
  db.lots.splice(db.lots.indexOf(lot), 1);
}

const actions = {
  fav(u, { key }) {
    key = String(key || ''); if (!/^(shop|lot):[a-z0-9-]{1,80}$/.test(key)) fail('Нет такого объявления');
    u.favs ??= [];
    u.favs = u.favs.includes(key) ? u.favs.filter(k => k !== key) : [key, ...u.favs].slice(0, 100);
  },
  sendTicket(u, { text }) {
    text = String(text || '').trim().slice(0, 500);
    if (!text) fail('Напиши сообщение');
    if (Date.now() - (u.ticketAt || 0) < 60000) fail('Подожди минуту перед следующим сообщением');
    u.ticketAt = Date.now(); (db.tickets ??= []).unshift({ t: Date.now(), id: u.id, name: u.name, text }); db.tickets.length = Math.min(db.tickets.length, 100);
    return 'Сообщение отправлено';
  },
  buyShop(u, { model: id }) {
    const o = shopOffers(u).find(x => x.model === id) || fail('Нет такого товара');
    if (u.inv.length + u.parcels.length + u.transfers.length >= u.warehouseCap) fail('Склад заполнен. Расширь его или освободи место.');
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
    if (u.inv.length + u.parcels.length + u.transfers.length >= u.warehouseCap) fail('Склад заполнен. Расширь его или освободи место.');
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
    if (u.inv.length + u.parcels.length + u.transfers.length >= u.warehouseCap) fail('Склад заполнен. Расширь его или освободи место.');
    u.balance -= real; u.parcels.push({ id: uid(), model: id, cond: 'Новый', paid: real });
    xp(u, 10); log(u, `Заказ на ВБ: ${m.name}`, -real);
    return 'Заказ оформлен. Придёт после сна.';
  },
  buyBiz(u, { key }) {
    const b = Object.hasOwn(BUSINESS, key) ? BUSINESS[key] : fail('Нет такого бизнеса');
    const lvl = u.biz[key] || 0, cost = b.price * (lvl + 1);
    if (lvl >= 5) fail('Уже максимальный уровень');
    if (u.balance < cost) fail('Не хватает денег');
    u.balance -= cost; u.biz[key] = lvl + 1; xp(u, 50); log(u, `${lvl ? 'Улучшил' : 'Купил'}: ${b.name}`, -cost);
  },
  chatOpen(u, { model: id, lot }) {
    const key = lot ? 's:' + lot : `b:${id}:${u.day}`;
    if (u.chats[key]) return;
    let chat;
    if (lot) {
      const l = db.lots.find(x => x.id === lot && x.seller === u.id) || fail('Объявление не найдено');
      if (!l.offer) fail('Покупателя уже нет');
      chat = { side: 'buyer', lot, model: l.item.model, name: `${l.offer.type} покупатель`, price: l.offer.price, limit: Math.round(Math.max(l.offer.price, l.offer.max) / 100) * 100, cond: l.item.cond,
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
      if (!l?.offer) { c.closed = true; return 'Покупатель уже ушёл'; }
    }
    const before = { price: c.price, tries: c.tries };
    const res = chat.answer(c, text, (c.defects || []).map(k => DEFECTS[k].name.toLowerCase()).join(', '));
    if (res.deal && offer) {
      if (u.balance < res.deal || u.inv.length + u.parcels.length + u.transfers.length >= u.warehouseCap) { Object.assign(c, before); fail(u.balance < res.deal ? 'Не хватает денег' : 'Склад заполнен'); }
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
    if (buyer.balance < sum || buyer.inv.length + buyer.parcels.length + (buyer.transfers || []).length >= buyer.warehouseCap) return 'У покупателя нет денег или места. Предложение снято';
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
    return 'Починил';
  },
  repairItem(u, { item }) {
    const i = u.inv.find(x => x.id === item) || fail('Телефон не найден');
    const order = ['Плохое','Удовлетворительное','Хорошее','Отличное','Как новый','Новый'];
    const at = order.indexOf(i.cond);
    if (at < 0 || at >= order.length-1) fail('Этот телефон уже в идеальном состоянии');
    const cost = Math.max(500, Math.round(model(i.model).price * 0.06 / 100) * 100);
    if (u.balance < cost) fail('Не хватает денег на ремонт');
    u.balance -= cost; i.cond = order[at+1]; log(u, `Ремонт ${model(i.model).name}: ${i.cond}`, -cost); xp(u, 8);
    return `Ремонт завершён. Новое состояние: ${i.cond}`;
  },
  buybackItem(u, { offer }) {
    const o = specialOffers(u,'buyback').find(x=>x.id===offer) || fail('Предложение уже закончилось');
    if (u.inv.length + u.parcels.length + u.transfers.length >= u.warehouseCap) fail('Склад заполнен. Расширь его.');
    if (u.balance < o.price) fail('Не хватает денег');
    u.balance -= o.price; u.inv.push({ id:uid(), model:o.model, cond:o.cond, defects:[...o.defects], paid:o.price });
    log(u, `Скупка: ${model(o.model).name}`, -o.price); xp(u, 12);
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
  transport(u, { item, city }) {
    const cities = ['Москва', 'Санкт-Петербург', 'Екатеринбург', 'Казань', 'Новосибирск'];
    if (!cities.includes(city)) fail('Выбери город назначения');
    const i = u.inv.findIndex(x => x.id === item);
    if (i < 0) fail('Товар не найден на складе');
    const product = u.inv.splice(i, 1)[0];
    u.transfers.push({ ...product, destination: city, days: 1, sentAt: u.day });
    log(u, `Отправлен товар в ${city}: ${model(product.model).name}`, 0);
    return `Товар отправлен в ${city}. Доставка займёт один игровой день.`;
  },
  expandWarehouse(u) {
    const cost = 50000 + Math.floor((u.warehouseCap-10)/10)*35000;
    if(u.balance<cost) fail('Не хватает денег на расширение');
    u.balance-=cost; u.warehouseCap+=10; log(u,`Склад расширен до ${u.warehouseCap} мест`,-cost); xp(u,20);
  },
  buyAuction(u, { id }) {
    const o=specialOffers(u,'auction').find(x=>x.id===id) || fail('Аукционный лот завершён');
    if(u.inv.length+u.parcels.length+u.transfers.length>=u.warehouseCap) fail('Склад заполнен. Расширь его.');
    if(u.balance<o.price) fail('Не хватает денег');
    u.balance-=o.price; u.inv.push({id:uid(),model:o.model,cond:o.cond,paid:o.price});
    log(u,`Аукцион: ${model(o.model).name}`,-o.price); xp(u,18);
    return 'Лот выигран и добавлен на склад';
  },
  buyStore(u) {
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
    fs.mkdirSync(IMG, { recursive: true }); fs.writeFileSync(path.join(IMG, m.id + '.jpg'), buf);
    fs.rmSync(path.join(IMG, `scene-${m.id}.jpg`), { force: true }); // старая сцена больше не подходит audit(u, `фото: ${m.name}`);
    return 'Фото сохранено';
  },
  sleep(u) {
    const got = u.parcels.length; u.inv.push(...u.parcels.splice(0));
    const delivered = u.transfers.filter(x => x.days <= 1);
    u.transfers = u.transfers.filter(x => x.days > 1).map(x => ({ ...x, days: x.days - 1 }));
    for (const x of delivered) { const { destination, days, sentAt, ...item } = x; item.city = destination; u.inv.push(item); log(u, `Доставка завершена: ${model(item.model).name} в ${destination}`, 0); }
    const food = Math.min(u.balance, 300);
    u.day++; u.bought = []; u.balance -= food; log(u, `День ${u.day}: еда и жильё`, -food);
    let came = 0;
    const wages = u.staff.reduce((s,x)=>s+x.wage,0);
    const payroll = Math.min(u.balance,wages); if(payroll){u.balance-=payroll;log(u,'Зарплата сотрудникам',-payroll);}
    const baseIncome = Object.entries(u.biz).reduce((s, [k, l]) => s + BUSINESS[k].income * l, 0);
    const income = Math.round(baseIncome * (1 + u.staff.length*0.05)) + u.stores.length*18000;
    if (income) { u.balance += income; u.profit += income; log(u, 'Доход с бизнесов', income); }
    for (const lot of db.lots.filter(l => l.seller === u.id)) {
      const had = lot.offer; lot.offer = null; visit(lot, 3); lot.checked = Date.now();
      if (lot.offer) came++; else lot.offer = had;
    }
    return `Наступил день ${u.day}. Новых предложений: ${came}` + (got ? `. Посылок получено: ${got}` : '') + (income ? `. Бизнес принёс ${income} ₽` : '');
  },
  transfer(u, { to, sum }) {
    sum = Number(sum);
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

const wbPrice = (m, day) => Math.round(market(m, 'Новый', day) * 1.12 / 100) * 100;
function state(u) {
  const role = roleOf(u);
  return {
    role, roles: ROLES, business: BUSINESS,
    defectNames: Object.fromEntries(Object.entries(DEFECTS).map(([k, d]) => [k, d.name])), warehouseCost: 50000 + Math.floor((u.warehouseCap - 10) / 10) * 35000,
    staffPrices: { seller:25000, wage:500, manager:90000, managerWage:1800 },
    staff: role && role !== 'tester' ? {
      players: Object.values(db.users).map(p => ({ id: p.id, name: p.name, balance: p.balance, role: roleOf(p) })),
      log: role === 'junior' ? [] : (db.adminLog || []).slice(0, 30),
      tickets: role === 'junior' ? [] : (db.tickets || []).slice(0, 30),
    } : null,
    me: { ...u, chats: Object.fromEntries(Object.entries(u.chats).map(([k, { limit, ...c }]) => [k, c])), haggle: undefined, pending: undefined, warehouseCost: 50000 + Math.floor((u.warehouseCap - 10) / 10) * 35000, staffCount:u.staff.length, inv: u.inv.map(i => ({ ...i, value: worth(i, u.day), fixes: (i.defects || []).map(k => ({ key: k, cost: fixCost(model(i.model), k) })) })) },
    buyback:specialOffers(u,'buyback'), auctions:specialOffers(u,'auction'), storePrice:250000+u.stores.length*175000, shop: shopOffers(u), wb: onSale().map(m => ({ model: m.id, price: wbPrice(m, u.day) })), myRating: rating(u),
    lots: db.lots.map(l => ({ id: l.id, price: l.price, model: l.item.model, cond: l.item.cond,
      mine: l.seller === u.id, seller: db.users[l.seller].name, rating: rating(db.users[l.seller]), ref: worth(l.item, u.day), defects: l.item.defects || [], bid: l.seller === u.id && l.bid ? { price: l.bid.price, name: db.users[l.bid.by]?.name } : null, myBid: l.bid?.by === u.id ? l.bid.price : null, offer: l.seller === u.id && l.offer ? { type: l.offer.type, price: l.offer.price } : null })),
    prices: onSale().map(m => ({ model: m.id, price: market(m, 'Новый', u.day), prev: u.day > 1 ? market(m, 'Новый', u.day - 1) : 0 })),
    top: Object.values(db.users).sort((a, b) => b.profit - a.profit).slice(0, 20).map(x => ({ name: x.name, profit: x.profit })),
    catalog: catalog.map(m => ({ ...m, photo: fs.statSync(path.join(IMG, m.id + '.jpg'), { throwIfNoEntry: false })?.mtimeMs | 0, scene: fs.existsSync(path.join(IMG, `scene-${m.id}.jpg`)) })),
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
      prepare(u); tick();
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
