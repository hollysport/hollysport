/*
 * Hesap silme ilişkileri — SALT-OKUNUR denetim sorguları
 * Tarih: 2026-10-21
 *
 * NE BU DOSYA: Supabase Dashboard → SQL Editor'da ÇALIŞTIRMAN gereken,
 * yalnızca SELECT içeren sorgular. Kod tarafında `deleteMyAccount`
 * (app/profile/actions.ts) yalnız `auth.admin.deleteUser` çağırıyor;
 * `auth.users` silindiğinde tabloların ne yaptığı (CASCADE / SET NULL /
 * RESTRICT / NOTHING) repoda migration olmadığı için BİLİNMEZ.
 * Hiçbir varsayım yapılmadı; sonuçları paylaş, silme kapsamına birlikte karar verelim.
 *
 * Bu dosya NE YAPMAZ: DDL/DML yok, veri silmez, politika değiştirmez.
 *
 * ÇALIŞTIRMA: Supabase Dashboard → SQL Editor → yeni sorgu → aşağıdaki
 * sorguları tek tek çalıştır → sonuçları kopyalayıp paylaş.
 */

-- ============================================================
-- 1) auth.users'a bağlı TÜM foreign key'ler ve ON DELETE davranışı
--    (asıl cevabı bu sorgu verir: cascade var mı, nasıl)
-- ============================================================
select
    c.conrelid::regclass::text       as tablo,
    c.conname                        as kisit_adi,
    a.attname                        as kolon,
    c.confrelid::regclass::text      as referans_tablo,
    c.confdeltype                   as silme_kodu,
    case c.confdeltype
        when 'a' then 'NO ACTION'
        when 'r' then 'RESTRICT'
        when 'c' then 'CASCADE'
        when 'n' then 'SET NULL'
        when 'd' then 'SET DEFAULT'
    end                              as on_delete,
    pg_get_constraintdef(c.oid)      as tam_tanim
from pg_constraint c
    join pg_attribute a
        on a.attrelid = c.conrelid
       and a.attnum = any (c.conkey)
where c.contype = 'f'
  and c.confrelid = 'auth.users'::regclass
order by tablo, kisit_adi;

-- ============================================================
-- 2) Uygulama tablolarındaki user_id / profil kolonları hangi
--    tabloda, hangi kısıtla bağlı? (kodda bilinen ilişkiler:
--    profiles.id, saved_workouts.user_id, event_registrations.user_id)
-- ============================================================
select
    c.conrelid::regclass::text       as tablo,
    a.attname                        as kolon,
    c.confrelid::regclass::text      as referans_tablo,
    case c.confdeltype
        when 'a' then 'NO ACTION'
        when 'r' then 'RESTRICT'
        when 'c' then 'CASCADE'
        when 'n' then 'SET NULL'
        when 'd' then 'SET DEFAULT'
    end                              as on_delete,
    pg_get_constraintdef(c.oid)      as tam_tanim
from pg_constraint c
    join pg_attribute a
        on a.attrelid = c.conrelid
       and a.attnum = any (c.conkey)
where c.contype = 'f'
  and c.conrelid::regclass::text in (
        'profiles',
        'saved_workouts',
        'event_registrations',
        'events'
     )
order by tablo, kolon;

-- ============================================================
-- 3) auth.users'a bağlı olmayan ama user_id taşıyan kolonlar
--    (RESTRICT/NOTHING riskine karşı eksiksiz envanter)
-- ============================================================
select
    table_name,
    column_name
from information_schema.columns
where table_schema = 'public'
  and column_name in ('user_id', 'profile_id', 'auth_user_id')
order by table_name, column_name;

-- ============================================================
-- 4) SİLME ÖNCESİ VERİ SAYIMLARI (profilin yanında ne var?)
--    Sonuçları sakla; silme tasarımı bunlara göre yapılacak.
-- ============================================================
select 'profiles' as tablo, count(*) as satir_sayisi from public.profiles
union all
select 'saved_workouts', count(*) from public.saved_workouts
union all
select 'event_registrations', count(*) from public.event_registrations
union all
select 'events', count(*) from public.events
union all
select 'custom_program_requests', count(*) from public.custom_program_requests
union all
select 'contact_questions', count(*) from public.contact_questions
union all
select 'community_reviews', count(*) from public.community_reviews
union all
select 'support_requests', count(*) from public.support_requests
union all
select 'dream_messages', count(*) from public.dream_messages
order by tablo;

-- ============================================================
-- 5) Tek bir test kullanıcısının ilişkili kayıtları
--    (kendi hesabınla dene; başka kullanıcı verisi okuma)
-- ============================================================
-- select 'profiles' as tablo, count(*) as satir from public.profiles where id = auth.uid()
-- union all
-- select 'saved_workouts', count(*) from public.saved_workouts where user_id = auth.uid()
-- union all
-- select 'event_registrations', count(*) from public.event_registrations where user_id = auth.uid();

-- ============================================================
-- 6) STORAGE: kullanıcı hesabıyla ilişkili nesne var mı?
--    Kod incelemesi: avatar'lar preset anahtardır (dosya yok);
--    upload yapan tek bucket `review-photos` (hesapla ilişkisiz,
--    anon) ve `event-media` (admin). Yine de dashboard'dan doğrula.
-- ============================================================
select bucket_id, count(*) as nesne_sayisi
from storage.objects
group by bucket_id
order by bucket_id;

/*
 * SONUÇLARI YORUMLARKEN:
 * - 'c' (CASCADE) çıkarsa: kayıt kodu gerekmez, veriler otomatik silinir.
 * - 'a' (NO ACTION) / 'r' (RESTRICT) çıkarsa: `deleteUser` BOZULUR veya
 *   yetim satırlar kalır; silme akışına açık temizlik eklenmeli (senin
 *   onayınla).
 * - `auth.uid()`'li sorgularda 0 satır normaldir (admin oturumunda farklıdır).
 */
