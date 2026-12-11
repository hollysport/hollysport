-- ============================================================================
-- 05 — Web sitesi görünürlüğünün uygulamadan ayrılması (website_visibility)
--
-- KARAR
--   Etkinlikler için iki bağımsız görünürlük ekseni:
--     - visibility          : Mobil uygulamanın mevcut alanı (DOKUNULMAZ;
--                             site tarafından yazılmaz/okunmaz)
--     - website_visibility  : Sitenin bağımsız alanı ('public' | 'private')
--
--   | visibility | website_visibility | Sitede  | Uygulamada |
--   |------------|--------------------|---------|------------|
--   | public     | public             | görünür | görünür    |
--   | private    | public             | görünür | gizli      |
--   | public     | private            | gizli   | görünür    |
--   | private    | private            | gizli   | gizli      |
--
--   Site yalnızca website_visibility = 'public' etkinlikleri gösterir.
--   Yeni etkinlikler (her iki taraftan) website_visibility = 'private'
--   ile başlar; admin panelindeki ayrı "web sitesinde görünsün" seçeneğiyle
--   açılır.
--
-- TRIGGER (events_set_updated_at)
--   Backfill UPDATE'i events_set_updated_at BEFORE UPDATE trigger'ını
--   tetikler ve tüm satırların updated_at'ini gereksiz yere kaydırır.
--   Adım 2 yalnız BU trigger'ı kontrollü biçimde geçici devre dışı bırakır:
--     - Önceki durumu pg_trigger.tgenabled'dan okunur ('O'/'A'/'R'/'D').
--     - UPDATE biter bitmez birebir önceki duruma geri getirilir
--       ('O'→ENABLE, 'A'→ENABLE ALWAYS, 'R'→ENABLE REPLICA, 'D'→dokunulmaz).
--     - Başka hiçbir trigger devre dışı bırakılmaz.
--     - Tüm script TEK transaction'dır: herhangi bir hata tüm deyimlerle
--       birlikte trigger durumunu da geri alır (Postgres DDL'i transactional).
--
-- UYGULAMA SIRASI
--   1) Bu SQL Supabase Dashboard → SQL Editor'de TOPLUCA ve TEK SEFERDE
--      çalıştırılır (parçalara bölme).
--   2) Ardından site kodu deploy edilir. (Ters sırada da kırılmaz:
--      site kodu website_visibility kolonunu bulamazsa eski davranışa —
--      visibility = 'private' filtresine — döner.)
--
-- NOTLAR
--   - Tekrar çalıştırma: Adım 0 koruması kolon zaten varsa temiz bir hatayla
--     durur; hiçbir deyim ve trigger etkilenmez (bkz. Adım 0).
--   - Beklenen backfill sonucu (11.12.2026 ön kontrolü): 8 'public',
--     3 'private' etkinlik. Adım 5'teki NOTICE çıktısı bunu doğrular.
--   - Backfill UPDATE yalnızca website_visibility kolonuna yazar; starts_at,
--     ends_at, slug ve diğer hiçbir alan değişmez; mobil uygulamanın
--     visibility alanı hiçbir deyimde referans edilmez (yalnız okunur).
--   - visibility kolonu henüz yoksa (uygulama göçü canlıda değilse) backfill
--     bunu algılar ve tüm mevcut etkinlikleri site'de görünür sayar — o
--     durumda bugün sitede zaten hiçbir şey gizli değildir.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Adım 0: Tekrar çalıştırma koruması.
--   website_visibility kolonu zaten varsa migration daha önce uygulanmış
--   demektir. Transaction temiz bir hatayla sonlanır; hiçbir deyim
--   çalıştırılmaz, trigger dahil hiçbir şey değişmez.
-- ----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'events'
          AND column_name = 'website_visibility'
    ) THEN
        RAISE EXCEPTION
            'website_visibility kolonu zaten mevcut: bu migration daha önce uygulandı. Yeniden uygulamak icin once dosyanin sonundaki ROLLBACK bolumunu calistirin.';
    END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- Adım 1: Kolonu nullable ve defaultsuz ekle → mevcut satırlar etkilenmez.
--   (Bu deyimden itibaren events üzerinde ACCESS EXCLUSIVE kilidi transaction
--   sonuna kadar tutulur; backfill sırasında eşzamanlı yazma olamaz.)
-- ----------------------------------------------------------------------------
ALTER TABLE public.events
    ADD COLUMN website_visibility text;

