// Бренд | год | модель:базовая цена (игровые ₽)
const RAW = `
Apple|2020|iPhone 12:22000;iPhone 12 Pro:28000
Apple|2021|iPhone 13:30000;iPhone 13 Pro Max:48000
Apple|2022|iPhone 14:40000;iPhone 14 Pro:55000
Apple|2023|iPhone 15:55000;iPhone 15 Pro Max:85000
Apple|2024|iPhone 16:65000;iPhone 16 Pro:90000;iPhone 16 Pro Max:105000
Samsung|2022|Galaxy S22:24000;Galaxy Z Flip4:28000
Samsung|2023|Galaxy S23:35000;Galaxy S23 Ultra:55000;Galaxy A54:20000;Galaxy Z Fold5:70000
Samsung|2024|Galaxy S24:50000;Galaxy S24 Ultra:80000;Galaxy A55:25000;Galaxy Z Flip6:60000;Galaxy Z Fold6:105000
Xiaomi|2023|Xiaomi 13:32000;Xiaomi 13T Pro:35000
Xiaomi|2024|Xiaomi 14:48000;Xiaomi 14 Ultra:75000;Xiaomi 14T Pro:45000
Redmi|2023|Redmi 12:9000;Redmi Note 12:11000;Redmi Note 12 Pro:16000
Redmi|2024|Redmi Note 13:14000;Redmi Note 13 Pro+:25000;Redmi 13C:8000;Redmi A3:6000
POCO|2023|POCO F5:23000;POCO X5 Pro:18000
POCO|2024|POCO F6:28000;POCO F6 Pro:35000;POCO X6 Pro:24000;POCO M6 Pro:15000
Google Pixel|2022|Pixel 7:22000;Pixel 7 Pro:30000
Google Pixel|2023|Pixel 8:35000;Pixel 8 Pro:48000
Google Pixel|2024|Pixel 9:55000;Pixel 9 Pro XL:80000
OnePlus|2023|OnePlus 11:32000;OnePlus Open:75000
OnePlus|2024|OnePlus 12:52000;OnePlus 12R:35000;OnePlus Nord 4:28000
Huawei|2022|Mate 50 Pro:40000
Huawei|2023|P60 Pro:48000;Mate 60 Pro:60000
Huawei|2024|Pura 70 Ultra:80000
Honor|2023|Honor 90:22000;Magic5 Pro:42000
Honor|2024|Honor 200 Pro:35000;Magic6 Pro:60000;Honor X9b:20000
OPPO|2023|Find N3:80000;Reno10 Pro:25000
OPPO|2024|Find X7 Ultra:70000;Reno12 Pro:30000
Vivo|2023|Vivo X90 Pro:45000;Vivo V29:22000
Vivo|2024|Vivo X100 Pro:65000;Vivo V30:25000
Realme|2023|Realme 11 Pro+:21000;Realme C55:10000
Realme|2024|Realme GT 6:35000;Realme 12 Pro+:27000
Nothing|2022|Phone (1):16000
Nothing|2023|Phone (2):28000
Nothing|2024|Phone (2a):22000
Motorola|2023|Edge 40:22000;Razr 40 Ultra:45000
Motorola|2024|Edge 50 Pro:30000;Moto G84:14000
Sony|2023|Xperia 1 V:55000;Xperia 5 V:45000
Sony|2024|Xperia 1 VI:80000
ASUS|2023|ROG Phone 7:48000;Zenfone 10:40000
ASUS|2024|ROG Phone 8 Pro:75000
ZTE|2024|Nubia Z60 Ultra:45000
Apple|2022|iPhone 14 Plus:44000
Apple|2024|iPhone 16 Plus:75000
Samsung|2024|Galaxy S24+:62000
Google Pixel|2024|Pixel 8a:30000
Meizu|2023|Meizu 20 Pro:35000
Tecno|2023|Phantom V Fold:45000
Infinix|2024|GT 20 Pro:20000
OnePlus|2021|OnePlus 9:20000
Google Pixel|2019|Pixel 4:9000
Samsung|2020|Galaxy A71:11000
Xiaomi|2023|Xiaomi 13 Ultra:55000
Motorola|2024|Razr 50:45000
Samsung|2022|Galaxy S22 Ultra:38000
Apple|2019|iPhone 11 Pro:18000
Samsung|2021|Galaxy S21 Ultra:28000
Google Pixel|2021|Pixel 6 Pro:20000
Tecno|2024|Phantom V Fold2:60000
Apple|2018|iPhone XR:12000
Samsung|2020|Galaxy Note20 Ultra:25000
Xiaomi|2021|Mi 11 Ultra:30000
OnePlus|2022|OnePlus 10 Pro:28000
Huawei|2021|P50 Pro:35000
Motorola|2023|Edge 40 Neo:18000
Redmi|2023|Redmi K70:30000
Vivo|2024|Vivo X Fold3 Pro:110000
OPPO|2024|Reno11 Pro:28000
Infinix|2024|Note 40 Pro:18000
Redmi|2024|Redmi Note 14 Pro+:30000
Tecno|2024|Pova 6:16000
Samsung|2025|Galaxy S25:65000
Xiaomi|2024|Xiaomi 14 Civi:35000
Google Pixel|2023|Pixel Fold:80000
Honor|2024|Magic V3:110000
OPPO|2023|Find N3 Flip:55000
Motorola|2024|Edge 50 Ultra:48000
`;

