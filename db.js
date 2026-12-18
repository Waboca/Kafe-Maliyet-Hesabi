const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');

// Veritabanı dosya yolu (Render Persistent Disk kullanılırsa DB_PATH ortam değişkeniyle özelleştirilebilir)
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data.sqlite');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new Database(DB_PATH);

// Yabancı anahtar kısıtlamalarını ve WAL modunu etkinleştir
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

/**
 * Veritabanı tablolarını oluşturur.
 */
function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ingredients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      unit TEXT NOT NULL CHECK(unit IN ('g', 'kg', 'ml', 'L', 'adet')),
      package_size REAL NOT NULL CHECK(package_size > 0),
      package_price REAL NOT NULL CHECK(package_price >= 0),
      updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      sale_price REAL NOT NULL CHECK(sale_price >= 0),
      target_food_cost_pct REAL NOT NULL DEFAULT 30 CHECK(target_food_cost_pct > 0 AND target_food_cost_pct <= 100),
      waste_pct REAL NOT NULL DEFAULT 5 CHECK(waste_pct >= 0 AND waste_pct < 100),
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );

    CREATE TABLE IF NOT EXISTS recipe_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      ingredient_id INTEGER NOT NULL,
      quantity REAL NOT NULL CHECK(quantity > 0),
      FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
      FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE RESTRICT
    );

    CREATE TABLE IF NOT EXISTS ingredient_price_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ingredient_id INTEGER NOT NULL,
      old_price REAL NOT NULL,
      new_price REAL NOT NULL,
      changed_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
      FOREIGN KEY (ingredient_id) REFERENCES ingredients(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_recipe_items_product ON recipe_items(product_id);
    CREATE INDEX IF NOT EXISTS idx_recipe_items_ingredient ON recipe_items(ingredient_id);
    CREATE INDEX IF NOT EXISTS idx_price_logs_ingredient ON ingredient_price_logs(ingredient_id);
  `);

  // Mevcut veritabanlarında eski unit CHECK kısıtlamasını veri kaybı olmadan kg ve L içerecek şekilde yükselt
  const ingTable = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'ingredients'").get();
  if (ingTable && ingTable.sql && (!ingTable.sql.includes("'kg'") || !ingTable.sql.includes("'L'"))) {
    db.pragma('foreign_keys = OFF');
    const migrateTx = db.transaction(() => {
      db.exec(`
        CREATE TABLE ingredients_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL UNIQUE,
          unit TEXT NOT NULL CHECK(unit IN ('g', 'kg', 'ml', 'L', 'adet')),
          package_size REAL NOT NULL CHECK(package_size > 0),
          package_price REAL NOT NULL CHECK(package_price >= 0),
          updated_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
        );
        INSERT INTO ingredients_new (id, name, unit, package_size, package_price, updated_at)
        SELECT id, name, unit, package_size, package_price, updated_at FROM ingredients;
        DROP TABLE ingredients;
        ALTER TABLE ingredients_new RENAME TO ingredients;
      `);
    });
    migrateTx();
    db.pragma('foreign_keys = ON');
  }
}

/**
 * Bir hammaddenin birim maliyetini hesaplar (1 g / 1 ml / 1 adet fiyatı).
 */
function calculateUnitCost(packagePrice, packageSize) {
  if (!packageSize || packageSize <= 0) return 0;
  return Number(packagePrice) / Number(packageSize);
}

/**
 * Bir ürünün reçete kalemlerine göre tüm maliyet ve kârlılık metriklerini hesaplar.
 * @param {Object} product - Ürün kaydı
 * @param {Array} items - Reçete kalemleri (quantity, unit_cost içerir)
 */
function calculateProductMetrics(product, items) {
  const rawCost = items.reduce((sum, item) => {
    const lineCost = Number(item.quantity) * Number(item.unit_cost);
    return sum + lineCost;
  }, 0);

  const wastePct = Number(product.waste_pct) || 0;
  const totalCost = rawCost * (1 + wastePct / 100);
  const salePrice = Number(product.sale_price) || 0;
  const targetPct = Number(product.target_food_cost_pct) || 30;

  const foodCostPct = salePrice > 0 ? (totalCost / salePrice) * 100 : 0;
  const netProfit = salePrice - totalCost;
  const recommendedPrice = targetPct > 0 ? totalCost / (targetPct / 100) : 0;
  const isOverTarget = foodCostPct > targetPct;

  return {
    raw_cost: Number(rawCost.toFixed(4)),
    total_cost: Number(totalCost.toFixed(4)),
    food_cost_pct: Number(foodCostPct.toFixed(2)),
    net_profit: Number(netProfit.toFixed(4)),
    recommended_price: Number(recommendedPrice.toFixed(2)),
    is_over_target: isOverTarget
  };
}

/**
 * Tüm ürünleri reçete detayları ve hesaplanmış maliyet metrikleriyle birlikte getirir.
 */
function getAllProductsWithMetrics() {
  const products = db.prepare(`
    SELECT id, name, category, sale_price, target_food_cost_pct, waste_pct, created_at
    FROM products
    ORDER BY id DESC
  `).all();

  const itemsStmt = db.prepare(`
    SELECT
      ri.id,
      ri.product_id,
      ri.ingredient_id,
      ri.quantity,
      i.name AS ingredient_name,
      i.unit AS ingredient_unit,
      i.package_size,
      i.package_price
    FROM recipe_items ri
    JOIN ingredients i ON i.id = ri.ingredient_id
    WHERE ri.product_id = ?
    ORDER BY ri.id ASC
  `);

  return products.map((product) => {
    const rawItems = itemsStmt.all(product.id);
    const items = rawItems.map((item) => {
      const unitCost = calculateUnitCost(item.package_price, item.package_size);
      const lineCost = Number(item.quantity) * unitCost;
      return {
        ...item,
        unit_cost: Number(unitCost.toFixed(6)),
        line_cost: Number(lineCost.toFixed(4))
      };
    });

    const metrics = calculateProductMetrics(product, items);
    return {
      ...product,
      items,
      ...metrics
    };
  });
}

/**
 * Tek bir ürünü reçete kalemleri ve metrikleriyle birlikte getirir.
 */
function getProductWithMetricsById(productId) {
  const product = db.prepare(`
    SELECT id, name, category, sale_price, target_food_cost_pct, waste_pct, created_at
    FROM products
    WHERE id = ?
  `).get(productId);

  if (!product) return null;

  const rawItems = db.prepare(`
    SELECT
      ri.id,
      ri.product_id,
      ri.ingredient_id,
      ri.quantity,
      i.name AS ingredient_name,
      i.unit AS ingredient_unit,
      i.package_size,
      i.package_price
    FROM recipe_items ri
    JOIN ingredients i ON i.id = ri.ingredient_id
    WHERE ri.product_id = ?
    ORDER BY ri.id ASC
  `).all(product.id);

  const items = rawItems.map((item) => {
    const unitCost = calculateUnitCost(item.package_price, item.package_size);
    const lineCost = Number(item.quantity) * unitCost;
    return {
      ...item,
      unit_cost: Number(unitCost.toFixed(6)),
      line_cost: Number(lineCost.toFixed(4))
    };
  });

  const metrics = calculateProductMetrics(product, items);
  return {
    ...product,
    items,
    ...metrics
  };
}

module.exports = {
  db,
  initDatabase,
  calculateUnitCost,
  calculateProductMetrics,
  getAllProductsWithMetrics,
  getProductWithMetricsById
};
