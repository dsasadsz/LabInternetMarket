// ЛР 7, глава 6 (темы 6.1-6.5): работа с MongoDB через официальный драйвер mongodb, без Mongoose.
// Суть: MongoClient открывает соединение, db().collection() возвращает коллекцию, а CRUD выполняют
// методы коллекции. Здесь они показаны по порядку на отдельной базе shop_native, чтобы не трогать каталог:
//   6.1 подключение      MongoClient + connect() + close() в конце
//   6.2 добавление       insertOne (один документ, возвращает insertedId) и insertMany (несколько сразу)
//   6.3 получение        find(фильтр).toArray() и findOne({ _id }); оператор $lt это "меньше"
//   6.5 обновление       updateOne с оператором $set меняет только указанные поля
//   6.4 удаление         deleteOne по _id и deleteMany({}) для очистки коллекции
// Эти же операции работают по HTTP в src/routes/native-products.js (тема 6.6, Express и MongoDB).
// Запуск: npm run mongo:native
const { MongoClient } = require('mongodb');

async function main() {
  const client = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017');
  await client.connect();
  const col = client.db('shop_native').collection('products');

  // Добавление документов
  const { insertedId } = await col.insertOne({ name: 'Смартфон', price: 150000, category: 'phones' });
  await col.insertMany([{ name: 'Ноутбук', price: 400000, category: 'laptops' }, { name: 'Чехол', price: 3000, category: 'accessories' }]);

  // Получение документов
  console.log(await col.find({ price: { $lt: 200000 } }).toArray());
  console.log(await col.findOne({ _id: insertedId }));

  // Обновление документа
  await col.updateOne({ _id: insertedId }, { $set: { price: 140000 } });

  // Удаление документов
  await col.deleteOne({ _id: insertedId });
  await col.deleteMany({});

  await client.close();
}
main().catch(console.error);
