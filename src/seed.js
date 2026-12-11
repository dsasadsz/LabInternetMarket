const fs = require('fs/promises');
const path = require('path');
const bcrypt = require('bcryptjs');
const sharp = require('sharp');
const Product = require('./models/product');
const { User, Customer, Review } = require('./db/sequelize');
const { createAccount } = require('./services/accounts');

// Фото лежат в public/img/seed и отдаются как /img/seed/...; цены в тенге, характеристики ключ-значение с нейтральными единицами
const demo = [
  {
    sellerKey: 'seller1',
    name: { kk: 'Galaxy S24', ru: 'Galaxy S24', en: 'Galaxy S24' },
    description: {
      kk: 'Флагмандық смартфон үлкен экранмен және жақсы камерамен.',
      ru: 'Флагманский смартфон с большим экраном и хорошей камерой.',
      en: 'Flagship smartphone with a large display and a good camera.'
    },
    price: 429000, oldPrice: 479000, stock: 12, category: 'phones', brand: 'Samsung',
    images: ['/img/seed/galaxy.jpg'],
    specs: { ram: '8 GB', storage: '256 GB', screen: '6.2"', camera: '50 MP', battery: '4000 mAh' }
  },
  {
    sellerKey: 'admin',
    name: { kk: 'iPhone 15', ru: 'iPhone 15', en: 'iPhone 15' },
    description: {
      kk: 'Смартфон қуатты процессорымен және сапалы камерасымен.',
      ru: 'Смартфон с мощным процессором и качественной камерой.',
      en: 'Smartphone with a powerful processor and a quality camera.'
    },
    price: 489000, oldPrice: 529000, stock: 8, category: 'phones', brand: 'Apple',
    images: ['/img/seed/iphone.jpg'],
    specs: { ram: '6 GB', storage: '128 GB', screen: '6.1"', camera: '48 MP', battery: '3349 mAh' }
  },
  {
    sellerKey: 'seller2',
    name: { kk: 'Redmi Note 13', ru: 'Redmi Note 13', en: 'Redmi Note 13' },
    description: {
      kk: 'Қолжетімді бағамен жақсы сипаттамалары бар смартфон.',
      ru: 'Смартфон с хорошими характеристиками по доступной цене.',
      en: 'Smartphone with good specifications at an affordable price.'
    },
    price: 119000, oldPrice: 139000, stock: 25, category: 'phones', brand: 'Xiaomi',
    images: ['/img/seed/redmi.jpg'],
    specs: { ram: '8 GB', storage: '256 GB', screen: '6.67"', camera: '108 MP', battery: '5000 mAh' }
  },
  {
    sellerKey: 'admin',
    name: { kk: 'MacBook Air 13', ru: 'MacBook Air 13', en: 'MacBook Air 13' },
    description: {
      kk: 'Жұқа әрі жеңіл ноутбук күнделікті жұмыс пен оқуға ыңғайлы.',
      ru: 'Тонкий и лёгкий ноутбук для повседневной работы и учёбы.',
      en: 'Thin and light laptop for everyday work and study.'
    },
    price: 649000, oldPrice: 699000, stock: 5, category: 'laptops', brand: 'Apple',
    images: ['/img/seed/macbook.jpg'],
    specs: { ram: '8 GB', storage: '256 GB', screen: '13.6"', cpu: 'M2', battery: '52.6 Wh' }
  },
  {
    sellerKey: 'seller2',
    name: { kk: 'Lenovo IdeaPad 3', ru: 'Lenovo IdeaPad 3', en: 'Lenovo IdeaPad 3' },
    description: {
      kk: 'Үйде және офисте жұмыс істеуге арналған ноутбук.',
      ru: 'Ноутбук для работы дома и в офисе.',
      en: 'Laptop for working at home and in the office.'
    },
    price: 289000, oldPrice: 319000, stock: 9, category: 'laptops', brand: 'Lenovo',
    images: ['/img/seed/lenovo.jpg'],
    specs: { ram: '16 GB', storage: '512 GB', screen: '15.6"', cpu: 'Ryzen 5', gpu: 'Radeon', battery: '45 Wh' }
  },
  {
    sellerKey: 'seller1',
    name: { kk: 'ASUS TUF Gaming', ru: 'ASUS TUF Gaming', en: 'ASUS TUF Gaming' },
    description: {
      kk: 'Қуатты графикасы бар ойын ноутбугі.',
      ru: 'Игровой ноутбук с мощной графикой.',
      en: 'Gaming laptop with powerful graphics.'
    },
    price: 559000, stock: 4, category: 'laptops', brand: 'ASUS',
    images: ['/img/seed/gaming.jpg'],
    specs: { ram: '16 GB', storage: '1 TB', screen: '15.6"', cpu: 'Ryzen 7', gpu: 'RTX 4060', battery: '90 Wh' }
  },
  {
    sellerKey: 'seller1',
    name: { kk: 'AirPods Pro', ru: 'AirPods Pro', en: 'AirPods Pro' },
    description: {
      kk: 'Шуды төмендететін сымсыз құлаққаптар.',
      ru: 'Беспроводные наушники с шумоподавлением.',
      en: 'Wireless earbuds with noise cancellation.'
    },
    price: 119000, oldPrice: 129000, stock: 30, category: 'accessories', brand: 'Apple',
    images: ['/img/seed/earbuds.jpg'],
    specs: { battery: '30 h', warranty: '1 year' }
  },
  {
    sellerKey: 'seller2',
    name: { kk: 'Смартфон қапшығы', ru: 'Чехол для смартфона', en: 'Smartphone case' },
    description: {
      kk: 'Смартфонды сызаттардан қорғайтын берік қапшық.',
      ru: 'Прочный чехол, защищающий смартфон от царапин.',
      en: 'Durable case that protects a smartphone from scratches.'
    },
    price: 4500, oldPrice: 6000, stock: 80, category: 'accessories', brand: 'SmartCase',
    images: ['/img/seed/case.jpg'],
    specs: { material: 'TPU', compatibility: 'Universal' }
  }
];

