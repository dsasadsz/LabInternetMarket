// Автоматическая проверка 10 тестовых сценариев аутентификации и авторизации.
// Перед запуском стартуйте сервер (npm start), затем: npm run test:api
const BASE = process.env.BASE_URL || 'http://localhost:3000/api';

async function call(method, path, body, token) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const r = await fetch(BASE + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  return { status: r.status, data: text ? JSON.parse(text) : null };
}

(async () => {
  const email = `test${Date.now()}@mail.com`;
  const product = { name: 'Test product', price: 1000, stock: 5, category: 'phones' };
  const results = [];
  const check = (name, got, expected) => results.push({ name, got, expected, ok: expected.includes(got) });

  let r = await call('POST', '/register', { name: 'Тест', email, password: 'secret1', role: 'admin' });
  check('1. Регистрация нового пользователя', r.status, [201]);
  check('   роль из запроса игнорируется (customer)', r.data && r.data.role === 'customer' ? 1 : 0, [1]);

  r = await call('POST', '/register', { name: 'Тест', email: 'не-email', password: 'secret1' });
  check('2. Регистрация с неверным email', r.status, [400]);

  r = await call('POST', '/login', { email, password: 'secret1' });
  check('3. Верный логин и пароль, JWT', r.status, [200]);
  const customerToken = r.data && r.data.token;

  r = await call('POST', '/login', { email, password: 'wrong-pass' });
  check('4. Неверный пароль', r.status, [401]);

  r = await call('GET', '/profile');
  check('5. Профиль без токена', r.status, [401]);

  r = await call('GET', '/profile', null, customerToken);
  check('6. Профиль с токеном customer', r.status, [200]);

  r = await call('POST', '/products', product, customerToken);
  check('7. Customer добавляет товар', r.status, [403]);

  r = await call('POST', '/login', { email: process.env.ADMIN_EMAIL || 'admin@shop.kz', password: process.env.ADMIN_PASSWORD || 'Admin123!' });
  const adminToken = r.data && r.data.token;
  r = await call('POST', '/products', product, adminToken);
  check('8. Admin добавляет товар', r.status, [201]);
  const id = r.data && r.data._id;

  r = await call('DELETE', '/products/' + id, null, adminToken);
  check('9. Admin удаляет товар', r.status, [200, 204]);

  r = await call('GET', '/profile', null, 'это.не.токен');
  check('10. Недействительный JWT', r.status, [401]);

  results.forEach((x) => console.log(`${x.ok ? 'OK  ' : 'FAIL'} ${x.name}: получено ${x.got}, ожидалось ${x.expected.join(' или ')}`));
  process.exit(results.every((x) => x.ok) ? 0 : 1);
})().catch((e) => { console.error('Сервер недоступен:', e.message); process.exit(1); });
