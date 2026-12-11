/*
 * ============================================================
 * SALT-OKUNUR VERİTABANI ENVANTERİ — Web ↔ Mobil Entegrasyon
 * Tarih: 2026-10-27
 * Durum: TASLAK — BU DOSYA HENÜZ HİÇBİR YERDE ÇALIŞTIRILMADI
 *        (ben çalıştırmadım; Supabase'e/hiçbir veritabanına bağlanmadım)
 * Kaynak: ön analiz raporu §6.0 + §6.7 ("Etkinlik çakışmaları")
 * Bağlantı belge: docs/mobile-integration/mobile-developer-questionnaire.md
 * ============================================================
 *
 * NE BU DOSYA:
 *   Mobil entegrasyon öncesi, web kodunun BİLMEDİĞİ veritabanı
 *   gerçeğini (şema + RLS + kısıt + trigger + fonksiyon) senin
 *   çalıştıracağın, YALNIZCA SELECT içeren sorgularla toplar.
 *   Repoda migration yok; şema/RLS "biliniyor" değil — bu dosya
 *   o bilinmezliği kapatmak için vardır.
 *
 * BU DOSYA NE YAPMAZ:
 *   - DDL/DML YOK (INSERT/UPDATE/DELETE/ALTER/DROP/CREATE/TRUNCATE/
 *     GRANT/REVOKE yok).
 *   - Uygulama/üretici FONKSİYON ÇAĞRISI YOK:
 *     `check_and_record_form_rate_limit`, `review_event_registration`
 *     gibi public fonksiyonlar HİÇ çağrılmaz (onlar yan etki — audit
 *     satırı / participant_count değiştirir).
 *   - Sorgularda geçen `pg_get_constraintdef()`, `pg_get_triggerdef()`,
 *     `pg_get_function_identity_arguments()` YALNIZCA PostgreSQL
 *     katalog yardımcılarıdır; salt-okunurdur, veri değiştirmez.
 *   - Kullanıcı verisi (ad, e-posta, telefon, not) OKUNMAZ; yalnızca
 *     katalog satırları ve (S7.4'te) kişisel veri içermeyen
 *     `status` sayımları çekilir.
 *
 * NASIL ÇALIŞTIRILIR:
 *   Supabase Dashboard → SQL Editor → yeni sorgu → aşağıdaki
 *   blokları TEK TEK çalıştır → çıktıları kopyalayıp paylaş.
 *   Her blok bağımsızdır; bir blok hata verirse diğerlerine devam et,
 *   hata mesajının kendisini de paylaş (eksik şema = bulgu).
 *
 * HANGİ YETKİYLE ÇALIŞTIRILMALI:
 *   - Önerilen: Supabase SQL Editor'ün varsayılan oturumu (`postgres`
 *     rolü) — pg_catalog / information_schema okuması tüm oturumlara
 *     açıktır ve yeterlidir.
 *   - Alternatif: salt-okunur bir ad-hoc rol/oturum (ör. `pg_read_all_data`
 *     üyeliği olan bir rol) ile OKUMA bağlantısı.
 *   - Bu dosya HİÇBİR anahtar, parola veya bağlantı bilgisi İSTEMEZ.
 *     service_role / anon anahtarı SQL Editor'a girilmez, paylaşılmaz.
 *   - `storage.buckets` / `storage.objects` / `pg_policies` satırları
 *     katalog görüntülemeleridir; okuma yetkisi yoksa (özel bir rolde)
 *     o sorgu atlanır ve not düşülür — bu da bir bulgudur.
 *
 * TAHMİN YOK:
 *   Aşağıdaki sorgular bilinmeyen bir şeyi "varmış gibi" varsaymaz.
 *   Tablo aramaları katalog üzerinden (`pg_class` / `information_schema`)
 *   yapılır; `event_registrations` dışındaki tablolara DOĞRUDAN
 *   `from public.<tablo>` ile ATIF YOKTUR, böylece var olmayan bir
 *   tablo hata üretmez. Varlığı bilinmeyen kolon/trigger/politika,
 *   çıktıda yalnızca GÖRÜNÜRSE raporlanır.
 *
 * REFERANS (web kodundan — DOĞRULANACAK BEKLENTİ, DB GERÇEĞİ DEĞİL):
 *   lib/supabase/database.types.ts → 13 tablo:
 *     profiles, saved_workouts, events, event_images,
 *     event_registrations, support_requests, individual_supporters,
 *     sponsors, contact_questions, dream_submissions,
 *     community_reviews, exercises, custom_program_requests
 *   → 2 fonksiyon: check_and_record_form_rate_limit,
 *                  review_event_registration
 *   Çıktı ile bu liste KARŞILAŞTIRILIR: fazladan tablo/fonksiyon
 *   çıkarsa (ör. mobilin puan/rozet tablosu) ya da eksik çıkarsa
 *   bulgu olarak yazılır.
 *
 * SIRALAMA: S1 tablolar/RLS → S2 politikalar → S3 kolonlar →
 *           S4 kısıtlar/tipler → S5 trigger'lar → S6 fonksiyonlar →
 *           S7 event_registrations odağı → S8 karşılaştırma.
 * ============================================================
 */


