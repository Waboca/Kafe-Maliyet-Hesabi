const express = require('express');
const cors = require('cors');
const path = require('path');
const {
  db,
  initDatabase,
  calculateUnitCost,
  calculateProductMetrics,
  getAllProductsWithMetrics,
  getProductWithMetricsById
} = require('./db');
const { seedDatabase } = require('./seed');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = '0.0.0.0';

// Ara yazılımlar
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Render / bulut sağlık kontrolü (health check) uç noktası
app.get('/health', (req, res) => {
  res.status(200).json({ status: 'ok', service: 'kafe-maliyet-paneli' });
});

// Bozuk JSON gövdesi için temiz Türkçe hata yanıtı
app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Gönderilen veri biçimi geçersiz (bozuk JSON).' });
  }
  return next(err);
});

// Uygulama açılışında veritabanını başlat ve boşsa örnek verileri yükle
initDatabase();
const seedResult = seedDatabase(false);
if (seedResult.seeded) {
  console.log('[Veritabanı]', seedResult.message);
}

const VALID_UNITS = ['g', 'ml', 'adet'];

function parsePositiveIntId(rawId) {
  const num = Number(rawId);
  return Number.isInteger(num) && num > 0 ? num : null;
}

// ============================================================
// GENEL BAKIŞ (DASHBOARD) UÇ NOKTASI
// ============================================================
app.get('/api/dashboard', (req, res) => {
  try {
    const products = getAllProductsWithMetrics();
    const totalIngredients = db.prepare('SELECT COUNT(*) AS count FROM ingredients').get().count;
    const totalProducts = products.length;

    const avgFoodCostPct = totalProducts > 0
      ? Number((products.reduce((acc, p) => acc + p.food_cost_pct, 0) / totalProducts).toFixed(2))
      : 0;

    const criticalProducts = products
      .filter((p) => p.is_over_target)
      .sort((a, b) => (b.food_cost_pct - b.target_food_cost_pct) - (a.food_cost_pct - a.target_food_cost_pct));

    // Kategori bazlı performans özeti
    const categoryMap = new Map();
    for (const p of products) {
      if (!categoryMap.has(p.category)) {
        categoryMap.set(p.category, {
          category: p.category,
          product_count: 0,
          critical_count: 0,
          total_fc: 0,
          total_profit: 0,
          total_cost: 0
        });
      }
      const entry = categoryMap.get(p.category);
      entry.product_count += 1;
      if (p.is_over_target) entry.critical_count += 1;
      entry.total_fc += p.food_cost_pct;
      entry.total_profit += p.net_profit;
      entry.total_cost += p.total_cost;
    }

    const categorySummary = Array.from(categoryMap.values()).map((c) => ({
      category: c.category,
      product_count: c.product_count,
      critical_count: c.critical_count,
      avg_food_cost_pct: Number((c.total_fc / c.product_count).toFixed(2)),
      avg_net_profit: Number((c.total_profit / c.product_count).toFixed(2)),
      avg_total_cost: Number((c.total_cost / c.product_count).toFixed(2))
    }));

    const recentPriceLogs = db.prepare(`
      SELECT
        l.id,
        l.ingredient_id,
        i.name AS ingredient_name,
        i.unit,
        i.package_size,
        l.old_price,
        l.new_price,
        l.changed_at
      FROM ingredient_price_logs l
      JOIN ingredients i ON i.id = l.ingredient_id
      ORDER BY l.changed_at DESC, l.id DESC
      LIMIT 15
    `).all();

    res.json({
      kpi: {
        total_products: totalProducts,
        total_ingredients: totalIngredients,
        avg_food_cost_pct: avgFoodCostPct,
        critical_products_count: criticalProducts.length
      },
      critical_products: criticalProducts,
      category_summary: categorySummary,
      recent_price_logs: recentPriceLogs
    });
  } catch (err) {
    console.error('Dashboard hatası:', err);
    res.status(500).json({ error: 'Genel bakış verileri alınırken bir hata oluştu.' });
  }
});