function expandLegacy(value) {
  if (typeof value === 'string') return { kk: value, ru: value, en: value };
  if (value && typeof value === 'object') return value;
  return null;
}

function legacyDescription(name) {
  const suffix = { kk: ' — тауар сипаттамасы', ru: ' — описание товара', en: ' — product description' };
  const out = {};
  for (const code of ['kk', 'ru', 'en']) {
    const base = name?.[code] || '';
    out[code] = base.length >= 10 ? base : base + suffix[code];
  }
  return out;
}

// Приводит товары старой схемы (строковое название) к многоязычной форме без ручной чистки базы
async function migrateLegacyProducts(adminId) {
  const docs = await Product.collection.find({}).toArray();
  for (const doc of docs) {
    const name = expandLegacy(doc.name);
    const needs = typeof doc.name === 'string' || !doc.description || doc.sellerId === undefined || !doc.status || !doc.images || doc.brand === undefined || doc.oldPrice === undefined || doc.specs === undefined;
    if (!needs || !name) continue;
    await Product.collection.updateOne(
      { _id: doc._id },
      {
        $set: {
          name,
          description: expandLegacy(doc.description) || legacyDescription(name),
          sellerId: doc.sellerId ?? adminId ?? null,
          status: doc.status || 'active',
          images: Array.isArray(doc.images) ? doc.images : [],
          brand: doc.brand || '',
          oldPrice: doc.oldPrice ?? null,
          specs: doc.specs || {},
          updatedAt: new Date()
        }
      }
    );
  }
  // Сверяет денормализованный рейтинг с отзывами одним групповым запросом
  const { productRatings } = require('./services/ratings');
  const ratings = await productRatings(docs.map((d) => String(d._id)));
  for (const doc of docs) {
    const rating = ratings.get(String(doc._id));
    const ratingAvg = rating?.ratingAvg ?? null;
    const ratingCount = rating?.ratingCount || 0;
    if (doc.ratingAvg !== ratingAvg && !(doc.ratingAvg == null && ratingAvg === null) || (doc.ratingCount || 0) !== ratingCount) {
      await Product.collection.updateOne({ _id: doc._id }, { $set: { ratingAvg, ratingCount } });
    }
  }
}

