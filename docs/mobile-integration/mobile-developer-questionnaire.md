# Mobil Geliştirici Bilgi Talebi — Holly Sport Web ↔ Mobil Entegrasyon

_Tarih: 2026-10-27 · Durum: TALEP — cevap bekleniyor_
_Bağlantı belge: `docs/mobile-integration/readonly-db-inventory.sql` (web tarafının çalıştırmayı planladığı salt-okunur DB envanteri)_
_Kaynak: web ön analiz raporu §3_

---

## Amaç

Mevcut mobil uygulama **yeniden geliştirilmeyecek**. Web sitesi ile mobil uygulama aynı Supabase projesi üzerinden ortak hesap, profil, etkinlik ve (varsa) liderlik sisteminde birleştirilecek. Bu belge, uygulamaya başlamadan önce **hangi bilgilerin eksik olduğunu** toplar; hiçbir kod, şema veya politika bu belgeyle değiştirilmez.

## Güvenlik kuralları (önce oku)

- **ŞİFRE, ANAHTAR veya BAĞLANTI PAROLASI GÖNDERME.** Sadece "hangi anahtar türünün" ve "nerede/how saklandığının" cevabı istenir. Örnek kabul: "publishable key, build-time `.env` üzerinden" ✅ · anahtarın kendisi ❌.
- Cevapları bu dosyaya değil, **yanıt olarak yaz** (veya ekran görüntüsü + alan adı yeterli).
- Gerçek kullanıcı verisi (ad, e-posta, telefon) **paylaşılmaz**; örnek veri "test@example.com" formatında olur.
- Bu belge yalnızca bilgi toplar: entegrasyon kararları ayrı bir aşamada, yazılı onayla verilecek.

## Nasıl cevaplanır

Her soru için: **cevap (kısa) + kanıt (dosya adı / ekran / ayar yolu)**. Emin olunmadığında "bilmiyorum — DB'den doğrulansın" demek geçerli bir cevaptır.

---

## 1. Bağlantı ve kimlik (S1–S5)

### S1. Supabase proje eşleşmesi
Mobil uygulamanın bağlandığı Supabase projesi web ile **aynı mı**?
- Supabase proje **host alan adını** yaz (ör. `<proje-id>.supabase.co` — anahtar DEĞİL, alan adı yeterli).
- Web'in bildiği host: `ycxxopwtddzkmkjrwdii.supabase.co`.
- **Farklı projede ise:** veri paylaşımı olmayacağını (ayrı kullanıcı/etkinlik havuzu) netleştirmek için "farklı proje" olarak işaretle.

### S2. Anahtar türü ve yapılandırma yöntemi
Mobil hangi anahtar türlerini kullanıyor ve bunlar nerede tutuluyor? (Değerler istenmiyor.)
- [ ] Kullanılan anahtar türleri: □ publishable/anon · □ legacy anon · □ service-role · □ başka (adı):
- [ ] Yapılandırma yöntemi: □ build-time env (`.env` / xcconfig) · □ runtime config/remote · □ secure storage (SecureStore/Keystore) · □ kod içinde gömülü · □ başka:
- **Kritik kontrol:** service-role anahtar **uygulama içinde (istemcide) mı** duruyor? (Cevap: evet/hayır — evetse RLS tamamen by-pass demektir ve karar aşamasında ele alınır.)

### S3. Kayıt yöntemi ve e-posta onayı
Yeni üye kaydı mobilde tam olarak **nasıl** yapılıyor? Adım adım yaz.
- [ ] Yol: □ doğrudan client `supabase.auth.signUp()` · □ uygulamanın kendi backend endpoint'i · □ web'in API'si (`https://hollysport.net/api/...`) · □ başka:
- **E-posta onayı:** Supabase Auth ayarında e-posta doğrulaması mobilde nasıl davranıyor?
  □ kullanıcı **anında** oturum açıyor · □ onay linki/e-posta bekleniyor · □ bilmiyorum.
- Web kanıtı: web, `email_confirm: true` ile kullanıcıyı **anında onaylı** açıyor (service-role). Bu iki davranış aynı olmalı — fark varsa "kayıt → hemen giriş" akışı iki yerde farklı çalışır.