// ============================================================
// FİYAT DEĞİŞİMLERİ GEÇMİŞİ (GENEL LİSTE)
// ============================================================
app.get('/api/price-logs', (req, res) => {
  try {
    const ingredientId = req.query.ingredient_id ? parsePositiveIntId(req.query.ingredient_id) : null;
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));

    let logs;
    if (ingredientId) {
      logs = db.prepare(`
        SELECT
          l.id, l.ingredient_id, i.name AS ingredient_name, i.unit, i.package_size,
          l.old_price, l.new_price, l.changed_at
        FROM ingredient_price_logs l
        JOIN ingredients i ON i.id = l.ingredient_id
        WHERE l.ingredient_id = ?
        ORDER BY l.changed_at DESC, l.id DESC
        LIMIT ?
      `).all(ingredientId, limit);
    } else {
      logs = db.prepare(`
        SELECT
          l.id, l.ingredient_id, i.name AS ingredient_name, i.unit, i.package_size,
          l.old_price, l.new_price, l.changed_at
        FROM ingredient_price_logs l
        JOIN ingredients i ON i.id = l.ingredient_id
        ORDER BY l.changed_at DESC, l.id DESC
        LIMIT ?
      `).all(limit);
    }

    res.json(logs);
  } catch (err) {
    console.error('Genel fiyat geçmişi hatası:', err);
    res.status(500).json({ error: 'Fiyat değişim kayıtları alınırken bir hata oluştu.' });
  }
});

// ============================================================
// HAMMADDELER (INGREDIENTS) CRUD UÇ NOKTALARI
// ============================================================
app.get('/api/ingredients', (req, res) => {
  try {
    const search = (req.query.search || '').trim();
    let rows;

    if (search) {
      rows = db.prepare(`
        SELECT
          i.id, i.name, i.unit, i.package_size, i.package_price, i.updated_at,
          (SELECT COUNT(DISTINCT ri.product_id) FROM recipe_items ri WHERE ri.ingredient_id = i.id) AS used_in_products
        FROM ingredients i
        WHERE LOWER(i.name) LIKE LOWER(?)
        ORDER BY i.name ASC
      `).all(`%${search}%`);
    } else {
      rows = db.prepare(`
        SELECT
          i.id, i.name, i.unit, i.package_size, i.package_price, i.updated_at,
          (SELECT COUNT(DISTINCT ri.product_id) FROM recipe_items ri WHERE ri.ingredient_id = i.id) AS used_in_products
        FROM ingredients i
        ORDER BY i.name ASC
      `).all();
    }

    const enriched = rows.map((row) => ({
      ...row,
      unit_cost: Number(calculateUnitCost(row.package_price, row.package_size).toFixed(6))
    }));

    res.json(enriched);
  } catch (err) {
    console.error('Hammaddeler listeleme hatası:', err);
    res.status(500).json({ error: 'Hammaddeler listelenirken bir hata oluştu.' });
  }
});

app.post('/api/ingredients', (req, res) => {
  try {
    const name = (req.body.name || '').trim();
    const unit = req.body.unit;
    const packageSize = Number(req.body.package_size);
    const packagePrice = Number(req.body.package_price);

    if (!name) {
      return res.status(400).json({ error: 'Hammadde adı zorunludur.' });
    }
    if (!VALID_UNITS.includes(unit)) {
      return res.status(400).json({ error: 'Birim yalnızca "g", "ml" veya "adet" olabilir.' });
    }
    if (!Number.isFinite(packageSize) || packageSize <= 0) {
      return res.status(400).json({ error: 'Kullanılan miktar 0\'dan büyük geçerli bir sayı olmalıdır.' });
    }
    if (!Number.isFinite(packagePrice) || packagePrice < 0) {
      return res.status(400).json({ error: 'Alış fiyatı 0 veya daha büyük bir sayı olmalıdır.' });
    }

    const info = db.prepare(`
      INSERT INTO ingredients (name, unit, package_size, package_price, updated_at)
      VALUES (?, ?, ?, ?, datetime('now', 'localtime'))
    `).run(name, unit, packageSize, packagePrice);

    const created = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(info.lastInsertRowid);
    res.status(201).json({
      ...created,
      used_in_products: 0,
      unit_cost: Number(calculateUnitCost(created.package_price, created.package_size).toFixed(6))
    });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Bu isimde bir hammadde zaten kayıtlı.' });
    }
    console.error('Hammadde ekleme hatası:', err);
    res.status(500).json({ error: 'Hammadde eklenirken bir hata oluştu.' });
  }
});

