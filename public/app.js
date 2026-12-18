/* ============================================================
   KafeMaliyet — Reçete Maliyet ve Fiyatlandırma Paneli İstemci JS
   ============================================================ */

const state = {
  activeSection: 'dashboard',
  ingredients: [],
  products: [],
  dashboard: null,
  priceLogs: [],
  selectedCategory: 'Tümü',
  productSort: 'critical',
  reportCategory: 'Tümü',
  priceLogFilterIngredientId: '',
  pendingDeleteAction: null
};

// Bootstrap Modal örnekleri
let ingredientModal;
let priceLogsModal;
let productModal;
let confirmModal;
let demoModal;

const DEMO_AUTO_SHOW_KEY = 'kafemaliyet_demo_autoshow';

function isDemoAutoShowEnabled() {
  try {
    const val = window.localStorage.getItem(DEMO_AUTO_SHOW_KEY);
    return val === null ? true : val === 'true';
  } catch (_) {
    return true;
  }
}

function setDemoAutoShow(enabled) {
  try {
    window.localStorage.setItem(DEMO_AUTO_SHOW_KEY, enabled ? 'true' : 'false');
  } catch (_) {}
}

function toggleDemoModal() {
  const modalEl = document.getElementById('demoModal');
  if (!modalEl || !demoModal) return;
  if (modalEl.classList.contains('show')) {
    demoModal.hide();
  } else {
    updateDemoSandboxCalc();
    demoModal.show();
  }
}

function updateDemoSandboxCalc() {
  const baseRawCost = 34.64; // Örnek Iced Latte ham maliyeti
  const wastePct = 5;
  const salePrice = Number(document.getElementById('demoSimSalePrice').value) || 130;
  const targetPct = Number(document.getElementById('demoSimTargetPct').value) || 28;
  const shockPct = Number(document.getElementById('demoSimCostShock').value) || 0;

  const adjustedRaw = baseRawCost * (1 + shockPct / 100);
  const totalCost = adjustedRaw * (1 + wastePct / 100);
  const ratio = salePrice > 0 ? (totalCost / salePrice) * 100 : 0;
  const netProfit = salePrice - totalCost;
  const recommended = targetPct > 0 ? totalCost / (targetPct / 100) : 0;
  const isOver = ratio > targetPct;

  document.getElementById('demoSimSalePriceLabel').textContent = formatCurrency(salePrice);
  document.getElementById('demoSimTargetPctLabel').textContent = `%${targetPct}`;
  document.getElementById('demoSimCostShockLabel').textContent = `+%${shockPct}`;

  document.getElementById('demoCalcCost').textContent = formatCurrency(totalCost);

  const ratioEl = document.getElementById('demoCalcRatio');
  ratioEl.textContent = formatPercent(ratio);
  ratioEl.className = isOver ? 'text-danger' : 'text-success';

  const profitEl = document.getElementById('demoCalcProfit');
  profitEl.textContent = formatCurrency(netProfit);
  profitEl.className = netProfit < 0 ? 'text-danger' : 'text-success';

  document.getElementById('demoCalcRecommended').textContent = formatCurrency(recommended);

  const badge = document.getElementById('demoCalcBadge');
  if (isOver) {
    badge.className = 'badge rounded-pill text-bg-danger';
    badge.textContent = 'Hedefi Aştı (Kritik)';
  } else {
    badge.className = 'badge rounded-pill text-bg-success';
    badge.textContent = 'Hedefte';
  }
}

// ============================================================
// FORMATLAMA VE YARDIMCI FONKSİYONLAR
// ============================================================
function formatCurrency(value, decimals = 2) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(num);
}

function formatNumber(value, decimals = 2) {
  const num = Number(value) || 0;
  return new Intl.NumberFormat('tr-TR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  }).format(num);
}

function formatPercent(value) {
  const num = Number(value) || 0;
  return `%${num.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}`;
}

function formatDateTime(dateStr) {
  if (!dateStr) return '-';
  const normalized = dateStr.includes('T') ? dateStr : dateStr.replace(' ', 'T');
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function setButtonLoading(button, isLoading, loadingText = 'İşleniyor...') {
  if (!button) return;
  if (isLoading) {
    if (!button.dataset.originalHtml) {
      button.dataset.originalHtml = button.innerHTML;
    }
    button.disabled = true;
    button.innerHTML = `<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>${escapeHtml(loadingText)}`;
  } else {
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

async function apiRequest(url, options = {}) {
  // GitHub Pages veya statik ortamda tarayıcı içi kalıcı veritabanını kullan
  if (window.KafeMaliyetLocalApi && window.KafeMaliyetLocalApi.isStaticHost()) {
    return window.KafeMaliyetLocalApi.request(url, options);
  }

  const config = {
    headers: { 'Content-Type': 'application/json' },
    ...options
  };
  const response = await fetch(url, config);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || 'İşlem sırasında beklenmeyen bir hata oluştu.');
  }
  return data;
}

function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  const iconMap = {
    success: 'bi-check-circle-fill text-success',
    danger: 'bi-x-circle-fill text-danger',
    warning: 'bi-exclamation-triangle-fill text-warning',
    info: 'bi-info-circle-fill text-primary'
  };

  const toastEl = document.createElement('div');
  toastEl.className = 'toast align-items-center border-0 shadow-lg';
  toastEl.setAttribute('role', 'alert');
  toastEl.innerHTML = `
    <div class="d-flex bg-white rounded-3 border">
      <div class="toast-body d-flex align-items-center gap-2">
        <i class="bi ${iconMap[type] || iconMap.info} fs-5"></i>
        <span>${escapeHtml(message)}</span>
      </div>
      <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Kapat"></button>
    </div>
  `;
  container.appendChild(toastEl);
  const toast = new bootstrap.Toast(toastEl, { delay: 3800 });
  toast.show();
  toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
}

function openConfirmModal(title, message, onConfirm) {
  document.getElementById('confirmModalTitle').innerHTML =
    `<i class="bi bi-exclamation-triangle-fill me-1"></i>${escapeHtml(title)}`;
  document.getElementById('confirmModalMessage').textContent = message;
  state.pendingDeleteAction = onConfirm;
  confirmModal.show();
}

// ============================================================
// NAVİGASYON VE VERİ YÜKLEME
// ============================================================
const SECTION_TITLES = {
  dashboard: 'Genel Bakış',
  ingredients: 'Hammaddeler',
  products: 'Ürünler & Reçeteler',
  pricing: 'Zam Simülasyonu & Fiyatlar',
  report: 'Maliyet Raporu'
};

function switchSection(sectionName) {
  // Geçersiz veya boş sekme adı gelirse (örn. data-section olmayan butonlar) mevcut ekranı koru
  if (!sectionName || !document.getElementById(`section-${sectionName}`)) {
    return;
  }

  state.activeSection = sectionName;

  document.querySelectorAll('.content-section').forEach((el) => {
    el.classList.toggle('active', el.id === `section-${sectionName}`);
  });

  document.querySelectorAll('.nav-item-btn[data-section]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.section === sectionName);
  });

  const mobileTitle = document.getElementById('mobileCurrentTitle');
  if (mobileTitle) mobileTitle.textContent = SECTION_TITLES[sectionName] || 'Panel';

  if (sectionName === 'report') {
    renderReport();
  } else if (sectionName === 'pricing') {
    runSimulation(true);
    renderRecentPriceLogs();
  }
}

