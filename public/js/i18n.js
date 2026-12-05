// Словари интерфейса: русский, казахский, английский
const I18N = {
  ru: {
    brand: 'Техномаркет',
    tagline: 'Смартфоны, ноутбуки и аксессуары. Каталог, заказы и покупатели.',
    'nav.catalog': 'Каталог', 'nav.orders': 'Заказы', 'nav.customers': 'Покупатели', 'nav.account': 'Аккаунт', 'nav.api': 'Ошибки API',
    'cat.sub': 'Товары хранятся в MongoDB.', 'cat.search': 'Поиск товара', 'cat.all': 'Все', 'cat.add': 'Добавить товар',
    'cat.found': 'Найдено товаров: {n}', 'cat.empty': 'Товары не найдены.', 'cat.inStock': 'В наличии: {n}', 'cat.out': 'Нет в наличии',
    'cat.order': 'Заказать', 'cat.delete': 'Удалить',
    'category.phones': 'Смартфоны', 'category.laptops': 'Ноутбуки', 'category.accessories': 'Аксессуары',
    'f.name': 'Название', 'f.price': 'Цена', 'f.stock': 'На складе', 'f.category': 'Категория',
    'ord.title': 'Заказы', 'ord.sub': 'Заказы хранятся в MySQL. При оформлении остаток товара уменьшается.',
    'ord.qty': 'Количество', 'ord.total': 'Итого: {sum}', 'ord.create': 'Оформить заказ', 'ord.empty': 'Заказов пока нет.',
    'ord.loginHint': 'Войдите в аккаунт, чтобы видеть заказы.', 'ord.paid': 'Оплачен', 'ord.shipped': 'Отправлен', 'ord.number': 'Заказ №{id}',
    'status.new': 'Новый', 'status.paid': 'Оплачен', 'status.shipped': 'Отправлен',
    'cus.title': 'Покупатели', 'cus.sub': 'Sequelize: профили, отзывы и купоны.', 'f.cname': 'Имя', 'f.email': 'Email', 'f.phone': 'Телефон', 'f.address': 'Адрес',
    'cus.add': 'Добавить', 'cus.reviewTitle': 'Отзыв о товаре', 'f.rating': 'Оценка 1-5', 'f.text': 'Текст отзыва', 'cus.review': 'Оставить отзыв',
    'cus.couponsTitle': 'Купоны', 'f.code': 'Код купона', 'f.discount': 'Скидка, %', 'cus.createCoupon': 'Создать купон', 'cus.giveCoupon': 'Выдать купон',
    'cus.empty': 'Покупателей пока нет.', 'cus.loginHint': 'Войдите в аккаунт, чтобы видеть покупателей.',
    'acc.title': 'Аккаунт', 'acc.sub': 'Новые аккаунты получают роль customer. Каталог видят все, изменять его может только admin.',
    'acc.register': 'Регистрация', 'acc.login': 'Вход', 'f.password': 'Пароль', 'f.passwordHint': 'Пароль, от 6 символов',
    'acc.registerBtn': 'Зарегистрироваться', 'acc.loginBtn': 'Войти', 'acc.profile': 'Мой профиль', 'acc.logout': 'Выйти', 'acc.role': 'Роль',
    'acc.created': 'Дата регистрации', 'acc.guest': 'Вы не вошли', 'acc.signin': 'Войти', 'acc.registered': 'Аккаунт создан, теперь войдите',
    'acc.loggedAs': 'Вы вошли как {role}', 'acc.expired': 'Сессия истекла, войдите снова',
    'role.admin': 'Администратор', 'role.customer': 'Покупатель',
    'api.title': 'Коды ошибок API', 'api.sub': 'Нажмите на код, чтобы увидеть ответ сервера.', 'api.response': 'Ответ сервера',
    'confirm': 'Подтвердите удаление', 'loginToOrder': 'Войдите в аккаунт, чтобы оформить заказ', 'theme': 'Сменить тему', 'saved': 'Сохранено'
  },
  kk: {
    brand: 'Техномаркет',
    tagline: 'Смартфондар, ноутбуктер және аксессуарлар. Каталог, тапсырыстар және сатып алушылар.',
    'nav.catalog': 'Каталог', 'nav.orders': 'Тапсырыстар', 'nav.customers': 'Сатып алушылар', 'nav.account': 'Аккаунт', 'nav.api': 'API қателері',
    'cat.sub': 'Тауарлар MongoDB дерекқорында сақталады.', 'cat.search': 'Тауарды іздеу', 'cat.all': 'Барлығы', 'cat.add': 'Тауар қосу',
    'cat.found': 'Табылған тауарлар: {n}', 'cat.empty': 'Тауар табылмады.', 'cat.inStock': 'Қоймада: {n}', 'cat.out': 'Қоймада жоқ',
    'cat.order': 'Тапсырыс беру', 'cat.delete': 'Жою',
    'category.phones': 'Смартфондар', 'category.laptops': 'Ноутбуктер', 'category.accessories': 'Аксессуарлар',
    'f.name': 'Атауы', 'f.price': 'Бағасы', 'f.stock': 'Қоймада', 'f.category': 'Санат',
    'ord.title': 'Тапсырыстар', 'ord.sub': 'Тапсырыстар MySQL дерекқорында сақталады. Тапсырыс берілгенде тауар қалдығы азаяды.',
    'ord.qty': 'Саны', 'ord.total': 'Жиыны: {sum}', 'ord.create': 'Тапсырыс беру', 'ord.empty': 'Тапсырыстар әлі жоқ.',
    'ord.loginHint': 'Тапсырыстарды көру үшін аккаунтқа кіріңіз.', 'ord.paid': 'Төленді', 'ord.shipped': 'Жіберілді', 'ord.number': 'Тапсырыс №{id}',
    'status.new': 'Жаңа', 'status.paid': 'Төленген', 'status.shipped': 'Жіберілген',
    'cus.title': 'Сатып алушылар', 'cus.sub': 'Sequelize: профильдер, пікірлер және купондар.', 'f.cname': 'Аты-жөні', 'f.email': 'Email', 'f.phone': 'Телефон', 'f.address': 'Мекенжай',
    'cus.add': 'Қосу', 'cus.reviewTitle': 'Тауар туралы пікір', 'f.rating': 'Баға 1-5', 'f.text': 'Пікір мәтіні', 'cus.review': 'Пікір қалдыру',
    'cus.couponsTitle': 'Купондар', 'f.code': 'Купон коды', 'f.discount': 'Жеңілдік, %', 'cus.createCoupon': 'Купон жасау', 'cus.giveCoupon': 'Купон беру',
    'cus.empty': 'Сатып алушылар әлі жоқ.', 'cus.loginHint': 'Сатып алушыларды көру үшін аккаунтқа кіріңіз.',
    'acc.title': 'Аккаунт', 'acc.sub': 'Жаңа аккаунттар customer рөлін алады. Каталогты барлығы көре алады, оны тек admin өзгерте алады.',
    'acc.register': 'Тіркелу', 'acc.login': 'Кіру', 'f.password': 'Құпия сөз', 'f.passwordHint': 'Құпия сөз, кемінде 6 таңба',
    'acc.registerBtn': 'Тіркелу', 'acc.loginBtn': 'Кіру', 'acc.profile': 'Менің профилім', 'acc.logout': 'Шығу', 'acc.role': 'Рөл',
    'acc.created': 'Тіркелген күні', 'acc.guest': 'Кірмегенсіз', 'acc.signin': 'Кіру', 'acc.registered': 'Аккаунт жасалды, енді кіріңіз',
    'acc.loggedAs': 'Сіз {role} ретінде кірдіңіз', 'acc.expired': 'Сессия аяқталды, қайта кіріңіз',
    'role.admin': 'Әкімші', 'role.customer': 'Сатып алушы',
    'api.title': 'API қате кодтары', 'api.sub': 'Сервер жауабын көру үшін кодты басыңыз.', 'api.response': 'Сервер жауабы',
    'confirm': 'Жоюды растаңыз', 'loginToOrder': 'Тапсырыс беру үшін аккаунтқа кіріңіз', 'theme': 'Тақырыпты ауыстыру', 'saved': 'Сақталды'
  },
  en: {
    brand: 'TechMarket',
    tagline: 'Smartphones, laptops and accessories. Catalog, orders and customers.',
    'nav.catalog': 'Catalog', 'nav.orders': 'Orders', 'nav.customers': 'Customers', 'nav.account': 'Account', 'nav.api': 'API errors',
    'cat.sub': 'Products are stored in MongoDB.', 'cat.search': 'Search products', 'cat.all': 'All', 'cat.add': 'Add product',
    'cat.found': 'Products found: {n}', 'cat.empty': 'No products found.', 'cat.inStock': 'In stock: {n}', 'cat.out': 'Out of stock',
    'cat.order': 'Order', 'cat.delete': 'Delete',
    'category.phones': 'Smartphones', 'category.laptops': 'Laptops', 'category.accessories': 'Accessories',
    'f.name': 'Name', 'f.price': 'Price', 'f.stock': 'In stock', 'f.category': 'Category',
    'ord.title': 'Orders', 'ord.sub': 'Orders are stored in MySQL. Stock is reduced when an order is placed.',
    'ord.qty': 'Quantity', 'ord.total': 'Total: {sum}', 'ord.create': 'Place order', 'ord.empty': 'No orders yet.',
    'ord.loginHint': 'Sign in to see orders.', 'ord.paid': 'Paid', 'ord.shipped': 'Shipped', 'ord.number': 'Order #{id}',
    'status.new': 'New', 'status.paid': 'Paid', 'status.shipped': 'Shipped',
    'cus.title': 'Customers', 'cus.sub': 'Sequelize: profiles, reviews and coupons.', 'f.cname': 'Name', 'f.email': 'Email', 'f.phone': 'Phone', 'f.address': 'Address',
    'cus.add': 'Add', 'cus.reviewTitle': 'Product review', 'f.rating': 'Rating 1-5', 'f.text': 'Review text', 'cus.review': 'Post review',
    'cus.couponsTitle': 'Coupons', 'f.code': 'Coupon code', 'f.discount': 'Discount, %', 'cus.createCoupon': 'Create coupon', 'cus.giveCoupon': 'Assign coupon',
    'cus.empty': 'No customers yet.', 'cus.loginHint': 'Sign in to see customers.',
    'acc.title': 'Account', 'acc.sub': 'New accounts get the customer role. Everyone can view the catalog, only admin can change it.',
    'acc.register': 'Sign up', 'acc.login': 'Sign in', 'f.password': 'Password', 'f.passwordHint': 'Password, at least 6 characters',
    'acc.registerBtn': 'Create account', 'acc.loginBtn': 'Sign in', 'acc.profile': 'My profile', 'acc.logout': 'Sign out', 'acc.role': 'Role',
    'acc.created': 'Registered', 'acc.guest': 'Not signed in', 'acc.signin': 'Sign in', 'acc.registered': 'Account created, now sign in',
    'acc.loggedAs': 'Signed in as {role}', 'acc.expired': 'Session expired, please sign in again',
    'role.admin': 'Administrator', 'role.customer': 'Customer',
    'api.title': 'API error codes', 'api.sub': 'Click a code to see the server response.', 'api.response': 'Server response',
    'confirm': 'Confirm deletion', 'loginToOrder': 'Sign in to place an order', 'theme': 'Toggle theme', 'saved': 'Saved'
  }
};

const LANGS = ['kk', 'ru', 'en'];
const LOCALES = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' };

let lang = localStorage.getItem('lang') || (LANGS.includes(navigator.language.slice(0, 2)) ? navigator.language.slice(0, 2) : 'ru');

// Возвращает перевод по ключу с подстановкой {параметров}
function t(key, params = {}) {
  const text = (I18N[lang] && I18N[lang][key]) || I18N.ru[key] || key;
  return text.replace(/\{(\w+)\}/g, (_, name) => (params[name] !== undefined ? params[name] : ''));
}

// Подставляет переводы в элементы с data-i18n, data-i18n-ph и data-i18n-title
function applyI18n() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); el.setAttribute('aria-label', t(el.dataset.i18nTitle)); });
  document.title = t('brand');
  document.querySelectorAll('.lang button').forEach((b) => b.classList.toggle('on', b.dataset.lang === lang));
}

function setLang(code) {
  lang = code;
  localStorage.setItem('lang', code);
  applyI18n();
}

const money = (n) => Number(n).toLocaleString(LOCALES[lang]) + ' ₸';