### S4. Profil oluşturma (`profiles` satırı)
Kayıt olduktan sonra `profiles` satırını **neyin** yazdığını açıkça belirt:
- [ ] Yazar: □ DB trigger'ı (adı? `handle_new_user` mı?) · □ uygulama kodu (hangi fonksiyon/endpoint?) · □ **hiçbir şey yazmıyor** · □ bilmiyorum.
- Gönderilen profil alanlarının **adları** (anahtarlar): ad soyad, e-posta, telefon, cinsiyet, doğum tarihi, avatar, ilgi sporları, üyelik tarihi — hangileri, hangi adla?
- Web kanıtı: web `user_metadata` → `profiles` eşlemesini **service-role upsert** ile kendisi yapıyor ve trigger'a güvenmiyor. Trigger mobil için kader belirleyici (envanter sorgusu S5a ile DB'den de doğrulanacak).

### S5. Oturum saklama ve yenileme
- [ ] Oturum nerede saklanıyor: □ AsyncStorage · □ SecureStore/Keystore · □ MMKV · □ Cookie · □ başka:
- Token yenileme (refresh) davranışı: □ otomatik (kitaplık varsayılanı) · □ elle · □ uygulama kapanınca oturum **siliniyor** / **kalıyor**:
- [ ] "Beni hatırla" / kalıcı oturum var mı: □ evet · □ hayır
- Çıkış (signOut) tüm cihazda mı, yalnız yerelde mi?

---

## 2. Şema envanteri (S6–S10)

### S6. Kullanılan tabloların tam listesi
Mobilin **okuduğu ve yazdığı** her tablo; tablo başına hangi işlem ve hangi rolle:

| Tablo | Okuma | Yazma | Rol (anon / authenticated / service-role / kendi backend) |
|---|---|---|---|
| … | … | … | … |

- Web'in bildiği 13 tablo: `profiles`, `saved_workouts`, `events`, `event_images`, `event_registrations`, `support_requests`, `individual_supporters`, `sponsors`, `contact_questions`, `dream_submissions`, `community_reviews`, `exercises`, `custom_program_requests`.
- **Bu listenin dışındaki tabloları ayrıca işaretle** (mobilin kendi ekledikleri) — `readonly-db-inventory.sql` çıktısıyla çaprazlaştırılacak.

