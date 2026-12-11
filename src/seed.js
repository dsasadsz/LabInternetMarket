const Product = require('./models/product');

const demo = [
  {
    name: { kk: 'Galaxy S24', ru: 'Galaxy S24', en: 'Galaxy S24' },
    description: {
      kk: 'Флагмандық смартфон үлкен экранмен және жақсы камерамен.',
      ru: 'Флагманский смартфон с большим экраном и хорошей камерой.',
      en: 'Flagship smartphone with a large display and a good camera.'
    },
    price: 429000, stock: 12, category: 'phones'
  },
  {
    name: { kk: 'iPhone 15', ru: 'iPhone 15', en: 'iPhone 15' },
    description: {
      kk: 'Смартфон қуатты процессорымен және сапалы камерасымен.',
      ru: 'Смартфон с мощным процессором и качественной камерой.',
      en: 'Smartphone with a powerful processor and a quality camera.'
    },
    price: 489000, stock: 8, category: 'phones'
  },
  {
    name: { kk: 'Redmi Note 13', ru: 'Redmi Note 13', en: 'Redmi Note 13' },
    description: {
      kk: 'Қолжетімді бағамен жақсы сипаттамалары бар смартфон.',
      ru: 'Смартфон с хорошими характеристиками по доступной цене.',
      en: 'Smartphone with good specifications at an affordable price.'
    },
    price: 119000, stock: 25, category: 'phones'
  },
  {
    name: { kk: 'MacBook Air 13', ru: 'MacBook Air 13', en: 'MacBook Air 13' },
    description: {
      kk: 'Жұқа әрі жеңіл ноутбук күнделікті жұмыс пен оқуға ыңғайлы.',
      ru: 'Тонкий и лёгкий ноутбук для повседневной работы и учёбы.',
      en: 'Thin and light laptop for everyday work and study.'
    },
    price: 649000, stock: 5, category: 'laptops'
  },
  {
    name: { kk: 'Lenovo IdeaPad 3', ru: 'Lenovo IdeaPad 3', en: 'Lenovo IdeaPad 3' },
    description: {
      kk: 'Үйде және офисте жұмыс істеуге арналған ноутбук.',
      ru: 'Ноутбук для работы дома и в офисе.',
      en: 'Laptop for working at home and in the office.'
    },
    price: 289000, stock: 9, category: 'laptops'
  },
  {
    name: { kk: 'ASUS TUF Gaming', ru: 'ASUS TUF Gaming', en: 'ASUS TUF Gaming' },
    description: {
      kk: 'Қуатты графикасы бар ойын ноутбугі.',
      ru: 'Игровой ноутбук с мощной графикой.',
      en: 'Gaming laptop with powerful graphics.'
    },
    price: 559000, stock: 4, category: 'laptops'
  },
  {
    name: { kk: 'AirPods Pro', ru: 'AirPods Pro', en: 'AirPods Pro' },
    description: {
      kk: 'Шуды төмендететін сымсыз құлаққаптар.',
      ru: 'Беспроводные наушники с шумоподавлением.',
      en: 'Wireless earbuds with noise cancellation.'
    },
    price: 119000, stock: 30, category: 'accessories'
  },
  {
    name: { kk: 'Смартфон қапшығы', ru: 'Чехол для смартфона', en: 'Smartphone case' },
    description: {
      kk: 'Смартфонды сызаттардан қорғайтын берік қапшық.',
      ru: 'Прочный чехол, защищающий смартфон от царапин.',
      en: 'Durable case that protects a smartphone from scratches.'
    },
    price: 4500, stock: 80, category: 'accessories'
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
    const needs = typeof doc.name === 'string' || !doc.description || doc.sellerId === undefined || !doc.status || !doc.images;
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
          updatedAt: new Date()
        }
      }
    );
  }
}

// Заполняет каталог демонстрационными товарами, если он пуст; запуск после создания администратора
async function seedProducts(adminId) {
  await migrateLegacyProducts(adminId);
  if (await Product.estimatedDocumentCount()) return;
  await Product.insertMany(demo.map((p) => ({ ...p, sellerId: adminId ?? null, images: [], status: 'active' })));
}

module.exports = { seedProducts, migrateLegacyProducts };