const catalog = [];
for (const line of RAW.trim().split('\n')) {
  const [brand, year, list] = line.split('|');
  for (const item of list.split(';')) {
    const [name, price] = item.split(':');
    const id = `${brand} ${name}`.toLowerCase().replace(/\+/g, ' plus').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    catalog.push({ id, brand, name, year: +year, price: +price });
  }
}

// Дополнительные модели Авито: всего на Авито должно быть 329 моделей, WB — 79.
// Модели на фото из папки avito (001..240), по порядку: бренд|модель|год
const PHOTOS = 'Apple|iPhone 7|2016;Apple|iPhone 7 Plus|2016;Apple|iPhone 7|2016;Apple|iPhone 7 Plus|2016;Apple|iPhone X|2017;Apple|iPhone XS Max|2018;Apple|iPhone XR|2018;Apple|iPhone 11|2019;Apple|iPhone 11 Pro|2019;Apple|iPhone 11 Pro|2019;Apple|iPhone 12 Pro|2020;Apple|iPhone 12 Pro Max|2020;Apple|iPhone 12|2020;Apple|iPhone 13 mini|2021;Apple|iPhone 13|2021;Apple|iPhone 13 Pro|2021;Apple|iPhone 13 Pro|2021;Apple|iPhone 13|2021;Apple|iPhone 14 Pro|2022;Apple|iPhone 14 Pro|2022;Apple|iPhone 14 Pro|2022;Apple|iPhone 14 Pro Max|2022;Apple|iPhone 14 Pro|2022;Apple|iPhone 14 Pro|2022;Apple|iPhone 14 Pro Max|2022;Apple|iPhone 14 Pro Max|2022;Apple|iPhone 14 Pro|2022;Apple|iPhone 15|2023;Apple|iPhone 15|2023;Apple|iPhone 15 Pro|2023;Apple|iPhone 15 Pro|2023;Apple|iPhone 16|2024;Apple|iPhone 16|2024;Apple|iPhone 16 Pro|2024;Apple|iPhone 16 Pro Max|2024;Apple|iPhone Air|2025;Apple|iPhone 17 Pro|2025;Apple|iPhone 17 Pro|2025;Apple|iPhone 16e|2025;Apple|iPhone 17 Pro|2025;Apple|iPhone 17 Pro|2025;Samsung|Galaxy S10|2019;Samsung|Galaxy S23|2023;Samsung|Galaxy S23+|2023;Samsung|Galaxy S23 Ultra|2023;Samsung|Galaxy S24+|2024;Samsung|Galaxy S24|2024;Samsung|Galaxy S24 Ultra|2024;Samsung|Galaxy S25|2025;Samsung|Galaxy S25+|2025;Samsung|Galaxy S25 Ultra|2025;Samsung|Galaxy S25 Edge|2025;Samsung|Galaxy S25|2025;Samsung|Galaxy Z Fold7|2025;Samsung|Galaxy Z Flip7|2025;Samsung|Galaxy Z Flip7 FE|2025;Samsung|Galaxy Z Fold3|2021;Samsung|Galaxy Z Flip3|2021;Samsung|Galaxy Z Flip5|2023;Xiaomi|Mi 9|2019;Xiaomi|Mi 10|2020;Xiaomi|Mi 10T|2020;Xiaomi|Mi 11|2021;Xiaomi|Xiaomi 12|2021;Xiaomi|Xiaomi 12 Pro|2021;Xiaomi|Xiaomi 14 Ultra|2024;Redmi|Redmi Note 10|2021;POCO|POCO X3|2020;POCO|POCO F3|2021;Redmi|Redmi Note 12 Pro+|2023;Redmi|Redmi Note 13 Pro|2024;Redmi|Redmi Note 13|2024;Redmi|Redmi Note 12 Pro|2023;POCO|POCO X3|2020;POCO|POCO F5|2023;Xiaomi|Xiaomi 13 Lite|2023;Xiaomi|Mi 9|2019;Xiaomi|Mi 10|2020;Xiaomi|Mi 11T|2021;Xiaomi|Mi 11|2021;Xiaomi|Xiaomi 12|2021;Xiaomi|Xiaomi 12|2021;Xiaomi|Xiaomi 13|2023;Xiaomi|Xiaomi 13 Pro|2023;Xiaomi|Xiaomi 14|2024;Xiaomi|Xiaomi 14 Ultra|2024;Redmi|Redmi Note 11 Pro|2022;Redmi|Redmi Note 12 Pro+|2023;Redmi|Redmi Note 13|2024;Redmi|Redmi Note 13 Pro|2024;Redmi|Redmi Note 13 Pro+|2024;Google Pixel|Pixel 6|2021;Google Pixel|Pixel 6 Pro|2021;Google Pixel|Pixel 7 Pro|2022;Google Pixel|Pixel 8|2023;Google Pixel|Pixel 8 Pro|2023;Google Pixel|Pixel 8a|2024;Google Pixel|Pixel 9|2024;Google Pixel|Pixel 9 Pro XL|2024;Google Pixel|Pixel 9 Pro|2024;Google Pixel|Pixel 9 Pro Fold|2024;Google Pixel|Pixel 9a|2025;Google Pixel|Pixel 9 Pro|2024;Google Pixel|Pixel 9 Pro XL|2024;Google Pixel|Pixel 9 Pro|2024;Google Pixel|Pixel 9 Pro Fold|2024;Google Pixel|Pixel 9 Pro Fold|2024;OnePlus|OnePlus 5|2017;OnePlus|OnePlus 5T|2017;OnePlus|OnePlus 6|2018;OnePlus|OnePlus 6T|2018;OnePlus|OnePlus 7|2019;OnePlus|OnePlus 7 Pro|2019;OnePlus|OnePlus 7 Pro|2019;OnePlus|OnePlus 7T|2019;OnePlus|OnePlus 7T Pro|2019;OnePlus|OnePlus 7T Pro McLaren|2019;OnePlus|OnePlus 8|2020;OnePlus|OnePlus 8 Pro|2020;OnePlus|OnePlus 8T|2020;OnePlus|OnePlus 9|2021;OnePlus|OnePlus 9 Pro|2021;OnePlus|OnePlus 9R|2021;OnePlus|OnePlus 9RT|2021;OnePlus|OnePlus 10 Pro|2022;OnePlus|OnePlus 10T|2022;OnePlus|OnePlus 11|2023;OnePlus|OnePlus 11R|2023;OnePlus|OnePlus 12|2024;OnePlus|OnePlus 12R|2024;OnePlus|OnePlus 13|2024;OnePlus|OnePlus 13s|2025;OnePlus|OnePlus 15T|2026;OnePlus|OnePlus 13T|2025;OnePlus|OnePlus Nord CE 2|2022;OnePlus|OnePlus Nord CE 2 Lite|2022;OnePlus|OnePlus Nord N20 SE|2022;OnePlus|OnePlus Nord 2T|2022;Honor|Honor 50|2021;Honor|Honor 50 Lite|2021;Honor|Honor 60|2021;Honor|Honor 60|2021;Honor|Honor X8|2022;Honor|Honor 70|2022;Honor|Honor 80|2022;Honor|Honor 80 Pro|2022;Honor|Honor Magic4 Pro|2022;Honor|Honor X9|2022;Honor|Honor 80 Pro|2022;Honor|Honor 80|2022;Honor|Honor 80 SE|2022;Honor|Honor Magic5 Lite|2023;Honor|Honor X7a|2023;Honor|Honor 90|2023;Honor|Honor 90 Lite|2023;Honor|Honor 90 GT|2023;Honor|Honor 90|2023;Honor|Honor 200|2024;Honor|Honor 200|2024;Honor|Honor 200 Lite|2024;Honor|Honor 200 Smart|2024;Honor|Honor Magic6 Pro|2024;Honor|Honor X9b|2023;Honor|Honor 300|2024;Honor|Honor 400 Lite|2025;Honor|Honor 400|2025;Honor|Honor X9c|2024;Honor|Honor Magic7 Pro|2024;Honor|Honor Magic7 RSR|2024;Honor|Honor Magic7|2024;Honor|Honor Magic6 RSR|2024;Honor|Honor 300|2024;Honor|Honor 400 Pro|2025;Honor|Honor Magic V2|2023;Honor|Honor Magic V2 RSR|2024;Honor|Honor Magic5 Pro|2023;Honor|Honor Magic6 Pro|2024;Honor|Honor Magic5|2023;Honor|Honor Magic V2|2023;Honor|Honor Magic V2|2023;Honor|Honor X9c|2024;Honor|Honor Magic8 Pro|2025;Honor|Honor Magic V5|2025;Honor|Honor 400|2025;Honor|Honor 400 Lite|2025;Honor|Honor X9c|2024;Honor|Honor X8c|2025;Honor|Honor X6c|2025;Honor|Honor X5b|2024;Honor|Honor X9b|2023;Honor|Honor X7b|2024;Honor|Honor X7c|2024;Honor|Honor X5c Plus|2025;Honor|Honor X9c Smart|2024;OPPO|Reno11 Pro|2024;OPPO|Reno11 Pro|2024;OPPO|Reno11 F|2024;OPPO|Reno12 Pro|2024;OPPO|Reno12 Pro|2024;OPPO|Reno12 F|2024;OPPO|Find X8|2024;OPPO|Find X8 Pro|2024;OPPO|Reno13 F|2025;OPPO|Reno13|2025;OPPO|Reno5 A|2021;OPPO|Reno6|2021;OPPO|Reno5 Pro|2020;OPPO|Reno6|2021;OPPO|Reno7|2022;OPPO|Reno7 Pro|2022;OPPO|Reno7|2022;OPPO|Reno7|2022;OPPO|Reno8|2022;OPPO|Reno8 Pro|2022;OPPO|Reno8 T|2023;OPPO|Reno8 T 5G|2023;OPPO|Reno9|2022;OPPO|Reno9 Pro|2022;OPPO|Reno9 Pro+|2022;OPPO|Reno10 Pro|2023;OPPO|Reno10|2023;OPPO|Reno10 Pro+|2023;OPPO|Reno11|2024;OPPO|Reno11 Pro|2024;OPPO|Reno11 F|2024;OPPO|Reno12|2024;OPPO|Reno12 Pro|2024;OPPO|Reno12 F|2024;OPPO|Find X7|2024;OPPO|Find X7 Ultra|2024;OPPO|Find N3 Flip|2023;OPPO|Find X6 Pro|2023;OPPO|Find X5 Pro|2022;OPPO|Find X7 Ultra|2024;OPPO|Find X8s|2025;OPPO|Find X8 Pro|2024;OPPO|Find X8|2024;OPPO|Find X5 Pro|2022;OPPO|Find X5|2022;OPPO|Find X3 Pro|2021'.split(';').map(x => x.split('|'));
// Цены моделей с фото Авито: своя цена у каждой модели
const PRICES = Object.fromEntries('iPhone 17 Pro:125000;Pixel 6 Pro:20000;OnePlus 9:16000;iPhone 7:5000;iPhone 7 Plus:7000;iPhone X:11000;iPhone XS Max:15000;iPhone 11:18000;iPhone 12 Pro Max:35000;iPhone 13 mini:25000;iPhone 13 Pro:40000;iPhone 14 Pro Max:65000;iPhone 15 Pro:72000;iPhone Air:85000;iPhone 16e:48000;Galaxy S10:10000;Galaxy S23+:42000;Galaxy S25+:70000;Galaxy S25 Ultra:95000;Galaxy S25 Edge:75000;Galaxy Z Fold7:140000;Galaxy Z Flip7:80000;Galaxy Z Flip7 FE:60000;Galaxy Z Fold3:35000;Galaxy Z Flip3:18000;Galaxy Z Flip5:40000;Mi 9:7000;Mi 10:11000;Mi 10T:12000;Mi 11:16000;Xiaomi 12:20000;Xiaomi 12 Pro:27000;Redmi Note 10:7000;POCO X3:8000;POCO F3:13000;Redmi Note 12 Pro+:19000;Redmi Note 13 Pro:20000;Xiaomi 13 Lite:18000;Mi 11T:15000;Xiaomi 13 Pro:45000;Redmi Note 11 Pro:12000;Pixel 6:15000;Pixel 9 Pro:70000;Pixel 9 Pro Fold:110000;Pixel 9a:38000;OnePlus 5:4000;OnePlus 5T:5000;OnePlus 6:6000;OnePlus 6T:7000;OnePlus 7:8000;OnePlus 7 Pro:11000;OnePlus 7T:10000;OnePlus 7T Pro:13000;OnePlus 7T Pro McLaren:18000;OnePlus 8:12000;OnePlus 8 Pro:17000;OnePlus 8T:14000;OnePlus 9 Pro:22000;OnePlus 9R:16000;OnePlus 9RT:18000;OnePlus 10T:25000;OnePlus 11R:28000;OnePlus 13:65000;OnePlus 13s:48000;OnePlus 13T:50000;OnePlus 15T:60000;OnePlus Nord CE 2:11000;OnePlus Nord CE 2 Lite:9000;OnePlus Nord N20 SE:7000;OnePlus Nord 2T:13000;Honor 50:13000;Honor 50 Lite:9000;Honor 60:14000;Honor X8:9000;Honor 70:16000;Honor 80:18000;Honor 80 Pro:24000;Honor Magic4 Pro:28000;Honor X9:11000;Honor 80 SE:15000;Honor Magic5 Lite:15000;Honor X7a:8000;Honor 90 Lite:13000;Honor 90 GT:25000;Honor 200:28000;Honor 200 Lite:17000;Honor 200 Smart:13000;Honor Magic6 Pro:60000;Honor 300:30000;Honor 400 Lite:18000;Honor 400:32000;Honor X9c:22000;Honor Magic7 Pro:70000;Honor Magic7 RSR:90000;Honor Magic7:55000;Honor Magic6 RSR:80000;Honor 400 Pro:45000;Honor Magic V2:65000;Honor Magic V2 RSR:95000;Honor Magic5 Pro:42000;Honor Magic5:32000;Honor Magic8 Pro:80000;Honor Magic V5:110000;Honor X8c:17000;Honor X6c:10000;Honor X5b:7000;Honor X7b:11000;Honor X7c:12000;Honor X5c Plus:8000;Honor X9c Smart:16000;Reno11 F:20000;Reno12 F:21000;Find X8:55000;Find X8 Pro:75000;Reno13 F:24000;Reno13:35000;Reno5 A:10000;Reno6:13000;Reno5 Pro:14000;Reno7:15000;Reno7 Pro:20000;Reno8:18000;Reno8 Pro:25000;Reno8 T:14000;Reno8 T 5G:16000;Reno9:19000;Reno9 Pro:24000;Reno9 Pro+:28000;Reno10:22000;Reno10 Pro+:32000;Reno11:26000;Reno12:28000;Find X7:50000;Find X6 Pro:48000;Find X5 Pro:30000;Find X8s:52000;Find X5:22000;Find X3 Pro:20000'.split(';').map(x => x.split(':')));
const priceOf = (brand, name) => +PRICES[name] || catalog.find(m => !m.avitoImage && m.brand === brand && m.name === name)?.price || 20000;
for (let i = 1; i <= 287; i++) {
  const n = String(i).padStart(3, '0');
  const [brand, name, year] = PHOTOS[(i - 1) % 240];
  catalog.push({ id: `avito-phone-${n}`, brand, name, year: +year, price: priceOf(brand, name), avitoImage: String(((i - 1) % 240) + 1).padStart(3, '0') });
}
// Модели из прошлой версии: не продаются, но могут лежать у игроков, поэтому должны оставаться в каталоге
for (const [brand, year, name, price] of [
  ['Apple', 2025, 'iPhone 17', 85000], ['Apple', 2025, 'iPhone 17 Pro', 125000], ['Apple', 2025, 'iPhone 17 Pro Max', 145000],
  ['Apple', 2026, 'iPhone 18 Pro', 155000], ['Apple', 2026, 'iPhone 18 Pro Max', 185000],
  ...[['3050', 2021, 18000], ['3060', 2021, 26000], ['4060', 2023, 32000], ['4070', 2023, 58000], ['4080', 2022, 105000], ['5060', 2025, 42000], ['5070', 2025, 78000], ['5080', 2025, 145000], ['5090', 2025, 260000]]
    .map(([n, y, p]) => ['NVIDIA', y, 'GeForce RTX ' + n, p]),
]) {
  const id = `${brand} ${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  if (!catalog.some(m => m.id === id)) catalog.push({ id, brand, name, year, price });
}

module.exports = catalog;
