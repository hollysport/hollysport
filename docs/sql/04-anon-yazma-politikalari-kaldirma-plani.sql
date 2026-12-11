/*
 * ============================================================
 *  ANONİM YAZMA POLİTİKALARI KALDIRMA PLANI  —  v3 (2026-12-12)
 *  DURUM: **UYGULANDI** (2026-12-12, Supabase Dashboard).
 *  Aşağıdaki plan tarihsel kayıt olarak korunmuştur; uygulama
 *  kaydı ve doğrulama sonuçları "UYGULAMA KAYDI" bölümündedir.
 * ============================================================
 *
 *  v3 DEĞİŞİKLİĞİ (2026-12-12, B seçeneği):
 *    v2 üç politikayı TAMAMEN düşürüyordu. Politikalar TO anon,
 *    authenticated kapsamlı olduğundan, mobil uygulamada oturumlu
 *    kullanıcıyla yorum/soru/fotoğraf yazma akışı VARSA drop o
 *    akışı da kırardı (mobil repo'su denetlenemedi; anket S13/S14
 *    cevapsız). Bu yüzden:
 *
 *      ESKİ POLİTİKA (anon + authenticated)  →  DÜŞÜRÜLÜR
 *      YENİ POLİTİKA (yalnız authenticated)  →  OLUŞTURULUR
 *
 *    Sonuç: ANONİM yazma kapanır (asıl güvenlik kazanımı);
 *    oturumlu yazma (mobil dahil) devam eder. Mobil "bu tablolara
 *    hiç yazmıyor" teyidi gelirse daraltılmış politikalar da
 *    düşürülerek service-role-only durumuna geçilir.
 *
 *  ---------------------------------------------------------------------------
 *  İŞLEM (üç çift — her biri ayrı çalıştırılır):
 *    1. public.community_reviews : "reviews_public_insert"        → DÜŞÜR
 *                                 → "reviews_authenticated_insert" OLUŞTUR
 *    2. public.contact_questions : "questions_public_insert"      → DÜŞÜR
 *                                 → "questions_authenticated_insert" OLUŞTUR
 *    3. storage.objects          → "Public can upload review photos"  → DÜŞÜR
 *                                 → "Authenticated can upload review photos"
 *                                   OLUŞTUR (with check: bucket_id =
 *                                   'review-photos' + orijinal dosya uzantısı
 *                                   kontrolü jpg/jpeg/png/webp BİREBİR korunur)
 *  ---------------------------------------------------------------------------
 *
 *  GEREKÇE (kod kanıtı — 2026-12-12 production denetimi):
 *  - 5 form API rotasının tamamı service-role kullanıyor
 *    (createAdminClient → RLS bypass): contact :339, review :445/:421,
 *    support :583, dream :304, registration :390 → anon INSERT'e ihtiyaç YOK
 *  - İstemcide (tarayıcı) community_reviews / contact_questions /
 *    review-photos yazması KALMADI; tek client yazmaları admin
 *    (authenticated) işlemleri + kullanıcının kendi saved_workouts silmesi
 *  - SELECT / UPDATE / DELETE politikaları, admin politikaları ve
 *    event_registrations politikaları BU PLANLA DEĞİŞMEZ
 *
 *  ===========================================================================
 *  DOKUNULMAYACAKLAR (silme/değiştirme YOK):
 *    - public.community_reviews → "reviews_public_read"                (SELECT)
 *    - storage.objects          → "Public can read approved review photos"
 *    - Tüm admin (authenticated) update/delete politikaları
 *    - public.event_registrations politikalarının tamamı
 *    - SELECT, UPDATE, DELETE politikalarının hiçbiri
 *  ===========================================================================
 */

