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
  'http.413': { ru: 'Слишком большой запрос', kk: 'Сұраныс тым үлкен', en: 'Payload too large' },

  'err.route': { ru: 'Маршрут не найден', kk: 'Маршрут табылмады', en: 'Route not found' },
  'err.validation': { ru: 'Ошибка валидации', kk: 'Валидация қатесі', en: 'Validation error' },
  'err.duplicate': { ru: 'Такая запись уже существует', kk: 'Мұндай жазба бұрыннан бар', en: 'Record already exists' },
  'err.badFormat': { ru: 'Неверный формат id или JSON', kk: 'id немесе JSON пішімі қате', en: 'Invalid id or JSON format' },
  'err.dbDown': { ru: 'База данных недоступна', kk: 'Дерекқор қолжетімсіз', en: 'Database is unavailable' },
  'err.internal': { ru: 'Внутренняя ошибка сервера', kk: 'Сервердің ішкі қатесі', en: 'Internal server error' },
  'err.idInt': { ru: 'id должен быть целым числом', kk: 'id бүтін сан болуы керек', en: 'id must be an integer' },
  'err.tooLarge': { ru: 'Тело запроса слишком большое', kk: 'Сұраныс мәтіні тым үлкен', en: 'Request body is too large' },

  'page.brand': { ru: 'Техномаркет', kk: 'Техномаркет', en: 'TechMarket' },
  'page.home': { ru: 'На главную', kk: 'Басты бетке', en: 'Home' },
  'page.back': { ru: 'Назад', kk: 'Артқа', en: 'Back' },
  'page.retry': { ru: 'Попробовать снова', kk: 'Қайталап көру', en: 'Try again' },
  'page.400.title': { ru: 'Неверный запрос', kk: 'Қате сұраныс', en: 'Bad request' },
  'page.400.text': { ru: 'Проверьте введённые данные и отправьте запрос ещё раз.', kk: 'Енгізілген деректерді тексеріп, сұранысты қайта жіберіңіз.', en: 'Check the data you entered and send the request again.' },
  'page.401.title': { ru: 'Требуется вход', kk: 'Кіру қажет', en: 'Sign-in required' },
  'page.401.text': { ru: 'Войдите в аккаунт, чтобы продолжить.', kk: 'Жалғастыру үшін аккаунтқа кіріңіз.', en: 'Sign in to your account to continue.' },
  'page.403.title': { ru: 'Доступ запрещён', kk: 'Қолжетімділік жоқ', en: 'Access denied' },
  'page.403.text': { ru: 'У вас нет прав для этого действия.', kk: 'Бұл әрекетті орындауға құқығыңыз жоқ.', en: 'You do not have permission to perform this action.' },
  'page.404.title': { ru: 'Страница не найдена', kk: 'Бет табылмады', en: 'Page not found' },
  'page.404.text': { ru: 'Возможно, адрес устарел или был введён с ошибкой.', kk: 'Мекенжай ескірген немесе қате енгізілген болуы мүмкін.', en: 'The address may be outdated or entered incorrectly.' },
  'page.409.title': { ru: 'Конфликт данных', kk: 'Деректер қайшылығы', en: 'Data conflict' },
  'page.409.text': { ru: 'Данные уже изменились. Обновите страницу и попробуйте ещё раз.', kk: 'Деректер өзгертіліп қойған. Бетті жаңартып, қайталап көріңіз.', en: 'The data has already changed. Refresh the page and try again.' },
  'page.413.title': { ru: 'Слишком большой запрос', kk: 'Сұраныс тым үлкен', en: 'Payload too large' },
  'page.413.text': { ru: 'Уменьшите объём отправляемых данных и попробуйте ещё раз.', kk: 'Жіберілетін деректер көлемін азайтып, қайталап көріңіз.', en: 'Reduce the amount of data you send and try again.' },
  'page.422.title': { ru: 'Данные не прошли проверку', kk: 'Деректер тексеруден өтпеді', en: 'Data failed validation' },
  'page.422.text': { ru: 'Проверьте заполненные поля и исправьте ошибки.', kk: 'Толтырылған өрістерді тексеріп, қателерді түзетіңіз.', en: 'Check the filled-in fields and fix the errors.' },
  'page.429.title': { ru: 'Слишком много запросов', kk: 'Сұраныстар тым көп', en: 'Too many requests' },
  'page.429.text': { ru: 'Подождите немного и попробуйте ещё раз.', kk: 'Біраз күтіп, қайталап көріңіз.', en: 'Wait a moment and try again.' },
  'page.500.title': { ru: 'Внутренняя ошибка сервера', kk: 'Сервердің ішкі қатесі', en: 'Internal server error' },
  'page.500.text': { ru: 'Что-то пошло не так на стороне сервера. Попробуйте позже.', kk: 'Сервер жағында қате орын алды. Кейінірек қайталап көріңіз.', en: 'Something went wrong on the server side. Please try again later.' },
  'page.503.title': { ru: 'Сервис временно недоступен', kk: 'Сервис уақытша қолжетімсіз', en: 'Service temporarily unavailable' },
  'page.503.text': { ru: 'Сервер или база данных временно недоступны. Попробуйте позже.', kk: 'Сервер немесе дерекқор уақытша қолжетімсіз. Кейінірек қайталап көріңіз.', en: 'The server or database is temporarily unavailable. Please try again later.' },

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
  'auth.blocked': { ru: 'Аккаунт заблокирован', kk: 'Аккаунт бұғатталған', en: 'Account is blocked' },
  'auth.phone': { ru: 'phone: обязателен формат + и 10-15 цифр', kk: 'phone: + белгісімен және 10-15 санмен жазылуы керек', en: 'phone: must start with + and contain 10-15 digits' },
  'auth.provider': { ru: 'Этот способ входа недоступен', kk: 'Бұл кіру әдісі қолжетімді емес', en: 'This sign-in method is unavailable' },
  'auth.code': { ru: 'Неверный или истекший код', kk: 'Код қате немесе мерзімі өткен', en: 'Invalid or expired code' },

  'nf.product': { ru: 'Товар не найден', kk: 'Тауар табылмады', en: 'Product not found' },
  'nf.order': { ru: 'Заказ не найден', kk: 'Тапсырыс табылмады', en: 'Order not found' },
  'nf.customer': { ru: 'Покупатель не найден', kk: 'Сатып алушы табылмады', en: 'Customer not found' },
  'nf.coupon': { ru: 'Купон не найден', kk: 'Купон табылмады', en: 'Coupon not found' },
  'nf.review': { ru: 'Отзыв не найден', kk: 'Пікір табылмады', en: 'Review not found' },

  'product.owner': { ru: 'Можно изменять только свои товары', kk: 'Тек өз тауарларыңызды өзгертуге болады', en: 'You can only modify your own products' },
  'review.notBuyer': { ru: 'Оставить отзыв может только покупатель этого товара', kk: 'Бұл тауарды сатып алған адам ғана пікір қалдыра алады', en: 'Only a buyer of this product can leave a review' },
  'review.duplicate': { ru: 'Вы уже оставляли отзыв об этом товаре', kk: 'Сіз бұл тауар туралы пікір қалдырдыңыз', en: 'You have already reviewed this product' },
  'support.text': { ru: 'text: от 1 до 1000 символов', kk: 'text: 1-ден 1000 таңбаға дейін', en: 'text: 1 to 1000 characters' },
  'upload.type': { ru: 'Поддерживаются только изображения JPEG, PNG или WebP', kk: 'Тек JPEG, PNG немесе WebP суреттері қолдау табады', en: 'Only JPEG, PNG or WebP images are supported' },
  'upload.size': { ru: 'Файл слишком большой', kk: 'Файл тым үлкен', en: 'File is too large' },
  'upload.count': { ru: 'Слишком много файлов', kk: 'Файлдар тым көп', en: 'Too many files' },
  'cart.empty': { ru: 'Корзина пуста', kk: 'Себет бос', en: 'Cart is empty' },
  'cart.limit': { ru: 'Превышен лимит корзины', kk: 'Себет шегі асып кетті', en: 'Cart limit exceeded' },
  'profile.incomplete': { ru: 'Не заполнены обязательные данные доставки', kk: 'Жеткізудің міндетті деректері толтырылмаған', en: 'Required delivery details are missing' },
  'coupon.notAssigned': { ru: 'Купон не назначен этому покупателю', kk: 'Бұл купон сатып алушыға берілмеген', en: 'Coupon is not assigned to this customer' },
  'coupon.notStarted': { ru: 'Купон ещё не действует', kk: 'Купон әлі қолданыста емес', en: 'Coupon is not active yet' },
  'coupon.expired': { ru: 'Срок действия купона истёк', kk: 'Купонның қолданыс мерзімі өтті', en: 'Coupon has expired' },
  'coupon.minTotal': { ru: 'Сумма заказа меньше минимальной для этого купона', kk: 'Тапсырыс сомасы купон үшін ең аз сомадан кем', en: 'Order total is below the coupon minimum' },
  'coupon.category': { ru: 'Купон не применяется к товарам в корзине', kk: 'Купон себеттегі тауарларға қолданылмайды', en: 'Coupon does not apply to the items in your cart' },
  'coupon.limit': { ru: 'Исчерпан общий лимит использований купона', kk: 'Купонды қолданудың жалпы шегі таусылды', en: 'Coupon usage limit reached' },
  'coupon.userLimit': { ru: 'Исчерпан ваш лимит использований этого купона', kk: 'Бұл купонды қолданудың сізге арналған шегі таусылды', en: 'Your usage limit for this coupon is reached' },
  'conflict.orderStatus': { ru: 'Нельзя изменить статус заказа на выбранный', kk: 'Тапсырыс күйін таңдалған күйге өзгертуге болмайды', en: 'Order cannot be changed to the selected status' },
  'conflict.cancelled': { ru: 'Заказ уже отменён или его нельзя отменить', kk: 'Тапсырыс бұрыннан тоқтатылған немесе оны тоқтатуға болмайды', en: 'Order is already cancelled or cannot be cancelled' },
  'cart.reserved': { ru: 'Часть товара зарезервирована другими покупателями', kk: 'Тауардың бір бөлігі басқа сатып алушыларда брондалған', en: 'Part of the stock is reserved by other customers' },
  'v.question.text': { ru: 'question: от 2 до 1000 символов', kk: 'question: 2-ден 1000 таңбаға дейін', en: 'question: 2 to 1000 characters' },
  'v.answer.text': { ru: 'answer: от 2 до 1000 символов', kk: 'answer: 2-ден 1000 таңбаға дейін', en: 'answer: 2 to 1000 characters' },
  'qa.forbidden': { ru: 'Отвечать может только продавец этого товара или администратор', kk: 'Жауапты тек осы тауардың сатушысы немесе әкімші бере алады', en: 'Only the seller of this product or an admin can answer' },
  'nf.question': { ru: 'Вопрос не найден', kk: 'Сұрақ табылмады', en: 'Question not found' },
  'nf.payment': { ru: 'Платёж не найден', kk: 'Төлем табылмады', en: 'Payment not found' },
  'payment.idempotencyRequired': { ru: 'Нужен заголовок Idempotency-Key', kk: 'Idempotency-Key тақырыбы қажет', en: 'Idempotency-Key header is required' },
  'payment.idempotencyConflict': { ru: 'Этот ключ идемпотентности уже использован для другого заказа', kk: 'Бұл идемпотенттілік кілті басқа тапсырысқа қолданылған', en: 'This idempotency key was already used for another order' },
  'payment.unavailable': { ru: 'Этот платёжный провайдер сейчас недоступен', kk: 'Бұл төлем провайдері қазір қолжетімді емес', en: 'This payment provider is unavailable' },
  'payment.signature': { ru: 'Неверная подпись webhook', kk: 'Webhook қолтаңбасы қате', en: 'Invalid webhook signature' },
  'v.coupon.type': { ru: 'type: percent или fixed', kk: 'type: percent немесе fixed', en: 'type: percent or fixed' },
  'v.coupon.value': { ru: 'discount: минимум 1', kk: 'discount: кемінде 1', en: 'discount: at least 1' },
  'v.coupon.minTotal': { ru: 'minTotal: не меньше 0', kk: 'minTotal: 0-ден кем емес', en: 'minTotal: at least 0' },
  'v.coupon.dates': { ru: 'Дата окончания должна быть позже даты начала', kk: 'Аяқталу күні басталу күнінен кейін болуы керек', en: 'End date must be after start date' },
  'v.coupon.category': { ru: 'category: phones, laptops, accessories или пусто', kk: 'category: phones, laptops, accessories немесе бос', en: 'category: phones, laptops, accessories or empty' },
  'v.coupon.limit': { ru: 'Лимиты должны быть положительными целыми числами', kk: 'Шектер оң бүтін сандар болуы керек', en: 'Limits must be positive integers' },
  'auth.locked': { ru: 'Аккаунт временно заблокирован после нескольких неверных попыток входа. Попробуйте позже или обратитесь к администратору: {email}', kk: 'Аккаунт бірнеше сәтсіз кіру әрекетінен кейін уақытша бұғатталды. Кейінірек қайталап көріңіз немесе әкімшіге хабарласыңыз: {email}', en: 'Account temporarily locked after several failed sign-in attempts. Try again later or contact the administrator: {email}' },
  'auth.codeInvalid': { ru: 'Неверный код подтверждения', kk: 'Растау коды қате', en: 'Invalid confirmation code' },
  'auth.2faState': { ru: 'Двухфакторная аутентификация уже настроена или не настроена', kk: 'Екі факторлы аутентификация бұрыннан бапталған немесе бапталмаған', en: 'Two-factor authentication is already set up or not set up yet' },
  'return.window': { ru: 'Срок возврата для этого заказа истёк', kk: 'Бұл тапсырыс үшін қайтару мерзімі өтті', en: 'The return window for this order has expired' },
  'return.orderState': { ru: 'Вернуть можно только товар из доставленного заказа', kk: 'Тауарды тек жеткізілген тапсырыстан қайтаруға болады', en: 'Only items from a delivered order can be returned' },
  'return.duplicate': { ru: 'По этой позиции уже есть открытый запрос на возврат', kk: 'Бұл позиция бойынша ашық қайтару сұранысы бар', en: 'An open return request already exists for this item' },
  'return.state': { ru: 'Нельзя выполнить это действие с запросом на возврат в текущем состоянии', kk: 'Қайтару сұранысын қазіргі күйде бұл әрекетті орындауға болмайды', en: 'This action is not allowed for the return request in its current state' },
  'return.forbidden': { ru: 'Это действие доступно только участнику возврата', kk: 'Бұл әрекет тек қайтару қатысушысына қолжетімді', en: 'Only a participant of this return can perform this action' },
  'return.reason': { ru: 'reason: от 2 до 500 символов', kk: 'reason: 2-ден 500 таңбаға дейін', en: 'reason: 2 to 500 characters' },
  'return.text': { ru: 'text: от 1 до 1000 символов', kk: 'text: 1-ден 1000 таңбаға дейін', en: 'text: 1 to 1000 characters' },
  'return.decision': { ru: 'decision: approve или reject', kk: 'decision: approve немесе reject', en: 'decision: approve or reject' },
  'nf.return': { ru: 'Запрос на возврат не найден', kk: 'Қайтару сұранысы табылмады', en: 'Return request not found' },
  'nf.orderItem': { ru: 'Позиция заказа не найдена', kk: 'Тапсырыс позициясы табылмады', en: 'Order item not found' },
  'payout.amount': { ru: 'amount: положительная сумма', kk: 'amount: оң сома', en: 'amount: positive amount' },
  'payout.balance': { ru: 'Сумма выплаты больше текущего баланса продавца', kk: 'Төлем сомасы сатушының ағымдағы балансынан көп', en: 'Payout amount exceeds the seller balance' },
  'verification.pending': { ru: 'Заявка на верификацию уже ожидает проверки', kk: 'Тексеру сұранысы бұрыннан тексеруді күтуде', en: 'A verification application is already pending review' },
  'verification.document': { ru: 'Документ: PDF или изображение до 5 МБ', kk: 'Құжат: 5 МБ дейінгі PDF немесе сурет', en: 'Document: PDF or image up to 5 MB' },
  'nf.verification': { ru: 'Заявка на верификацию не найдена', kk: 'Тексеру сұранысы табылмады', en: 'Verification application not found' },
  'subscribe.email': { ru: 'Некорректный email', kk: 'Email қате', en: 'Invalid email' },

  'conflict.stock': { ru: 'Недостаточно товара на складе', kk: 'Қоймада тауар жеткіліксіз', en: 'Not enough stock' },
  'conflict.shipped': { ru: 'Заказ уже отправлен, статус менять нельзя', kk: 'Тапсырыс жіберілген, күйін өзгертуге болмайды', en: 'Order is already shipped, status cannot be changed' },
  'conflict.coupon': { ru: 'Купон уже выдан этому покупателю', kk: 'Купон бұл сатып алушыға бұрын берілген', en: 'Coupon is already assigned to this customer' },

  'v.required': { ru: '{field}: обязательное поле', kk: '{field}: міндетті өріс', en: '{field}: required field' },
  'v.type': { ru: '{field}: неверный тип данных', kk: '{field}: деректер түрі қате', en: '{field}: invalid data type' },
  'v.product.name': { ru: 'name: от 2 до 100 символов', kk: 'name: 2-ден 100 таңбаға дейін', en: 'name: 2 to 100 characters' },
  'v.product.price': { ru: 'price: минимум 1', kk: 'price: кемінде 1', en: 'price: at least 1' },
  'v.product.stock': { ru: 'stock: целое число не меньше 0', kk: 'stock: 0-ден кем емес бүтін сан', en: 'stock: integer, 0 or more' },
  'v.product.category': { ru: 'category: phones, laptops или accessories', kk: 'category: phones, laptops немесе accessories', en: 'category: phones, laptops or accessories' },
  'v.product.description': { ru: 'description: от 10 до 2000 символов в каждом языке', kk: 'description: әр тілде 10-нан 2000 таңбаға дейін', en: 'description: 10 to 2000 characters in each language' },
  'v.product.images': { ru: 'images: не более 5 фотографий', kk: 'images: ең көбі 5 фото', en: 'images: at most 5 photos' },
  'v.product.oldPrice': { ru: 'oldPrice: должен быть больше цены', kk: 'oldPrice: бағадан үлкен болуы керек', en: 'oldPrice: must be greater than price' },
  'v.product.specs': { ru: 'specs: не более 30 характеристик', kk: 'specs: ең көбі 30 сипаттама', en: 'specs: at most 30 specifications' },
  'v.product.rating': { ru: 'ratingCount: не меньше 0', kk: 'ratingCount: 0-ден кем емес', en: 'ratingCount: at least 0' },
  'v.profile.phone': { ru: 'phone: формат + и 10-15 цифр', kk: 'phone: + белгісі және 10-15 сан', en: 'phone: + followed by 10-15 digits' },
  'v.profile.city': { ru: 'city: от 2 до 80 символов', kk: 'city: 2-ден 80 таңбаға дейін', en: 'city: 2 to 80 characters' },
  'v.profile.address': { ru: 'address: от 5 до 200 символов', kk: 'address: 5-тен 200 таңбаға дейін', en: 'address: 5 to 200 characters' },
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
  'v.order.status': { ru: 'status: new, paid, shipped, delivered или cancelled', kk: 'status: new, paid, shipped, delivered немесе cancelled', en: 'status: new, paid, shipped, delivered or cancelled' }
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

// Возвращает язык из cookie lang, если она задана фронтендом
function languageFromCookie(cookieHeader = '') {
  const match = String(cookieHeader).match(/(?:^|;\s*)lang=([^;]*)/);
  if (!match) return null;
  try {
    const code = decodeURIComponent(match[1]).slice(0, 2).toLowerCase();
    return languages.includes(code) ? code : null;
  } catch (e) {
    return null;
  }
}

module.exports = { translate, detectLanguage, languageFromCookie, languages };
