// Расширенные автоматические сценарии: продавец, фото, пагинация, отзывы, корзина и checkout, поддержка, admin.
// Перед запуском стартуйте сервер (npm start), затем: npm run test:features
const sharp = require('sharp');

const BASE = process.env.BASE_URL || 'http://localhost:3000/api';

async function call(method, path, body, token, extraHeaders = {}) {
  const headers = { 'Content-Type': 'application/json', ...extraHeaders };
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

  // Резерв последнего товара: второй покупатель не может добавить его в корзину (T17)
  r = await call('POST', '/products', {
    name: { kk: 'Соңғы тауар', ru: 'Последний товар', en: 'Last item' },
    description: { kk: 'Соңғы тауардың ұзын сипаттамасы осында.', ru: 'Здесь длинное описание последнего товара.', en: 'Long description of the last item here.' },
    price: 100, stock: 1, category: 'phones'
  }, adminToken);
  const lastProductId = r.data._id;
  await call('DELETE', '/cart', null, buyerToken);
  await call('DELETE', '/cart', null, buyer2Token);
  const firstPut = await call('PUT', `/cart/items/${lastProductId}`, { quantity: 1 }, buyerToken);
  const secondPut = await call('PUT', `/cart/items/${lastProductId}`, { quantity: 1 }, buyer2Token);
  const firstCheckout = await call('POST', '/checkout', {}, buyerToken);
  r = await call('GET', `/products/${lastProductId}`);
  check('7. Резерв последнего товара: второй PUT 409, checkout первого успешен, остаток 0', firstPut.status === 200 && secondPut.status === 409 && firstCheckout.status === 201 && r.data.stock === 0 ? 1 : 0, [1]);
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

  // Избранное: добавление, список, удаление
  r = await call('PUT', `/favorites/${featureProductId}`, {}, buyerToken);
  check('9d. Добавление в избранное', r.status, [200]);
  r = await call('GET', '/favorites', null, buyerToken);
  check('9e. Список избранного содержит товар', Array.isArray(r.data) && r.data.some((f) => f.productId === featureProductId) ? 1 : 0, [1]);
  await call('DELETE', `/favorites/${featureProductId}`, null, buyerToken);
  r = await call('GET', '/favorites', null, buyerToken);
  check('9f. После удаления избранное пусто по товару', Array.isArray(r.data) && !r.data.some((f) => f.productId === featureProductId) ? 1 : 0, [1]);

  // Рекомендации: вместе покупали и похожие товары (T11)
  const mkProduct = async (suffix, price, brand, specs) => {
    const created = await call('POST', '/products', {
      name: { kk: 'Ұқсас тауар ' + suffix, ru: 'Похожий товар ' + suffix, en: 'Similar product ' + suffix },
      description: { kk: 'Ұқсас тауардың ұзын сипаттамасы осында болады.', ru: 'Здесь находится длинное описание похожего товара.', en: 'Long description of the similar product goes here.' },
      price, stock: 10, category: 'phones', brand, specs
    }, adminToken);
    return created.data._id;
  };
  const productA = await mkProduct('A', 100, 'BrandX', { ram: '8 GB' });
  const productB = await mkProduct('B', 200, 'Other', { ram: '16 GB' });
  const productC = await mkProduct('C', 110, 'BrandX', { ram: '8 GB' });
  await call('PUT', `/cart/items/${productA}`, { quantity: 1 }, buyerToken);
  await call('PUT', `/cart/items/${productB}`, { quantity: 1 }, buyerToken);
  await call('POST', '/checkout', {}, buyerToken);
  r = await call('GET', `/products/${productA}/related`);
  check('11. Рекомендации: together содержит купленный вместе товар, similar непуст', r.status === 200 && Array.isArray(r.data.together) && r.data.together.some((p) => p._id === productB) && Array.isArray(r.data.similar) && r.data.similar.length > 0 ? 1 : 0, [1]);

  // Вопросы о товаре: покупатель спрашивает, продавец отвечает, администратор удаляет (T12)
  r = await call('POST', `/products/${featureProductId}/questions`, { question: 'Есть ли гарантия на товар?' }, buyerToken);
  const questionId = r.data && r.data.id;
  check('12a. Покупатель задает вопрос о товаре', r.status, [201]);
  r = await call('PUT', `/questions/${questionId}/answer`, { answer: 'Гарантия 12 месяцев.' }, buyer2Token);
  check('12b. Чужой пользователь не может ответить на вопрос', r.status, [403]);
  r = await call('PUT', `/questions/${questionId}/answer`, { answer: 'Гарантия 12 месяцев.' }, sellerToken);
  check('12c. Продавец товара отвечает на вопрос', r.status === 200 && r.data.status === 'answered' ? 1 : r.status, [1]);
  r = await call('GET', `/products/${featureProductId}/questions`);
  check('12d. Список вопросов содержит ответ', Array.isArray(r.data.items) && r.data.items.some((q) => q.id === questionId && q.answer) ? 1 : 0, [1]);
  r = await call('DELETE', `/questions/${questionId}`, null, adminToken);
  check('12e. Администратор удаляет вопрос', r.status, [204]);

  // Статусный автомат заказов и отмена с возвратом остатка (T13)
  await call('DELETE', '/cart', null, buyer2Token);
  await call('PUT', `/cart/items/${productA}`, { quantity: 1 }, buyer2Token);
  const stockBeforeCancel = (await call('GET', `/products/${productA}`)).data.stock;
  const cancelOrderRes = await call('POST', '/checkout', {}, buyer2Token);
  const cancelOrderId = cancelOrderRes.data.id;
  r = await call('POST', `/orders/${cancelOrderId}/cancel`, {}, buyer2Token);
  const stockAfterCancel = (await call('GET', `/products/${productA}`)).data.stock;
  r = await call('POST', `/orders/${cancelOrderId}/cancel`, {}, buyer2Token);
  const stockAfterSecondCancel = (await call('GET', `/products/${productA}`)).data.stock;
  check('13a. Отмена возвращает остаток один раз, вторая отмена идемпотентна', stockAfterCancel === stockBeforeCancel && stockAfterSecondCancel === stockBeforeCancel && r.data.status === 'cancelled' ? 1 : 0, [1]);

  const flowOrder = await call('POST', '/orders', { productId: productA, quantity: 1 }, buyerToken);
  const flowOrderId = flowOrder.data.id;
  const skipPaid = await call('PUT', `/orders/${flowOrderId}/status`, { status: 'shipped' }, adminToken);
  const toPaid = await call('PUT', `/orders/${flowOrderId}/status`, { status: 'paid' }, adminToken);
  const toShipped = await call('PUT', `/orders/${flowOrderId}/status`, { status: 'shipped' }, adminToken);
  const cancelShipped = await call('POST', `/orders/${flowOrderId}/cancel`, {}, buyerToken);
  const toDelivered = await call('PUT', `/orders/${flowOrderId}/status`, { status: 'delivered' }, adminToken);
  const backFromDelivered = await call('PUT', `/orders/${flowOrderId}/status`, { status: 'paid' }, adminToken);
  r = await call('GET', `/orders/${flowOrderId}`, null, buyerToken);
  check('13b. Автомат статусов: пропуск шага 409, отмена после shipped 409, доставлен терминален, история ведется', skipPaid.status === 409 && toPaid.status === 200 && toShipped.status === 200 && cancelShipped.status === 409 && toDelivered.status === 200 && backFromDelivered.status === 409 && r.data.history.length >= 4 ? 1 : 0, [1]);

  // Правила купонов: минимальная сумма, фиксированная скидка, списание внутри транзакции (T14)
  const minCouponCode = 'MIN' + stamp;
  await call('POST', '/coupons', { code: minCouponCode, discount: 10, type: 'percent', minTotal: 100000 }, adminToken);
  const customersNow = (await call('GET', '/customers', null, adminToken)).data;
  const buyerCustomerNow = customersNow.find((c) => c.userId === buyerId);
  await call('POST', `/customers/${buyerCustomerNow.id}/coupons`, { code: minCouponCode }, adminToken);
  await call('DELETE', '/cart', null, buyerToken);
  await call('PUT', `/cart/items/${productA}`, { quantity: 1 }, buyerToken);
  r = await call('GET', `/cart?couponCode=${minCouponCode}`, null, buyerToken);
  check('14a. Купон с минимальной суммой выше суммы корзины отклоняется', r.status, [400]);

  const fixedCouponCode = 'FIX' + stamp;
  await call('POST', '/coupons', { code: fixedCouponCode, discount: 30, type: 'fixed' }, adminToken);
  await call('POST', `/customers/${buyerCustomerNow.id}/coupons`, { code: fixedCouponCode }, adminToken);
  r = await call('POST', '/checkout', { couponCode: fixedCouponCode }, buyerToken);
  check('14b. Фиксированный купон дает скидку 30 и списывается при оформлении', r.status === 201 && Number(r.data.discount) === 30 && Number(r.data.total) === 70 ? 1 : r.status, [1]);
  const customersAfterFixed = (await call('GET', '/customers', null, adminToken)).data;
  const buyerAfterFixed = customersAfterFixed.find((c) => c.userId === buyerId);
  check('14c. После оформления купон больше не назначен покупателю', buyerAfterFixed && !(buyerAfterFixed.coupons || []).some((k) => k.code === fixedCouponCode) ? 1 : 0, [1]);

  // Платежи: идемпотентность и webhook (T15)
  const productP = await mkProduct('P', 100, 'PayBrand', {});
  const payOrder = await call('POST', '/orders', { productId: productP, quantity: 1 }, buyerToken);
  const payOrderId = payOrder.data.id;
  r = await call('POST', `/orders/${payOrderId}/pay`, { provider: 'demo', simulate: 'success' }, buyerToken);
  check('15a. Оплата без Idempotency-Key запрещена', r.status, [400]);
  const payKey = 'paykey-' + stamp + '-1';
  r = await call('POST', `/orders/${payOrderId}/pay`, { provider: 'demo', simulate: 'success' }, buyerToken, { 'Idempotency-Key': payKey });
  const firstPaymentId = r.data.payment && r.data.payment.id;
  const firstPayStatus = r.status;
  r = await call('POST', `/orders/${payOrderId}/pay`, { provider: 'demo', simulate: 'success' }, buyerToken, { 'Idempotency-Key': payKey });
  check('15b. Повторная оплата с тем же ключом возвращает тот же платеж', firstPayStatus === 201 && r.status === 200 && r.data.payment.id === firstPaymentId && r.data.payment.status === 'paid' ? 1 : 0, [1]);

  const webhookOrder = await call('POST', '/orders', { productId: productP, quantity: 1 }, buyerToken);
  const webhookOrderId = webhookOrder.data.id;
  const pendingPay = await call('POST', `/orders/${webhookOrderId}/pay`, { provider: 'demo', simulate: 'pending' }, buyerToken, { 'Idempotency-Key': 'paykey-' + stamp + '-2' });
  const externalId = pendingPay.data.payment && pendingPay.data.payment.external_id;
  const crypto = require('crypto');
  const webhookSecret = process.env.PAYMENT_WEBHOOK_SECRET || 'demo-webhook-secret';
  const webhookBody = JSON.stringify({ id: 'evt-' + stamp, type: 'payment.succeeded', externalId });
  const badSig = crypto.createHmac('sha256', webhookSecret).update(webhookBody).digest('hex').slice(0, 10) + 'badbadbad1';
  const webhookCall = async (signature) => {
    const wr = await fetch(BASE + '/payments/webhook/demo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-signature': signature },
      body: webhookBody
    });
    return { status: wr.status, data: await wr.json().catch(() => null) };
  };
  const badWebhook = await webhookCall(badSig);
  const goodSig = crypto.createHmac('sha256', webhookSecret).update(webhookBody).digest('hex');
  const goodWebhook = await webhookCall(goodSig);
  const replayWebhook = await webhookCall(goodSig);
  const webhookOrderNow = await call('GET', `/orders/${webhookOrderId}`, null, buyerToken);
  check('15c. Webhook: плохая подпись 401, валидный оплачивает заказ, повтор дедуплицируется', badWebhook.status === 401 && goodWebhook.status === 200 && replayWebhook.data && replayWebhook.data.duplicate === true && webhookOrderNow.data.status === 'paid' ? 1 : 0, [1]);

  // Резерв корзины на TTL: доступный остаток для гостей и второго покупателя (T17)
  const productR = await mkProduct('R', 100, 'ReserveBrand', {});
  const reserveProduct = await call('GET', `/products/${productR}`);
  // mkProduct создает остаток 10; уменьшаем отдельным товаром с остатком 1 для проверки именно резерва
  const lastOne = await call('POST', '/products', {
    name: { kk: 'Бір дана', ru: 'Один штука', en: 'One piece' },
    description: { kk: 'Бір дана тауардың ұзын сипаттамасы осында.', ru: 'Здесь длинное описание товара в единственном экземпляре.', en: 'Long description of the single item product here.' },
    price: 100, stock: 1, category: 'phones'
  }, adminToken);
  const oneId = lastOne.data._id;
  await call('DELETE', '/cart', null, buyerToken);
  await call('DELETE', '/cart', null, buyer2Token);
  const putA = await call('PUT', `/cart/items/${oneId}`, { quantity: 1 }, buyerToken);
  const putB = await call('PUT', `/cart/items/${oneId}`, { quantity: 1 }, buyer2Token);
  const availView = await call('GET', `/products/${oneId}`);
  check('17. Резерв TTL: первый ставит в корзину, второй получает 409, availableStock равен 0', putA.status === 200 && putB.status === 409 && availView.data.availableStock === 0 ? 1 : 0, [1]);
  await call('DELETE', `/products/${oneId}`, null, adminToken);
  await call('DELETE', `/products/${productR}`, null, adminToken);
  await call('DELETE', '/cart', null, buyerToken);
  await call('DELETE', '/cart', null, buyer2Token);

  // Аналитика продавца (T19): сводка, дневной ряд, тренд, конверсия и топ товаров
  r = await call('GET', '/my/stats', null, sellerToken);
  check('19. Аналитика продавца: daily 14 дней, totals, conversion, topProducts', r.status === 200 && r.data.daily.length === 14 && typeof r.data.totals.revenue === 'number' && 'ratePercent' in r.data.conversion && Array.isArray(r.data.topProducts) ? 1 : 0, [1]);

  // Возвраты и споры (T21): доставленный заказ, отказ продавца, эскалация, решение администратора и возврат остатка
  await call('DELETE', '/cart', null, buyerToken);
  await call('PUT', `/cart/items/${featureProductId}`, { quantity: 1 }, buyerToken);
  const returnOrder = await call('POST', '/checkout', {}, buyerToken);
  const returnOrderId = returnOrder.data.id;
  await call('PUT', `/orders/${returnOrderId}/status`, { status: 'paid' }, adminToken);
  await call('PUT', `/orders/${returnOrderId}/status`, { status: 'shipped' }, adminToken);
  await call('PUT', `/orders/${returnOrderId}/status`, { status: 'delivered' }, adminToken);
  const returnOrderFull = (await call('GET', `/orders/${returnOrderId}`, null, buyerToken)).data;
  const returnItemId = returnOrderFull.items[0].id;
  const stockBeforeReturnApprove = (await call('GET', `/products/${featureProductId}`)).data.stock;
  r = await call('POST', '/returns', { orderItemId: returnItemId, reason: 'Товар пришел с дефектом корпуса' }, buyerToken);
  const returnId = r.data && r.data.id;
  check('21a. Покупатель открывает возврат по доставленному заказу', r.status, [201]);
  r = await call('POST', '/returns', { orderItemId: returnItemId, reason: 'Второй запрос' }, buyerToken);
  check('21b. Дубликат открытого возврата отклоняется', r.status, [409]);
  r = await call('PUT', `/returns/${returnId}/seller-decision`, { decision: 'reject' }, sellerToken);
  check('21c. Продавец отклоняет возврат', r.status === 200 && r.data.status === 'seller_rejected' ? 1 : 0, [1]);
  r = await call('POST', `/returns/${returnId}/escalate`, {}, buyerToken);
  check('21d. Покупатель эскалирует спор администратору', r.status === 200 && r.data.status === 'escalated' ? 1 : 0, [1]);
  r = await call('PUT', `/returns/${returnId}/admin-decision`, { decision: 'approve' }, adminToken);
  const stockAfterReturnApprove = (await call('GET', `/products/${featureProductId}`)).data.stock;
  check('21e. Администратор одобряет возврат и остаток возвращается на склад', r.status === 200 && r.data.status === 'approved' && stockAfterReturnApprove === stockBeforeReturnApprove + 1 ? 1 : 0, [1]);
  const notDeliveredOrder = await call('POST', '/orders', { productId: featureProductId, quantity: 1 }, buyerToken);
  const notDeliveredFull = (await call('GET', `/orders/${notDeliveredOrder.data.id}`, null, buyerToken)).data;
  r = await call('POST', '/returns', { orderItemId: notDeliveredFull.items[0].id, reason: 'Еще не доставлен' }, buyerToken);
  check('21f. Возврат по недоставленному заказу запрещен', r.status, [409]);

  // Журнал продавца, комиссия при доставке, выплата и CSV (T22)
  await call('DELETE', '/cart', null, buyerToken);
  await call('PUT', `/cart/items/${featureProductId}`, { quantity: 1 }, buyerToken);
  const payoutOrder = await call('POST', '/checkout', {}, buyerToken);
  await call('PUT', `/orders/${payoutOrder.data.id}/status`, { status: 'paid' }, adminToken);
  await call('PUT', `/orders/${payoutOrder.data.id}/status`, { status: 'shipped' }, adminToken);
  await call('PUT', `/orders/${payoutOrder.data.id}/status`, { status: 'delivered' }, adminToken);
  const sellerMe = (await call('GET', '/me', null, sellerToken)).data;
  const sellerId = sellerMe.user.id;
  const balanceBefore = (await call('GET', '/my/balance', null, sellerToken)).data.balance;
  check('22a. После доставки баланс продавца положителен (продажа минус комиссия)', balanceBefore > 0 ? 1 : 0, [1]);
  r = await call('POST', '/admin/payouts', { sellerId, amount: 100 }, adminToken);
  const balanceAfter = (await call('GET', '/my/balance', null, sellerToken)).data.balance;
  check('22b. Администратор записывает выплату, баланс уменьшается на сумму выплаты', r.status === 201 && Math.abs(balanceAfter - (balanceBefore - 100)) < 0.01 ? 1 : 0, [1]);
  r = await call('POST', '/admin/payouts', { sellerId, amount: 999999 }, adminToken);
  check('22c. Выплата больше баланса отклоняется', r.status, [409]);
  const csvRes = await fetch(BASE + '/my/sales.csv', { headers: { Authorization: 'Bearer ' + sellerToken } });
  const csvText = await csvRes.text();
  check('22d. CSV отчет продавца содержит заголовок с комиссией', csvRes.status === 200 && csvText.includes('commission') && csvText.includes('net') ? 1 : 0, [1]);

  // Верификация продавца (T23): заявка с документом, одобрение, бейдж в публичных данных
  const seller2Email = `feat-seller2${stamp}@mail.com`;
  await call('POST', '/register', { name: 'Feat Seller2', email: seller2Email, password: 'secret1', role: 'seller' });
  const seller2Token = (await call('POST', '/login', { email: seller2Email, password: 'secret1' })).data.token;
  const pdfFd = new FormData();
  pdfFd.append('document', new Blob(['%PDF-1.4 test document'], { type: 'application/pdf' }), 'license.pdf');
  r = await call('POST', '/me/verification', pdfFd, seller2Token);
  const verificationId = r.data && r.data.id;
  check('23a. Продавец подает заявку на верификацию с PDF документом', r.status === 201 && r.data.hasDocument === true ? 1 : r.status, [1]);
  r = await call('POST', '/me/verification', {}, seller2Token);
  check('23b. Вторая ожидавшая заявка отклоняется', r.status, [409]);
  const docRes = await fetch(BASE + `/admin/verifications/${verificationId}/document`, { headers: { Authorization: 'Bearer ' + adminToken } });
  const docText = await docRes.text();
  check('23c. Администратор скачивает документ проверки (не публичная папка uploads)', docRes.status === 200 && docText.startsWith('%PDF-') ? 1 : 0, [1]);
  r = await call('PUT', `/admin/verifications/${verificationId}`, { decision: 'approve', comment: 'Документы в порядке' }, adminToken);
  const seller2Me = (await call('GET', '/me', null, seller2Token)).data;
  check('23d. Одобрение верификации ставит флаг проверенного продавца', r.status === 200 && seller2Me.user.sellerVerified === true ? 1 : 0, [1]);

  // Двухфакторная аутентификация TOTP (T25, работает и в тестовом режиме): настройка, pending-токен, вход по коду
  const { authenticator } = require('otplib');
  const twofaUser = await call('POST', '/register', { name: 'Twofa User', email: `feat-2fa${stamp}@mail.com`, password: 'secret1' });
  const twofaLogin = await call('POST', '/login', { email: `feat-2fa${stamp}@mail.com`, password: 'secret1' });
  const twofaToken0 = twofaLogin.data.token;
  const twofa2faId = twofaUser.data.id;
  const setup = await call('POST', '/me/2fa/setup', {}, twofaToken0);
  const enableCode = authenticator.generate(setup.data.secret);
  r = await call('POST', '/me/2fa/enable', { code: enableCode }, twofaToken0);
  check('25a. Настройка и включение 2FA выдают резервные коды', r.status === 200 && Array.isArray(r.data.recoveryCodes) && r.data.recoveryCodes.length === 8 ? 1 : 0, [1]);
  const loginNeeds2fa = await call('POST', '/login', { email: `feat-2fa${stamp}@mail.com`, password: 'secret1' });
  r = await call('GET', '/me', null, loginNeeds2fa.data.pendingToken);
  check('25b. Вход требует второй шаг, а pending-токен не открывает обычные маршруты', loginNeeds2fa.data.requires2fa === true && r.status === 401 ? 1 : 0, [1]);
  const goodCode = authenticator.generate(setup.data.secret);
  r = await call('POST', '/login/2fa', { pendingToken: loginNeeds2fa.data.pendingToken, code: goodCode });
  check('25c. Подтверждение кодом выдает полноценный токен', r.status === 200 && Boolean(r.data.token) ? 1 : 0, [1]);
  r = await call('GET', '/me', null, r.data.token);
  check('25d. Полноценный токен открывает профиль', r.status === 200 && r.data.user.id === twofa2faId ? 1 : 0, [1]);

  // Блокировка входа (T24) проверяется на отдельном dev-сервере без NODE_ENV=test; без DEV_TEST_BASE сценарий пропускается
  if (process.env.DEV_TEST_BASE) {
    const DEV = process.env.DEV_TEST_BASE;
    const devCall = async (method, path, body, token) => {
      const res = await fetch(DEV + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: res.status, data: await res.json().catch(() => null) };
    };
    const lockEmail = `lock${stamp}@mail.com`;
    const lockReg = await devCall('POST', '/register', { name: 'Lock User', email: lockEmail, password: 'secret1' });
    const statuses = [];
    for (let i = 0; i < 5; i++) statuses.push((await devCall('POST', '/login', { email: lockEmail, password: 'wrong-pass' })).status);
    const lockedAttempt = await devCall('POST', '/login', { email: lockEmail, password: 'secret1' });
    check('24a. После 5 неверных попыток верный пароль получает 423 с контактом поддержки', statuses.every((s) => s === 401) && lockedAttempt.status === 423 && String(lockedAttempt.data.message).includes('admin@777.com') ? 1 : 0, [1]);
    const devAdmin = await devCall('POST', '/login', { email: process.env.ADMIN_EMAIL || 'admin@shop.kz', password: process.env.ADMIN_PASSWORD || 'Admin123!' });
    await devCall('PATCH', `/admin/users/${lockReg.data.id}`, { unlock: true }, devAdmin.data.token);
    const afterUnlock = await devCall('POST', '/login', { email: lockEmail, password: 'secret1' });
    check('24b. Администратор снимает блокировку, вход снова работает', afterUnlock.status === 200 && Boolean(afterUnlock.data.token) ? 1 : 0, [1]);
  }

  // Администраторские маршруты закрыты для покупателей
  r = await call('GET', '/admin/users', null, buyerToken);
  check('10a. Покупатель не получает список пользователей: 403', r.status, [403]);
  r = await call('GET', '/admin/stats', null, adminToken);
  check('10b. Администратор получает статистику', r.status === 200 && r.data.counts.users >= 3 ? 1 : r.status, [1]);

  await call('DELETE', `/products/${featureProductId}`, null, adminToken);
  await call('DELETE', `/products/${lastProductId}`, null, adminToken);
  await call('DELETE', `/products/${productA}`, null, adminToken);
  await call('DELETE', `/products/${productB}`, null, adminToken);
  await call('DELETE', `/products/${productC}`, null, adminToken);
  await call('DELETE', `/products/${productP}`, null, adminToken);

  results.forEach((x) => console.log(`${x.ok ? 'OK  ' : 'FAIL'} ${x.name}: получено ${x.got}, ожидалось ${x.expected.join(' или ')}`));
  process.exit(results.every((x) => x.ok) ? 0 : 1);
})().catch((e) => { console.error('Сервер недоступен:', e.message); process.exit(1); });
