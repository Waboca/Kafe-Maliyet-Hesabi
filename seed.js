const { db, initDatabase } = require('./db');

/**
 * Veritabanı boşsa gerçekçi Türkçe kafe verilerini (hammaddeler, ürünler, reçeteler ve fiyat geçmişi) yükler.
 * @param {boolean} force - true ise mevcut verileri temizleyip yeniden yükler
 */
function seedDatabase(force = false) {
  initDatabase();

  const existingIngredients = db.prepare('SELECT COUNT(*) AS count FROM ingredients').get().count;
  const existingProducts = db.prepare('SELECT COUNT(*) AS count FROM products').get().count;

  if (!force && (existingIngredients > 0 || existingProducts > 0)) {
    return { seeded: false, message: 'Veritabanında zaten kayıt bulunuyor.' };
  }

  const runSeed = db.transaction(() => {
    if (force) {
      db.exec(`
        DELETE FROM recipe_items;
        DELETE FROM ingredient_price_logs;
        DELETE FROM products;
        DELETE FROM ingredients;
      `);
    }

    // 1. Örnek Hammaddeler
    const insertIngredient = db.prepare(`
      INSERT INTO ingredients (name, unit, package_size, package_price, updated_at)
      VALUES (@name, @unit, @package_size, @package_price, datetime('now', 'localtime'))
    `);

    const seedIngredients = [
      { name: 'Espresso Çekirdeği', unit: 'g', package_size: 1000, package_price: 950 },
      { name: 'Tam Yağlı Süt', unit: 'ml', package_size: 1000, package_price: 42 },
      { name: 'Yulaf Sütü', unit: 'ml', package_size: 1000, package_price: 115 },
      { name: 'Karton Bardak 12oz', unit: 'adet', package_size: 100, package_price: 380 },
      { name: 'Krema', unit: 'ml', package_size: 1000, package_price: 210 },
      { name: 'Labne Peynir', unit: 'g', package_size: 1000, package_price: 280 },
      { name: 'Toz Şeker', unit: 'g', package_size: 1000, package_price: 45 },
      { name: 'Buz/Su/Pipet Payı', unit: 'adet', package_size: 1, package_price: 4.5 }
    ];

    const ingredientIds = {};
    for (const ing of seedIngredients) {
      const info = insertIngredient.run(ing);
      ingredientIds[ing.name] = info.lastInsertRowid;
    }

    // Örnek Fiyat Geçmişi Kayıtları
    const insertPriceLog = db.prepare(`
      INSERT INTO ingredient_price_logs (ingredient_id, old_price, new_price, changed_at)
      VALUES (?, ?, ?, datetime('now', ?, 'localtime'))
    `);

    insertPriceLog.run(ingredientIds['Espresso Çekirdeği'], 860, 950, '-12 days');
    insertPriceLog.run(ingredientIds['Tam Yağlı Süt'], 38, 42, '-8 days');
    insertPriceLog.run(ingredientIds['Yulaf Sütü'], 98, 115, '-5 days');
    insertPriceLog.run(ingredientIds['Labne Peynir'], 245, 280, '-3 days');

    // 2. Örnek Ürünler (en az 2 tanesi bilerek hedef food cost oranını aşan kırmızı uyarıda)
    const insertProduct = db.prepare(`
      INSERT INTO products (name, category, sale_price, target_food_cost_pct, waste_pct, created_at)
      VALUES (@name, @category, @sale_price, @target_food_cost_pct, @waste_pct, datetime('now', 'localtime'))
    `);

    const insertRecipeItem = db.prepare(`
      INSERT INTO recipe_items (product_id, ingredient_id, quantity)
      VALUES (?, ?, ?)
    `);

    const seedProducts = [
      {
        name: 'Americano',
        category: 'Kahve',
        sale_price: 115,
        target_food_cost_pct: 28,
        waste_pct: 5,
        items: [
          { ingredient: 'Espresso Çekirdeği', quantity: 18 },
          { ingredient: 'Karton Bardak 12oz', quantity: 1 },
          { ingredient: 'Buz/Su/Pipet Payı', quantity: 1 }
        ]
      },
      {
        name: 'Iced Latte',
        category: 'Kahve',
        sale_price: 135,
        target_food_cost_pct: 28,
        waste_pct: 5,
        items: [
          { ingredient: 'Espresso Çekirdeği', quantity: 18 },
          { ingredient: 'Tam Yağlı Süt', quantity: 220 },
          { ingredient: 'Karton Bardak 12oz', quantity: 1 },
          { ingredient: 'Buz/Su/Pipet Payı', quantity: 1 }
        ]
      },
      {
        name: 'Flat White',
        category: 'Kahve',
        sale_price: 120,
        target_food_cost_pct: 25,
        waste_pct: 5,
        items: [
          { ingredient: 'Espresso Çekirdeği', quantity: 20 },
          { ingredient: 'Tam Yağlı Süt', quantity: 180 },
          { ingredient: 'Karton Bardak 12oz', quantity: 1 }
        ]
      },
      {
        name: 'Yulaf Sütlü Iced Latte',
        category: 'İçecek',
        sale_price: 155,
        target_food_cost_pct: 30,
        waste_pct: 5,
        items: [
          { ingredient: 'Espresso Çekirdeği', quantity: 18 },
          { ingredient: 'Yulaf Sütü', quantity: 240 },
          { ingredient: 'Karton Bardak 12oz', quantity: 1 },
          { ingredient: 'Buz/Su/Pipet Payı', quantity: 1 }
        ]
      },
      {
        name: 'San Sebastian Cheesecake',
        category: 'Tatlı',
        sale_price: 195,
        target_food_cost_pct: 30,
        waste_pct: 8,
        items: [
          { ingredient: 'Labne Peynir', quantity: 140 },
          { ingredient: 'Krema', quantity: 100 },
          { ingredient: 'Toz Şeker', quantity: 45 }
        ]
      }
    ];

    for (const prod of seedProducts) {
      const productInfo = insertProduct.run({
        name: prod.name,
        category: prod.category,
        sale_price: prod.sale_price,
        target_food_cost_pct: prod.target_food_cost_pct,
        waste_pct: prod.waste_pct
      });

      for (const item of prod.items) {
        insertRecipeItem.run(productInfo.lastInsertRowid, ingredientIds[item.ingredient], item.quantity);
      }
    }
  });

  runSeed();
  return { seeded: true, message: 'Örnek kafe verileri başarıyla yüklendi.' };
}

// Dosya doğrudan `node seed.js` ile çalıştırılırsa seed işlemini yap
if (require.main === module) {
  const force = process.argv.includes('--force');
  const result = seedDatabase(force);
  console.log(result.message);
}

module.exports = { seedDatabase };