-- ----------------------------------------------------------------------------
-- Adım 2: Mevcut kayıtları BUGÜNKÜ gerçek site davranışına göre doldur.
--
--   Site bugün yalnızca visibility='private' olanları gizliyor; geri kalanı
--   (public ve NULL) gösteriyor. Backfill bu davranışı birebir korur:
--   geçiş anında sitede HİÇBİR GÖRÜNÜM DEĞİŞİKLİĞİ OLMAZ. Per-etkinlik
--   kararlar sonradan admin panelinden yapılır.
--
--   events_set_updated_at trigger'ı yalnız bu UPDATE süresince durdurulur
--   (updated_at kaymasın diye) ve hemen ardından önceki durumuna birebir
--   geri getirilir. Trigger hiç bulunamazsa (adı değiştirilmiş/silinmişse)
--   hiç dokunulmadan normal UPDATE yapılır.
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    trigger_state text;
BEGIN
    SELECT tgenabled
    INTO trigger_state
    FROM pg_trigger
    WHERE tgrelid = 'public.events'::regclass
      AND tgname = 'events_set_updated_at'
      AND NOT tgisinternal;

    IF trigger_state IS NOT NULL AND trigger_state <> 'D' THEN
        ALTER TABLE public.events
            DISABLE TRIGGER events_set_updated_at;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'events'
          AND column_name = 'visibility'
    ) THEN
        UPDATE public.events
        SET website_visibility = CASE
            WHEN visibility = 'private' THEN 'private'
            ELSE 'public'
        END;
    ELSE
        UPDATE public.events
        SET website_visibility = 'public';
    END IF;

    IF trigger_state = 'O' THEN
        ALTER TABLE public.events
            ENABLE TRIGGER events_set_updated_at;
    ELSIF trigger_state = 'A' THEN
        ALTER TABLE public.events
            ENABLE ALWAYS TRIGGER events_set_updated_at;
    ELSIF trigger_state = 'R' THEN
        ALTER TABLE public.events
            ENABLE REPLICA TRIGGER events_set_updated_at;
    END IF;
    -- trigger_state = 'D' ise trigger zaten kapalıydı; hiç dokunulmadı.
    -- trigger_state IS NULL ise böyle bir trigger yoktu; dokunulmadı.
END
$$;

-- ----------------------------------------------------------------------------
-- Adım 3: NOT NULL + default 'private'.
--   Yeni etkinlikler (uygulamadan veya siteden, alan gönderilmeden
--   oluşturulduğunda) web sitesinde GİZLİ başlar; admin panelinden açılır.
-- ----------------------------------------------------------------------------
ALTER TABLE public.events
    ALTER COLUMN website_visibility SET NOT NULL,
    ALTER COLUMN website_visibility SET DEFAULT 'private';

-- ----------------------------------------------------------------------------
-- Adım 4: Değer beyaz listesi ('public' | 'private').
-- ----------------------------------------------------------------------------
ALTER TABLE public.events
    ADD CONSTRAINT events_website_visibility_check
    CHECK (website_visibility IN ('public', 'private'));

-- ----------------------------------------------------------------------------
-- Adım 5: Sonuç bildirimi (salt okunur; NOTICE yazar, veri değiştirmez).
--   11.12.2026 ön kontrolüne göre beklenen çıktı:
--     "Backfill sonucu: 8 public, 3 private"
-- ----------------------------------------------------------------------------
DO $$
DECLARE
    public_count int;
    private_count int;
BEGIN
    SELECT count(*) INTO public_count
    FROM public.events
    WHERE website_visibility = 'public';

    SELECT count(*) INTO private_count
    FROM public.events
    WHERE website_visibility = 'private';

    RAISE NOTICE 'Backfill sonucu: % public, % private',
        public_count, private_count;
END
$$;

-- ----------------------------------------------------------------------------
-- DOĞRULAMA (salt okunur)
-- ----------------------------------------------------------------------------
-- Kolon tanımı ve default:
--   SELECT column_name, data_type, is_nullable, column_default
--   FROM information_schema.columns
--   WHERE table_schema = 'public' AND table_name = 'events'
--     AND column_name = 'website_visibility';
--
-- Etkinlik bazında görünürlük eşlemesi:
--   SELECT slug, status, visibility AS uygulama, website_visibility AS site,
--          starts_at
--   FROM public.events
--   ORDER BY starts_at;
--
-- Trigger durumu teyidi (beklenen: tgenabled = 'O'):
--   SELECT tgname, tgenabled
--   FROM pg_trigger
--   WHERE tgrelid = 'public.events'::regclass
--     AND tgname = 'events_set_updated_at'
--     AND NOT tgisinternal;
--
-- RLS notu: SELECT politikaları kolon bazlı değildir; anon (site) okuması
-- mevcut politikalarla aynen çalışır. Yazma hâlâ admin (authenticated) ve
-- service-role üzerinden; yeni politika GEREKMEZ.

-- ----------------------------------------------------------------------------
-- ROLLBACK (gerekirse)
--   Kaybedilen tek şey: website_visibility değerleri (geçiş sonrası admin
--   panelinden yapılan per-etkinlik kararları) + default + constraint.
--   Başka hiçbir veri etkilenmez. Site kodu kolonu bulamayacağı için eski
--   davranışa (visibility filtresine) otomatik döner.
-- ----------------------------------------------------------------------------
-- ALTER TABLE public.events DROP CONSTRAINT events_website_visibility_check;
-- ALTER TABLE public.events DROP COLUMN website_visibility;
