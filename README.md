# KafeMaliyet — Reçete Maliyet ve Fiyatlandırma Paneli

Kafe ve butik gıda işletmeleri için Türkçe arayüzlü, modern ve mobil uyumlu reçete maliyet ve fiyatlandırma web uygulaması.

## Özellikler
- **Genel Bakış:** Özet KPI kartları, hedef getiri oranını aşan kritik ürün uyarıları ve kategori bazlı performans özeti.
- **Hammaddeler (CRUD):** Kullanılan miktar ve alış fiyatına göre otomatik birim maliyet hesabı (`g`, `ml`, `adet`), fiyat güncellemede otomatik geçmiş kaydı (`ingredient_price_logs`).
- **Ürünler & Reçeteler (CRUD):** Çoklu hammadde satırıyla reçete oluşturma, canlı maliyet / fire / net kâr / hedef getiri hesabı, kategori filtreleme, sıralama ve tek tıkla önerilen satış fiyatı uygulama.
- **Zam Simülasyonu & Fiyat Değişimleri:** Veritabanını bozmadan anlık `% zam / indirim` simülatörü ve hammadde bazlı filtrelenebilir son fiyat değişimleri listesi.
- **Yazdırılabilir Maliyet Raporu:** `@media print` uyumlu, PDF olarak kaydetmeye hazır temiz A4 rapor görünümü.

## Teknik Yığın
- **Backend:** Node.js, Express.js
- **Veritabanı:** SQLite (`better-sqlite3`, dosya tabanlı)
- **Frontend:** HTML5, CSS3, Vanilla JS, Bootstrap 5 ve Bootstrap Icons

## Kurulum ve Çalıştırma

```bash
npm install
npm start
```

Uygulama varsayılan olarak `http://localhost:3000` adresinde çalışır. İlk açılışta veritabanı boşsa `seed.js` otomatik olarak örnek Türkçe kafe verilerini yükler.