-- ============================================================
-- S1) PUBLIC ŞEMASINDAKİ TABLolar/VİEW'LAR + RLS DURUMU
--     Amaç: (a) repoda adı geçmeyen tablo/view var mı (mobilin
--     puan/rozet tablosu gibi), (b) RLS her tabloda açık mı.
--     Not: relrowsecurity yalnız gerçek tablolarda anlam taşır;
--     view'larda `false` normaldir (view'lar RLS'e tabi değildir).
-- ============================================================
select n.nspname                              as sema,
       c.relname                              as tablo_veya_view,
       case c.relkind
           when 'r' then 'tablo'
           when 'p' then 'bolumlu tablo'
           when 'v' then 'view'
           when 'm' then 'matview'
           when 'f' then 'foreign tablo'
           else c.relkind::text
       end                                    as tip,
       c.relowner::regrole::text              as sahip,
       c.relrowsecurity                       as rls_etkin,
       c.relforcerowsecurity                  as rls_zorunlu
from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p', 'v', 'm', 'f')
order by tip, tablo_veya_view;

-- S1b) ANON / AUTHENTICATED / SERVICE_ROLE ROLLERİNİN TABLO YETKİLERİ
--      (RLS kapalıysa asıl erişim ACL'den geçer; ikisi birlikte okunur)
select table_schema,
       table_name,
       grantee,
       privilege_type
from information_schema.role_table_grants
where table_schema = 'public'
  and grantee in ('anon', 'authenticated', 'service_role', 'PUBLIC')
order by table_name, grantee, privilege_type;


-- ============================================================
-- S2) RLS POLİTİKALARI — public + storage ŞEMALARI
--     (qual/with_check metinleriyle tam politika tanımları;
--      anon/authenticated hangi satırlara erişiyor, buradan görülür)
-- ============================================================
select schemaname,
       tablename,
       policyname,
       cmd,
       roles,
       qual,
       with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- S2b) BUCKET'ların public/private durumu
--      (web kodu: event-media public, review-photos private +
--       imzalı URL, supporter-media. Bu üç ad DB'de aynı mı?)
select id,
       name,
       public
from storage.buckets
order by name;
-- Not: `storage` şeması okunamazsa bu blok atlanır ve not düşülür.


-- ============================================================
-- S3) GERÇEK KOLONLAR — public şeması
--     (lib/supabase/database.types.ts elle yazıldı; buradaki çıktı
--      GERÇEK kolon listesidir. `profiles.updated_at` var mı?
--      `event_registrations`'ta fazladan kolon (push_token vb.) var mı?)
-- ============================================================
select table_name,
       column_name,
       ordinal_position,
       data_type,
       udt_name,
       is_nullable,
       column_default,
       character_maximum_length,
       numeric_precision,
       numeric_scale
from information_schema.columns
where table_schema = 'public'
order by table_name, ordinal_position;


-- ============================================================
-- S4) KISITLAR — UNIQUE / CHECK / PK / FK (public)
--     Amaç: (a) mükerrer katılım engeli gerçekten var mı?
--     (web kodu `23505` bekliyor ama kısıtın biçimi bilinmiyor),
--     (b) `status` CHECK'leri ve ON DELETE davranışları.
--     Not: yalnızca PK'da birincil indeks görünür; UNIQUE indeks ve
--     partial unique için ayrıca S7.3 çalıştırılır.
-- ============================================================
select c.conrelid::regclass::text          as tablo,
       c.conname                           as kisit_adi,
       case c.contype
           when 'p' then 'PRIMARY KEY'
           when 'u' then 'UNIQUE'
           when 'c' then 'CHECK'
           when 'f' then 'FOREIGN KEY'
           when 'x' then 'EXCLUSION'
           when 't' then 'TRIGGER'
           else c.contype::text
       end                                 as tur,
       pg_get_constraintdef(c.oid)         as tam_tanim
from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
where n.nspname = 'public'
order by tablo, tur, kisit_adi;

-- S4b) ENUM TİPLERİ (public)
--      `status` bir ENUM ise burada listelenir; hiç satır çıkması
--      "enum yok" demektir → status'lar CHECK/trigger/metin demektir.
select t.typname                                        as enum_adi,
       string_agg(e.enumlabel,
                  ' | ' order by e.enumsortorder)       as degerler
