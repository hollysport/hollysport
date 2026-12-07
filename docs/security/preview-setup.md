# Preview / Staging Güvenli Ortam Kurulumu

_Tarih: 2026-10-22 · Durum: KURULUM BELGESİ — hiçbir adım uygulanmadı_
_Bağlantı: `docs/preview/vercel-preview-test-plani.md` (test matrisi)_

---

## 1. Gereken Vercel Preview ortam değişkenleri (yalnız ADLAR — değer yok)

`.env.example` ile birebir; Vercel → Project → Settings → Environment Variables → **Preview** scope:

| # | Değişken | Nerede kullanılır | Not |
|---|---|---|---|
| 1 | `NEXT_PUBLIC_SUPABASE_URL` | istemci + sunucu | **staging proje URL'si** (aşağıda §5) |
| 2 | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | istemci (anon) | **`ANON_KEY` değil, `PUBLISHABLE_KEY`** (ad bu) |
| 3 | `SUPABASE_SECRET_KEY` | API rotaları (service-role) | yalnız sunucu; istemciye sızmamalı |
| 4 | `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | `TurnstileWidget` | staging widget anahtarı (§6) |
| 5 | `TURNSTILE_SECRET_KEY` | `lib/security/turnstile.ts` | staging widget secret'ı |
| 6 | `FORM_RATE_LIMIT_SALT` | `lib/security/form-rate-limit.ts` | yoksa formlar **fail-open** |

> Üretim scope'taki değerler **Preview'a kopyalanmamalı** (aşağıdaki §4 riski). Değerleri hiçbir belgeye, loga veya çıktıya yazma.

## 2. Supabase/Turnstile bağımlılıkları (kod kanıtı)

- **Tablolar (13, `lib/supabase/database.types.ts`):** `profiles`, `saved_workouts`, `events`, `event_images`, `event_registrations`, `support_requests`, `individual_supporters`, `sponsors`, `contact_questions`, `dream_submissions`, `community_reviews`, `exercises`, `custom_program_requests`
- **RPC/fonksiyonlar (2):** `check_and_record_form_rate_limit` (tüm formlar + admin login), `review_event_registration` (admin onay/ret). Fonksiyonlar ayrıca `FORM_RATE_LIMIT_SALT` argümanıyla çağrılır → salt staging'de de tanımlı olmalı.
- **Storage bucket'ları (3):** `review-photos` (imzalı URL → **private**), `event-media` (**public** — `next.config.ts` remotePatterns `/storage/v1/object/public/**`), `supporter-media` (sponsor logoları)
- **Staging'de ZORUNLU RLS (testlerin çalışması için):**
  - `community_reviews` → **anon SELECT** (`TestimonialsSection` anon SSR client ile okur; yoksa ana sayfa yorum bölümü boş/düşer)
  - `storage.objects` → anon **SELECT** `review-photos` üzerinde (`createSignedUrls` anon SELECT ister) — üretimdeki karşılığı `Public can read approved review photos`
  - authenticated admin politikaları (`community_reviews`/`contact_questions` update+delete, `storage.objects` silme) — **admin panel testi (C8) için gerekli**
- **Staging'de GEREKSİZ:** anon/insert politikaları (`reviews_public_insert`, `questions_public_insert`, `Public can upload review photos`) — formlar service-role ile yazar, bypass eder. Staging'e **kopyalanmaması** daha güvenli; `docs/sql/04-…` plandan bağımsızdır.

## 3. Üretim Supabase'sine "yanlışlıkla" bağlanırsan ne değişir (ÖN OKU)

Preview env'leri üretim projesine işaret ederse:

| Test | Üretim etkisi |
|---|---|
| C1–C5, C9 (reddi/honeypot/Turnstile/rate limit) | **Yazma YOK** — sonuç 400/403/429/ `200` (sahte). Tek istisna: rate limit denemeleri `check_and_record_form_rate_limit` ile **1 audit satırı** yazar (10 dk'da düşer). |
| **C6 başarılı iletişim** | `contact_questions` → **1 gerçek satır** |
| **C7 başarılı yorum + fotoğraf** | `community_reviews` → **1 gerçek satır** + `review-photos` → **1 gerçek dosya** |
| C8 admin paneli | okuma (admin session) — yazma yok |
| C10 imzalı URL okuma | okuma — yok |

Sonuç: üretim bağlanırsa **C6/C7 üretim verisine yazar**. Senin kuralın "üretim verisine yazma" → **§5'teki ayrı staging projesi zorunlu** (ya da C6/C7 askıya alınır, geri kalanı üretimde güvenli şekilde test edilebilir).

## 4. Staging Supabase şeması — TAHMİN YOK, DOĞRULANABİLİR YÖNTEM

Repo **migration içermiyor** (`supabase/` yok) → şemayı koddan/tahminle **asla** kurma. Üretim şemasını kopyalamanın doğrulanabilir yolu:

### Yöntem A (önerilen) — salt-okunur `pg_dump` + staging'e uygulama
1. Üretim projesinden **salt-okunur** bağlantı al (Dashboard → Connect → Session/Transaction pooler; **değerini paylaşma**).
2. Yalnız şema + fonksiyon dump'ı (veri **YOK** — PII staging'e taşınmaz):
   ```
   pg_dump "$PROD_DB_URL" --schema=public --schema-only --no-owner > staging-schema.sql
   ```
   Bu dosya 13 tablo + kısıtlar + RLS politikaları + `check_and_record_form_rate_limit` / `review_event_registration` fonksiyonlarını kapsar.
3. (Opsiyonel, storage politikaları için) `--schema=storage` ile ikinci dump → `staging-storage.sql` — bu, `Public can read approved review photos` gibi politikaları da getirir.
4. Staging projesinde SQL Editor'da sırayla çalıştır: `staging-schema.sql` → `staging-storage.sql`.
5. **Doğrulama (salt-okunur):** iki projede de `select tablename from pg_tables where table_schema='public' order by 1;` çıktılarını karşılaştır; `select count(*) from information_schema.columns where table_schema='public';` eşit mi bak; `select p.schemaname, p.tablename, p.policyname from pg_policies p where p.schemaname='public' order by 1,2,3;` listesini karşılaştır (staging'de anon insert'ler eksikse §2 son notu — kasıtlı ve beklenen).

### Yöntem B — CLI migration akışı (ileride migration'lı yapı için)
`npx supabase init` → `npx supabase link --project-id <staging-id>` → Method A dump'ını `supabase/migrations/<tstamp>_staging.sql` yapıp `npx supabase db push`. Not: proje kuralı "şema repoda tutulmaz" — bu yolu **yalnız** staging kurulumu için, geçici dosya olarak kullan; commit'leme.

### Bucket'lar (dump'a girmez — elle, ad birebir)
| Bucket | Erişim | Dashboard ayarı |
|---|---|---|
| `review-photos` | **Private** | Storage → New bucket → Public **kapalı** |
| `event-media` | **Public** | Public **açık** (next/image remotePatterns buna bağlı) |
| `supporter-media` | Public (üretimdeki ile aynı) | üretimi kontrol ederek eşle |

Bucket'lar dashboard'dan kurulur (SQL yerine UI en doğrulanabilir yol); ardından §2'deki anon SELECT politikalarını SQL olarak ekle.

### Veri kopyalaması
**Şema-only önerilir.** Test için canlı **kullanıcı verisi taşıma** (PII); C6/C7 testleri boş tablolara yazılabilir. Tek gerekli opsiyonel veri: `events` içinde test edilecek **1 published + registration_open** etkinliği (C7 zorunlu değil, T planında yalnız form testleri var).

## 5. Staging Supabase projesi + env bağlama sırası

1. Supabase → **New project** (aynı organizasyon, ayrı proje; ad: `hollysport-staging` gibi). Region üretimle aynı olabilir; **üretim projesine dokunma**.
2. §4 Yöntem A ile şemayı kur (salt-okunur dump → staging'e uygula).
3. Bucket'ları §4'teki tabloyla kur; anon SELECT politikalarını ekle.
4. Proje ayarlarından **6 değeri** al ve Vercel → Preview scope'a **Vercel UI üzerinden** gir (CLI değil; `.env` dosyalarına yazma, repoya koyma).
5. `npm test` hâlâ yeşil (yerel stub'lar; staging'e bağımlı değil).

## 6. Cloudflare Turnstile hostname ayarları

Üretim widget'ına **dokunmadan** staging widget'ı oluştur (aynı CF hesabı):

1. Cloudflare → Turnstile → **Add widget** (ad: `hollysport-staging`), tip **Managed**, hostname'lere:
   - `hollysport-git-*-*.vercel.app` (Vercel preview alt alan adları) veya tam preview URL
   - `*.vercel.app` wildcard (desteklenirse daha pratik)
   - localhost:3000 (yerel test için)
2. Üretilen **site key** → Vercel Preview `NEXT_PUBLIC_TURNSTILE_SITE_KEY`; **secret key** → `TURNSTILE_SECRET_KEY`.
3. **Doğrulama:** staging'de bir formu aç → widget görünüyor mu + konsolda `turnstile` hatası var mı (hostname uyuşmazlığı buradan belli olur).
4. `lib/security/turnstile.ts` hostname doğrulamasını **kod tarafında yapmaz** (CF siteverify yapar) → kod değişikliği gerekmez.

## 7. Bilinen eksik / senin kararını bekleyenler

| # | Eksik | Etki | Kim |
|---|---|---|---|
| E1 | Staging Supabase projesi henüz yok | C6–C10 yapılamaz | sen (§5) |
| E2 | `pg_dump` aracı/bağlantısı hazır değil | şema kurulamaz | sen (§4; secret bende yok) |
| E3 | Vercel CLI yok, `.vercel` link yok | deploy edemem | sen (`vercel link` + Preview scope env) **veya** branch push |
| E4 | **`next.config.ts` `images.remotePatterns` yalnız `ycxxopwtddzkmkjrwdii.supabase.co`'ya izinli** | staging proje hostname'i farklıysa `event-media` görselleri `next/image` optimizer'da **400 reddedilir**; `/events` kapakları kırılır | **kod değişikliği → onayınla ben yaparım** (genişletilebilir: `*.supabase.co`) |
| E5 | Turnstile staging widget'ı oluşturulmadı | C6/C7/C9 `invalid-input-response` | sen (§6) |
| E6 | Canlı entegrasyon testi hiç yapılmadı | tüm C maddeleri "çalıştırılmadı" | bir sonraki aşama |
| E7 | `docs/sql/04-…` 3 politika hâlâ prod'da etkin | anon insert açık (test etkilemez; service-role zaten bypass) | sen, **C6/C7 doğrulamasından sonra** |
