// Расширенные автоматические сценарии: продавец, фото, пагинация, отзывы, корзина и checkout, поддержка, admin.
// Перед запуском стартуйте сервер (npm start), затем: npm run test:features
const sharp = require('sharp');

const BASE = process.env.BASE_URL || 'http://localhost:3000/api';

async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const isFd = typeof FormData !== 'undefined' && body instanceof FormData;
  if (isFd) delete headers['Content-Type'];
  const r = await fetch(BASE + path, { method, headers, body: body ? (isFd ? body : JSON.stringify(body)) : undefined });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}

(async () => {
  const results = [];
  const check = (name, got, expected) => results.push({ name, got, expected, ok: expected.includes(got) });
  const stamp = Date.now();
  const sellerEmail = `feat-seller${stamp}@mail.com`;
  const buyerEmail = `feat-buyer${stamp}@mail.com`;
  const buyer2Email = `feat-buyer2${stamp}@mail.com`;

  // Регистрация с ролями
  let r = await call('POST', '/register', { name: 'Feat Seller', email: sellerEmail, password: 'secret1', role: 'seller' });
  check('1. Регистрация продавца дает роль seller', r.status === 201 && r.data.role === 'seller' ? 1 : r.status, [1]);
  r = await call('POST', '/register', { name: 'Feat Buyer', email: buyerEmail, password: 'secret1', role: 'admin' });
  check('2. Роль admin из запроса становится customer', r.data.role === 'customer' ? 1 : 0, [1]);
  const buyerId = r.data.id;
  await call('POST', '/register', { name: 'Feat Buyer2', email: buyer2Email, password: 'secret1' });

  const sellerToken = (await call('POST', '/login', { email: sellerEmail, password: 'secret1' })).data.token;
  const buyerToken = (await call('POST', '/login', { email: buyerEmail, password: 'secret1' })).data.token;
  const buyer2Token = (await call('POST', '/login', { email: buyer2Email, password: 'secret1' })).data.token;
  const adminToken = (await call('POST', '/login', { email: process.env.ADMIN_EMAIL || 'admin@shop.kz', password: process.env.ADMIN_PASSWORD || 'Admin123!' })).data.token;

  // Товар продавца с фотографией через multipart
  const image = await sharp({ create: { width: 320, height: 200, channels: 3, background: '#3366ff' } }).png().toBuffer();
  const fd = new FormData();
  fd.append('data', JSON.stringify({
    name: { kk: 'Тест тауары', ru: 'Тестовый товар', en: 'Feature product' },
    description: { kk: 'Тест тауарының ұзын сипаттамасы осында.', ru: 'Здесь длинное описание тестового товара.', en: 'Long description of the feature product here.' },
    price: 777, stock: 5, category: 'phones'
  }));
  fd.append('images', new Blob([image], { type: 'image/png' }), 'product.png');
  r = await call('POST', '/products', fd, sellerToken);
  const featureProductId = r.data && r.data._id;
  check('3. Продавец создает товар с фото (multipart)', r.status === 201 && r.data.images.length === 1 ? 1 : r.status, [1]);

  // Пагинация каталога
  r = await call('GET', '/products?page=1&limit=2');
  check('4. Каталог постранично: items, total, pages', r.status === 200 && Array.isArray(r.data.items) && r.data.items.length === 2 && r.data.total >= 9 ? 1 : 0, [1]);

  // Корзина и незаполненный профиль блокируют checkout
  await call('PUT', '/me/profile', { phone: '+77010000001', city: 'Almaty', address: 'Abay 1' }, buyerToken);
  await call('PUT', `/cart/items/${featureProductId}`, { quantity: 1 }, buyer2Token);
  r = await call('POST', '/checkout', {}, buyer2Token);
  check('5. Checkout без профиля доставки: 422 profile.incomplete', r.status, [422]);
  await call('PUT', '/me/profile', { phone: '+77010000002', city: 'Astana', address: 'Esil 2' }, buyer2Token);

  // Отзыв без покупки запрещен
  r = await call('POST', `/products/${featureProductId}/reviews`, { rating: 5, text: 'Too early' }, buyer2Token);
  check('6. Отзыв без покупки: 403', r.status, [403]);

  // Параллельный oversell на последний товар
  r = await call('POST', '/products', {
    name: { kk: 'Соңғы тауар', ru: 'Последний товар', en: 'Last item' },
    description: { kk: 'Соңғы тауардың ұзын сипаттамасы осында.', ru: 'Здесь длинное описание последнего товара.', en: 'Long description of the last item here.' },
    price: 100, stock: 1, category: 'phones'
  }, adminToken);
  const lastProductId = r.data._id;
  await call('DELETE', '/cart', null, buyerToken);
  await call('DELETE', '/cart', null, buyer2Token);
  await call('PUT', `/cart/items/${lastProductId}`, { quantity: 1 }, buyerToken);
  await call('PUT', `/cart/items/${lastProductId}`, { quantity: 1 }, buyer2Token);
  const settled = await Promise.all([
    call('POST', '/checkout', {}, buyerToken),
    call('POST', '/checkout', {}, buyer2Token)
  ]);
  const wins = settled.filter((x) => x.status === 201).length;
  r = await call('GET', `/products/${lastProductId}`);
  check('7. Oversell: ровно один checkout успешен, остаток 0', wins === 1 && r.data.stock === 0 ? 1 : 0, [1]);
  await call('DELETE', '/cart', null, buyerToken);
  await call('DELETE', '/cart', null, buyer2Token);

  // Покупка, отзыв один раз, checkout с купоном
  await call('POST', '/orders', { productId: featureProductId, quantity: 1 }, buyerToken);
  r = await call('POST', `/products/${featureProductId}/reviews`, { rating: 5, text: 'Works well' }, buyerToken);
  check('8a. Покупатель оставляет отзыв', r.status, [201]);
  r = await call('POST', `/products/${featureProductId}/reviews`, { rating: 4, text: 'Second' }, buyerToken);
  check('8b. Второй отзыв того же покупателя: 409', r.status, [409]);

  const couponCode = 'FEAT' + stamp;
  await call('POST', '/coupons', { code: couponCode, discount: 10 }, adminToken);
  const customers = (await call('GET', '/customers', null, adminToken)).data;
  const buyerCustomer = customers.find((c) => c.userId === buyerId);
  await call('POST', `/customers/${buyerCustomer.id}/coupons`, { code: couponCode }, adminToken);
  await call('PUT', `/cart/items/${featureProductId}`, { quantity: 2 }, buyerToken);
  r = await call('POST', '/checkout', { couponCode }, buyerToken);
  check('8c. Checkout с купоном: скидка 10% от суммы', r.status === 201 && Math.abs(r.data.discount - 155.4) < 0.01 ? 1 : r.status, [1]);

  // Поддержка: изоляция тредов и ответ администратора
  r = await call('POST', '/support/messages', { text: 'Need help from features test' }, buyerToken);
  check('9a. Пользователь пишет в поддержку', r.status, [201]);
  r = await call('GET', '/support/messages', null, buyer2Token);
  check('9b. Другой пользователь не видит чужой тред', r.data.items.length === 0 ? 1 : 0, [1]);
  const threads = (await call('GET', '/admin/support/threads', null, adminToken)).data;
  const thread = Array.isArray(threads) ? threads.find((t) => t.userId === buyerId) : null;
  r = await call('POST', `/admin/support/threads/${buyerId}/messages`, { text: 'Admin reply from features test' }, adminToken);
  check('9c. Администратор отвечает в тред', r.status === 201 && Boolean(thread) ? 1 : r.status, [1]);

  // Администраторские маршруты закрыты для покупателей
  r = await call('GET', '/admin/users', null, buyerToken);
  check('10a. Покупатель не получает список пользователей: 403', r.status, [403]);
  r = await call('GET', '/admin/stats', null, adminToken);
  check('10b. Администратор получает статистику', r.status === 200 && r.data.counts.users >= 3 ? 1 : r.status, [1]);

  await call('DELETE', `/products/${featureProductId}`, null, adminToken);
  await call('DELETE', `/products/${lastProductId}`, null, adminToken);

  results.forEach((x) => console.log(`${x.ok ? 'OK  ' : 'FAIL'} ${x.name}: получено ${x.got}, ожидалось ${x.expected.join(' или ')}`));
  process.exit(results.every((x) => x.ok) ? 0 : 1);
})().catch((e) => { console.error('Сервер недоступен:', e.message); process.exit(1); });
