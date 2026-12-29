# 🌙 Nurlu Kelimeler — Çocuklar İçin Osmanlıca-Türkçe Kelime Uygulaması

Müslüman çocuklar için hazırlanmış; Latin alfabesiyle Osmanlıca kelimeleri ve günümüz Türkçesindeki karşılıklarını öğreten, kelimenin altında zarif Osmanlıca yazılışını da gösteren Spring Boot uygulaması.

## Özellikler
- **Latin Harfli Esas Gösterim + Osmanlıca Yazılış**: Örneğin **`Nur`** → **`Işık`**; `Nur` kelimesinin altında küçük ve okunaklı **`نور`** yazılışı ile göz aşinalığı kazandırır.
- **Paket Sistemi**: Güzel Ahlak, İlim ve Hikmet, Günlük Hayat ve Huzur gibi konu paketleri (sınırsız paket ve kelime eklenebilir).
- **İki Yönlü Çalışma**: `Osmanlıca → Türkçe` ve `Türkçe → Osmanlıca` arasında tek dokunuşla geçiş.
- **Tek Kişilik Modlar**: Kartlar (`Cevabı Göster`, `Bildim!`, `Tekrar Sor`) ve 4 Şıklı Test.
- **2 Kişilik Canlı Oyun (QR ile Eşleşme)**: Yan yana iki telefonla biri soran (cevabı gören), diğeri tahmin eden (cevabı görmeyen) mod; 60 saniyede yenilenen tek kullanımlık QR kod ve rol değiştirme.
- **Seslendirme (TTS)**: Android Chrome / Redmi 8 uyumlu normal ve yavaş (`🐢 Yavaş`) Türkçe telaffuz.
- **Yönetim Paneli (`/admin.html`)**: Şifre korumalı paket/kelime ekleme, toplu ekleme (`Nur = Işık = نور = ✨`) ve önbellek temizleme.

## Yerel Çalıştırma

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk
mvn spring-boot:run
```

- Çocuk ekranı: `http://localhost:8080`
- Yönetim paneli: `http://localhost:8080/admin.html` (varsayılan şifre: `1234`)

## Coolify / Production Ortam Değişkenleri

```env
SPRING_PROFILES_ACTIVE=prod
SPRING_DATASOURCE_URL=jdbc:postgresql://<INTERNAL_HOST>:5432/nurlu_kelimeler
SPRING_DATASOURCE_USERNAME=nurlu_kelimeler
SPRING_DATASOURCE_PASSWORD=<POSTGRES_SIFRENIZ>
APP_ADMIN_PASSWORD=<YONETICI_SIFRENIZ>
PORT=8080
```