async function makeAvatarFile(filename, initials, background) {
  const dir = path.join(__dirname, '..', 'uploads', 'avatars');
  await fs.mkdir(dir, { recursive: true });
  const filePath = path.join(dir, filename);
  try {
    await fs.access(filePath);
    return '/uploads/avatars/' + filename;
  } catch (e) { /* файла еще нет, создаем ниже */ }
  const svg = `<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" fill="${background}"/><text x="128" y="150" font-family="sans-serif" font-size="96" font-weight="700" fill="#ffffff" text-anchor="middle">${initials}</text></svg>`;
  const buffer = await sharp(Buffer.from(svg)).png().toBuffer();
  await fs.writeFile(filePath, buffer);
  return '/uploads/avatars/' + filename;
}

async function ensureDemoUser({ name, email, role, avatarFile, initials, color }) {
  let user = await User.findOne({ where: { email } });
  if (user) return user;
  const password = await bcrypt.hash('secret1', 10);
  const avatarUrl = avatarFile ? await makeAvatarFile(avatarFile, initials, color) : null;
  const created = await createAccount({ name, email, password, role, avatarUrl });
  return created.user;
}

// Создает демо-продавцов, покупателей и отзывы только при пустом каталоге, рядом с товарами
async function seedDemoUsers() {
  const seller1 = await ensureDemoUser({ name: 'Aigerim Seller', email: 'demo-seller1@shop.kz', role: 'seller', avatarFile: 'demo-seller1.png', initials: 'AS', color: '#2563eb' });
  const seller2 = await ensureDemoUser({ name: 'Daniyar Seller', email: 'demo-seller2@shop.kz', role: 'seller', avatarFile: 'demo-seller2.png', initials: 'DS', color: '#0f766e' });
  const buyer1 = await ensureDemoUser({ name: 'Demo Buyer', email: 'demo-buyer@shop.kz', role: 'customer' });
  const buyer2 = await ensureDemoUser({ name: 'Demo Buyer Two', email: 'demo-buyer2@shop.kz', role: 'customer' });
  return { seller1, seller2, buyer1, buyer2 };
}

// Заполняет каталог демонстрационными товарами с фото, если он пуст; запуск после создания администратора
async function seedProducts(adminId) {
  await migrateLegacyProducts(adminId);
  if (await Product.estimatedDocumentCount()) return;
  const demoUsers = await seedDemoUsers();
  const sellerByKey = { admin: adminId ?? null, seller1: demoUsers.seller1.id, seller2: demoUsers.seller2.id };
  const inserted = await Product.insertMany(demo.map((p) => {
    const { sellerKey, ...rest } = p;
    return { ...rest, sellerId: sellerByKey[sellerKey] ?? null, status: 'active' };
  }));

  const customerByUser = new Map();
  for (const buyer of [demoUsers.buyer1, demoUsers.buyer2]) {
    const customer = await Customer.findOne({ where: { userId: buyer.id } });
    if (customer) customerByUser.set(buyer.id, customer);
  }
  const reviews = [
    { buyer: demoUsers.buyer1, productName: 'Galaxy S24', rating: 5, text: 'Отличный телефон, быстрая доставка продавца.' },
    { buyer: demoUsers.buyer1, productName: 'AirPods Pro', rating: 4, text: 'Звук хороший, посадка удобная.' },
    { buyer: demoUsers.buyer2, productName: 'MacBook Air 13', rating: 5, text: 'Лёгкий и тихий, батареи хватает на весь день.' },
    { buyer: demoUsers.buyer2, productName: 'Lenovo IdeaPad 3', rating: 4, text: 'Хороший ноутбук за свои деньги.' }
  ];
  for (const review of reviews) {
    const product = inserted.find((p) => p.name.en === review.productName);
    const customer = customerByUser.get(review.buyer.id);
    if (product && customer) {
      await Review.create({
        customerId: customer.id,
        productId: String(product._id),
        sellerId: product.sellerId ?? null,
        rating: review.rating,
        text: review.text
      });
    }
  }
  const { recomputeProductRating } = require('./services/ratings');
  for (const product of inserted) {
    await recomputeProductRating(product._id);
  }
}

module.exports = { seedProducts, migrateLegacyProducts };
