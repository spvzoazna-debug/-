// Переписка с продавцами и покупателями. Цену и сделку всегда решает этот код.
// Если заданы AI_URL, AI_KEY и AI_MODEL (API в формате OpenAI), нейросеть пересказывает ответ своими словами.
const pick = a => a[Math.floor(Math.random() * a.length)];
const rub = n => n.toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ₽';

// «15000», «15 000», «15к», «15,5 тыс»
function priceFrom(text) {
  const m = text.toLowerCase().match(/(\d{1,3}(?: \d{3})+|\d+(?:[.,]\d+)?)\s*(тыс|т\.р|косар|к(?![а-яё]))?/);
  if (!m) return null;
  const n = Math.round(parseFloat(m[1].replace(/ /g, '').replace(',', '.')) * (m[2] ? 1000 : 1));
  return n >= 100 && n <= 1e7 ? n : null; // мелкие числа это модель телефона, а не цена
}
const word = (text, list) => new RegExp(`(^|[^а-яёa-z])(${list})([^а-яёa-z]|$)`, 'i').test(text);
const agrees = t => !/(^|\s)не(\s|$)/i.test(t) && !t.includes('?') && word(t, 'беру|договорились|согласен|согласна|по рукам|идет|идёт|давай так|продаю|забирай|ок|окей');

const SAY = {
  hello: ['Привет! Да, ещё продаю', 'Здравствуйте, актуально 👍', 'Дарова, да, в наличии', 'Добрый день! Что интересует?'],
  state: (cond, flaws) => flaws ? pick([`Честно скажу: ${flaws}. В остальном состояние «${cond}»`, `Есть нюанс, ${flaws}`, `Состояние «${cond}», но ${flaws}. Поэтому и дешевле`])
    : pick([`Состояние «${cond}», всё работает`, `Всё ок, «${cond}». Пользовался аккуратно`, `Ничего не сломано, состояние «${cond}»`]),
  discount: p => pick([`Ну смотря сколько. Сейчас прошу ${rub(p)}`, `Называй свою цену, а так ${rub(p)}`, `Торг есть, но без фанатизма. Пока ${rub(p)}`]),
  other: p => pick([`Так что, берёшь? Цена ${rub(p)}`, `Не понял тебя 🤔 Напиши цену цифрами`, `Давай по делу: сколько даёшь?`, `Мне ещё пишут, так что решай. ${rub(p)}`]),
  rude: ['Полегче, я так не общаюсь', 'Без грубостей, пожалуйста', 'Ещё раз так напишешь, и до свидания'],
  counterSell: p => pick([`Не, маловато. Отдам за ${rub(p)}`, `Ты чего 😅 Давай ${rub(p)}`, `За столько не отдам. ${rub(p)}, и забирай`, `Могу скинуть до ${rub(p)}`]),
  counterBuy: p => pick([`Дороговато. Могу дать ${rub(p)}`, `Эх, бюджет не тот. ${rub(p)}?`, `Давай встретимся на ${rub(p)}`, `Накину, но только до ${rub(p)}`]),
  deal: p => pick([`По рукам! ${rub(p)} 🤝`, `Ладно, уговорил. ${rub(p)}`, `Договорились, ${rub(p)}. Приятно иметь дело`, `Окей, ${rub(p)}, твоя взяла`]),
  bye: ['Всё, мне это не интересно. Удачи', 'Не, так не пойдёт. Пока 👋', 'Ясно, только время теряем. Всего доброго'],
};
const RUDE = /(^|[^а-яё])(бля|сука|хуй|хуё|пизд|еба|ёб|нахуй|долбо|мудак|лох)/i;

// chat.side: 'seller' (я покупаю) или 'buyer' (я продаю). Возвращает { reply, deal?, end? }
function answer(chat, text, flaws) {
  const selling = chat.side === 'buyer', price = priceFrom(text);
  if (RUDE.test(text)) return ++chat.rude >= 2 ? { reply: pick(SAY.bye), end: true } : { reply: pick(SAY.rude) };
  if (price) {
    const ok = selling ? price <= chat.limit : price >= chat.limit;
    if (ok) {
      const sum = selling ? price : Math.min(price, chat.price);
      return { reply: SAY.deal(sum), deal: sum };
    }
    const silly = selling ? price > chat.limit * 1.35 : price < chat.limit * 0.7;
    chat.tries += silly ? 2 : 1;
    if (chat.tries >= 6) return { reply: pick(SAY.bye), end: true };
    const mid = Math.round((chat.price + price) / 200) * 100;
    chat.price = selling ? Math.max(chat.price, Math.min(chat.limit, mid)) : Math.min(chat.price, Math.max(chat.limit, mid));
    return { reply: (selling ? SAY.counterBuy : SAY.counterSell)(chat.price) };
  }
  if (agrees(text)) return { reply: SAY.deal(chat.price), deal: chat.price };
  if (word(text, 'привет|здравствуйте|здарова|дарова|салам|добрый|ку|хай')) return { reply: pick(SAY.hello) };
  if (/состоян|сломан|работает|экран|динамик|батаре|аккум|камер|царап|дефект/i.test(text)) return { reply: selling ? pick(['Главное, чтобы работал как в объявлении', 'Беру как есть, если по цене сойдёмся']) : SAY.state(chat.cond, flaws) };
  if (/скин|торг|уступ|дешев|дорог|сколько|цена|почем|почём/i.test(text)) return { reply: SAY.discount(chat.price) };
  return { reply: SAY.other(chat.price) };
}

const numbers = s => (s.replace(/(\d)[\s  ](?=\d{3})/g, '$1').match(/\d{3,}/g) || []).sort().join();
async function rephrase(chat, userText, draft) {
  const { AI_URL, AI_KEY, AI_MODEL } = process.env;
  if (!AI_URL || !AI_KEY || !AI_MODEL) return draft;
  try {
    const r = await fetch(AI_URL, {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + AI_KEY },
      body: JSON.stringify({ model: AI_MODEL, max_tokens: 150, temperature: 1, messages: [
        { role: 'system', content: `Это игра про перекуп телефонов. Ты ${chat.side === 'buyer' ? 'покупатель' : 'продавец'} в личной переписке, пишешь коротко и живо, по-русски, без мата. Перескажи черновик ответа своими словами с учётом сообщения собеседника. Не меняй решение, цены и суммы, ничего не добавляй от себя. Черновик: «${draft}»` },
        { role: 'user', content: userText },
      ] }),
    });
    const out = (await r.json()).choices?.[0]?.message?.content?.trim();
    return out && out.length <= 300 && numbers(out) === numbers(draft) ? out : draft;
  } catch (e) { console.error('AI:', e.message); return draft; }
}
module.exports = { answer, rephrase, priceFrom };
