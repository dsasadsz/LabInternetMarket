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
    'acc.title': 'Аккаунт', 'acc.sub': 'Профиль, адрес доставки и настройки приватности.',
    'acc.register': 'Регистрация', 'acc.login': 'Вход', 'f.password': 'Пароль', 'f.passwordHint': 'Пароль, от 6 символов',
    'acc.registerBtn': 'Зарегистрироваться', 'acc.loginBtn': 'Войти', 'acc.profile': 'Мой профиль', 'acc.logout': 'Выйти', 'acc.role': 'Роль',
    'acc.created': 'Дата регистрации', 'acc.guest': 'Вы не вошли', 'acc.signin': 'Войти', 'acc.registered': 'Аккаунт создан, теперь войдите',
    'acc.loggedAs': 'Вы вошли как {role}', 'acc.expired': 'Сессия истекла, войдите снова',
    'role.admin': 'Администратор', 'role.customer': 'Покупатель',
    'api.title': 'Коды ошибок API', 'api.sub': 'Нажмите на код, чтобы увидеть ответ сервера.', 'api.response': 'Ответ сервера',
    'confirm': 'Подтвердите удаление', 'loginToOrder': 'Войдите в аккаунт, чтобы оформить заказ', 'theme': 'Сменить тему', 'saved': 'Сохранено',
    'nav.cart': 'Корзина', 'nav.admin': 'Админ-панель', 'nav.seller': 'Панель продавца', 'appearance': 'Внешний вид',
    'footer.apiDocs': 'Документация API', 'loading': 'Загрузка...', 'retry': 'Повторить', 'close': 'Закрыть', 'home': 'На главную',
    'net.slow': 'Медленное соединение. Страница может загружаться дольше обычного.', 'net.offline': 'Нет соединения с интернетом.',
    'net.timeout': 'Превышено время ожидания ответа сервера.', 'net.failed': 'Не удалось выполнить запрос.',
    'login.noAccount': 'Нет аккаунта?', 'login.haveAccount': 'Уже есть аккаунт?',
    'user.menu': 'Меню пользователя', 'pagination.label': 'Страницы', 'pagination.prev': 'Назад', 'pagination.next': 'Вперёд', 'pagination.page': 'Страница {n}',
    'stars.rating': 'Оценка: {n} из 5',
    'errorView.400.title': 'Неверный запрос', 'errorView.400.text': 'Проверьте введённые данные и отправьте запрос ещё раз.',
    'errorView.401.title': 'Требуется вход', 'errorView.401.text': 'Войдите в аккаунт, чтобы продолжить.',
    'errorView.403.title': 'Доступ запрещён', 'errorView.403.text': 'У вас нет прав для этого действия.',
    'errorView.404.title': 'Страница не найдена', 'errorView.404.text': 'Возможно, адрес устарел или был введён с ошибкой.',
    'errorView.409.title': 'Конфликт данных', 'errorView.409.text': 'Данные уже изменились. Обновите страницу и попробуйте ещё раз.',
    'errorView.422.title': 'Данные не прошли проверку', 'errorView.422.text': 'Проверьте заполненные поля и исправьте ошибки.',
    'errorView.429.title': 'Слишком много запросов', 'errorView.429.text': 'Подождите немного и попробуйте ещё раз.',
    'errorView.500.title': 'Внутренняя ошибка сервера', 'errorView.500.text': 'Что-то пошло не так на стороне сервера. Попробуйте позже.',
    'errorView.503.title': 'Сервис временно недоступен', 'errorView.503.text': 'Сервер или база данных временно недоступны. Попробуйте позже.',
    'appearance.mode': 'Режим', 'appearance.mode.light': 'Светлая', 'appearance.mode.dark': 'Тёмная', 'appearance.mode.system': 'Системная',
    'appearance.accent': 'Акцентный цвет', 'appearance.background': 'Фон', 'appearance.custom': 'Свой цвет', 'appearance.reset': 'Сбросить',
    'appearance.accent.indigo': 'Индиго', 'appearance.accent.blue': 'Синий', 'appearance.accent.teal': 'Бирюзовый', 'appearance.accent.green': 'Зелёный',
    'appearance.accent.orange': 'Оранжевый', 'appearance.accent.rose': 'Розовый', 'appearance.accent.purple': 'Фиолетовый', 'appearance.accent.slate': 'Сине-серый',
    'appearance.bg.white': 'Белый', 'appearance.bg.warm': 'Тёплый', 'appearance.bg.cool': 'Прохладный', 'appearance.bg.mint': 'Мятный', 'appearance.bg.paper': 'Бумажный',
    'appearance.bg.navy': 'Тёмно-синий', 'appearance.bg.graphite': 'Графит', 'appearance.bg.black': 'Чёрный', 'appearance.bg.plum': 'Сливовый', 'appearance.bg.forest': 'Лесной',
    'f.city': 'Город',
    'acc.avatar': 'Аватар', 'acc.avatarChange': 'Изменить', 'acc.avatarRemove': 'Удалить', 'acc.avatarSave': 'Сохранить аватар',
    'acc.saveName': 'Сохранить имя', 'acc.delivery': 'Данные доставки', 'acc.complete': 'Заполнено', 'acc.incomplete': 'Не заполнено',
    'acc.saveDelivery': 'Сохранить адрес', 'acc.privacy': 'Конфиденциальность', 'acc.showPurchases': 'Показывать мои покупки другим пользователям',
    'acc.security': 'Безопасность', 'acc.provider': 'Вход через', 'acc.provider.local': 'Email и пароль',
    'acc.provider.google': 'Google', 'acc.provider.vk': 'VK', 'acc.provider.facebook': 'Facebook', 'acc.provider.yandex': 'Yandex', 'acc.provider.mailru': 'Mail.ru', 'acc.provider.apple': 'Apple', 'acc.provider.phone': 'Телефон',
    'acc.needFields': 'Для оформления заказа не хватает:', 'upload.type': 'Поддерживаются только изображения JPEG, PNG или WebP', 'upload.count': 'Слишком много файлов',
    'cart.add': 'В корзину', 'cart.added': 'Добавлено в корзину', 'cart.subtotal': 'Подытог', 'cart.discount': 'Скидка', 'cart.total': 'Итого',
    'cart.coupon': 'Промокод', 'cart.apply': 'Применить', 'cart.unavailable': 'Недоступно', 'cart.empty': 'Корзина пуста',
    'cart.continueShopping': 'Продолжить покупки', 'cart.orderDone': 'Заказ оформлен', 'cart.shipTo': 'Адрес доставки',
    'cart.saveAndContinue': 'Сохранить и оформить', 'cart.goAccount': 'Открыть аккаунт',
    'support.title': 'Поддержка', 'support.placeholder': 'Напишите сообщение...', 'support.signInPrompt': 'Войдите, чтобы написать в поддержку',
    'support.autoReply': 'Мы ответим как можно скорее.',
    'admin.users': 'Пользователи', 'admin.dashboard': 'Обзор', 'admin.revenueMonth': 'Выручка за месяц', 'admin.ordersChart': 'Заказы по дням',
    'admin.search': 'Поиск', 'admin.allRoles': 'Все роли', 'admin.blocked': 'Заблокирован', 'admin.block': 'Заблокировать', 'admin.unblock': 'Разблокировать',
    'admin.saveChanges': 'Сохранить', 'admin.openChat': 'Открыть чат поддержки', 'admin.audit': 'Журнал действий', 'admin.inspector': 'Карточка пользователя',
    'admin.allStatuses': 'Все статусы', 'admin.lastSeen': 'Последний визит', 'admin.noThreads': 'Обращений пока нет.', 'admin.noUsers': 'Пользователи не найдены',
    'role.seller': 'Продавец',
    'auth.roleBuy': 'Хочу покупать', 'auth.roleSell': 'Хочу продавать', 'auth.orContinue': 'или продолжить через',
    'auth.withProvider': 'Войти через {provider}', 'auth.demoBadge': 'Демо',
    'auth.demoTitle': 'Демо-вход: {provider}',
    'auth.demoText': 'Это демонстрация без настоящей проверки у провайдера: введите любой email, и будет создан или найден аккаунт этого провайдера.',
    'auth.nameOptional': 'Имя (необязательно)', 'auth.send': 'Отправить',
    'auth.phoneTitle': 'Вход по номеру телефона', 'auth.phoneCode': 'Код из сообщения',
    'auth.sendCode': 'Получить код', 'auth.verify': 'Подтвердить', 'auth.demoCode': 'Демо-код: {code}',
    'auth.agreeBefore': 'Нажимая кнопку, вы принимаете:', 'auth.terms': 'Условия использования', 'auth.and': 'и', 'auth.privacy': 'политику конфиденциальности',
    'seller.tabProducts': 'Мои товары', 'seller.tabSales': 'Продажи', 'seller.statsReviews': 'Отзывы', 'seller.statsProducts': 'Товары', 'seller.statsSales': 'Продажи',
    'seller.edit': 'Редактировать', 'seller.hide': 'Скрыть', 'seller.show': 'Показать', 'seller.active': 'Активен', 'seller.hidden': 'Скрыт',
    'seller.status': 'Статус', 'seller.photos': 'Фотографии', 'seller.dropPhotos': 'Перетащите фото сюда или выберите файлы',
    'seller.copyFrom': 'Копировать из языка', 'seller.fillAll': 'Заполните название и описание на всех трех языках',
    'seller.editTitle': 'Редактировать товар', 'seller.newTitle': 'Новый товар', 'seller.cancel': 'Отмена',
    'seller.date': 'Дата', 'seller.product': 'Товар', 'seller.buyer': 'Покупатель', 'seller.description': 'Описание',
    'seller.cover': 'Обложка', 'seller.removePhoto': 'Удалить фото',
    'cat.sort': 'Сортировка', 'cat.sortNew': 'Сначала новые', 'cat.sortPriceAsc': 'Цена: по возрастанию', 'cat.sortPriceDesc': 'Цена: по убыванию', 'cat.sortRating': 'По рейтингу', 'cat.pageSize': 'На странице',
    'product.seller': 'Продавец', 'product.reviews': 'Отзывы', 'product.noReviews': 'Отзывов пока нет.', 'product.yourReview': 'Ваш отзыв',
    'product.onlyBuyers': 'Оставить отзыв может только покупатель этого товара.', 'product.alreadyReviewed': 'Вы уже оставляли отзыв об этом товаре.',
    'product.signInToReview': 'Войдите, чтобы оставить отзыв', 'product.deleteReview': 'Удалить отзыв',
    'product.gallery': 'Галерея', 'product.prevPhoto': 'Предыдущее фото', 'product.nextPhoto': 'Следующее фото', 'product.photoOf': 'Фото {n} из {total}',
    'user.sellerProducts': 'Товары продавца', 'user.reviewsWritten': 'Отзывы пользователя', 'user.purchases': 'Покупки',
    'user.purchasesHidden': 'Пользователь скрыл свои покупки.', 'user.noReviews': 'Отзывов пока нет.', 'user.noPurchases': 'Покупок пока нет.'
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
    'acc.title': 'Аккаунт', 'acc.sub': 'Профиль, жеткізу мекенжайы және құпиялылық параметрлері.',
    'acc.register': 'Тіркелу', 'acc.login': 'Кіру', 'f.password': 'Құпия сөз', 'f.passwordHint': 'Құпия сөз, кемінде 6 таңба',
    'acc.registerBtn': 'Тіркелу', 'acc.loginBtn': 'Кіру', 'acc.profile': 'Менің профилім', 'acc.logout': 'Шығу', 'acc.role': 'Рөл',
    'acc.created': 'Тіркелген күні', 'acc.guest': 'Кірмегенсіз', 'acc.signin': 'Кіру', 'acc.registered': 'Аккаунт жасалды, енді кіріңіз',
    'acc.loggedAs': 'Сіз {role} ретінде кірдіңіз', 'acc.expired': 'Сессия аяқталды, қайта кіріңіз',
    'role.admin': 'Әкімші', 'role.customer': 'Сатып алушы',
    'api.title': 'API қате кодтары', 'api.sub': 'Сервер жауабын көру үшін кодты басыңыз.', 'api.response': 'Сервер жауабы',
    'confirm': 'Жоюды растаңыз', 'loginToOrder': 'Тапсырыс беру үшін аккаунтқа кіріңіз', 'theme': 'Тақырыпты ауыстыру', 'saved': 'Сақталды',
    'nav.cart': 'Себет', 'nav.admin': 'Әкімші панелі', 'nav.seller': 'Сатушы панелі', 'appearance': 'Сыртқы түрі',
    'footer.apiDocs': 'API құжаттамасы', 'loading': 'Жүктелуде...', 'retry': 'Қайталау', 'close': 'Жабу', 'home': 'Басты бетке',
    'net.slow': 'Баяу байланыс. Бет әдеттегіден ұзағырақ жүктелуі мүмкін.', 'net.offline': 'Интернет байланысы жоқ.',
    'net.timeout': 'Сервер жауабын күту уақыты асып кетті.', 'net.failed': 'Сұранысты орындау мүмкін болмады.',
    'login.noAccount': 'Аккаунтыңыз жоқ па?', 'login.haveAccount': 'Аккаунтыңыз бар ма?',
    'user.menu': 'Пайдаланушы мәзірі', 'pagination.label': 'Беттер', 'pagination.prev': 'Алдыңғы', 'pagination.next': 'Келесі', 'pagination.page': '{n} бет',
    'stars.rating': 'Баға: 5-тен {n}',
    'errorView.400.title': 'Қате сұраныс', 'errorView.400.text': 'Енгізілген деректерді тексеріп, сұранысты қайта жіберіңіз.',
    'errorView.401.title': 'Кіру қажет', 'errorView.401.text': 'Жалғастыру үшін аккаунтқа кіріңіз.',
    'errorView.403.title': 'Қолжетімділік жоқ', 'errorView.403.text': 'Бұл әрекетті орындауға құқығыңыз жоқ.',
    'errorView.404.title': 'Бет табылмады', 'errorView.404.text': 'Мекенжай ескірген немесе қате енгізілген болуы мүмкін.',
    'errorView.409.title': 'Деректер қайшылығы', 'errorView.409.text': 'Деректер өзгертіліп қойған. Бетті жаңартып, қайталап көріңіз.',
    'errorView.422.title': 'Деректер тексеруден өтпеді', 'errorView.422.text': 'Толтырылған өрістерді тексеріп, қателерді түзетіңіз.',
    'errorView.429.title': 'Сұраныстар тым көп', 'errorView.429.text': 'Біраз күтіп, қайталап көріңіз.',
    'errorView.500.title': 'Сервердің ішкі қатесі', 'errorView.500.text': 'Сервер жағында қате орын алды. Кейінірек қайталап көріңіз.',
    'errorView.503.title': 'Сервис уақытша қолжетімсіз', 'errorView.503.text': 'Сервер немесе дерекқор уақытша қолжетімсіз. Кейінірек қайталап көріңіз.',
    'appearance.mode': 'Режим', 'appearance.mode.light': 'Жарық', 'appearance.mode.dark': 'Қараңғы', 'appearance.mode.system': 'Жүйелік',
    'appearance.accent': 'Негізгі түс', 'appearance.background': 'Фон', 'appearance.custom': 'Өз түсіңіз', 'appearance.reset': 'Қалпына келтіру',
    'appearance.accent.indigo': 'Индиго', 'appearance.accent.blue': 'Көк', 'appearance.accent.teal': 'Көкжасыл', 'appearance.accent.green': 'Жасыл',
    'appearance.accent.orange': 'Қызғылт сары', 'appearance.accent.rose': 'Қызғылт', 'appearance.accent.purple': 'Күлгін', 'appearance.accent.slate': 'Көк-сұр',
    'appearance.bg.white': 'Ақ', 'appearance.bg.warm': 'Жылы', 'appearance.bg.cool': 'Салқын', 'appearance.bg.mint': 'Жалбызды', 'appearance.bg.paper': 'Қағаз түстес',
    'appearance.bg.navy': 'Қою көк', 'appearance.bg.graphite': 'Графит', 'appearance.bg.black': 'Қара', 'appearance.bg.plum': 'Өрікті', 'appearance.bg.forest': 'Орман',
    'f.city': 'Қала',
    'acc.avatar': 'Аватар', 'acc.avatarChange': 'Өзгерту', 'acc.avatarRemove': 'Жою', 'acc.avatarSave': 'Аватарды сақтау',
    'acc.saveName': 'Атыңызды сақтау', 'acc.delivery': 'Жеткізу деректері', 'acc.complete': 'Толық', 'acc.incomplete': 'Толық емес',
    'acc.saveDelivery': 'Мекенжайды сақтау', 'acc.privacy': 'Құпиялылық', 'acc.showPurchases': 'Сатып алуларымды басқа пайдаланушыларға көрсету',
    'acc.security': 'Қауіпсіздік', 'acc.provider': 'Кіру тәсілі', 'acc.provider.local': 'Email және құпия сөз',
    'acc.provider.google': 'Google', 'acc.provider.vk': 'VK', 'acc.provider.facebook': 'Facebook', 'acc.provider.yandex': 'Yandex', 'acc.provider.mailru': 'Mail.ru', 'acc.provider.apple': 'Apple', 'acc.provider.phone': 'Телефон',
    'acc.needFields': 'Тапсырыс беру үшін жетіспейтін өрістер:', 'upload.type': 'Тек JPEG, PNG немесе WebP суреттері қолдау табады', 'upload.count': 'Файлдар тым көп',
    'cart.add': 'Себетке қосу', 'cart.added': 'Себетке қосылды', 'cart.subtotal': 'Аралық жиын', 'cart.discount': 'Жеңілдік', 'cart.total': 'Барлығы',
    'cart.coupon': 'Промокод', 'cart.apply': 'Қолдану', 'cart.unavailable': 'Қолжетімді емес', 'cart.empty': 'Себет бос',
    'cart.continueShopping': 'Сатып алуды жалғастыру', 'cart.orderDone': 'Тапсырыс рәсімделді', 'cart.shipTo': 'Жеткізу мекенжайы',
    'cart.saveAndContinue': 'Сақтап, тапсырыс беру', 'cart.goAccount': 'Аккаунтты ашу',
    'support.title': 'Қолдау', 'support.placeholder': 'Хабарлама жазыңыз...', 'support.signInPrompt': 'Қолдауға жазу үшін кіріңіз',
    'support.autoReply': 'Біз мүмкіндігінше тез жауап береміз.',
    'admin.users': 'Пайдаланушылар', 'admin.dashboard': 'Шолу', 'admin.revenueMonth': 'Ай табысы', 'admin.ordersChart': 'Күндер бойынша тапсырыстар',
    'admin.search': 'Іздеу', 'admin.allRoles': 'Барлық рөлдер', 'admin.blocked': 'Бұғатталған', 'admin.block': 'Бұғаттау', 'admin.unblock': 'Бұғатты шешу',
    'admin.saveChanges': 'Сақтау', 'admin.openChat': 'Қолдау чатын ашу', 'admin.audit': 'Әрекеттер журналы', 'admin.inspector': 'Пайдаланушы карточкасы',
    'admin.allStatuses': 'Барлық күйлер', 'admin.lastSeen': 'Соңғы кіру', 'admin.noThreads': 'Өтініштер әлі жоқ.', 'admin.noUsers': 'Пайдаланушылар табылмады',
    'role.seller': 'Сатушы',
    'auth.roleBuy': 'Сатып алғым келеді', 'auth.roleSell': 'Сатушы болғым келеді', 'auth.orContinue': 'немесе осы арқылы жалғастырыңыз',
    'auth.withProvider': '{provider} арқылы кіру', 'auth.demoBadge': 'Демо',
    'auth.demoTitle': 'Демо-кіру: {provider}',
    'auth.demoText': 'Бұл нақты провайдерде тексерусіз демо: кез келген email енгізіңіз, сол провайдердің аккаунты жасалады немесе табылады.',
    'auth.nameOptional': 'Аты (міндетті емес)', 'auth.send': 'Жіберу',
    'auth.phoneTitle': 'Телефон нөмірімен кіру', 'auth.phoneCode': 'Хабарламадағы код',
    'auth.sendCode': 'Код алу', 'auth.verify': 'Растау', 'auth.demoCode': 'Демо-код: {code}',
    'auth.agreeBefore': 'Түймені басу арқылы сіз қабылдайсыз:', 'auth.terms': 'Пайдалану шарттарын', 'auth.and': 'және', 'auth.privacy': 'құпиялылық саясатын',
    'seller.tabProducts': 'Менің тауарларым', 'seller.tabSales': 'Сатулар', 'seller.statsReviews': 'Пікірлер', 'seller.statsProducts': 'Тауарлар', 'seller.statsSales': 'Сатулар',
    'seller.edit': 'Өңдеу', 'seller.hide': 'Жасыру', 'seller.show': 'Көрсету', 'seller.active': 'Белсенді', 'seller.hidden': 'Жасырын',
    'seller.status': 'Күйі', 'seller.photos': 'Фотосуреттер', 'seller.dropPhotos': 'Фотосуреттерді осында сүйреп әкеліңіз немесе файлдарды таңдаңыз',
    'seller.copyFrom': 'Тілден көшіру', 'seller.fillAll': 'Атау мен сипаттаманы үш тілде де толтырыңыз',
    'seller.editTitle': 'Тауарды өңдеу', 'seller.newTitle': 'Жаңа тауар', 'seller.cancel': 'Бас тарту',
    'seller.date': 'Күні', 'seller.product': 'Тауар', 'seller.buyer': 'Сатып алушы', 'seller.description': 'Сипаттама',
    'seller.cover': 'Мұқаба', 'seller.removePhoto': 'Фотоны жою',
    'cat.sort': 'Сұрыптау', 'cat.sortNew': 'Алдымен жаңалар', 'cat.sortPriceAsc': 'Бағасы: арзаннан қымбатқа', 'cat.sortPriceDesc': 'Бағасы: қымбаттан арзанға', 'cat.sortRating': 'Рейтинг бойынша', 'cat.pageSize': 'Бетте',
    'product.seller': 'Сатушы', 'product.reviews': 'Пікірлер', 'product.noReviews': 'Пікірлер әлі жоқ.', 'product.yourReview': 'Сіздің пікіріңіз',
    'product.onlyBuyers': 'Бұл тауарға пікірді тек оны сатып алған адам қалдыра алады.', 'product.alreadyReviewed': 'Сіз бұл тауар туралы пікір қалдырдыңыз.',
    'product.signInToReview': 'Пікір қалдыру үшін кіріңіз', 'product.deleteReview': 'Пікірді жою',
    'product.gallery': 'Галерея', 'product.prevPhoto': 'Алдыңғы фото', 'product.nextPhoto': 'Келесі фото', 'product.photoOf': 'Фото: {n} / {total}',
    'user.sellerProducts': 'Сатушы тауарлары', 'user.reviewsWritten': 'Пайдаланушы пікірлері', 'user.purchases': 'Сатып алулар',
    'user.purchasesHidden': 'Пайдаланушы сатып алуларын жасырды.', 'user.noReviews': 'Пікірлер әлі жоқ.', 'user.noPurchases': 'Сатып алулар әлі жоқ.'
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
    'acc.title': 'Account', 'acc.sub': 'Profile, delivery address and privacy settings.',
    'acc.register': 'Sign up', 'acc.login': 'Sign in', 'f.password': 'Password', 'f.passwordHint': 'Password, at least 6 characters',
    'acc.registerBtn': 'Create account', 'acc.loginBtn': 'Sign in', 'acc.profile': 'My profile', 'acc.logout': 'Sign out', 'acc.role': 'Role',
    'acc.created': 'Registered', 'acc.guest': 'Not signed in', 'acc.signin': 'Sign in', 'acc.registered': 'Account created, now sign in',
    'acc.loggedAs': 'Signed in as {role}', 'acc.expired': 'Session expired, please sign in again',
    'role.admin': 'Administrator', 'role.customer': 'Customer',
    'api.title': 'API error codes', 'api.sub': 'Click a code to see the server response.', 'api.response': 'Server response',
    'confirm': 'Confirm deletion', 'loginToOrder': 'Sign in to place an order', 'theme': 'Toggle theme', 'saved': 'Saved',
    'nav.cart': 'Cart', 'nav.admin': 'Admin panel', 'nav.seller': 'Seller dashboard', 'appearance': 'Appearance',
    'footer.apiDocs': 'API docs', 'loading': 'Loading...', 'retry': 'Retry', 'close': 'Close', 'home': 'Home',
    'net.slow': 'Slow connection. The page may load slower than usual.', 'net.offline': 'You are offline.',
    'net.timeout': 'Server response timed out.', 'net.failed': 'Request failed.',
    'login.noAccount': 'No account?', 'login.haveAccount': 'Already have an account?',
    'user.menu': 'User menu', 'pagination.label': 'Pages', 'pagination.prev': 'Previous', 'pagination.next': 'Next', 'pagination.page': 'Page {n}',
    'stars.rating': 'Rating: {n} out of 5',
    'errorView.400.title': 'Bad request', 'errorView.400.text': 'Check the data you entered and send the request again.',
    'errorView.401.title': 'Sign-in required', 'errorView.401.text': 'Sign in to your account to continue.',
    'errorView.403.title': 'Access denied', 'errorView.403.text': 'You do not have permission to perform this action.',
    'errorView.404.title': 'Page not found', 'errorView.404.text': 'The address may be outdated or entered incorrectly.',
    'errorView.409.title': 'Data conflict', 'errorView.409.text': 'The data has already changed. Refresh the page and try again.',
    'errorView.422.title': 'Data failed validation', 'errorView.422.text': 'Check the filled-in fields and fix the errors.',
    'errorView.429.title': 'Too many requests', 'errorView.429.text': 'Wait a moment and try again.',
    'errorView.500.title': 'Internal server error', 'errorView.500.text': 'Something went wrong on the server side. Please try again later.',
    'errorView.503.title': 'Service temporarily unavailable', 'errorView.503.text': 'The server or database is temporarily unavailable. Please try again later.',
    'appearance.mode': 'Mode', 'appearance.mode.light': 'Light', 'appearance.mode.dark': 'Dark', 'appearance.mode.system': 'System',
    'appearance.accent': 'Accent color', 'appearance.background': 'Background', 'appearance.custom': 'Custom color', 'appearance.reset': 'Reset',
    'appearance.accent.indigo': 'Indigo', 'appearance.accent.blue': 'Blue', 'appearance.accent.teal': 'Teal', 'appearance.accent.green': 'Green',
    'appearance.accent.orange': 'Orange', 'appearance.accent.rose': 'Rose', 'appearance.accent.purple': 'Purple', 'appearance.accent.slate': 'Slate',
    'appearance.bg.white': 'White', 'appearance.bg.warm': 'Warm', 'appearance.bg.cool': 'Cool', 'appearance.bg.mint': 'Mint', 'appearance.bg.paper': 'Paper',
    'appearance.bg.navy': 'Navy', 'appearance.bg.graphite': 'Graphite', 'appearance.bg.black': 'Black', 'appearance.bg.plum': 'Plum', 'appearance.bg.forest': 'Forest',
    'f.city': 'City',
    'acc.avatar': 'Avatar', 'acc.avatarChange': 'Change', 'acc.avatarRemove': 'Remove', 'acc.avatarSave': 'Save avatar',
    'acc.saveName': 'Save name', 'acc.delivery': 'Delivery details', 'acc.complete': 'Complete', 'acc.incomplete': 'Incomplete',
    'acc.saveDelivery': 'Save address', 'acc.privacy': 'Privacy', 'acc.showPurchases': 'Show my purchases to other users',
    'acc.security': 'Security', 'acc.provider': 'Signed in with', 'acc.provider.local': 'Email and password',
    'acc.provider.google': 'Google', 'acc.provider.vk': 'VK', 'acc.provider.facebook': 'Facebook', 'acc.provider.yandex': 'Yandex', 'acc.provider.mailru': 'Mail.ru', 'acc.provider.apple': 'Apple', 'acc.provider.phone': 'Phone',
    'acc.needFields': 'Missing fields needed to place an order:', 'upload.type': 'Only JPEG, PNG or WebP images are supported', 'upload.count': 'Too many files',
    'cart.add': 'Add to cart', 'cart.added': 'Added to cart', 'cart.subtotal': 'Subtotal', 'cart.discount': 'Discount', 'cart.total': 'Total',
    'cart.coupon': 'Promo code', 'cart.apply': 'Apply', 'cart.unavailable': 'Unavailable', 'cart.empty': 'Your cart is empty',
    'cart.continueShopping': 'Continue shopping', 'cart.orderDone': 'Order placed', 'cart.shipTo': 'Delivery address',
    'cart.saveAndContinue': 'Save and checkout', 'cart.goAccount': 'Open account',
    'support.title': 'Support', 'support.placeholder': 'Type a message...', 'support.signInPrompt': 'Sign in to contact support',
    'support.autoReply': 'We will answer as soon as possible.',
    'admin.users': 'Users', 'admin.dashboard': 'Overview', 'admin.revenueMonth': 'Revenue this month', 'admin.ordersChart': 'Orders by day',
    'admin.search': 'Search', 'admin.allRoles': 'All roles', 'admin.blocked': 'Blocked', 'admin.block': 'Block', 'admin.unblock': 'Unblock',
    'admin.saveChanges': 'Save', 'admin.openChat': 'Open support chat', 'admin.audit': 'Audit log', 'admin.inspector': 'User details',
    'admin.allStatuses': 'All statuses', 'admin.lastSeen': 'Last seen', 'admin.noThreads': 'No conversations yet.', 'admin.noUsers': 'No users found',
    'role.seller': 'Seller',
    'auth.roleBuy': 'I want to buy', 'auth.roleSell': 'I want to sell', 'auth.orContinue': 'or continue with',
    'auth.withProvider': 'Sign in with {provider}', 'auth.demoBadge': 'Demo',
    'auth.demoTitle': 'Demo sign-in: {provider}',
    'auth.demoText': 'This is a demonstration without real provider verification: enter any email and an account for this provider will be created or found.',
    'auth.nameOptional': 'Name (optional)', 'auth.send': 'Send',
    'auth.phoneTitle': 'Phone sign-in', 'auth.phoneCode': 'Code from message',
    'auth.sendCode': 'Get code', 'auth.verify': 'Verify', 'auth.demoCode': 'Demo code: {code}',
    'auth.agreeBefore': 'By continuing, you accept:', 'auth.terms': 'Terms of Use', 'auth.and': 'and', 'auth.privacy': 'Privacy Policy',
    'seller.tabProducts': 'My products', 'seller.tabSales': 'Sales', 'seller.statsReviews': 'Reviews', 'seller.statsProducts': 'Products', 'seller.statsSales': 'Sales',
    'seller.edit': 'Edit', 'seller.hide': 'Hide', 'seller.show': 'Show', 'seller.active': 'Active', 'seller.hidden': 'Hidden',
    'seller.status': 'Status', 'seller.photos': 'Photos', 'seller.dropPhotos': 'Drag photos here or choose files',
    'seller.copyFrom': 'Copy from language', 'seller.fillAll': 'Fill in the name and description in all three languages',
    'seller.editTitle': 'Edit product', 'seller.newTitle': 'New product', 'seller.cancel': 'Cancel',
    'seller.date': 'Date', 'seller.product': 'Product', 'seller.buyer': 'Buyer', 'seller.description': 'Description',
    'seller.cover': 'Cover', 'seller.removePhoto': 'Remove photo',
    'cat.sort': 'Sort', 'cat.sortNew': 'Newest first', 'cat.sortPriceAsc': 'Price: low to high', 'cat.sortPriceDesc': 'Price: high to low', 'cat.sortRating': 'Top rated', 'cat.pageSize': 'Per page',
    'product.seller': 'Seller', 'product.reviews': 'Reviews', 'product.noReviews': 'No reviews yet.', 'product.yourReview': 'Your review',
    'product.onlyBuyers': 'Only a buyer of this product can leave a review.', 'product.alreadyReviewed': 'You have already reviewed this product.',
    'product.signInToReview': 'Sign in to leave a review', 'product.deleteReview': 'Delete review',
    'product.gallery': 'Gallery', 'product.prevPhoto': 'Previous photo', 'product.nextPhoto': 'Next photo', 'product.photoOf': 'Photo {n} of {total}',
    'user.sellerProducts': 'Seller products', 'user.reviewsWritten': 'User reviews', 'user.purchases': 'Purchases',
    'user.purchasesHidden': 'This user has hidden their purchases.', 'user.noReviews': 'No reviews yet.', 'user.noPurchases': 'No purchases yet.'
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