app.put('/api/ingredients/:id', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz hammadde kimliği.' });

    const existing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Güncellenecek hammadde bulunamadı.' });
    }

    const name = (req.body.name || '').trim();
    const unit = req.body.unit;
    const packageSize = Number(req.body.package_size);
    const packagePrice = Number(req.body.package_price);

    if (!name) {
      return res.status(400).json({ error: 'Hammadde adı zorunludur.' });
    }
    if (!VALID_UNITS.includes(unit)) {
      return res.status(400).json({ error: 'Birim yalnızca "g", "ml" veya "adet" olabilir.' });
    }
    if (!Number.isFinite(packageSize) || packageSize <= 0) {
      return res.status(400).json({ error: 'Kullanılan miktar 0\'dan büyük geçerli bir sayı olmalıdır.' });
    }
    if (!Number.isFinite(packagePrice) || packagePrice < 0) {
      return res.status(400).json({ error: 'Alış fiyatı 0 veya daha büyük bir sayı olmalıdır.' });
    }

    const priceChanged = Number(existing.package_price) !== packagePrice;

    const updateTx = db.transaction(() => {
      db.prepare(`
        UPDATE ingredients
        SET name = ?, unit = ?, package_size = ?, package_price = ?, updated_at = datetime('now', 'localtime')
        WHERE id = ?
      `).run(name, unit, packageSize, packagePrice, id);

      // Fiyat değiştiyse fiyat geçmişi tablosuna kaydet
      if (priceChanged) {
        db.prepare(`
          INSERT INTO ingredient_price_logs (ingredient_id, old_price, new_price, changed_at)
          VALUES (?, ?, ?, datetime('now', 'localtime'))
        `).run(id, existing.package_price, packagePrice);
      }
    });

    updateTx();

    const updated = db.prepare(`
      SELECT
        i.*,
        (SELECT COUNT(DISTINCT ri.product_id) FROM recipe_items ri WHERE ri.ingredient_id = i.id) AS used_in_products
      FROM ingredients i
      WHERE i.id = ?
    `).get(id);

    res.json({
      ...updated,
      price_logged: priceChanged,
      unit_cost: Number(calculateUnitCost(updated.package_price, updated.package_size).toFixed(6))
    });
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return res.status(409).json({ error: 'Bu isimde başka bir hammadde zaten kayıtlı.' });
    }
    console.error('Hammadde güncelleme hatası:', err);
    res.status(500).json({ error: 'Hammadde güncellenirken bir hata oluştu.' });
  }
});

app.delete('/api/ingredients/:id', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz hammadde kimliği.' });
    const existing = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Silinecek hammadde bulunamadı.' });
    }

    const usedIn = db.prepare(`
      SELECT DISTINCT p.name
      FROM recipe_items ri
      JOIN products p ON p.id = ri.product_id
      WHERE ri.ingredient_id = ?
    `).all(id);

    if (usedIn.length > 0) {
      const productNames = usedIn.map((p) => p.name).join(', ');
      return res.status(409).json({
        error: `Bu hammadde şu reçetelerde kullanıldığı için silinemez: ${productNames}. Önce ilgili reçetelerden çıkarın.`
      });
    }

    db.prepare('DELETE FROM ingredients WHERE id = ?').run(id);
    res.json({ deleted: true, message: `"${existing.name}" hammaddesi başarıyla silindi.` });
  } catch (err) {
    console.error('Hammadde silme hatası:', err);
    res.status(500).json({ error: 'Hammadde silinirken bir hata oluştu.' });
  }
});

app.get('/api/ingredients/:id/price-logs', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz hammadde kimliği.' });
    const ingredient = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(id);
    if (!ingredient) {
      return res.status(404).json({ error: 'Hammadde bulunamadı.' });
    }

    const logs = db.prepare(`
      SELECT id, ingredient_id, old_price, new_price, changed_at
      FROM ingredient_price_logs
      WHERE ingredient_id = ?
      ORDER BY changed_at DESC, id DESC
    `).all(id);

    res.json({ ingredient, logs });
  } catch (err) {
    console.error('Fiyat geçmişi hatası:', err);
    res.status(500).json({ error: 'Fiyat geçmişi alınırken bir hata oluştu.' });
  }
});