### S7. Puan / rozet / başarı (liderlik) sistemi
- [ ] Mobilde puan/rozet/başarı/leaderboard sistemi **var mı**? □ evet · □ hayır · □ bilmiyorum.
- **Varsa:** tablo/view/fonksiyon **adları** ve kolonları; puanı **üreten olay** ne (etkinlik katılımı onayı, yorum, giriş mi?); rozetler **ne zaman** veriliyor (uygulama kodu mu, DB trigger'ı mı?); sıralama nasıl hesaplanıyor.
- **Yoksa:** "yok" demen yeterli — web'de de **yok** (web'deki tek "rozet" `join_date`'ten hesaplanan yazısal üyelik rozetidir, DB kolonu değil). Ortak liderlik tasarımı karar aşamasına kalır; bu belge yeni tablo **tasarlamaz**.

### S8. RLS kullanımı
- [ ] Mobil sorgular RLS üzerinden mi gidiyor? □ evet (anon) · □ evet (authenticated) · □ hayır — kendi backend'imiz/service-role · □ karışık:
- RLS üzerinden giden sorgular için: dayandığınız politika **adlarını** biliyor musunuz? (Bilmiyorsan "bilmiyorum — SQL envanteriyle doğrulanacak" de.)
- **Etkinlik listesi/`event_registrations` okumaları** hangi yolla yapılıyor? (Web bunları oturum doğrulaması sonrası **service-role** ile okur; mobilin RLS ile okuması boş liste dönebilir.)

### S9. `profiles` kolon eşleşmesi
- Mobilin `profiles` üzerinde **yazdığı** kolonlar ve **okuduğu** kolonlar ayrı ayrı listelensin.
- Web'in bildiği kolonlar: `id, email, phone, full_name, role, gender, avatar_url, birth_date, join_date, interested_sports`.
- [ ] Web'de **olmayan** fazladan kolon kullanılıyor mu (ör. `push_token`, `username`, `locale`)? □ evet (listele) · □ hayır
- [ ] `updated_at` kolonu yazılıyor mu? □ evet · □ hayır (web'de bu kolonun varlığı doğrulanacak — yoksa mobil hata alır.)
- **Değer sözlükleri:** `gender` mobilde hangi değerlerle yazılıyor? Web'de iki farklı sözlük var:
  profil `kadin / erkek / belirtmek-istemiyorum` ↔ başvuru formu `female / male / prefer_not_to_say / other`.
- **Telefon doğrulama:** web 9–16 hane, harf içermeyen numara kabul ediyor (`lib/validation/phone.ts`). Mobil aynı kuralı uyguluyor mu?

### S10. Etkinlik katılımı ve durum sözlüğü
- **Katılım yolu:** mobil etkinliğe nasıl kayıt alıyor?
  □ misafir başvuru formu (web'deki `POST /api/forms/registration` ile aynı alanlar, `user_id` boş) ·
  □ giriş yapmış kullanıcı için tek tuşla katılım (web'deki `joinEvent` ile aynı kurallar) · □ ikisi · □ başka:
- **Durum sözlüğü:** mobilde `event_registrations.status` için kullanılan değerler (web'in bekledikleri: `pending`, `approved`, `waitlist`, `cancelled`, `rejected`).
- **Onay yetkisi:** onay/ret/silme **yalnız web admin panelinde** mi? □ evet · □ hayır (mobilde de var — nasıl?):
- **Kontenjan:** `events.participant_count` mobilde **hiç** güncelleniyor mu?
  □ hayır (doğru davranış — tek yazan web'deki RPC olmalı) · □ evet (nerede? raporlanacak çakışma E-2).
- [ ] `saved_workouts` mobilde kullanılıyor mu? □ evet · □ hayır · □ bilmiyorum.

---

## 3. Görsel ve içerik (S11–S13)

### S11. Avatar biçimi
- [ ] Mobil avatar **neyi** tutuyor?
  □ preset **ikon anahtarı** (web'deki 14 adet: `dumbbell, flame, zap, trophy, footprints, bike, mountain, waves, target, rocket, star, heart, cat, dog`) ·
  □ **gerçek fotoğraf URL'si** · □ uygulama içi dosya yolu · □ karışık:
- Alan adı ne: `avatar_url` mi, başka mı?
- Bilgi: web `avatar_url`'ı **ikon anahtarı** olarak yorumlar; gerçek fotoğraf URL'si eşleşmezse web'de **varsayılan ikona** düşer (fotoğraf gösterilmez). Fotoğraf isteniyorsa bu ortak karar gerektirir (web'de Storage'a avatar yükleme **yok**).
- Ayarlardaki avatar seçimi ekranı var mı? Hangi alanlara yazıyor?

### S12. Etkinlik görselleri
- Kapak (`events.cover_image_path`) ve etkinlik galerisi (`event_images.storage_path`) mobilde **kullanılıyor mu**?
- Görsel nereden okunuyor?
  □ Supabase Storage public URL (`.../storage/v1/object/public/event-media/<yol>`) ·
  □ imzalı URL (private bucket) · □ web sitesi üzerinden proxy/URL · □ bilmiyorum:
- Web'in kullandığı bucket: **`event-media` (public)**. Bucket adı/erişim biçimi mobilde de aynı mı?

### S13. Yorumlar ve diğer formlar
- [ ] Mobil `community_reviews` (yorum) **yazıyor mu**? □ evet · □ hayır.
  - **Varsa:** gönderilen alanlar (`full_name`, `rating` 1–5, `membership_duration`, `comment`, `photo_path`, `consent`) ve fotoğraf **nereye** yükleniyor?
  - Web kanıtı: fotoğraf artık **sunucuda** doğrulanıp sunucu-üretimi UUID ile `review-photos` (private) bucket'ına yazılıyor; istemciden anon yükleme **kaldırıldı**. Mobil client'tan anon yükleme yapıyorsa politika/kural farkı raporlanır.
- [ ] Diğer formlar mobilde var mı: □ iletişim (`contact_questions`) · □ hayal (`dream_submissions`) · □ destek (`support_requests`) · □ etkinlik başvuru formu · □ özel program talebi (`custom_program_requests`). Hangisi varsa nasıl gönderiliyor (Supabase insert mi, web API'si mi)?

---

## 4. API uçları ve bildirimler (S14–S15)

### S14. Web API uçlarının kullanımı
- Mobil `https://hollysport.net/api/forms/*` uçlarını **kullanıyor mu**?
  □ hayır — doğrudan Supabase'e yazıyoruz · □ evet (hangileri: `/registration`, `/contact`, `/review`, `/support`, `/dream`) · □ kısmen:
- **Kullanıyorsan** üç kontrol karşılıyor mu (web bunları zorunlu tutuyor):
  1. **Origin/Host doğrulaması** — yalnız `https://hollysport.net` kabul edilir. Mobilin gönderdiği Origin/Host başlığı ne?
  2. **Turnstile** — `NEXT_PUBLIC_TURNSTILE_SITE_KEY` mobilde nasıl kuruluyor (widget gömülü mü, yok mu)? `expectedAction` değerleri form bazında zorunlu.
  3. **Rate limit** — aynı IP/kimlikten 3 istek / 10 dakika; mobilde hangi davranış (düğme kilidi, geri sayım)?
- Kullanmıyorsan: hangi uçları **kendi backend'iniz** sunuyor (yalnız ad/rol yeterli)?

### S15. Push bildirimleri ve derin linkler
- [ ] Push bildirim **var mı**? □ evet · □ hayır · □ planlanıyor.
  - Servis: □ Expo Push · □ FCM · □ APNs · □ başka:
  - **Push token nereye yazılıyor?** Web'de buna ait kolon/tablo **yok**. Cevap: □ hiçbir yere (sadece cihazda) · □ bir tabloya/kolona (adı: …) · □ backend'inizde · □ bilmiyorum.
    > Bu, ortak tablo/kolon gerektirebilir; **tasarımı bu belgede yok**, karar aşamasında konuşulacak.
- **Tıklama → nereye götürüyor?** Derin link/deep link şeması: □ etkinlik detayı (web'deki `/events/<slug>`) · □ profil · □ özel yol (adı: …) · □ yok:
- [ ] E-posta veya uygulama içi bildirim **tetikleyicileri** var mı (etkinlik hatırlatması, onay durumu değişimi)? □ evet (hangi olay?) · □ hayır.
- Web ile **ortak** bildirim/iş kuralı gerekip gerekmediği (ör. "kayıt onaylandı" bildirimi iki yerde de mi?) — kısaca yaz.

---

## Ek A — Özet cevap tablosu (kopyala-doldur)

| # | Konu | Cevap (kısa) | Etkilenen web dosyası | Karar gerekli mi? |
|---|---|---|---|---|
| S1 | Supabase proje eşleşmesi | | `lib/supabase/*.ts` | evet/hayır |
| S2 | Anahtar türü + yapılandırma | | `.env` / Vercel | |
| S3 | Kayıt yöntemi + e-posta onayı | | `app/auth/actions.ts` | **evet** |
| S4 | Profil oluşturma (trigger mı?) | | `app/auth/actions.ts` | **evet** |
| S5 | Oturum saklama/refresh | | `proxy.ts`, `lib/supabase/*` | |
| S6 | Tablo envanteri | | `database.types.ts` | |
| S7 | Puan/rozet/leaderboard | | (web'de yok) | **evet** |
| S8 | RLS kullanımı | | `require-admin`, RLS politikaları | |
| S9 | `profiles` kolon eşleşmesi | | `saveProfile`, `registerUser` | **evet** |
| S10 | Katılım yolu + status sözlüğü | | `join/actions.ts`, `lib/events/*` | **evet** |
| S11 | Avatar biçimi | | `avatar-selector.tsx` | **evet** |
| S12 | Etkinlik görselleri | | `events/*`, `next.config.ts` | |
| S13 | Yorumlar + formlar | | `api/forms/*` | |
| S14 | API uçları (Origin/Turnstile/rate limit) | | `app/api/forms/*` | **evet** |
| S15 | Push + deep link | | (yeni alan gerekebilir) | **evet** |

## Ek B — Web tarafında bilinen gerçekler (karşılaştırma için)

- **13 tablo / 2 fonksiyon** (repodaki elle yazılmış tip dosyası): §S6'daki liste. Fonksiyonlar: `check_and_record_form_rate_limit` (formlar + admin login), `review_event_registration` (admin onay/ret → `participant_count`).
- **3 bucket:** `event-media` (public), `review-photos` (private, imzalı URL), `supporter-media`.
- **Kayıt:** web `auth.admin.createUser(email_confirm: true)` + service-role `profiles` upsert + yazım doğrulaması; Turnstile `action=register` zorunlu.
- **Katılım:** misafir formu (`user_id=null`, 409 mükerrer) ve üye tek-tuş (`user_id`), ikisi de `pending` yazar; onay yalnız RPC ile.
- **Yazmaya yönelik tek yol:** formlar API rotaları + service-role (client'tan doğrudan insert **yok**).
- **Ortam (6):** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY`, `FORM_RATE_LIMIT_SALT`.
- **Tasarım:** off-white `#f7f8f6`, mürekkep `#171917`, yeşil `#27D66B` / `#0e7c3d`, font Manrope.

---

_Sonraki adım: bu 15 cevap + `readonly-db-inventory.sql` çıktıları birlikte değerlendirilir → Aşama 0 kapanır → entegrasyon kararları (kayıt yolu, liderlik sahipliği, avatar biçimi) yazılı onayla verilir. Bu belge hiçbir kod/şema/`env` değişikliği içermez._
