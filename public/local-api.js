/* ============================================================
   KafeMaliyet — Tarayıcı İçi Kalıcı Veritabanı & API Motoru
   GitHub Pages gibi sunucusuz (statik) ortamlarda 7/24 tam
   işlevsel çalışmak için localStorage üzerinde Express + SQLite
   API'sinin birebir aynısını sunar.
   ============================================================ */

(function initKafeMaliyetLocalApi(global) {
  const STORAGE_KEY = 'kafemaliyet_db_v1';
  const VALID_UNITS = ['g', 'ml', 'adet'];

  function formatLocalDateTime(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
  }

  function daysAgoStr(days) {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return formatLocalDateTime(d);
  }

  function createSeedState() {
    const now = formatLocalDateTime();
    const ingredients = [
      { id: 1, name: 'Espresso Çekirdeği', unit: 'g', package_size: 1000, package_price: 950, updated_at: now },
      { id: 2, name: 'Tam Yağlı Süt', unit: 'ml', package_size: 1000, package_price: 42, updated_at: now },
      { id: 3, name: 'Yulaf Sütü', unit: 'ml', package_size: 1000, package_price: 115, updated_at: now },
      { id: 4, name: 'Karton Bardak 12oz', unit: 'adet', package_size: 100, package_price: 380, updated_at: now },
      { id: 5, name: 'Krema', unit: 'ml', package_size: 1000, package_price: 210, updated_at: now },
      { id: 6, name: 'Labne Peynir', unit: 'g', package_size: 1000, package_price: 280, updated_at: now },
      { id: 7, name: 'Toz Şeker', unit: 'g', package_size: 1000, package_price: 45, updated_at: now },
      { id: 8, name: 'Buz/Su/Pipet Payı', unit: 'adet', package_size: 1, package_price: 4.5, updated_at: now }
    ];

    const price_logs = [
      { id: 1, ingredient_id: 1, old_price: 860, new_price: 950, changed_at: daysAgoStr(12) },
      { id: 2, ingredient_id: 2, old_price: 38, new_price: 42, changed_at: daysAgoStr(8) },
      { id: 3, ingredient_id: 3, old_price: 98, new_price: 115, changed_at: daysAgoStr(5) },
      { id: 4, ingredient_id: 6, old_price: 245, new_price: 280, changed_at: daysAgoStr(3) }
    ];

    const products = [
      { id: 1, name: 'Americano', category: 'Kahve', sale_price: 115, target_food_cost_pct: 28, waste_pct: 5, created_at: now },
      { id: 2, name: 'Iced Latte', category: 'Kahve', sale_price: 135, target_food_cost_pct: 28, waste_pct: 5, created_at: now },
      { id: 3, name: 'Flat White', category: 'Kahve', sale_price: 120, target_food_cost_pct: 25, waste_pct: 5, created_at: now },
      { id: 4, name: 'Yulaf Sütlü Iced Latte', category: 'İçecek', sale_price: 155, target_food_cost_pct: 30, waste_pct: 5, created_at: now },
      { id: 5, name: 'San Sebastian Cheesecake', category: 'Tatlı', sale_price: 195, target_food_cost_pct: 30, waste_pct: 8, created_at: now }
    ];

    const recipe_items = [
      // Americano
      { id: 1, product_id: 1, ingredient_id: 1, quantity: 18 },
      { id: 2, product_id: 1, ingredient_id: 4, quantity: 1 },
      { id: 3, product_id: 1, ingredient_id: 8, quantity: 1 },
      // Iced Latte
      { id: 4, product_id: 2, ingredient_id: 1, quantity: 18 },
      { id: 5, product_id: 2, ingredient_id: 2, quantity: 220 },
      { id: 6, product_id: 2, ingredient_id: 4, quantity: 1 },
      { id: 7, product_id: 2, ingredient_id: 8, quantity: 1 },
      // Flat White
      { id: 8, product_id: 3, ingredient_id: 1, quantity: 20 },
      { id: 9, product_id: 3, ingredient_id: 2, quantity: 180 },
      { id: 10, product_id: 3, ingredient_id: 4, quantity: 1 },
      // Yulaf Sütlü Iced Latte
      { id: 11, product_id: 4, ingredient_id: 1, quantity: 18 },
      { id: 12, product_id: 4, ingredient_id: 3, quantity: 240 },
      { id: 13, product_id: 4, ingredient_id: 4, quantity: 1 },
      { id: 14, product_id: 4, ingredient_id: 8, quantity: 1 },
      // San Sebastian Cheesecake
      { id: 15, product_id: 5, ingredient_id: 6, quantity: 140 },
      { id: 16, product_id: 5, ingredient_id: 5, quantity: 100 },
      { id: 17, product_id: 5, ingredient_id: 7, quantity: 45 }
    ];

    return {
      seq: { ingredients: 8, products: 5, recipe_items: 17, price_logs: 4 },
      ingredients,
      products,
      recipe_items,
      price_logs
    };
  }

  function loadStore() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.ingredients) && Array.isArray(parsed.products)) {
          return parsed;
        }
      }
    } catch (_) {}
    const seeded = createSeedState();
    saveStore(seeded);
    return seeded;
  }

  function saveStore(store) {
    global.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  }

  function resetStore() {
    const seeded = createSeedState();
    saveStore(seeded);
    return seeded;
  }

  function calculateUnitCost(packagePrice, packageSize) {
    if (!packageSize || packageSize <= 0) return 0;
    return Number(packagePrice) / Number(packageSize);
  }

  function calculateProductMetrics(product, items) {
    const rawCost = items.reduce((sum, item) => sum + Number(item.quantity) * Number(item.unit_cost), 0);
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

  function buildProductWithMetrics(store, product) {
    const ingMap = new Map(store.ingredients.map((i) => [i.id, i]));
    const items = store.recipe_items
      .filter((ri) => ri.product_id === product.id)
      .map((ri) => {
        const ing = ingMap.get(ri.ingredient_id);
        if (!ing) return null;
        const unitCost = calculateUnitCost(ing.package_price, ing.package_size);
        const lineCost = Number(ri.quantity) * unitCost;
        return {
          id: ri.id,
          product_id: ri.product_id,
          ingredient_id: ri.ingredient_id,
          quantity: ri.quantity,
          ingredient_name: ing.name,
          ingredient_unit: ing.unit,
          package_size: ing.package_size,
          package_price: ing.package_price,
          unit_cost: Number(unitCost.toFixed(6)),
          line_cost: Number(lineCost.toFixed(4))
        };
      })
      .filter(Boolean);

    const metrics = calculateProductMetrics(product, items);
    return { ...product, items, ...metrics };
  }

  function getAllProductsWithMetrics(store) {
    return [...store.products]
      .sort((a, b) => b.id - a.id)
      .map((p) => buildProductWithMetrics(store, p));
  }

  function validateProductPayload(body) {
    const name = (body.name || '').trim();
    const category = (body.category || '').trim() || 'Genel';
    const salePrice = Number(body.sale_price);
    const targetFoodCostPct = body.target_food_cost_pct !== undefined ? Number(body.target_food_cost_pct) : 30;
    const wastePct = body.waste_pct !== undefined ? Number(body.waste_pct) : 5;
    const items = Array.isArray(body.items) ? body.items : [];

    if (!name) throw new Error('Ürün adı zorunludur.');
    if (!Number.isFinite(salePrice) || salePrice <= 0) {
      throw new Error('Satış fiyatı 0\'dan büyük geçerli bir sayı olmalıdır.');
    }
    if (!Number.isFinite(targetFoodCostPct) || targetFoodCostPct <= 0 || targetFoodCostPct > 100) {
      throw new Error('Hedef Getiri oranı %1 ile %100 arasında olmalıdır.');
    }
    if (!Number.isFinite(wastePct) || wastePct < 0 || wastePct >= 100) {
      throw new Error('Fire payı %0 ile %99 arasında olmalıdır.');
    }

    const mergedMap = new Map();
    for (const item of items) {
      const ingId = Number(item.ingredient_id);
      const qty = Number(item.quantity);
      if (!Number.isInteger(ingId) || ingId <= 0) {
        throw new Error('Reçete satırlarında geçerli bir hammadde seçilmelidir.');
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error('Reçete satırlarındaki miktar 0\'dan büyük olmalıdır.');
      }
      mergedMap.set(ingId, (mergedMap.get(ingId) || 0) + qty);
    }

    const normalizedItems = Array.from(mergedMap.entries()).map(([ingredient_id, quantity]) => ({
      ingredient_id,
      quantity: Number(quantity.toFixed(4))
    }));

    if (normalizedItems.length === 0) {
      throw new Error('Reçete için en az bir hammadde satırı eklemelisiniz.');
    }

    return {
      name,
      category,
      sale_price: salePrice,
      target_food_cost_pct: targetFoodCostPct,
      waste_pct: wastePct,
      items: normalizedItems
    };
  }

  function enrichPriceLogs(store, ingredientIdFilter = null, limit = 50) {
    const ingMap = new Map(store.ingredients.map((i) => [i.id, i]));
    return store.price_logs
      .filter((l) => !ingredientIdFilter || l.ingredient_id === ingredientIdFilter)
      .map((l) => {
        const ing = ingMap.get(l.ingredient_id);
        if (!ing) return null;
        return {
          ...l,
          ingredient_name: ing.name,
          unit: ing.unit,
          package_size: ing.package_size
        };
      })
      .filter(Boolean)
      .sort((a, b) => (b.changed_at.localeCompare(a.changed_at) || b.id - a.id))
      .slice(0, limit);
  }

  async function handleLocalApiRequest(rawUrl, options = {}) {
    const method = (options.method || 'GET').toUpperCase();
    const body = options.body ? JSON.parse(options.body) : {};
    const parsedUrl = new URL(rawUrl, global.location.origin);
    const pathname = parsedUrl.pathname;
    const params = parsedUrl.searchParams;
    const store = loadStore();

    // 1. DASHBOARD
    if (method === 'GET' && pathname === '/api/dashboard') {
      const products = getAllProductsWithMetrics(store);
      const totalProducts = products.length;
      const avgFoodCostPct = totalProducts > 0
        ? Number((products.reduce((s, p) => s + p.food_cost_pct, 0) / totalProducts).toFixed(2))
        : 0;

      const criticalProducts = products
        .filter((p) => p.is_over_target)
        .sort((a, b) => (b.food_cost_pct - b.target_food_cost_pct) - (a.food_cost_pct - a.target_food_cost_pct));

      const catMap = new Map();
      for (const p of products) {
        if (!catMap.has(p.category)) {
          catMap.set(p.category, { category: p.category, product_count: 0, critical_count: 0, total_fc: 0, total_profit: 0, total_cost: 0 });
        }
        const entry = catMap.get(p.category);
        entry.product_count += 1;
        if (p.is_over_target) entry.critical_count += 1;
        entry.total_fc += p.food_cost_pct;
        entry.total_profit += p.net_profit;
        entry.total_cost += p.total_cost;
      }

      const categorySummary = Array.from(catMap.values()).map((c) => ({
        category: c.category,
        product_count: c.product_count,
        critical_count: c.critical_count,
        avg_food_cost_pct: Number((c.total_fc / c.product_count).toFixed(2)),
        avg_net_profit: Number((c.total_profit / c.product_count).toFixed(2)),
        avg_total_cost: Number((c.total_cost / c.product_count).toFixed(2))
      }));

      return {
        kpi: {
          total_products: totalProducts,
          total_ingredients: store.ingredients.length,
          avg_food_cost_pct: avgFoodCostPct,
          critical_products_count: criticalProducts.length
        },
        critical_products: criticalProducts,
        category_summary: categorySummary,
        recent_price_logs: enrichPriceLogs(store, null, 15)
      };
    }

    // 2. GENEL FİYAT GEÇMİŞİ
    if (method === 'GET' && pathname === '/api/price-logs') {
      const ingId = params.get('ingredient_id') ? Number(params.get('ingredient_id')) : null;
      const limit = Math.min(100, Math.max(1, Number(params.get('limit')) || 30));
      return enrichPriceLogs(store, ingId, limit);
    }

    // 3. HAMMADDELER
    if (method === 'GET' && pathname === '/api/ingredients') {
      const search = (params.get('search') || '').trim().toLowerCase();
      return store.ingredients
        .filter((i) => !search || i.name.toLowerCase().includes(search))
        .sort((a, b) => a.name.localeCompare(b.name, 'tr'))
        .map((i) => {
          const usedProducts = new Set(
            store.recipe_items.filter((ri) => ri.ingredient_id === i.id).map((ri) => ri.product_id)
          );
          return {
            ...i,
            used_in_products: usedProducts.size,
            unit_cost: Number(calculateUnitCost(i.package_price, i.package_size).toFixed(6))
          };
        });
    }

    if (method === 'POST' && pathname === '/api/ingredients') {
      const name = (body.name || '').trim();
      const unit = body.unit;
      const packageSize = Number(body.package_size);
      const packagePrice = Number(body.package_price);

      if (!name) throw new Error('Hammadde adı zorunludur.');
      if (!VALID_UNITS.includes(unit)) throw new Error('Birim yalnızca "g", "ml" veya "adet" olabilir.');
      if (!Number.isFinite(packageSize) || packageSize <= 0) throw new Error('Kullanılan miktar 0\'dan büyük geçerli bir sayı olmalıdır.');
      if (!Number.isFinite(packagePrice) || packagePrice < 0) throw new Error('Alış fiyatı 0 veya daha büyük bir sayı olmalıdır.');
      if (store.ingredients.some((i) => i.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('Bu isimde bir hammadde zaten kayıtlı.');
      }

      store.seq.ingredients += 1;
      const created = {
        id: store.seq.ingredients,
        name,
        unit,
        package_size: packageSize,
        package_price: packagePrice,
        updated_at: formatLocalDateTime()
      };
      store.ingredients.push(created);
      saveStore(store);

      return {
        ...created,
        used_in_products: 0,
        unit_cost: Number(calculateUnitCost(created.package_price, created.package_size).toFixed(6))
      };
    }

    const ingLogsMatch = pathname.match(/^\/api\/ingredients\/(\d+)\/price-logs$/);
    if (method === 'GET' && ingLogsMatch) {
      const id = Number(ingLogsMatch[1]);
      const ingredient = store.ingredients.find((i) => i.id === id);
      if (!ingredient) throw new Error('Hammadde bulunamadı.');
      const logs = store.price_logs
        .filter((l) => l.ingredient_id === id)
        .sort((a, b) => (b.changed_at.localeCompare(a.changed_at) || b.id - a.id));
      return { ingredient, logs };
    }

    const ingIdMatch = pathname.match(/^\/api\/ingredients\/(\d+)$/);
    if (ingIdMatch) {
      const id = Number(ingIdMatch[1]);
      const idx = store.ingredients.findIndex((i) => i.id === id);
      if (idx === -1) throw new Error('Hammadde bulunamadı.');

      if (method === 'PUT') {
        const existing = store.ingredients[idx];
        const name = (body.name || '').trim();
        const unit = body.unit;
        const packageSize = Number(body.package_size);
        const packagePrice = Number(body.package_price);

        if (!name) throw new Error('Hammadde adı zorunludur.');
        if (!VALID_UNITS.includes(unit)) throw new Error('Birim yalnızca "g", "ml" veya "adet" olabilir.');
        if (!Number.isFinite(packageSize) || packageSize <= 0) throw new Error('Kullanılan miktar 0\'dan büyük geçerli bir sayı olmalıdır.');
        if (!Number.isFinite(packagePrice) || packagePrice < 0) throw new Error('Alış fiyatı 0 veya daha büyük bir sayı olmalıdır.');
        if (store.ingredients.some((i) => i.id !== id && i.name.toLowerCase() === name.toLowerCase())) {
          throw new Error('Bu isimde başka bir hammadde zaten kayıtlı.');
        }

        const priceChanged = Number(existing.package_price) !== packagePrice;
        const now = formatLocalDateTime();
        store.ingredients[idx] = {
          ...existing,
          name,
          unit,
          package_size: packageSize,
          package_price: packagePrice,
          updated_at: now
        };

        if (priceChanged) {
          store.seq.price_logs += 1;
          store.price_logs.push({
            id: store.seq.price_logs,
            ingredient_id: id,
            old_price: existing.package_price,
            new_price: packagePrice,
            changed_at: now
          });
        }
        saveStore(store);

        const updated = store.ingredients[idx];
        const usedProducts = new Set(
          store.recipe_items.filter((ri) => ri.ingredient_id === id).map((ri) => ri.product_id)
        );
        return {
          ...updated,
          used_in_products: usedProducts.size,
          price_logged: priceChanged,
          unit_cost: Number(calculateUnitCost(updated.package_price, updated.package_size).toFixed(6))
        };
      }

      if (method === 'DELETE') {
        const existing = store.ingredients[idx];
        const usedProductIds = new Set(
          store.recipe_items.filter((ri) => ri.ingredient_id === id).map((ri) => ri.product_id)
        );
        if (usedProductIds.size > 0) {
          const names = store.products.filter((p) => usedProductIds.has(p.id)).map((p) => p.name).join(', ');
          throw new Error(`Bu hammadde şu reçetelerde kullanıldığı için silinemez: ${names}. Önce ilgili reçetelerden çıkarın.`);
        }
        store.ingredients.splice(idx, 1);
        store.price_logs = store.price_logs.filter((l) => l.ingredient_id !== id);
        saveStore(store);
        return { deleted: true, message: `"${existing.name}" hammaddesi başarıyla silindi.` };
      }
    }

    // 4. ÜRÜNLER VE REÇETELER
    if (method === 'GET' && pathname === '/api/products') {
      const category = (params.get('category') || '').trim();
      const search = (params.get('search') || '').trim().toLowerCase();
      let list = getAllProductsWithMetrics(store);
      if (category && category !== 'Tümü') {
        list = list.filter((p) => p.category.toLowerCase() === category.toLowerCase());
      }
      if (search) {
        list = list.filter((p) => p.name.toLowerCase().includes(search) || p.category.toLowerCase().includes(search));
      }
      return list;
    }

    if (method === 'POST' && pathname === '/api/products') {
      const data = validateProductPayload(body);
      store.seq.products += 1;
      const newProduct = {
        id: store.seq.products,
        name: data.name,
        category: data.category,
        sale_price: data.sale_price,
        target_food_cost_pct: data.target_food_cost_pct,
        waste_pct: data.waste_pct,
        created_at: formatLocalDateTime()
      };
      store.products.push(newProduct);

      for (const item of data.items) {
        store.seq.recipe_items += 1;
        store.recipe_items.push({
          id: store.seq.recipe_items,
          product_id: newProduct.id,
          ingredient_id: item.ingredient_id,
          quantity: item.quantity
        });
      }
      saveStore(store);
      return buildProductWithMetrics(store, newProduct);
    }

    const applyRecMatch = pathname.match(/^\/api\/products\/(\d+)\/apply-recommended-price$/);
    if (method === 'PATCH' && applyRecMatch) {
      const id = Number(applyRecMatch[1]);
      const product = store.products.find((p) => p.id === id);
      if (!product) throw new Error('Ürün bulunamadı.');
      const current = buildProductWithMetrics(store, product);
      const newSalePrice = Number(current.recommended_price.toFixed(2));
      if (newSalePrice <= 0) throw new Error('Bu ürün için geçerli bir önerilen fiyat hesaplanamadı.');
      product.sale_price = newSalePrice;
      saveStore(store);
      return buildProductWithMetrics(store, product);
    }

    const prodIdMatch = pathname.match(/^\/api\/products\/(\d+)$/);
    if (prodIdMatch) {
      const id = Number(prodIdMatch[1]);
      const idx = store.products.findIndex((p) => p.id === id);
      if (idx === -1) throw new Error('Ürün bulunamadı.');

      if (method === 'GET') {
        return buildProductWithMetrics(store, store.products[idx]);
      }

      if (method === 'PUT') {
        const data = validateProductPayload(body);
        store.products[idx] = {
          ...store.products[idx],
          name: data.name,
          category: data.category,
          sale_price: data.sale_price,
          target_food_cost_pct: data.target_food_cost_pct,
          waste_pct: data.waste_pct
        };
        store.recipe_items = store.recipe_items.filter((ri) => ri.product_id !== id);
        for (const item of data.items) {
          store.seq.recipe_items += 1;
          store.recipe_items.push({
            id: store.seq.recipe_items,
            product_id: id,
            ingredient_id: item.ingredient_id,
            quantity: item.quantity
          });
        }
        saveStore(store);
        return buildProductWithMetrics(store, store.products[idx]);
      }

      if (method === 'DELETE') {
        const existing = store.products[idx];
        store.products.splice(idx, 1);
        store.recipe_items = store.recipe_items.filter((ri) => ri.product_id !== id);
        saveStore(store);
        return { deleted: true, message: `"${existing.name}" ürünü başarıyla silindi.` };
      }
    }

    // 5. ZAM SİMÜLATÖRÜ
    if (method === 'POST' && pathname === '/api/simulator/price-increase') {
      const ingredientId = Number(body.ingredient_id);
      const increasePct = Number(body.increase_pct);
      if (!Number.isInteger(ingredientId) || ingredientId <= 0) throw new Error('Lütfen geçerli bir hammadde seçin.');
      if (!Number.isFinite(increasePct) || increasePct < -90 || increasePct > 1000) {
        throw new Error('Zam/indirim oranı %-90 ile %1000 arasında olmalıdır.');
      }

      const ingredient = store.ingredients.find((i) => i.id === ingredientId);
      if (!ingredient) throw new Error('Seçilen hammadde bulunamadı.');

      const oldPackagePrice = Number(ingredient.package_price);
      const newPackagePrice = Number((oldPackagePrice * (1 + increasePct / 100)).toFixed(2));
      const oldUnitCost = calculateUnitCost(oldPackagePrice, ingredient.package_size);
      const newUnitCost = calculateUnitCost(newPackagePrice, ingredient.package_size);

      const allProducts = getAllProductsWithMetrics(store);
      const affectedProducts = [];

      for (const product of allProducts) {
        if (!product.items.some((item) => item.ingredient_id === ingredientId)) continue;
        const simItems = product.items.map((item) => (
          item.ingredient_id === ingredientId ? { ...item, unit_cost: newUnitCost } : item
        ));
        const simMetrics = calculateProductMetrics(product, simItems);
        affectedProducts.push({
          id: product.id,
          name: product.name,
          category: product.category,
          sale_price: product.sale_price,
          target_food_cost_pct: product.target_food_cost_pct,
          old_total_cost: product.total_cost,
          new_total_cost: simMetrics.total_cost,
          cost_diff: Number((simMetrics.total_cost - product.total_cost).toFixed(4)),
          old_food_cost_pct: product.food_cost_pct,
          new_food_cost_pct: simMetrics.food_cost_pct,
          old_net_profit: product.net_profit,
          new_net_profit: simMetrics.net_profit,
          profit_diff: Number((simMetrics.net_profit - product.net_profit).toFixed(4)),
          new_recommended_price: simMetrics.recommended_price,
          becomes_over_target: simMetrics.is_over_target,
          was_over_target: product.is_over_target
        });
      }

      return {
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
      };
    }

    // 6. RAPOR
    if (method === 'GET' && pathname === '/api/report') {
      const products = getAllProductsWithMetrics(store);
      const totalProducts = products.length;
      return {
        generated_at: new Date().toISOString(),
        summary: {
          total_products: totalProducts,
          avg_food_cost_pct: totalProducts > 0
            ? Number((products.reduce((s, p) => s + p.food_cost_pct, 0) / totalProducts).toFixed(2))
            : 0,
          avg_net_profit: totalProducts > 0
            ? Number((products.reduce((s, p) => s + p.net_profit, 0) / totalProducts).toFixed(2))
            : 0,
          over_target_count: products.filter((p) => p.is_over_target).length
        },
        products
      };
    }

    throw new Error('İstenen API uç noktası bulunamadı.');
  }

  global.KafeMaliyetLocalApi = {
    isStaticHost() {
      const host = global.location.hostname || '';
      return global.location.protocol === 'file:' || host.endsWith('github.io');
    },
    request: handleLocalApiRequest,
    resetDemoData: resetStore
  };
})(window);