from pg_type t
    join pg_enum e    on e.enumtypid = t.oid
    join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
group by t.typname
order by enum_adi;


-- ============================================================
-- S5) TRIGGER'LAR — KAYIT/PROFİL ODAĞI
--     Kritik soru (rapor O1): `auth.users` üzerinde profil oluşturan
--     bir trigger var mı (`handle_new_user`)? Web kodu trigger'a
--     GÜVENMİYOR (service-role profiles.upsert yapıyor); mobil
--     client `signUp` kullanıyorsa trigger'ın varlığı kaderi belirler.
-- ============================================================

-- S5a) auth.users TETİKLEYİCİLERİ
select tg.tgname                              as tetikleyici,
       tg.tgrelid::regclass::text             as hedef,
       pg_get_triggerdef(tg.oid)              as tam_tanim
from pg_trigger tg
    join pg_class c     on c.oid = tg.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
where not tg.tgisinternal
  and n.nspname = 'auth'
  and c.relname = 'users'
order by tetikleyici;

-- S5b) PUBLIC ŞEMASI TETİKLEYİCİLERİ
--      Özellikle: `events` üzerinde participant_count'a dokunan bir
--      trigger var mı? (web'de tek otorite `review_event_registration`
--      RPC'si; trigger çıkarsa çift otorite olur — rapor E-2.)
select tg.tgname                              as tetikleyici,
       tg.tgrelid::regclass::text             as hedef,
       pg_get_triggerdef(tg.oid)              as tam_tanim
from pg_trigger tg
    join pg_class c     on c.oid = tg.tgrelid
    join pg_namespace n on n.oid = c.relnamespace
where not tg.tgisinternal
  and n.nspname = 'public'
order by hedef, tetikleyici;


-- ============================================================
-- S6) PUBLIC ŞEMASI FONKSİYONLARI + SECURITY DEFINER DURUMU
--     Amaç: (a) web'in bildiği 2 fonksiyon yerinde mi, (b) fazladan
--     fonksiyon var mı (mobil/RPC kaynaklı), (c) hangileri
--     SECURITY DEFINER (sahibinin yetkisiyle çalışır — entegrasyon
--     riski). proconfig, search_path gibi ayarları gösterir.
-- ============================================================
select p.proname                                     as fonksiyon,
       pg_get_function_identity_arguments(p.oid)     as argumanlar,
       pg_get_function_result(p.oid)                 as donus_tipi,
       p.prosecdef                                   as security_definer,
       l.laname                                      as dil,
       p.proowner::regrole::text                     as sahip,
       coalesce(p.proconfig::text, '(yok)')          as ayarlar
from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    left join pg_language l on l.oid = p.prolang
where n.nspname = 'public'
order by fonksiyon, argumanlar;


-- ============================================================
-- S7) event_registrations ODAĞI (rapor §6.2 / E-1, E-2, E-6)
--     Tablo, web kodunda canlı kullanıldığı için bilinir; yine de
--     aşağıdaki S7.4 doğrudan tablodan okur ve tablo yoksa HATA
--     VERİR — hata mesajı da paylaşılacak bir bulgudur.
-- ============================================================

-- S7.1) Bu tablonun TÜM kısıtları (PK/UNIQUE/CHECK/FK)
select c.conname                           as kisit_adi,
       case c.contype
           when 'p' then 'PRIMARY KEY'
           when 'u' then 'UNIQUE'
           when 'c' then 'CHECK'
           when 'f' then 'FOREIGN KEY'
           else c.contype::text
       end                                 as tur,
       pg_get_constraintdef(c.oid)         as tam_tanim
from pg_constraint c
where c.conrelid = (
        select oid from pg_class
        where relname = 'event_registrations'
          and relnamespace = 'public'::regnamespace
      )
order by tur, kisit_adi;

-- S7.2) ON DELETE davranışı — silinen kullanıcı kaydı ne oluyor?
--       (web `deleteMyAccount` yalnız auth.admin.deleteUser çağırıyor;
--        cascade bilinmiyor → rapor §6.2)
select a.attname                       as kolon,
       c.confrelid::regclass::text     as referans_tablo,
       case c.confdeltype
           when 'a' then 'NO ACTION'
           when 'r' then 'RESTRICT'
           when 'c' then 'CASCADE'
           when 'n' then 'SET NULL'
           when 'd' then 'SET DEFAULT'
       end                             as on_delete,
       pg_get_constraintdef(c.oid)     as tam_tanim
from pg_constraint c
    join pg_attribute a
        on a.attrelid = c.conrelid
       and a.attnum = any (c.conkey)
where c.contype = 'f'
  and c.conrelid = (
        select oid from pg_class
        where relname = 'event_registrations'
          and relnamespace = 'public'::regnamespace
      )