-- ============================================================
-- UYGULAMA KAYDI — 2026-12-12 (Supabase Dashboard, production)
-- ============================================================
--  Üç çift sırayla uygulandı (E bölümündeki sıra): ÇİFT 2 → ÇİFT 1 → ÇİFT 3.
--
--  C doğrulaması (pg_policies) SONUÇLARI — beklenen durum doğrulandı:
--
--  KALDIRILAN (artık YOK):
--    - public.community_reviews → "reviews_public_insert"
--    - public.contact_questions → "questions_public_insert"
--    - storage.objects          → "Public can upload review photos"
--
--  AKTİF (yeni, TO authenticated):
--    - public.community_reviews → "reviews_authenticated_insert"
--        for insert to authenticated with check (true)
--    - public.contact_questions → "questions_authenticated_insert"
--        for insert to authenticated with check (true)
--    - storage.objects → "Authenticated can upload review photos"
--        for insert to authenticated with check (
--            bucket_id = 'review-photos'
--            and lower(storage.extension(name)) = ANY
--                (ARRAY['jpg'::text, 'jpeg'::text, 'png'::text, 'webp'::text]))
--
--  KORUNAN (yerinde teyit edildi):
--    - "reviews_public_read" (community_reviews SELECT)
--    - "Public can read approved review photos" (storage SELECT)
--    - Admin (authenticated) update/delete politikaları
--    - public.event_registrations politikalarının tamamı
--
--  Davranış teyidi: site formları service-role ile aynen çalışıyor;
--  anon anahtarla doğrudan INSERT artık RLS hatası (42501) veriyor;
--  oturumlu kullanıcı INSERT'i (mobil dahil) açık.
--  A bölümü çıktıları (orijinal qual/with_check) rollback referansı
--  olarak operatörde (Umut) saklıdır.
-- ============================================================

-- ============================================================
-- A) ÖNCE DOĞRULA (salt okunur — çıktıyı kaydet; rollback referansı)
-- ============================================================
-- 1) Düşürülecek üç politika mevcut mu ve tanımları ne?
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and policyname in ('reviews_public_insert', 'questions_public_insert')
order by tablename, policyname;

select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname = 'Public can upload review photos';

-- 2) Korunacaklar yerinde mi? (en az 4 satır beklenir)
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where (schemaname = 'public' and policyname = 'reviews_public_read')
   or (schemaname = 'storage' and policyname = 'Public can read approved review photos')
order by schemaname, policyname;

-- 3) event_registrations politikaları (dokunulmaz — envanter referansı):
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where schemaname = 'public' and tablename = 'event_registrations'
order by policyname;

-- 4) INSERT yetki matrisi — anon ve authenticated (salt okunur).
--    İki katman birlikte okunur: GRANT (has_table_privilege / role_table_grants)
--    × RLS politikası (pg_policies). INSERT'in başarılı olması için HER İKİSİ
--    de gerekir; bu sorgular değişiklik öncesi/sonrası davranış farkını gösterir.
--
-- 4a) Tablo seviyesi (schema public):
select
    'community_reviews' as tablo,
    has_table_privilege('anon', 'public.community_reviews', 'INSERT')         as anon_insert_grant,
    has_table_privilege('authenticated', 'public.community_reviews', 'INSERT') as auth_insert_grant
union all
select
    'contact_questions',
    has_table_privilege('anon', 'public.contact_questions', 'INSERT'),
    has_table_privilege('authenticated', 'public.contact_questions', 'INSERT');
--
-- 4b) Storage objects (schema storage):
select
    has_table_privilege('anon', 'storage.objects', 'INSERT')         as anon_insert_grant,
    has_table_privilege('authenticated', 'storage.objects', 'INSERT') as auth_insert_grant;
--
-- 4c) GRANT satırları (detay):
select table_schema, table_name, grantee, privilege_type
from information_schema.role_table_grants
where (table_schema = 'public'
       and table_name in ('community_reviews', 'contact_questions'))
   or (table_schema = 'storage' and table_name = 'objects')
order by table_schema, table_name, grantee;
--
-- Beklenen: değişiklik ÖNCESİnde anon_insert_grant = true (GRANT + eski politika);
-- Çift 1-3 sonrası RLS politikaları anon'u engeller (GRANT kalabilir — asıl
-- kapı RLS politikasıdır; GRANT'ın düşürülmesi zorunlu değildir ve başka
-- akışları etkileyebileceğinden BU PLANLA DOKUNULMAZ).