async function refreshAllData() {
  try {
    const [dashboardData, ingredientsData, productsData, priceLogsData] = await Promise.all([
      apiRequest('/api/dashboard'),
      apiRequest('/api/ingredients'),
      apiRequest('/api/products'),
      apiRequest('/api/price-logs?limit=50')
    ]);

    state.dashboard = dashboardData;
    state.ingredients = ingredientsData;
    state.products = productsData;
    state.priceLogs = priceLogsData;

    renderDashboard();
    renderIngredientsTable();
    renderCategoryFilters();
    renderProductsGrid();
    populateSimulatorSelect();
    populatePriceLogFilter();
    renderRecentPriceLogs();
    renderReport();

    // Hammadde/ürün güncellendiğinde simülatör sonuçlarını da tazele
    if (state.ingredients.length > 0) {
      runSimulation(true);
    }
  } catch (err) {
    showToast(err.message, 'danger');
  }
}

// ============================================================
// 1. GENEL BAKIŞ (DASHBOARD)
// ============================================================
function renderDashboard() {
  if (!state.dashboard) return;
  const { kpi, critical_products, category_summary } = state.dashboard;

  document.getElementById('kpiTotalProducts').textContent = kpi.total_products;
  document.getElementById('kpiTotalIngredients').textContent = kpi.total_ingredients;
  document.getElementById('kpiAvgFoodCost').textContent = formatPercent(kpi.avg_food_cost_pct);
  document.getElementById('kpiCriticalCount').textContent = kpi.critical_products_count;

  // Sidebar kritik rozetini güncelle
  const sidebarBadge = document.getElementById('sidebarCriticalBadge');
  if (kpi.critical_products_count > 0) {
    sidebarBadge.textContent = kpi.critical_products_count;
    sidebarBadge.classList.remove('d-none');
  } else {
    sidebarBadge.classList.add('d-none');
  }

  const summaryBadge = document.getElementById('criticalBadgeSummary');
  summaryBadge.textContent = `${kpi.critical_products_count} Kritik Ürün`;
  summaryBadge.className = kpi.critical_products_count > 0
    ? 'badge rounded-pill text-bg-danger px-3 py-2'
    : 'badge rounded-pill text-bg-secondary px-3 py-2';

  // Boş başlangıç rehber kartını veri yokken göster
  const onboardingCard = document.getElementById('emptyOnboardingCard');
  if (onboardingCard) {
    onboardingCard.classList.toggle('d-none', kpi.total_ingredients > 0 || kpi.total_products > 0);
  }

  // Hedefi aşan ürünler tablosu
  const tbody = document.getElementById('criticalProductsTbody');
  if (kpi.total_products === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-4 text-muted">
          <i class="bi bi-journal-plus me-2"></i>Henüz ürün eklenmedi. İlk hammaddenizi ve reçetenizi eklediğinizde hedef getiri analiziniz burada görünecektir.
        </td>
      </tr>
    `;
  } else if (critical_products.length === 0) {
    summaryBadge.className = 'badge rounded-pill text-bg-success px-3 py-2';
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-4 text-success fw-medium">
          <i class="bi bi-check-circle-fill me-2"></i>Harika! Hedef getiri oranını aşan ürün bulunmuyor.
        </td>
      </tr>
    `;
  } else {
    tbody.innerHTML = critical_products.map((p) => {
      const diffPct = (p.food_cost_pct - p.target_food_cost_pct).toFixed(1);
      return `
        <tr>
          <td>
            <div class="fw-semibold">${escapeHtml(p.name)}</div>
            <span class="badge text-bg-danger mt-1">Hedefi +${diffPct} puan aştı</span>
          </td>
          <td><span class="badge bg-coffee-soft text-coffee">${escapeHtml(p.category)}</span></td>
          <td class="text-end fw-medium">${formatCurrency(p.total_cost)}</td>
          <td class="text-end">${formatCurrency(p.sale_price)}</td>
          <td class="text-center">
            <span class="badge text-bg-danger fs-6">${formatPercent(p.food_cost_pct)}</span>
            <div class="small text-muted">Hedef: ${formatPercent(p.target_food_cost_pct)}</div>
          </td>
          <td class="text-end fw-medium ${p.net_profit < 0 ? 'text-danger' : 'text-success'}">
            ${formatCurrency(p.net_profit)}
          </td>
          <td class="text-end fw-bold text-coffee">${formatCurrency(p.recommended_price)}</td>
          <td class="text-end">
            <div class="btn-group btn-group-sm">
              <button class="btn btn-coffee" title="Önerilen Fiyatı Uygula" onclick="applyRecommendedPrice(${p.id}, this)">
                <i class="bi bi-magic me-1"></i>Uygula
              </button>
              <button class="btn btn-outline-secondary" title="Reçeteyi Düzenle" onclick="openEditProductModal(${p.id})">
                <i class="bi bi-pencil"></i>
              </button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
  }

  // Kategori Bazlı Performans Özeti
  const catTbody = document.getElementById('categorySummaryTbody');
  if (!category_summary || category_summary.length === 0) {
    catTbody.innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4 text-muted">Henüz ürün kategorisi bulunmuyor.</td>
      </tr>
    `;
  } else {
    catTbody.innerHTML = category_summary.map((cat) => `
      <tr>
        <td>
          <button type="button" class="btn btn-link p-0 text-decoration-none fw-semibold text-coffee" data-category="${escapeHtml(cat.category)}" onclick="goToCategory(this.dataset.category)">
            ${escapeHtml(cat.category)} <i class="bi bi-box-arrow-up-right small ms-1"></i>
          </button>
        </td>
        <td class="text-center"><span class="badge bg-slate-soft text-slate">${cat.product_count} ürün</span></td>
        <td class="text-end">${formatCurrency(cat.avg_total_cost)}</td>
        <td class="text-center fw-semibold">${formatPercent(cat.avg_food_cost_pct)}</td>
        <td class="text-end fw-semibold ${cat.avg_net_profit < 0 ? 'text-danger' : 'text-success'}">
          ${formatCurrency(cat.avg_net_profit)}
        </td>
        <td class="text-center">
          ${cat.critical_count > 0
            ? `<span class="badge text-bg-danger">${cat.critical_count} kritik</span>`
            : '<span class="badge text-bg-success">Tümü hedefte</span>'}
        </td>
      </tr>
    `).join('');
  }
}

window.goToCategory = function goToCategory(category) {
  state.selectedCategory = category;
  renderCategoryFilters();
  renderProductsGrid();
  switchSection('products');
};

// ============================================================
// 2. ZAM SİMÜLASYONU & FİYAT DEĞİŞİMLERİ (AYRI SEKME)
// ============================================================
function populateSimulatorSelect() {
  const select = document.getElementById('simIngredientSelect');
  const currentVal = select.value;

  if (state.ingredients.length === 0) {
    select.innerHTML = '<option value="">Önce hammadde ekleyin</option>';
    document.getElementById('simSummaryBanner').classList.add('d-none');
    document.getElementById('simResultsTbody').innerHTML = `
      <tr>
        <td colspan="6" class="text-center py-4 text-muted">Simülasyon için önce hammadde ekleyin.</td>
      </tr>
    `;
    return;
  }

  select.innerHTML = state.ingredients.map((ing) => (
    `<option value="${ing.id}">${escapeHtml(ing.name)} (${formatCurrency(ing.package_price)} / ${formatNumber(ing.package_size)} ${escapeHtml(ing.unit)})</option>`
  )).join('');

  if (currentVal && state.ingredients.some((i) => String(i.id) === String(currentVal))) {
    select.value = currentVal;
  }
}

function populatePriceLogFilter() {
  const select = document.getElementById('priceLogIngredientFilter');
  const currentVal = state.priceLogFilterIngredientId;

  select.innerHTML = [
    '<option value="">Tüm Hammaddeler</option>',
    ...state.ingredients.map((ing) => (
      `<option value="${ing.id}">${escapeHtml(ing.name)}</option>`
    ))
  ].join('');

  if (currentVal && state.ingredients.some((i) => String(i.id) === String(currentVal))) {
    select.value = currentVal;
  } else {
    state.priceLogFilterIngredientId = '';
    select.value = '';
  }
}

function renderRecentPriceLogs() {
  const logsContainer = document.getElementById('recentPriceLogsContainer');
  const filterId = state.priceLogFilterIngredientId;

  const filteredLogs = filterId
    ? state.priceLogs.filter((l) => String(l.ingredient_id) === String(filterId))
    : state.priceLogs;

  if (!filteredLogs || filteredLogs.length === 0) {
    logsContainer.innerHTML = `
      <div class="text-center text-muted py-4 small">
        ${filterId ? 'Seçilen hammadde için fiyat değişim kaydı bulunamadı.' : 'Henüz hammadde fiyat güncellemesi kaydedilmedi.'}
      </div>
    `;
    return;
  }

  logsContainer.innerHTML = filteredLogs.map((log) => {
    const diff = Number(log.new_price) - Number(log.old_price);
    const pct = log.old_price > 0 ? ((diff / log.old_price) * 100) : 0;
    const isIncrease = diff >= 0;
    return `
      <div class="price-log-item">
        <div>
          <div class="fw-semibold small">${escapeHtml(log.ingredient_name)}</div>
          <div class="text-muted" style="font-size: 0.75rem;">${formatDateTime(log.changed_at)}</div>
        </div>
        <div class="text-end">
          <div class="small">
            <span class="text-muted text-decoration-line-through">${formatCurrency(log.old_price)}</span>
            <i class="bi bi-arrow-right mx-1 text-muted"></i>
            <span class="fw-semibold">${formatCurrency(log.new_price)}</span>
          </div>
          <span class="badge ${isIncrease ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success'}">
            ${isIncrease ? '+' : ''}${pct.toFixed(1)}% (${isIncrease ? '+' : ''}${formatCurrency(diff)})
          </span>
        </div>
      </div>
    `;
  }).join('');
}

function syncSimPresetButtons(pctValue) {
  document.querySelectorAll('.sim-preset-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.pct) === Number(pctValue));
  });
}

async function runSimulation(silent = false) {
  const ingredientId = Number(document.getElementById('simIngredientSelect').value);
  const increasePct = Number(document.getElementById('simIncreasePct').value);

  syncSimPresetButtons(increasePct);

  if (!ingredientId || !Number.isFinite(increasePct)) {
    document.getElementById('simSummaryBanner').classList.add('d-none');
    return;
  }

  try {
    const result = await apiRequest('/api/simulator/price-increase', {
      method: 'POST',
      body: JSON.stringify({ ingredient_id: ingredientId, increase_pct: increasePct })
    });

    const ing = result.ingredient;
    const banner = document.getElementById('simSummaryBanner');
    banner.classList.remove('d-none');
    banner.innerHTML = `
      <div>
        <strong>${escapeHtml(ing.name)}</strong> (${ing.increase_pct >= 0 ? '+' : ''}${ing.increase_pct}% senaryosu):
        Alış fiyatı <strong>${formatCurrency(ing.old_package_price)}</strong> → <strong>${formatCurrency(ing.new_package_price)}</strong>
      </div>
      <div>
        Birim maliyet: <strong>${formatCurrency(ing.old_unit_cost, 4)}</strong> → <strong>${formatCurrency(ing.new_unit_cost, 4)} / 1 ${escapeHtml(ing.unit)}</strong>
      </div>
    `;

    const tbody = document.getElementById('simResultsTbody');
    if (result.affected_products.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="text-center py-4 text-muted">
            Bu hammadde şu an hiçbir ürün reçetesinde kullanılmıyor.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = result.affected_products.map((item) => {
      const profitClass = item.profit_diff < 0 ? 'text-danger' : 'text-success';
      const newFcBadge = item.becomes_over_target ? 'text-bg-danger' : 'text-bg-success';
      return `
        <tr>
          <td>
            <div class="fw-semibold">${escapeHtml(item.name)}</div>
            <div class="small text-muted">Satış: ${formatCurrency(item.sale_price)} • Hedef: ${formatPercent(item.target_food_cost_pct)}</div>
          </td>
          <td class="text-end">
            <span class="text-muted">${formatCurrency(item.old_total_cost)}</span>
            <i class="bi bi-arrow-right mx-1 small"></i>
            <strong>${formatCurrency(item.new_total_cost)}</strong>
            <div class="small ${item.cost_diff > 0 ? 'text-danger' : 'text-success'}">
              (${item.cost_diff >= 0 ? '+' : ''}${formatCurrency(item.cost_diff)})
            </div>
          </td>
          <td class="text-center">
            <span class="text-muted small">${formatPercent(item.old_food_cost_pct)}</span>
            <i class="bi bi-arrow-right mx-1 small"></i>
            <span class="badge ${newFcBadge}">${formatPercent(item.new_food_cost_pct)}</span>
          </td>
          <td class="text-end">
            <span class="text-muted">${formatCurrency(item.old_net_profit)}</span>
            <i class="bi bi-arrow-right mx-1 small"></i>
            <strong>${formatCurrency(item.new_net_profit)}</strong>
          </td>
          <td class="text-end fw-bold ${profitClass}">
            ${item.profit_diff >= 0 ? '+' : ''}${formatCurrency(item.profit_diff)}
          </td>
          <td class="text-end fw-semibold text-coffee">
            ${formatCurrency(item.new_recommended_price)}
          </td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    if (!silent) showToast(err.message, 'danger');
  }
}

// ============================================================
// 3. HAMMADDELER (CRUD + FİYAT GEÇMİŞİ)
// ============================================================
function renderIngredientsTable() {
  const searchInput = document.getElementById('ingredientSearchInput');
  const search = (searchInput.value || '').trim().toLowerCase();
  document.getElementById('clearIngredientSearch').classList.toggle('d-none', !search);

  const filtered = state.ingredients.filter((ing) => ing.name.toLowerCase().includes(search));

  document.getElementById('ingredientCountLabel').textContent = `${filtered.length} hammadde listeleniyor`;
  const tbody = document.getElementById('ingredientsTbody');

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" class="text-center py-4 text-muted">
          ${search ? 'Aramanızla eşleşen hammadde bulunamadı.' : 'Henüz hammadde eklenmemiş.'}
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map((ing) => `
    <tr>
      <td class="fw-semibold">${escapeHtml(ing.name)}</td>
      <td><span class="badge bg-slate-soft text-slate">${escapeHtml(ing.unit)}</span></td>
      <td class="text-end">${formatNumber(ing.package_size, 2)} ${escapeHtml(ing.unit)}</td>
      <td class="text-end fw-semibold">${formatCurrency(ing.package_price)}</td>
      <td class="text-end">
        <span class="fw-bold text-coffee">${formatCurrency(ing.unit_cost, 4)}</span>
        <span class="text-muted small">/ 1 ${escapeHtml(ing.unit)}</span>
      </td>
      <td class="text-center">
        <span class="badge rounded-pill ${ing.used_in_products > 0 ? 'bg-coffee-soft text-coffee' : 'bg-light text-muted'}">
          ${ing.used_in_products} ürün
        </span>
      </td>
      <td class="small text-muted">${formatDateTime(ing.updated_at)}</td>
      <td class="text-end">
        <div class="btn-group btn-group-sm">
          <button class="btn btn-outline-secondary" title="Fiyat Geçmişi" onclick="openPriceLogsModal(${ing.id})">
            <i class="bi bi-clock-history"></i>
          </button>
          <button class="btn btn-outline-coffee" title="Düzenle" onclick="openEditIngredientModal(${ing.id})">
            <i class="bi bi-pencil"></i>
          </button>
          <button class="btn btn-outline-danger" title="Sil" onclick="confirmDeleteIngredient(${ing.id})">
            <i class="bi bi-trash"></i>
          </button>
        </div>
      </td>
    </tr>
  `).join('');
}

function updateLiveIngredientUnitCost() {
  const unit = document.getElementById('ingredientUnit').value;
  const size = Number(document.getElementById('ingredientPackageSize').value);
  const price = Number(document.getElementById('ingredientPackagePrice').value);
  const unitCost = size > 0 && price >= 0 ? price / size : 0;

  document.getElementById('ingredientLiveUnitCost').textContent =
    `${formatCurrency(unitCost, 4)} / 1 ${unit}`;
}

function openNewIngredientModal() {
  document.getElementById('ingredientForm').reset();
  document.getElementById('ingredientId').value = '';
  document.getElementById('ingredientModalTitle').textContent = 'Yeni Hammadde Ekle';
  document.getElementById('ingredientEditHint').textContent = '';
  updateLiveIngredientUnitCost();
  ingredientModal.show();
}

window.openEditIngredientModal = function openEditIngredientModal(id) {
  const ing = state.ingredients.find((i) => i.id === id);
  if (!ing) return;

  document.getElementById('ingredientId').value = ing.id;
  document.getElementById('ingredientName').value = ing.name;
  document.getElementById('ingredientUnit').value = ing.unit;
  document.getElementById('ingredientPackageSize').value = ing.package_size;
  document.getElementById('ingredientPackagePrice').value = ing.package_price;
  document.getElementById('ingredientModalTitle').textContent = `Hammadde Düzenle — ${ing.name}`;
  document.getElementById('ingredientEditHint').innerHTML =
    '<i class="bi bi-info-circle me-1"></i>Alış fiyatını değiştirirseniz fiyat geçmişine otomatik kayıt eklenir ve bağlı reçeteler anında güncellenir.';
  updateLiveIngredientUnitCost();
  ingredientModal.show();
};

async function handleIngredientFormSubmit(e) {
  e.preventDefault();
  const saveBtn = document.getElementById('btnSaveIngredient');
  const id = document.getElementById('ingredientId').value;
  const payload = {
    name: document.getElementById('ingredientName').value.trim(),
    unit: document.getElementById('ingredientUnit').value,
    package_size: Number(document.getElementById('ingredientPackageSize').value),
    package_price: Number(document.getElementById('ingredientPackagePrice').value)
  };

  setButtonLoading(saveBtn, true, 'Kaydediliyor...');
  try {
    if (id) {
      const updated = await apiRequest(`/api/ingredients/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      const msg = updated.price_logged
        ? `"${updated.name}" güncellendi, fiyat geçmişine kaydedildi ve tüm ürün maliyetleri yenilendi.`
        : `"${updated.name}" bilgileri güncellendi.`;
      showToast(msg, 'success');
    } else {
      const created = await apiRequest('/api/ingredients', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showToast(`"${created.name}" hammaddesi başarıyla eklendi.`, 'success');
    }
    ingredientModal.hide();
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    setButtonLoading(saveBtn, false);
  }
}

window.confirmDeleteIngredient = function confirmDeleteIngredient(id) {
  const ing = state.ingredients.find((i) => i.id === id);
  if (!ing) return;

  openConfirmModal(
    'Hammaddeyi Sil',
    `"${ing.name}" hammaddesini silmek istediğinize emin misiniz? Bu işlem geri alınamaz.`,
    async () => {
      try {
        const res = await apiRequest(`/api/ingredients/${id}`, { method: 'DELETE' });
        showToast(res.message, 'success');
        await refreshAllData();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    }
  );
};

window.openPriceLogsModal = async function openPriceLogsModal(id) {
  try {
    const data = await apiRequest(`/api/ingredients/${id}/price-logs`);
    document.getElementById('priceLogsModalTitle').textContent = `Fiyat Geçmişi — ${data.ingredient.name}`;
    document.getElementById('priceLogsModalSubtitle').textContent =
      `Kullanılan Miktar: ${formatNumber(data.ingredient.package_size)} ${data.ingredient.unit} • Güncel Alış: ${formatCurrency(data.ingredient.package_price)}`;

    const tbody = document.getElementById('priceLogsTbody');
    if (data.logs.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="5" class="text-center py-4 text-muted">
            Bu hammadde için henüz fiyat değişim kaydı bulunmuyor.
          </td>
        </tr>
      `;
    } else {
      tbody.innerHTML = data.logs.map((log) => {
        const diff = Number(log.new_price) - Number(log.old_price);
        const pct = log.old_price > 0 ? (diff / log.old_price) * 100 : 0;
        const isUp = diff >= 0;
        return `
          <tr>
            <td>${formatDateTime(log.changed_at)}</td>
            <td class="text-end text-muted">${formatCurrency(log.old_price)}</td>
            <td class="text-end fw-semibold">${formatCurrency(log.new_price)}</td>
            <td class="text-end fw-medium ${isUp ? 'text-danger' : 'text-success'}">
              ${isUp ? '+' : ''}${formatCurrency(diff)}
            </td>
            <td class="text-center">
              <span class="badge ${isUp ? 'text-bg-danger' : 'text-bg-success'}">
                ${isUp ? '+' : ''}${pct.toFixed(1)}%
              </span>
            </td>
          </tr>
        `;
      }).join('');
    }
    priceLogsModal.show();
  } catch (err) {
    showToast(err.message, 'danger');
  }
};

// ============================================================
// 4. ÜRÜNLER & REÇETE OLUŞTURUCU (CRUD + CANLI HESAPLAMA)
// ============================================================
function renderCategoryFilters() {
  const categories = ['Tümü', ...new Set(state.products.map((p) => p.category))];
  if (!categories.includes(state.selectedCategory)) {
    state.selectedCategory = 'Tümü';
  }

  const container = document.getElementById('categoryFilterContainer');
  container.innerHTML = categories.map((cat) => `
    <button class="filter-chip ${cat === state.selectedCategory ? 'active' : ''}" data-category="${escapeHtml(cat)}">
      ${escapeHtml(cat)}
    </button>
  `).join('');

  container.querySelectorAll('.filter-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.selectedCategory = btn.dataset.category;
      renderCategoryFilters();
      renderProductsGrid();
    });
  });

  // Rapor sayfası kategori filtresini de güncelle
  const reportSelect = document.getElementById('reportCategoryFilter');
  const prevReportCat = reportSelect.value || 'Tümü';
  reportSelect.innerHTML = categories.map((cat) => (
    `<option value="${escapeHtml(cat)}">${cat === 'Tümü' ? 'Tüm Kategoriler' : escapeHtml(cat)}</option>`
  )).join('');
  reportSelect.value = categories.includes(prevReportCat) ? prevReportCat : 'Tümü';
  state.reportCategory = reportSelect.value;
}

function sortProducts(list) {
  const sorted = [...list];
  switch (state.productSort) {
    case 'name':
      return sorted.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    case 'profit_desc':
      return sorted.sort((a, b) => b.net_profit - a.net_profit);
    case 'cost_desc':
      return sorted.sort((a, b) => b.total_cost - a.total_cost);
    case 'ratio_desc':
      return sorted.sort((a, b) => b.food_cost_pct - a.food_cost_pct);
    case 'critical':
    default:
      return sorted.sort((a, b) => {
        if (a.is_over_target !== b.is_over_target) return a.is_over_target ? -1 : 1;
        return (b.food_cost_pct - b.target_food_cost_pct) - (a.food_cost_pct - a.target_food_cost_pct);
      });
  }
}

function renderProductsGrid() {
  const searchInput = document.getElementById('productSearchInput');
  const search = (searchInput.value || '').trim().toLowerCase();
  document.getElementById('clearProductSearch').classList.toggle('d-none', !search);

  const filtered = sortProducts(
    state.products.filter((p) => {
      const matchCat = state.selectedCategory === 'Tümü' || p.category === state.selectedCategory;
      const matchSearch = !search || p.name.toLowerCase().includes(search) || p.category.toLowerCase().includes(search);
      return matchCat && matchSearch;
    })
  );

  const grid = document.getElementById('productsGrid');
  if (filtered.length === 0) {
    const isEmptyAll = state.products.length === 0;
    grid.innerHTML = `
      <div class="col-12">
        <div class="panel-card p-5 text-center text-muted">
          <i class="bi ${isEmptyAll ? 'bi-journal-plus' : 'bi-journal-x'} fs-1 d-block mb-2 opacity-50"></i>
          <div class="mb-3">${isEmptyAll ? 'Henüz ürün/reçete eklenmedi. İlk ürününüzü oluşturup maliyetini anında hesaplayabilirsiniz.' : 'Filtrenize uygun ürün/reçete bulunamadı.'}</div>
          ${isEmptyAll ? '<button type="button" class="btn btn-coffee btn-sm" onclick="document.getElementById(\'btnAddProduct\').click()"><i class="bi bi-plus-lg me-1"></i>İlk Ürünü / Reçeteyi Oluştur</button>' : ''}
        </div>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered.map((p) => {
    const statusBadge = p.is_over_target
      ? `<span class="badge text-bg-danger"><i class="bi bi-exclamation-circle me-1"></i>Hedefi Aştı</span>`
      : `<span class="badge text-bg-success"><i class="bi bi-check-circle me-1"></i>Hedefte</span>`;

    const barWidth = Math.min(100, Math.max(4, p.food_cost_pct));
    const barClass = p.is_over_target ? 'bg-danger' : 'bg-success';
    const isAlreadyRecommended = Math.abs(Number(p.sale_price) - Number(p.recommended_price)) < 0.05;

    const itemsHtml = p.items.map((item) => (
      `<span class="recipe-pill">${escapeHtml(item.ingredient_name)}: ${formatNumber(item.quantity, 3)} ${escapeHtml(item.ingredient_unit)}</span>`
    )).join('');

    return `
      <div class="col-12 col-md-6 col-xl-4">
        <div class="product-card ${p.is_over_target ? 'over-target' : ''}">
          <div class="product-card-header">
            <div>
              <span class="badge bg-coffee-soft text-coffee mb-1">${escapeHtml(p.category)}</span>
              <h3 class="h6 fw-bold mb-0">${escapeHtml(p.name)}</h3>
            </div>
            ${statusBadge}
          </div>

          <div class="product-card-body">
            <div class="metric-grid">
              <div class="metric-box">
                <div class="metric-box-label">Mevcut Satış Fiyatı</div>
                <div class="metric-box-value">${formatCurrency(p.sale_price)}</div>
              </div>
              <div class="metric-box">
                <div class="metric-box-label">Toplam Maliyet (Fire %${formatNumber(p.waste_pct, 1)})</div>
                <div class="metric-box-value">${formatCurrency(p.total_cost)}</div>
              </div>
              <div class="metric-box">
                <div class="metric-box-label">Net Kâr</div>
                <div class="metric-box-value ${p.net_profit < 0 ? 'text-danger' : 'text-success'}">${formatCurrency(p.net_profit)}</div>
              </div>
              <div class="metric-box">
                <div class="metric-box-label">Önerilen Satış Fiyatı</div>
                <div class="metric-box-value text-coffee">${formatCurrency(p.recommended_price)}</div>
              </div>
            </div>

            <!-- Hedef Getiri Oranı Progress Bar -->
            <div class="d-flex justify-content-between small mb-1">
              <span class="text-muted">Hedef Getiri Oranı</span>
              <span class="fw-semibold ${p.is_over_target ? 'text-danger' : 'text-success'}">
                ${formatPercent(p.food_cost_pct)} <span class="text-muted fw-normal">/ Hedef ${formatPercent(p.target_food_cost_pct)}</span>
              </span>
            </div>
            <div class="progress mb-3" style="height: 7px;">
              <div class="progress-bar ${barClass}" role="progressbar" style="width: ${barWidth}%"></div>
            </div>

            <div class="small text-muted fw-medium">Reçete İçeriği (${p.items.length} kalem):</div>
            <div class="recipe-pill-list">${itemsHtml}</div>
          </div>

          <div class="product-card-footer">
            ${isAlreadyRecommended
              ? `<button class="btn btn-sm btn-outline-success" disabled>
                  <i class="bi bi-check2-circle me-1"></i>Önerilen Fiyatta
                </button>`
              : `<button class="btn btn-sm ${p.is_over_target ? 'btn-coffee' : 'btn-outline-coffee'}" onclick="applyRecommendedPrice(${p.id}, this)">
                  <i class="bi bi-magic me-1"></i>Önerilen Fiyatı Uygula
                </button>`}
            <div class="btn-group btn-group-sm">
              <button class="btn btn-outline-secondary" title="Düzenle" onclick="openEditProductModal(${p.id})">
                <i class="bi bi-pencil"></i>
              </button>
              <button class="btn btn-outline-danger" title="Sil" onclick="confirmDeleteProduct(${p.id})">
                <i class="bi bi-trash"></i>
              </button>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

window.applyRecommendedPrice = async function applyRecommendedPrice(productId, btnEl = null) {
  setButtonLoading(btnEl, true, 'Uygulanıyor...');
  try {
    const updated = await apiRequest(`/api/products/${productId}/apply-recommended-price`, {
      method: 'PATCH'
    });
    showToast(`"${updated.name}" satış fiyatı önerilen tutara (${formatCurrency(updated.sale_price)}) güncellendi.`, 'success');
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
    setButtonLoading(btnEl, false);
  }
};

function addRecipeRow(selectedIngredientId = '', quantity = '') {
  const tbody = document.getElementById('recipeRowsTbody');
  const row = document.createElement('tr');

  const optionsHtml = [
    '<option value="">Hammadde seçin...</option>',
    ...state.ingredients.map((ing) => (
      `<option value="${ing.id}" ${String(ing.id) === String(selectedIngredientId) ? 'selected' : ''}>
        ${escapeHtml(ing.name)} (${formatCurrency(ing.unit_cost, 4)} / ${escapeHtml(ing.unit)})
      </option>`
    ))
  ].join('');

  row.innerHTML = `
    <td>
      <select class="form-select form-select-sm recipe-ingredient-select" required>
        ${optionsHtml}
      </select>
    </td>
    <td>
      <div class="input-group input-group-sm">
        <input type="number" class="form-control recipe-quantity-input" min="0.0001" step="any" required placeholder="Miktar" value="${quantity}" />
        <span class="input-group-text recipe-unit-label">-</span>
      </div>
    </td>
    <td class="text-end fw-semibold recipe-line-cost">₺0,00</td>
    <td class="text-center">
      <button type="button" class="btn btn-sm btn-outline-danger border-0 btn-remove-recipe-row" title="Satırı Kaldır">
        <i class="bi bi-x-lg"></i>
      </button>
    </td>
  `;

  row.querySelector('.recipe-ingredient-select').addEventListener('change', updateLiveProductMetrics);
  row.querySelector('.recipe-quantity-input').addEventListener('input', updateLiveProductMetrics);
  row.querySelector('.btn-remove-recipe-row').addEventListener('click', () => {
    row.remove();
    if (tbody.children.length === 0) {
      addRecipeRow();
    }
    updateLiveProductMetrics();
  });

  tbody.appendChild(row);
  updateLiveProductMetrics();
}

function updateLiveProductMetrics() {
  const rows = document.querySelectorAll('#recipeRowsTbody tr');
  let rawCost = 0;
  const seenIds = new Set();
  let hasDuplicates = false;

  rows.forEach((row) => {
    const ingId = Number(row.querySelector('.recipe-ingredient-select').value);
    const qty = Number(row.querySelector('.recipe-quantity-input').value) || 0;
    const ing = state.ingredients.find((i) => i.id === ingId);

    if (ingId > 0) {
      if (seenIds.has(ingId)) hasDuplicates = true;
      seenIds.add(ingId);
    }

    const unitLabel = row.querySelector('.recipe-unit-label');
    const lineCostEl = row.querySelector('.recipe-line-cost');

    if (ing) {
      unitLabel.textContent = ing.unit;
      const lineCost = qty > 0 ? qty * (Number(ing.package_price) / Number(ing.package_size)) : 0;
      rawCost += lineCost;
      lineCostEl.textContent = formatCurrency(lineCost);
    } else {
      unitLabel.textContent = '-';
      lineCostEl.textContent = formatCurrency(0);
    }
  });

  document.getElementById('recipeDuplicateAlert').classList.toggle('d-none', !hasDuplicates);

  const salePrice = Number(document.getElementById('productSalePrice').value) || 0;
  const targetPct = Number(document.getElementById('productTargetPct').value) || 30;
  const wastePct = Number(document.getElementById('productWastePct').value) || 0;

  const wasteCost = rawCost * (wastePct / 100);
  const totalCost = rawCost + wasteCost;
  const foodCostPct = salePrice > 0 ? (totalCost / salePrice) * 100 : 0;
  const netProfit = salePrice - totalCost;
  const recommendedPrice = targetPct > 0 ? totalCost / (targetPct / 100) : 0;
  const isOverTarget = salePrice > 0 && foodCostPct > targetPct;

  document.getElementById('liveWasteLabel').textContent = `%${formatNumber(wastePct, 1)}`;
  document.getElementById('liveRawCost').textContent = formatCurrency(rawCost);
  document.getElementById('liveWasteCost').textContent = formatCurrency(wasteCost);
  document.getElementById('liveTotalCost').textContent = formatCurrency(totalCost);

  const fcEl = document.getElementById('liveFoodCostPct');
  fcEl.textContent = formatPercent(foodCostPct);
  fcEl.className = `fs-5 ${isOverTarget ? 'text-danger' : 'text-success'}`;

  const profitEl = document.getElementById('liveNetProfit');
  profitEl.textContent = formatCurrency(netProfit);
  profitEl.className = `fs-5 ${netProfit < 0 ? 'text-danger' : 'text-success'}`;

  const recEl = document.getElementById('liveRecommendedPrice');
  recEl.textContent = formatCurrency(recommendedPrice);
  recEl.dataset.rawValue = recommendedPrice.toFixed(2);

  const badge = document.getElementById('liveStatusBadge');
  if (rawCost === 0) {
    badge.className = 'badge rounded-pill text-bg-secondary';
    badge.textContent = 'Hammadde Bekleniyor';
  } else if (isOverTarget) {
    badge.className = 'badge rounded-pill text-bg-danger';
    badge.textContent = 'Hedefi Aşıyor';
  } else {
    badge.className = 'badge rounded-pill text-bg-success';
    badge.textContent = 'Hedefte';
  }
}

function openNewProductModal() {
  if (state.ingredients.length === 0) {
    showToast('Reçete oluşturmak için önce en az bir hammadde eklemelisiniz.', 'warning');
    switchSection('ingredients');
    return;
  }

  document.getElementById('productForm').reset();
  document.getElementById('productId').value = '';
  document.getElementById('productTargetPct').value = 30;
  document.getElementById('productWastePct').value = 5;
  document.getElementById('productModalTitle').textContent = 'Yeni Ürün & Reçete Oluştur';
  document.getElementById('recipeRowsTbody').innerHTML = '';
  addRecipeRow();
  productModal.show();
}

window.openEditProductModal = function openEditProductModal(id) {
  const product = state.products.find((p) => p.id === id);
  if (!product) return;

  document.getElementById('productId').value = product.id;
  document.getElementById('productName').value = product.name;
  document.getElementById('productCategory').value = product.category;
  document.getElementById('productSalePrice').value = product.sale_price;
  document.getElementById('productTargetPct').value = product.target_food_cost_pct;
  document.getElementById('productWastePct').value = product.waste_pct;
  document.getElementById('productModalTitle').textContent = `Reçeteyi Düzenle — ${product.name}`;

  const tbody = document.getElementById('recipeRowsTbody');
  tbody.innerHTML = '';
  if (product.items.length > 0) {
    product.items.forEach((item) => addRecipeRow(item.ingredient_id, item.quantity));
  } else {
    addRecipeRow();
  }
  updateLiveProductMetrics();
  productModal.show();
};

async function handleProductFormSubmit(e) {
  e.preventDefault();
  const saveBtn = document.getElementById('btnSaveProduct');
  const id = document.getElementById('productId').value;

  const items = [];
  document.querySelectorAll('#recipeRowsTbody tr').forEach((row) => {
    const ingredientId = Number(row.querySelector('.recipe-ingredient-select').value);
    const quantity = Number(row.querySelector('.recipe-quantity-input').value);
    if (ingredientId > 0 && quantity > 0) {
      items.push({ ingredient_id: ingredientId, quantity });
    }
  });

  if (items.length === 0) {
    showToast('Lütfen geçerli en az bir hammadde satırı ekleyin.', 'warning');
    return;
  }

  const payload = {
    name: document.getElementById('productName').value.trim(),
    category: document.getElementById('productCategory').value.trim(),
    sale_price: Number(document.getElementById('productSalePrice').value),
    target_food_cost_pct: Number(document.getElementById('productTargetPct').value),
    waste_pct: Number(document.getElementById('productWastePct').value),
    items
  };

  setButtonLoading(saveBtn, true, 'Kaydediliyor...');
  try {
    if (id) {
      const updated = await apiRequest(`/api/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      showToast(`"${updated.name}" ürünü ve reçetesi güncellendi.`, 'success');
    } else {
      const created = await apiRequest('/api/products', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      showToast(`"${created.name}" ürünü başarıyla oluşturuldu.`, 'success');
    }
    productModal.hide();
    await refreshAllData();
  } catch (err) {
    showToast(err.message, 'danger');
  } finally {
    setButtonLoading(saveBtn, false);
  }
}

window.confirmDeleteProduct = function confirmDeleteProduct(id) {
  const product = state.products.find((p) => p.id === id);
  if (!product) return;

  openConfirmModal(
    'Ürünü Sil',
    `"${product.name}" ürününü ve reçete içeriğini kalıcı olarak silmek istediğinize emin misiniz?`,
    async () => {
      try {
        const res = await apiRequest(`/api/products/${id}`, { method: 'DELETE' });
        showToast(res.message, 'success');
        await refreshAllData();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    }
  );
};

// ============================================================
// 5. YAZDIRILABİLİR MALİYET RAPORU
// ============================================================
function renderReport() {
  const list = state.products.filter(
    (p) => state.reportCategory === 'Tümü' || p.category === state.reportCategory
  );

  document.getElementById('reportGeneratedAt').textContent = new Date().toLocaleString('tr-TR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });

  const count = list.length;
  const avgFc = count > 0 ? list.reduce((s, p) => s + p.food_cost_pct, 0) / count : 0;
  const avgProfit = count > 0 ? list.reduce((s, p) => s + p.net_profit, 0) / count : 0;
  const criticalCount = list.filter((p) => p.is_over_target).length;

  document.getElementById('reportStatCount').textContent = count;
  document.getElementById('reportStatAvgFc').textContent = formatPercent(avgFc);
  document.getElementById('reportStatAvgProfit').textContent = formatCurrency(avgProfit);
  document.getElementById('reportStatCritical').textContent = criticalCount;

  const tbody = document.getElementById('reportTbody');
  if (count === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="11" class="text-center py-4 text-muted">Raporlanacak ürün bulunamadı.</td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = list.map((p) => `
    <tr>
      <td class="fw-semibold">${escapeHtml(p.name)}</td>
      <td>${escapeHtml(p.category)}</td>
      <td class="text-end">${formatCurrency(p.raw_cost)}</td>
      <td class="text-center">%${formatNumber(p.waste_pct, 1)}</td>
      <td class="text-end fw-medium">${formatCurrency(p.total_cost)}</td>
      <td class="text-end fw-semibold">${formatCurrency(p.sale_price)}</td>
      <td class="text-center fw-bold ${p.is_over_target ? 'text-danger' : 'text-success'}">
        ${formatPercent(p.food_cost_pct)}
      </td>
      <td class="text-center">${formatPercent(p.target_food_cost_pct)}</td>
      <td class="text-end ${p.net_profit < 0 ? 'text-danger' : 'text-success'}">${formatCurrency(p.net_profit)}</td>
      <td class="text-end fw-bold text-coffee">${formatCurrency(p.recommended_price)}</td>
      <td class="text-center">
        ${p.is_over_target
          ? '<span class="badge text-bg-danger">Hedefi Aştı</span>'
          : '<span class="badge text-bg-success">Hedefte</span>'}
      </td>
    </tr>
  `).join('');
}

// ============================================================
// UYGULAMA BAŞLATMA VE OLAY DİNLEYİCİLERİ
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  ingredientModal = new bootstrap.Modal(document.getElementById('ingredientModal'));
  priceLogsModal = new bootstrap.Modal(document.getElementById('priceLogsModal'));
  productModal = new bootstrap.Modal(document.getElementById('productModal'));
  confirmModal = new bootstrap.Modal(document.getElementById('confirmModal'));
  demoModal = new bootstrap.Modal(document.getElementById('demoModal'));

  // Tüm modallarda kapanırken odak (aria-hidden) uyarısını önle
  document.querySelectorAll('.modal').forEach((modalEl) => {
    modalEl.addEventListener('hide.bs.modal', () => {
      if (modalEl.contains(document.activeElement) && typeof document.activeElement.blur === 'function') {
        document.activeElement.blur();
      }
    });
  });

  // Demo ekranı kapandığında her zaman görünür bir sekme olduğundan emin ol
  const demoModalEl = document.getElementById('demoModal');
  if (demoModalEl) {
    demoModalEl.addEventListener('hidden.bs.modal', () => {
      if (!document.querySelector('.content-section.active')) {
        switchSection(state.activeSection || 'dashboard');
      }
    });
  }

  // Yeni hammadde / ürün modalları açıldığında ilk alana odaklan
  document.getElementById('ingredientModal').addEventListener('shown.bs.modal', () => {
    document.getElementById('ingredientName').focus();
  });
  document.getElementById('productModal').addEventListener('shown.bs.modal', () => {
    document.getElementById('productName').focus();
  });

  // Kullanım rehberi / demo ekranı aç/kapa düğmeleri ve etkileşimli önizleme
  const btnDemoSidebar = document.getElementById('btnToggleDemoSidebar');
  if (btnDemoSidebar) btnDemoSidebar.addEventListener('click', toggleDemoModal);

  const btnDemoOffcanvas = document.getElementById('btnToggleDemoOffcanvas');
  if (btnDemoOffcanvas) {
    btnDemoOffcanvas.addEventListener('click', () => {
      const offcanvasEl = document.getElementById('mobileSidebar');
      const offcanvasInstance = bootstrap.Offcanvas.getInstance(offcanvasEl);
      if (offcanvasInstance) {
        offcanvasEl.addEventListener('hidden.bs.offcanvas', () => toggleDemoModal(), { once: true });
        offcanvasInstance.hide();
      } else {
        toggleDemoModal();
      }
    });
  }

  ['demoSimSalePrice', 'demoSimTargetPct', 'demoSimCostShock'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('input', updateDemoSandboxCalc);
  });

  const demoAutoSwitch = document.getElementById('demoAutoShowSwitch');
  if (demoAutoSwitch) {
    demoAutoSwitch.checked = isDemoAutoShowEnabled();
    demoAutoSwitch.addEventListener('change', (e) => {
      setDemoAutoShow(e.target.checked);
      showToast(
        e.target.checked
          ? 'Kullanım rehberi bundan sonraki açılışlarda otomatik gösterilecek.'
          : 'Otomatik açılış kapatıldı. Sol menüdeki Kullanım Rehberi bağlantısından istediğiniz zaman açabilirsiniz.',
        'info'
      );
    });
  }

  const btnStartWithIngredient = document.getElementById('btnStartWithIngredient');
  if (btnStartWithIngredient) {
    btnStartWithIngredient.addEventListener('click', () => {
      switchSection('ingredients');
      const modalEl = document.getElementById('demoModal');
      if (modalEl.classList.contains('show')) {
        modalEl.addEventListener('hidden.bs.modal', () => openNewIngredientModal(), { once: true });
        demoModal.hide();
      } else {
        openNewIngredientModal();
      }
    });
  }

  const btnAddIngredientFromEmpty = document.getElementById('btnAddIngredientFromEmpty');
  if (btnAddIngredientFromEmpty) {
    btnAddIngredientFromEmpty.addEventListener('click', () => {
      switchSection('ingredients');
      openNewIngredientModal();
    });
  }

  // Menü sekme geçişleri (yalnızca data-section özniteliğine sahip menü düğmeleri)
  document.querySelectorAll('.nav-item-btn[data-section]').forEach((btn) => {
    btn.addEventListener('click', () => switchSection(btn.dataset.section));
  });

  // Hızlı yönlendirme ve ekleme butonları
  document.getElementById('btnQuickOpenPricing').addEventListener('click', () => switchSection('pricing'));
  document.getElementById('btnGoToProductsFromDash').addEventListener('click', () => switchSection('products'));
  document.getElementById('btnGoToIngredientsFromPricing').addEventListener('click', () => switchSection('ingredients'));
  document.getElementById('btnQuickAddIngredient').addEventListener('click', openNewIngredientModal);
  document.getElementById('btnQuickAddProduct').addEventListener('click', openNewProductModal);
  document.getElementById('btnAddIngredient').addEventListener('click', openNewIngredientModal);
  document.getElementById('btnAddProduct').addEventListener('click', openNewProductModal);

  // Hammadde formu, arama ve canlı birim maliyet
  document.getElementById('ingredientForm').addEventListener('submit', handleIngredientFormSubmit);
  ['ingredientUnit', 'ingredientPackageSize', 'ingredientPackagePrice'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateLiveIngredientUnitCost);
    document.getElementById(id).addEventListener('change', updateLiveIngredientUnitCost);
  });
  document.getElementById('ingredientSearchInput').addEventListener('input', renderIngredientsTable);
  document.getElementById('clearIngredientSearch').addEventListener('click', () => {
    const input = document.getElementById('ingredientSearchInput');
    input.value = '';
    renderIngredientsTable();
    input.focus();
  });

  // Ürün & Reçete formu, arama, sıralama ve canlı hesaplama
  document.getElementById('productForm').addEventListener('submit', handleProductFormSubmit);
  document.getElementById('btnAddRecipeRow').addEventListener('click', () => addRecipeRow());
  ['productSalePrice', 'productTargetPct', 'productWastePct'].forEach((id) => {
    document.getElementById(id).addEventListener('input', updateLiveProductMetrics);
  });
  document.getElementById('productSearchInput').addEventListener('input', renderProductsGrid);
  document.getElementById('clearProductSearch').addEventListener('click', () => {
    const input = document.getElementById('productSearchInput');
    input.value = '';
    renderProductsGrid();
    input.focus();
  });
  document.getElementById('productSortSelect').addEventListener('change', (e) => {
    state.productSort = e.target.value;
    renderProductsGrid();
  });

  // Modal içinde tek tıkla önerilen fiyatı satış fiyatına uygula
  document.getElementById('btnApplyRecommendedInModal').addEventListener('click', () => {
    const recVal = Number(document.getElementById('liveRecommendedPrice').dataset.rawValue);
    if (recVal > 0) {
      document.getElementById('productSalePrice').value = recVal.toFixed(2);
      updateLiveProductMetrics();
      showToast(`Önerilen satış fiyatı (${formatCurrency(recVal)}) alana uygulandı. Kaydetmeyi unutmayın.`, 'info');
    }
  });

  // Zam Simülatörü ve Fiyat Geçmişi Filtresi olayları
  document.getElementById('btnRunSimulation').addEventListener('click', () => runSimulation(false));
  document.getElementById('simIngredientSelect').addEventListener('change', () => runSimulation(true));
  document.getElementById('simIncreasePct').addEventListener('input', () => runSimulation(true));
  document.querySelectorAll('.sim-preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('simIncreasePct').value = btn.dataset.pct;
      runSimulation(false);
    });
  });
  document.getElementById('priceLogIngredientFilter').addEventListener('change', (e) => {
    state.priceLogFilterIngredientId = e.target.value;
    renderRecentPriceLogs();
  });

  // Rapor yazdırma ve filtreleme
  document.getElementById('reportCategoryFilter').addEventListener('change', (e) => {
    state.reportCategory = e.target.value;
    renderReport();
  });
  document.getElementById('btnPrintReport').addEventListener('click', () => {
    renderReport();
    window.print();
  });
  window.addEventListener('beforeprint', renderReport);

  // Onay modalı silme butonu
  document.getElementById('btnConfirmDelete').addEventListener('click', async () => {
    const confirmBtn = document.getElementById('btnConfirmDelete');
    setButtonLoading(confirmBtn, true, 'Siliniyor...');
    try {
      if (typeof state.pendingDeleteAction === 'function') {
        const action = state.pendingDeleteAction;
        state.pendingDeleteAction = null;
        await action();
      }
      confirmModal.hide();
    } finally {
      setButtonLoading(confirmBtn, false);
    }
  });

  // Statik/GitHub Pages modunda tüm verileri temizleme düğmelerini etkinleştir
  if (window.KafeMaliyetLocalApi && window.KafeMaliyetLocalApi.isStaticHost()) {
    const handleClearDataClick = () => {
      openConfirmModal(
        'Tüm Verileri Temizle',
        'Tarayıcınızda kayıtlı tüm hammaddeler, ürünler, reçeteler ve fiyat geçmişi kalıcı olarak silinsin mi?',
        async () => {
          window.KafeMaliyetLocalApi.clearAllData();
          showToast('Tüm veriler temizlendi.', 'info');
          await refreshAllData();
        }
      );
    };

    ['staticModeControls', 'staticModeControlsMobile'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.remove('d-none');
    });
    ['btnClearLocalData', 'btnClearLocalDataMobile'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', handleClearDataClick);
    });
  }

  // İlk veri yüklemesi ve açılışta Demo ekranını gösterme
  refreshAllData();
  updateDemoSandboxCalc();
  if (isDemoAutoShowEnabled()) {
    demoModal.show();
  }
});