// ============================================================
// ÜRÜNLER VE REÇETELER (PRODUCTS & RECIPES) CRUD UÇ NOKTALARI
// ============================================================
app.get('/api/products', (req, res) => {
  try {
    const category = (req.query.category || '').trim();
    const search = (req.query.search || '').trim().toLowerCase();

    let products = getAllProductsWithMetrics();

    if (category && category !== 'Tümü') {
      products = products.filter((p) => p.category.toLowerCase() === category.toLowerCase());
    }
    if (search) {
      products = products.filter(
        (p) => p.name.toLowerCase().includes(search) || p.category.toLowerCase().includes(search)
      );
    }

    res.json(products);
  } catch (err) {
    console.error('Ürünler listeleme hatası:', err);
    res.status(500).json({ error: 'Ürünler listelenirken bir hata oluştu.' });
  }
});

app.get('/api/products/:id', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz ürün kimliği.' });
    const product = getProductWithMetricsById(id);
    if (!product) {
      return res.status(404).json({ error: 'Ürün bulunamadı.' });
    }
    res.json(product);
  } catch (err) {
    console.error('Ürün detay hatası:', err);
    res.status(500).json({ error: 'Ürün detayı alınırken bir hata oluştu.' });
  }
});

function validateProductPayload(body) {
  const name = (body.name || '').trim();
  const category = (body.category || '').trim() || 'Genel';
  const salePrice = Number(body.sale_price);
  const targetFoodCostPct = body.target_food_cost_pct !== undefined ? Number(body.target_food_cost_pct) : 30;
  const wastePct = body.waste_pct !== undefined ? Number(body.waste_pct) : 5;
  const items = Array.isArray(body.items) ? body.items : [];

  if (!name) return { error: 'Ürün adı zorunludur.' };
  if (!Number.isFinite(salePrice) || salePrice <= 0) {
    return { error: 'Satış fiyatı 0\'dan büyük geçerli bir sayı olmalıdır.' };
  }
  if (!Number.isFinite(targetFoodCostPct) || targetFoodCostPct <= 0 || targetFoodCostPct > 100) {
    return { error: 'Hedef Getiri oranı %1 ile %100 arasında olmalıdır.' };
  }
  if (!Number.isFinite(wastePct) || wastePct < 0 || wastePct >= 100) {
    return { error: 'Fire payı %0 ile %99 arasında olmalıdır.' };
  }

  // Aynı hammadde birden fazla satırda seçildiyse miktarlarını tek satırda birleştir
  const mergedItemsMap = new Map();
  for (const item of items) {
    const ingredientId = Number(item.ingredient_id);
    const quantity = Number(item.quantity);
    if (!Number.isInteger(ingredientId) || ingredientId <= 0) {
      return { error: 'Reçete satırlarında geçerli bir hammadde seçilmelidir.' };
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      return { error: 'Reçete satırlarındaki miktar 0\'dan büyük olmalıdır.' };
    }
    mergedItemsMap.set(ingredientId, (mergedItemsMap.get(ingredientId) || 0) + quantity);
  }

  const normalizedItems = Array.from(mergedItemsMap.entries()).map(([ingredient_id, quantity]) => ({
    ingredient_id,
    quantity: Number(quantity.toFixed(4))
  }));

  if (normalizedItems.length === 0) {
    return { error: 'Reçete için en az bir hammadde satırı eklemelisiniz.' };
  }

  return {
    data: {
      name,
      category,
      sale_price: salePrice,
      target_food_cost_pct: targetFoodCostPct,
      waste_pct: wastePct,
      items: normalizedItems
    }
  };
}

