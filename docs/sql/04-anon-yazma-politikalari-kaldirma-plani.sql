/*
 * ============================================================
 *  ANONİM YAZMA POLİTİKALARI KALDIRMA PLANI  —  v2 (2026-10-22)
 *  DURUM: PLAN — ÇALIŞTIRMA. BU DOSYA HENÜZ HİÇBİR YERDE
 *  ÇALIŞTIRILMADI VE ÇALIŞTIRILMAYACAK (sen onaylamadıkça).
 * ============================================================
 *
 *  Bu dosya TÜM kaldırma planını TEK yerde toplar. Önceki taslaklar
 *  (02-… ve 03-… dosyalarındaki yer tutucu adlar) bu dosyayla
 *  GEÇERSİZDİR; gerçek politika adları dashboard'dan alınmıştır.
 *
 *  ---------------------------------------------------------------------------
 *  KALDIRILACAK (yalnızca bunlar — üçe tam):
 *    1. public.community_reviews  → "reviews_public_insert"        (anon, authenticated INSERT)
 *    2. public.contact_questions  → "questions_public_insert"      (anon, authenticated INSERT)
 *    3. storage.objects           → "Public can upload review photos" (anon, authenticated INSERT)
 *  ---------------------------------------------------------------------------
 *
 *  GEREKÇE (kod kanıtı, 2026-10-22 denetimi):
 *  - `components/contact/QuestionForm.tsx` → anon insert YOK; fetch("/api/forms/contact")
 *  - `components/reviews/ReviewForm.tsx`   → anon insert/upload YOK; fetch("/api/forms/review")
 *  - `.from("contact_questions")` / `.from("community_reviews")` yazımları YALNIZCA
 *    service-role rotalarda (`app/api/forms/{contact,review}/route.ts`)
 *  - `.upload(` çağrıları YALNIZCA rota (service-role) + admin panelde
 *  - Admin paneli yalnız update/delete yapar → admin politikaları dokunulmaz
 *
 *  ===========================================================================
 *  KORUNACAK — BU POLİTİKALARA DOKUNMA (silme/değiştirme YOK):
 *    - public.community_reviews → "reviews_public_read"               (SELECT: yayınlanan yorumlar)
 *    - storage.objects          → "Public can read approved review photos" (imzalı URL okuma)
 *    - Tüm admin (authenticated) politikaları (community_reviews /
 *      contact_questions update+delete, storage.objects silme)
 *    - public.event_registrations politikaları (2026-10-22 talimatı: DEĞİŞTİRİLMEYECEK)
 *  ===========================================================================
 */

-- ============================================================
-- A) ÖNCE DOĞRULA (salt okunur — sonuç beklenmeden drop YOK)
-- ============================================================
select schemaname, tablename, policyname, cmd, roles, qual, with_check
from pg_policies
where schemaname = 'public'
  and policyname in ('reviews_public_insert', 'questions_public_insert')
order by tablename, policyname;

select schemaname, tablename, policyname, cmd, roles, with_check
from pg_policies
where schemaname = 'storage'
  and tablename = 'objects'
  and policyname = 'Public can upload review photos';

-- KORUNACAKLAR da hâlâ yerinde mi? (4 satır beklenir)
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where (schemaname = 'public' and policyname = 'reviews_public_read')
   or (schemaname = 'storage' and policyname = 'Public can read approved review photos')
order by schemaname, policyname;

-- ============================================================
-- B) KALDIRMA (yalnız A çıktısı adları onaylarsa; TEK TEK çalıştır)
-- ============================================================
-- drop policy if exists "reviews_public_insert" on public.community_reviews;
-- drop policy if exists "questions_public_insert" on public.contact_questions;
-- drop policy if exists "Public can upload review photos" on storage.objects;

-- ============================================================
-- C) SON DOĞRULAMA
--    - üç policy listeden ÇIKMIŞ olmalı
--    - reviews_public_read + okuma policy'si + admin policy'leri DURUYOR olmalı
-- ============================================================
select schemaname, tablename, policyname, cmd, roles
from pg_policies
where (schemaname = 'public' and tablename in ('community_reviews', 'contact_questions'))
   or (schemaname = 'storage' and tablename = 'objects')
order by schemaname, tablename, policyname;

-- ============================================================
-- D) ROLLBACK (gerekirse) — A çıktısındaki qual/with_check değerlerini kullan
-- ============================================================
-- create policy "reviews_public_insert" on public.community_reviews
--     for insert to anon, authenticated with check (true);
-- create policy "questions_public_insert" on public.contact_questions
--     for insert to anon, authenticated with check (true);
-- create policy "Public can upload review photos" on storage.objects
--     for insert to anon, authenticated with check (bucket_id = 'review-photos');

-- ============================================================
-- E) SIRA ÖNERİSİ (kod tarafı Preview'da doğrulanmadan KALDIRMA)
--    1. Preview'da formların service-role yazımı canlı doğrulanır
--       (docs/preview/vercel-preview-test-plani.md, T-6/T-7)
--    2. Bu dosyanın B bölümü çalıştırılır
--    3. Üretimde tek doğrulama gönderimi: form → admin panelinde görünme
-- ============================================================