-- ============================================================
-- B) İŞLEM — ÜÇ ÇİFT. Her çifti TEK SEFERDE çalıştır, arada test et.
--    (idempotent: if exists'ler sayesinde tekrar çalıştırılabilir)
-- ============================================================

-- ÇİFT 1: community_reviews --------------------------------------------------
-- drop policy if exists "reviews_public_insert" on public.community_reviews;
-- drop policy if exists "reviews_authenticated_insert" on public.community_reviews;
-- create policy "reviews_authenticated_insert"
--     on public.community_reviews
--     for insert to authenticated
--     with check (true);

-- ÇİFT 2: contact_questions --------------------------------------------------
-- drop policy if exists "questions_public_insert" on public.contact_questions;
-- drop policy if exists "questions_authenticated_insert" on public.contact_questions;
-- create policy "questions_authenticated_insert"
--     on public.contact_questions
--     for insert to authenticated
--     with check (true);

-- ÇİFT 3: review-photos upload (storage.objects) ------------------------------
-- Orijinal politikanın with_check ifadesi A-1 sorgusunda doğrulandı:
-- uzantı kontrolü (jpg, jpeg, png, webp) aşağıda BİREBİR korunuyor.
-- drop policy if exists "Public can upload review photos" on storage.objects;
-- drop policy if exists "Authenticated can upload review photos" on storage.objects;
-- create policy "Authenticated can upload review photos"
--     on storage.objects
--     for insert to authenticated
--     with check (
--         bucket_id = 'review-photos'
--         and lower(storage.extension(name)) = ANY (ARRAY['jpg'::text, 'jpeg'::text, 'png'::text, 'webp'::text])
--     );

-- ============================================================
-- C) SON DOĞRULAMA (üç çift bitince)
--    Beklenen: eski üç politika YOK; üç yeni authenticated politika VAR;
--    okuma politikaları + admin politikaları yerinde.
-- ============================================================
select schemaname, tablename, policyname, cmd, roles, with_check
from pg_policies
where (schemaname = 'public' and tablename in ('community_reviews', 'contact_questions'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

-- ============================================================
-- D) ROLLBACK
-- ============================================================
-- D1) Orijinal üç politikayı geri getir (tanımlar A çıktısından teyit edilir):
-- create policy "reviews_public_insert" on public.community_reviews
--     for insert to anon, authenticated with check (true);
-- create policy "questions_public_insert" on public.contact_questions
--     for insert to anon, authenticated with check (true);
-- create policy "Public can upload review photos" on storage.objects
--     for insert to anon, authenticated
--     with check (
--         bucket_id = 'review-photos'
--         and lower(storage.extension(name)) = ANY (ARRAY['jpg'::text, 'jpeg'::text, 'png'::text, 'webp'::text])
--     );
--
-- D2) Daraltılmış politikaları kaldır (orijinale dönüşte):
-- drop policy if exists "reviews_authenticated_insert" on public.community_reviews;
-- drop policy if exists "questions_authenticated_insert" on public.contact_questions;
-- drop policy if exists "Authenticated can upload review photos" on storage.objects;
--
-- Not: service-role rotalar RLS bypass ettiği için rollback siteyi
-- etkilemez; yalnız anon/authenticated doğrudan yazma davranışı döner.

-- ============================================================
-- E) SIRA ÖNERİSİ
--    1. A bölümü çıktıları kaydedilir (3 politika + korunanlar)
--    2. ÇİFT 2 (contact_questions) çalıştırılır → üretimde iletişim formu
--       gönderilir → admin sorular sayfasında görünür (service-role)
--    3. ÇİFT 1 (community_reviews) çalıştırılır → yorum + fotoğraflı yorum
--       gönderilir → admin yorumlar sayfası + storage
--    4. ÇİFT 3 (storage upload) çalıştırılır → fotoğraflı yorum tekrar
--       gönderilir; EK TEST: izinli uzantı (.jpg/.png) yüklemesi BAŞARILI,
--       izinsiz uzantı (.gif/.pdf) yüklemesi RLS hatası vermeli
--       (uzantı kontrolü korundu mu kanıtı)
--    5. C bölümü doğrulaması + mobil uygulamada ilgili akış varsa test
--    6. Anon anahtarla doğrudan insert denemesi artık RLS hatası vermeli
--       (42501) — beklenen davranış
-- ============================================================