app.post('/api/products', (req, res) => {
  try {
    const validation = validateProductPayload(req.body);
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const { name, category, sale_price, target_food_cost_pct, waste_pct, items } = validation.data;

    const createTx = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO products (name, category, sale_price, target_food_cost_pct, waste_pct, created_at)
        VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))
      `).run(name, category, sale_price, target_food_cost_pct, waste_pct);

      const productId = info.lastInsertRowid;
      const insertItem = db.prepare(`
        INSERT INTO recipe_items (product_id, ingredient_id, quantity)
        VALUES (?, ?, ?)
      `);

      for (const item of items) {
        insertItem.run(productId, item.ingredient_id, item.quantity);
      }

      return productId;
    });

    const newProductId = createTx();
    const created = getProductWithMetricsById(newProductId);
    res.status(201).json(created);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      return res.status(400).json({ error: 'Seçilen hammaddelerden biri veritabanında bulunamadı.' });
    }
    console.error('Ürün ekleme hatası:', err);
    res.status(500).json({ error: 'Ürün kaydedilirken bir hata oluştu.' });
  }
});

app.put('/api/products/:id', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz ürün kimliği.' });
    const existing = db.prepare('SELECT id FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Güncellenecek ürün bulunamadı.' });
    }

    const validation = validateProductPayload(req.body);
    if (validation.error) {
      return res.status(400).json({ error: validation.error });
    }

    const { name, category, sale_price, target_food_cost_pct, waste_pct, items } = validation.data;

    const updateTx = db.transaction(() => {
      db.prepare(`
        UPDATE products
        SET name = ?, category = ?, sale_price = ?, target_food_cost_pct = ?, waste_pct = ?
        WHERE id = ?
      `).run(name, category, sale_price, target_food_cost_pct, waste_pct, id);

      db.prepare('DELETE FROM recipe_items WHERE product_id = ?').run(id);

      const insertItem = db.prepare(`
        INSERT INTO recipe_items (product_id, ingredient_id, quantity)
        VALUES (?, ?, ?)
      `);
      for (const item of items) {
        insertItem.run(id, item.ingredient_id, item.quantity);
      }
    });

    updateTx();
    const updated = getProductWithMetricsById(id);
    res.json(updated);
  } catch (err) {
    if (err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      return res.status(400).json({ error: 'Seçilen hammaddelerden biri veritabanında bulunamadı.' });
    }
    console.error('Ürün güncelleme hatası:', err);
    res.status(500).json({ error: 'Ürün güncellenirken bir hata oluştu.' });
  }
});

// Tek tıkla önerilen satış fiyatını uygula
app.patch('/api/products/:id/apply-recommended-price', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz ürün kimliği.' });
    const product = getProductWithMetricsById(id);
    if (!product) {
      return res.status(404).json({ error: 'Ürün bulunamadı.' });
    }

    const newSalePrice = Number(product.recommended_price.toFixed(2));
    if (newSalePrice <= 0) {
      return res.status(400).json({ error: 'Bu ürün için geçerli bir önerilen fiyat hesaplanamadı.' });
    }

    db.prepare('UPDATE products SET sale_price = ? WHERE id = ?').run(newSalePrice, id);
    const updated = getProductWithMetricsById(id);
    res.json(updated);
  } catch (err) {
    console.error('Önerilen fiyat uygulama hatası:', err);
    res.status(500).json({ error: 'Önerilen fiyat uygulanırken bir hata oluştu.' });
  }
});

app.delete('/api/products/:id', (req, res) => {
  try {
    const id = parsePositiveIntId(req.params.id);
    if (!id) return res.status(400).json({ error: 'Geçersiz ürün kimliği.' });
    const existing = db.prepare('SELECT id, name FROM products WHERE id = ?').get(id);
    if (!existing) {
      return res.status(404).json({ error: 'Silinecek ürün bulunamadı.' });
    }

    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    res.json({ deleted: true, message: `"${existing.name}" ürünü başarıyla silindi.` });
  } catch (err) {
    console.error('Ürün silme hatası:', err);
    res.status(500).json({ error: 'Ürün silinirken bir hata oluştu.' });
  }
});

// ============================================================
// HIZLI ZAM SİMÜLATÖRÜ (VERİTABANINI DEĞİŞTİRMEDEN ANLIK HESAPLAMA)
// ============================================================
app.post('/api/simulator/price-increase', (req, res) => {
  try {
    const ingredientId = Number(req.body.ingredient_id);
    const increasePct = Number(req.body.increase_pct);

    if (!Number.isInteger(ingredientId) || ingredientId <= 0) {
      return res.status(400).json({ error: 'Lütfen geçerli bir hammadde seçin.' });
    }
    if (!Number.isFinite(increasePct) || increasePct < -90 || increasePct > 1000) {
      return res.status(400).json({ error: 'Zam/indirim oranı %-90 ile %1000 arasında olmalıdır.' });
    }

    const ingredient = db.prepare('SELECT * FROM ingredients WHERE id = ?').get(ingredientId);
    if (!ingredient) {
      return res.status(404).json({ error: 'Seçilen hammadde bulunamadı.' });
    }

    const oldPackagePrice = Number(ingredient.package_price);
    const newPackagePrice = Number((oldPackagePrice * (1 + increasePct / 100)).toFixed(2));
    const oldUnitCost = calculateUnitCost(oldPackagePrice, ingredient.package_size);
    const newUnitCost = calculateUnitCost(newPackagePrice, ingredient.package_size);

    const allProducts = getAllProductsWithMetrics();
    const affectedProducts = [];

    for (const product of allProducts) {
      const usesIngredient = product.items.some((item) => item.ingredient_id === ingredientId);
      if (!usesIngredient) continue;

      // Simüle edilmiş reçete kalemleriyle yeni metrikleri hesapla
      const simulatedItems = product.items.map((item) => {
        if (item.ingredient_id === ingredientId) {
          return { ...item, unit_cost: newUnitCost };
        }
        return item;
      });

      const simMetrics = calculateProductMetrics(product, simulatedItems);
      const costDiff = Number((simMetrics.total_cost - product.total_cost).toFixed(4));
      const profitDiff = Number((simMetrics.net_profit - product.net_profit).toFixed(4));

      affectedProducts.push({
        id: product.id,
        name: product.name,
        category: product.category,
        sale_price: product.sale_price,
        target_food_cost_pct: product.target_food_cost_pct,
        old_total_cost: product.total_cost,
        new_total_cost: simMetrics.total_cost,
        cost_diff: costDiff,
        old_food_cost_pct: product.food_cost_pct,
        new_food_cost_pct: simMetrics.food_cost_pct,
        old_net_profit: product.net_profit,
        new_net_profit: simMetrics.net_profit,
        profit_diff: profitDiff,
        new_recommended_price: simMetrics.recommended_price,
        becomes_over_target: simMetrics.is_over_target,
        was_over_target: product.is_over_target
      });
    }

    res.json({
      ingredient: {
        id: ingredient.id,
        name: ingredient.name,
        unit: ingredient.unit,
        package_size: ingredient.package_size,
        old_package_price: oldPackagePrice,
        new_package_price: newPackagePrice,
        old_unit_cost: Number(oldUnitCost.toFixed(6)),
        new_unit_cost: Number(newUnitCost.toFixed(6)),
        increase_pct: increasePct
      },
      affected_products: affectedProducts
    });
  } catch (err) {
    console.error('Simülatör hatası:', err);
    res.status(500).json({ error: 'Zam simülasyonu hesaplanırken bir hata oluştu.' });
  }
});

// ============================================================
// YAZDIRILABİLİR MALİYET RAPORU VERİSİ
// ============================================================
app.get('/api/report', (req, res) => {
  try {
    const products = getAllProductsWithMetrics();
    const totalProducts = products.length;
    const avgFoodCostPct = totalProducts > 0
      ? Number((products.reduce((s, p) => s + p.food_cost_pct, 0) / totalProducts).toFixed(2))
      : 0;
    const avgProfit = totalProducts > 0
      ? Number((products.reduce((s, p) => s + p.net_profit, 0) / totalProducts).toFixed(2))
      : 0;
    const overTargetCount = products.filter((p) => p.is_over_target).length;

    res.json({
      generated_at: new Date().toISOString(),
      summary: {
        total_products: totalProducts,
        avg_food_cost_pct: avgFoodCostPct,
        avg_net_profit: avgProfit,
        over_target_count: overTargetCount
      },
      products
    });
  } catch (err) {
    console.error('Rapor hatası:', err);
    res.status(500).json({ error: 'Rapor verisi hazırlanırken bir hata oluştu.' });
  }
});

// Bilinmeyen /api yolları için 404 JSON
app.use('/api/*', (req, res) => {
  res.status(404).json({ error: 'İstenen API uç noktası bulunamadı.' });
});

// Diğer tüm yollar için ana HTML dosyasını döndür
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Reçete Maliyet ve Fiyatlandırma Paneli çalışıyor: http://localhost:${PORT}`);
});
