// Пример работы с MongoDB через официальный драйвер, без Mongoose.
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
