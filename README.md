# KafeMaliyet — Reçete Maliyet ve Fiyatlandırma Paneli

Kafe ve butik gıda işletmeleri için Türkçe arayüzlü, modern ve mobil uyumlu reçete maliyet ve fiyatlandırma web uygulaması.

## 7/24 Canlı Yayın (GitHub Pages)
- **Canlı Uygulama:** https://waboca.github.io/Kafe-Maliyet-Hesabi/

*(GitHub Pages sürümü tarayıcı içi kalıcı veritabanı ile 7/24 kesintisiz çalışır; yerel veya kendi sunucunuzda çalıştırdığınızda Express + SQLite backend veritabanını kullanır.)*

## Özellikler
- **Genel Bakış:** Özet KPI kartları, hedef getiri oranını aşan kritik ürün uyarıları ve kategori bazlı performans özeti.
- **Hammaddeler (CRUD):** Kullanılan miktar ve alış fiyatına göre otomatik birim maliyet hesabı (`g`, `kg`, `ml`, `L`, `adet`), fiyat güncellemede otomatik geçmiş kaydı (`ingredient_price_logs`).
- **Ürünler & Reçeteler (CRUD):** Çoklu hammadde satırıyla reçete oluşturma, canlı maliyet / fire / net kâr / hedef getiri hesabı, kategori filtreleme, sıralama ve tek tıkla önerilen satış fiyatı uygulama.
- **Zam Simülasyonu & Fiyat Değişimleri:** Veritabanını bozmadan anlık `% zam / indirim` simülatörü ve hammadde bazlı filtrelenebilir son fiyat değişimleri listesi.
- **Yazdırılabilir Maliyet Raporu:** `@media print` uyumlu, PDF olarak kaydetmeye hazır temiz A4 rapor görünümü.

## Teknik Yığın
- **Backend:** Node.js, Express.js
- **Veritabanı:** SQLite (`better-sqlite3`, dosya tabanlı)
- **Frontend:** HTML5, CSS3, Vanilla JS, Bootstrap 5 ve Bootstrap Icons

## Yerel Kurulum ve Çalıştırma

```bash
npm install
npm start
```

Uygulama varsayılan olarak `http://localhost:3000` adresinde çalışır. İlk açılışta veritabanı boşsa `seed.js` otomatik olarak örnek Türkçe kafe verilerini yükler.

## Render.com Üzerinden Yayınlama (Canlıya Alma)

Bu depo Render Blueprint (`render.yaml`) ile uyumludur:

1. [Render.com](https://render.com) hesabınıza GitHub ile giriş yapın.
2. Doğrudan şu bağlantıyı açın veya **New + → Blueprint** menüsünden `Waboca/Kafe-Maliyet-Hesabi` deposunu seçin:
   - https://render.com/deploy?repo=https://github.com/Waboca/Kafe-Maliyet-Hesabi
3. **Apply** düğmesine tıklayın; Render birkaç dakika içinde `npm install` ve `npm start` adımlarını çalıştırıp canlı URL'nizi oluşturacaktır.

> **Not (Kalıcı Veritabanı):** Render'ın ücretsiz (`Free`) katmanında sunucu uyku modundan uyandığında yerel disk sıfırlanır ve `seed.js` örnek verileri yeniden yükler. Verilerin kalıcı saklanması için Render'da bir **Persistent Disk** ekleyip ortam değişkeni olarak `DB_PATH=/var/data/data.sqlite` tanımlayabilirsiniz.
