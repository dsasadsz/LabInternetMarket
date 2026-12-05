// Тексты ошибок API на трех языках. В коде используются только ключи,
// язык выбирается по заголовку Accept-Language.
const messages = {
  'http.400': { ru: 'Неверный запрос', kk: 'Қате сұраныс', en: 'Bad request' },
  'http.401': { ru: 'Требуется авторизация', kk: 'Авторизация қажет', en: 'Authentication required' },
  'http.403': { ru: 'Доступ запрещен', kk: 'Қолжетімділік тыйым салынған', en: 'Access forbidden' },
  'http.404': { ru: 'Ресурс не найден', kk: 'Ресурс табылмады', en: 'Resource not found' },
  'http.409': { ru: 'Конфликт данных', kk: 'Деректер қайшылығы', en: 'Data conflict' },
  'http.422': { ru: 'Данные не прошли проверку', kk: 'Деректер тексеруден өтпеді', en: 'Data failed validation' },
  'http.429': { ru: 'Слишком много запросов', kk: 'Сұраныстар тым көп', en: 'Too many requests' },
  'http.500': { ru: 'Внутренняя ошибка сервера', kk: 'Сервердің ішкі қатесі', en: 'Internal server error' },
  'http.503': { ru: 'Сервис недоступен', kk: 'Сервис қолжетімсіз', en: 'Service unavailable' },

  'err.route': { ru: 'Маршрут не найден', kk: 'Маршрут табылмады', en: 'Route not found' },
  'err.validation': { ru: 'Ошибка валидации', kk: 'Валидация қатесі', en: 'Validation error' },
  'err.duplicate': { ru: 'Такая запись уже существует', kk: 'Мұндай жазба бұрыннан бар', en: 'Record already exists' },
  'err.badFormat': { ru: 'Неверный формат id или JSON', kk: 'id немесе JSON пішімі қате', en: 'Invalid id or JSON format' },
  'err.dbDown': { ru: 'База данных недоступна', kk: 'Дерекқор қолжетімсіз', en: 'Database is unavailable' },
  'err.internal': { ru: 'Внутренняя ошибка сервера', kk: 'Сервердің ішкі қатесі', en: 'Internal server error' },
  'err.idInt': { ru: 'id должен быть целым числом', kk: 'id бүтін сан болуы керек', en: 'id must be an integer' },

  'auth.header': { ru: 'Нужен заголовок Authorization: Bearer <token>', kk: 'Authorization: Bearer <token> тақырыбы қажет', en: 'Authorization: Bearer <token> header is required' },
  'auth.token': { ru: 'Токен недействителен или истек', kk: 'Токен жарамсыз немесе мерзімі өткен', en: 'Token is invalid or expired' },
  'auth.forbidden': { ru: 'Недостаточно прав для этого действия', kk: 'Бұл әрекет үшін құқық жеткіліксіз', en: 'Not enough permissions for this action' },
  'auth.credentials': { ru: 'Неверный email или пароль', kk: 'Email немесе құпия сөз қате', en: 'Invalid email or password' },
  'auth.emailTaken': { ru: 'Этот email уже зарегистрирован', kk: 'Бұл email тіркелген', en: 'This email is already registered' },
  'auth.registerFields': { ru: 'name, email и password обязательны', kk: 'name, email және password міндетті', en: 'name, email and password are required' },
  'auth.loginFields': { ru: 'email и password обязательны', kk: 'email және password міндетті', en: 'email and password are required' },
  'auth.name': { ru: 'name: минимум 2 символа', kk: 'name: кемінде 2 таңба', en: 'name: at least 2 characters' },
  'auth.email': { ru: 'Неверный формат email', kk: 'Email пішімі қате', en: 'Invalid email format' },
  'auth.password': { ru: 'password: минимум 6 символов', kk: 'password: кемінде 6 таңба', en: 'password: at least 6 characters' },
  'auth.userNotFound': { ru: 'Пользователь не найден', kk: 'Пайдаланушы табылмады', en: 'User not found' },

  'nf.product': { ru: 'Товар не найден', kk: 'Тауар табылмады', en: 'Product not found' },
  'nf.order': { ru: 'Заказ не найден', kk: 'Тапсырыс табылмады', en: 'Order not found' },
  'nf.customer': { ru: 'Покупатель не найден', kk: 'Сатып алушы табылмады', en: 'Customer not found' },
  'nf.coupon': { ru: 'Купон не найден', kk: 'Купон табылмады', en: 'Coupon not found' },

  'conflict.stock': { ru: 'Недостаточно товара на складе', kk: 'Қоймада тауар жеткіліксіз', en: 'Not enough stock' },
  'conflict.shipped': { ru: 'Заказ уже отправлен, статус менять нельзя', kk: 'Тапсырыс жіберілген, күйін өзгертуге болмайды', en: 'Order is already shipped, status cannot be changed' },
  'conflict.coupon': { ru: 'Купон уже выдан этому покупателю', kk: 'Купон бұл сатып алушыға бұрын берілген', en: 'Coupon is already assigned to this customer' },

  'v.required': { ru: '{field}: обязательное поле', kk: '{field}: міндетті өріс', en: '{field}: required field' },
  'v.type': { ru: '{field}: неверный тип данных', kk: '{field}: деректер түрі қате', en: '{field}: invalid data type' },
  'v.product.name': { ru: 'name: от 2 до 100 символов', kk: 'name: 2-ден 100 таңбаға дейін', en: 'name: 2 to 100 characters' },
  'v.product.price': { ru: 'price: минимум 1', kk: 'price: кемінде 1', en: 'price: at least 1' },
  'v.product.stock': { ru: 'stock: целое число не меньше 0', kk: 'stock: 0-ден кем емес бүтін сан', en: 'stock: integer, 0 or more' },
  'v.product.category': { ru: 'category: phones, laptops или accessories', kk: 'category: phones, laptops немесе accessories', en: 'category: phones, laptops or accessories' },
  'v.customer.name': { ru: 'name: от 2 до 50 символов', kk: 'name: 2-ден 50 таңбаға дейін', en: 'name: 2 to 50 characters' },
  'v.customer.email': { ru: 'email: неверный формат', kk: 'email: пішімі қате', en: 'email: invalid format' },
  'v.customer.phone': { ru: 'phone: от 10 до 15 цифр', kk: 'phone: 10-нан 15 санға дейін', en: 'phone: 10 to 15 digits' },
  'v.customer.address': { ru: 'address: максимум 200 символов', kk: 'address: ең көбі 200 таңба', en: 'address: at most 200 characters' },
  'v.review.rating': { ru: 'rating: от 1 до 5', kk: 'rating: 1-ден 5-ке дейін', en: 'rating: 1 to 5' },
  'v.review.text': { ru: 'text не должен быть пустым', kk: 'text бос болмауы керек', en: 'text must not be empty' },
  'v.coupon.code': { ru: 'code не должен быть пустым', kk: 'code бос болмауы керек', en: 'code must not be empty' },
  'v.coupon.discount': { ru: 'discount: от 1 до 90', kk: 'discount: 1-ден 90-ға дейін', en: 'discount: 1 to 90' },
  'v.order.product': { ru: 'productId: выберите товар', kk: 'productId: тауарды таңдаңыз', en: 'productId: choose a product' },
  'v.order.quantity': { ru: 'quantity: целое число от 1 до 100', kk: 'quantity: 1-ден 100-ге дейінгі бүтін сан', en: 'quantity: integer from 1 to 100' },
  'v.order.status': { ru: 'status: new, paid или shipped', kk: 'status: new, paid немесе shipped', en: 'status: new, paid or shipped' }
};

const languages = ['ru', 'kk', 'en'];

// Возвращает текст по ключу; если ключа нет, возвращает исходную строку
function translate(key, lang = 'ru', params = {}) {
  const entry = messages[key];
  const text = entry ? entry[lang] || entry.ru : String(key);
  return text.replace(/\{(\w+)\}/g, (_, name) => (params[name] !== undefined ? params[name] : ''));
}

// Определяет язык по заголовку Accept-Language
function detectLanguage(header = '') {
  const code = String(header).slice(0, 2).toLowerCase();
  return languages.includes(code) ? code : 'ru';
}

module.exports = { translate, detectLanguage, languages };
