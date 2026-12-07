# Preview Entegrasyon Test Planı — 10 Kontrol

_Tarih: 2026-10-22 · Durum: **PLAN — HİÇBİR KONTROL ÇALIŞTIRILMADI**_
_Kurulum ön koşulu: `docs/security/preview-setup.md` (staging Supabase + Vercel Preview + Turnstile widget)_

> **Dürüstlük kuralı:** Aşağıdaki her satır **"ÇALIŞTIRILMADI"**. Yerel `npm test` (37/37) sahte stub'larladır; gerçek Supabase/Turnstile entegrasyonunu **kanıtlamaz** ve "yapıldı" olarak işaretlenmez. Bu tablo yalnızca hedef + beklenen sonuç + yazma etkisi tanımlar.

## Test verisi kuralları
- Ad: `Preview Test` · E-posta: `preview-test@example.com` · Telefon: `0500 000 00 00` — **gerçek kişi verisi ASLA**.
- Fotoğraf: kişisel içerik **olmayan** ≤1 MB JPG.
- Çıktı/logda **sır veya kişisel veri gösterme** (`SUPABASE_SECRET_KEY`, `TURNSTILE_SECRET_KEY`, `FORM_RATE_LIMIT_SALT`, gerçek kullanıcı verisi).

---

## Kontrol listesi

| # | Kontrol | Adım | Beklenen sonuç | DB / Storage yazar mı? | Durum |
|---|---|---|---|---|---|
| **C1** | Origin/Host reddi | `curl -X POST "$PREVIEW/api/forms/contact" -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{...geçerli alanlar...}'` (aynı test review için de) | **403** `{success:false, message:"Geçersiz istek."}` | **HAYIR** | **ÇALIŞTIRILMADI** |
| **C2** | Eksik alan + gerçek onay | (a) `fullName` boş gönder; (b) contact `kvkkAccepted:false`; (c) review `consent:false` | (a) **400** `field:"fullName"`; (b) **400** `field:"kvkkAccepted"`; (c) **400** `field:"consent"` — yanıtta e-posta/telefon geri yansımaz | **HAYIR** | **ÇALIŞTIRILMADI** |
| **C3** | Honeypot | Contact ve review'da gizli `website` alanını doldurup gönder | **200 sahte başarı**; **admin panelinde kayıt YOK**; review'da Storage'da dosya YOK | **HAYIR** | **ÇALIŞTIRILMADI** |
| **C4** | Eksik/geçersiz Turnstile | (a) token boş; (b) `turnstileToken=gecersiz-token` | **400** `field:"turnstile"`; **sıfır insert + sıfır yükleme** | **HAYIR** | **ÇALIŞTIRILMADI** |
| **C5** | Dosya biçimi/MIME/boyut reddi | (a) SVG içeriği `image/png` diye sun; (b) PNG baytları `image/jpeg` bildirimi; (c) >1 MB JPG | Her biri **400** `field:"photo"`; (a) mesajda "desteklenmiyor", (c) "1 MB"; **Storage'a hiçbir dosya gitmez** | **HAYIR** | **ÇALIŞTIRILMADI** |
| **C6** | Başarılı iletişim kaydı | `/contact` formunu doldur + gerçek staging widget token'ı + gönder | **200** `success:true`; → **admin → Sorular** listesinde görünür; `kvkk_accepted=true`, `status` DB varsayılanı (`pending`) | **EVET — `contact_questions` 1 satır** (yalnız staging) | **ÇALIŞTIRILMADI** |
| **C7** | Başarılı yorum + fotoğraf | `/reviews` yorum + küçük JPG + gerçek token + gönder | **200** `success:true`; → `community_reviews` 1 satır (`status:"pending"`, `consent:true`, `photo_path` = `UUID.jpg`) + `review-photos` 1 nesne | **EVET — 1 satır + 1 dosya** (yalnız staging) | **ÇALIŞTIRILMADI** |
| **C8** | Admin panelinde görünme | `/admin/login` → Sorular ve Görüşler listeleri | C6/C7 kayıtları **listede görünür**; fotoğraf admin tarafında **imzalı URL ile** açılır; onayla/ret/sil butonları çalışır (ret/sil → satır durumu değişir) | Okuma: **HAYIR**; ret/sil işlemi: **EVET (status/satır silme — staging)** | **ÇALIŞTIRILMADI** |
| **C9** | Rate limit + admin giriş sınırı | (a) aynı network'ten contact **4 hızlı geçerli gönderim**; (b) `/admin/login` 6× yanlış şifre; (c) sonra **doğru şifre** | (a) 4. gönderim **429** "10 dakika sonra"; (b) 6. giriş **rate-limited** mesajı; (c) giriş **başarılı** (fail-open/fail-closed bozulmadı) | (a) **EVET** — rate-limit RPC **audit satırı** (10 dk'da düşer); (b) **EVET** aynı; (c) oturum — DB satırı yok | **ÇALIŞTIRILMADI** |
| **C10** | İmzalı URL ile fotoğraf görüntüleme | Ana sayfa yorum bölümü + `/reviews` (önce C7; onaysız eski kayıt varsa onu da) | C7 fotoğrafı **imzalı URL ile görünür**; `status` ≠ `approved` olan **listede görünmez** (eski davranış bozulmadı); imzalı URL `token` parametresiyle, bucket `review-photos` | **HAYIR** (yalnız okuma) | **ÇALIŞTIRILMADI** |

## Sıralama (bağımlılık)
`C1 → C2 → C3 → C4 → C5` (yazmayanlar, önce bunlar) → `C6 → C7` (yazanlar, yalnız staging doğrulandıktan sonra) → `C8` (C6/C7 kayıtları görünmeli) → `C9` (paralel) → `C10` (C7 sonrası).

## Test sonrası temizlik (senin onayınla; ben veri silmem)
1. C6/C7/C8 kayıtlarını **admin panelinden** sil (C7 fotoğrafı admin silmeyle gider).
2. C9 audit satırları 10 dk'da kendiliğinden düşer.
3. Staging boş kalır → prod'a sıfır etki.

## Sonraki aşama sonrası (staging'de C1–C10 yeşilse)
`docs/sql/04-anon-yazma-politikalari-kaldirma-plani.sql` → §E sırası → sen B bölümünü çalıştırırsın (3 politika; **ben çalıştırmam**).
