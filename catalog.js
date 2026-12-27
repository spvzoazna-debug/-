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
for (let i = 1; i <= 287; i++) {
  const n = String(i).padStart(3, '0');
  catalog.push({ id: `avito-phone-${n}`, brand: 'Авито', name: `Смартфон ${n}`, year: 2024, price: 8000 + (i % 25) * 2500, avitoImage: String(((i - 1) % 240) + 1).padStart(3, '0') });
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