// Сохраняет язык также в cookie, чтобы серверные страницы ошибок использовали тот же язык
function saveLang(code) {
  localStorage.setItem('lang', code);
  document.cookie = 'lang=' + encodeURIComponent(code) + '; path=/; max-age=31536000; samesite=lax';
}

saveLang(lang);

function setLang(code) {
  lang = code;
  saveLang(code);
  applyI18n();
  window.dispatchEvent(new CustomEvent('app-language-change'));
}

const money = (n) => new Intl.NumberFormat(LOCALES[lang], { maximumFractionDigits: 0 }).format(Number(n)) + ' ₸';

// Текущий язык для модулей, которым нужен сам код языка, а не перевод
function getLang() {
  return lang;
}

// Выбирает локализованное значение объекта: текущий язык, затем ru, kk, en, затем первое непустое
function pick(obj, langCode = lang) {
  if (!obj || typeof obj !== 'object') return obj ?? '';
  for (const code of [langCode, 'ru', 'kk', 'en']) {
    if (typeof obj[code] === 'string' && obj[code].trim() !== '') return obj[code];
  }
  const first = Object.values(obj).find((v) => typeof v === 'string' && v.trim() !== '');
  return first || '';
}

export { I18N, LANGS, LOCALES, t, applyI18n, setLang, money, getLang, pick };