order by kolon;

-- S7.3) İNDEKSLER — partial/unique mükerrer engeli burada görünür
--       (ör. `create unique index ... where email = ...` gibi)
select indexname,
       indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'event_registrations'
order by indexname;

-- S7.4) DURUM DAĞILIMI — `status` gerçekte hangi değerleri taşıyor?
--       Bu sorgu yalnızca (durum, adet, ilk/son tarih) döndürür;
--       AD / E-POSTA / TELEFON gibi kişisel veri İÇERMEZ.
select status,
       count(*)                 as adet,
       min(created_at)          as ilk_kayit,
       max(created_at)          as son_kayit
from public.event_registrations
group by status
order by status;
-- Yorum: web kodunun kullandığı beklenen değerler:
--   pending, approved, waitlist, cancelled, rejected
-- (lib/events/registration-status.ts + admin onay akışı.)
-- Bunun dışında değer çıkarsa → mobil/web sözlük farkı (rapor E-6).

-- S7.5) AYNI TABLONUN RLS + POLİTİKA ÖZETİ (S1/S2 çıktısını daraltır;
--       mobil RLS üzerinden okuyacaksa kritik: SELECT poliçesi var mı?)
select c.relrowsecurity as rls_etkin,
       c.relforcerowsecurity as rls_zorunlu
from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'event_registrations';

select policyname,
       cmd,
       roles,
       qual,
       with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'event_registrations'
order by policyname;


-- ============================================================
-- S8) KARŞILAŞTIRMA LİSTESİ (katalog — beklenti/gerçek farkı)
--     S1 çıktısı ile web'in 13 tablosu burada yan yana görülür;
--     repoda adı GEÇMEYEN tablolar = mobilin veya eski bir çalışmanın
--     ekledikleri → rapora "yeni varlık" olarak yazılır.
-- ============================================================
select c.relname                              as public_eki_tablo_veya_view,
       case c.relkind
           when 'r' then 'tablo'
           when 'p' then 'bolumlu tablo'
           when 'v' then 'view'
           when 'm' then 'matview'
           when 'f' then 'foreign tablo'
           else c.relkind::text
       end                                    as tip,
       c.relrowsecurity                       as rls_etkin
from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind in ('r', 'p', 'v', 'm', 'f')
  and c.relname not in (
        'profiles', 'saved_workouts', 'events', 'event_images',
        'event_registrations', 'support_requests',
        'individual_supporters', 'sponsors', 'contact_questions',
        'dream_submissions', 'community_reviews', 'exercises',
        'custom_program_requests'
      )
order by tip, public_eki_tablo_veya_view;
-- (Boş çıktı = web'in bildiği 13 tablo dışında public'de ek yok.)


/*
 * ============================================================
 * ÇIKTI YORUMLAMA KILAVUZU (sonuçları paylaşırken)
 * ============================================================
 * - S1'de `rls_etkin = false` çıkan tablo: politika uygulanmaz;
 *   erişim yalnız tablo ACL'inden gelir (S1b ile birlikte oku).
 * - S2'de `event_registrations` INSERT politikası görünürse: DOKUNULMAZ
 *   (TODO.md 2026-10-22 talimatı). Bu dosya hiçbir politikayı silmez.
 * - S5a'da trigger YOKSA: mobilin `signUp` yolu profil satırı
 *   üretmiyor demektir → rapor O1 kararı (ortak kayıt yolu) zorunlu olur.
 * - S6'da web'in 2 fonksiyonu dışına fonksiyon çıkarsa: adı+imzası
 *   rapora eklenir; SECURITY DEFINER = true olanlar özellikle işaretlenir.
 * - S7.1'de UNIQUE kısıt YOKSA: mükerrer katılım (rapor E-1) yalnız
 *   uygulama kontrolüyle engelleniyor demektir → karar aşamasına yazılır.
 * - S7.4'te beklenen 5 değer dışında `status` çıkarsa: iki platformun
 *   sözlüğü farkı (rapor E-6) → tek sözlük kararı gerekir.
 * - S8'de satır çıkarsa: mobilin/ekibin eklediği tablolar; adları +
 *   kolonları (S3) mobil geliştiriciye sorulan S6 sorusuyla eşleştirilir.
 *
 * SONRAKİ ADIM: Çıktıları bu dosyanın yanına not olarak ekleme;
 * kopyalayıp paylaş. Şema/RLS/trigger DEĞİŞİKLİĞİ bu dosyada YOKTUR;
 * tüm olası değişiklikler (yeni trigger, kolon, politika) karar
 * aşamasında ve senin onayınla ayrıca ele alınır.
 * ============================================================
 */
