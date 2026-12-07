# CSP Kaynak Envanteri ve Uygulama Planı

_Tarih: 2026-10-21 — Denetim sonrası güvenlik çalışması_

## Özet karar

`next.config.ts`'e **hiçbir CSP başlığı eklenmedi**. Sebebi:

1. Doğrulanabilir, eksiksiz bir politika çıkarılamadı (aşağıdaki
   belirsizlikler).
2. Gerçek bir raporlama endpoint'i (`report-uri`/`report-to`) yok;
   **sahte endpoint oluşturulmadı**. Report-only politika rapor göndermeden
   çalışırsa değeri yalnızca tarayıcı konsoludur.

Güvenlik başlıkları (Group 4) zaten uygulandı: `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`,
`X-Permitted-Cross-Domain-Policies`, `poweredByHeader: false`.
HSTS eklenmedi (Vercel `max-age=63072000` gönderiyor, canlı HEAD ile doğrulandı).

## Envanter (kod üzerinden doğrulandı)

| Directive      | Kaynak                                                                                     | Kanıt                                                                                    |
| -------------- | ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| `script-src`   | self + `https://challenges.cloudflare.com` (Turnstile `api.js?render=explicit`)             | `components/security/TurnstileWidget.tsx:185` (`next/script`, afterInteractive)          |
| `script-src`   | Next.js satır içi script'ler (her sayfada inline bootstrap + nonce'suz)                     | Next App Router davranışı; `dangerouslySetInnerHTML` KULLANILMIYOR (grep: 0 sonuç)        |
| `frame-src`    | `https://challenges.cloudflare.com` (Turnstile challenge iframe'i)                          | Turnstile widget render                                                                  |
| `connect-src`  | self + `https://*.supabase.co` (auth/rest/storage) + `https://challenges.cloudflare.com`    | `lib/supabase/*`, widget challenge akışı                                                 |
| `img-src`      | self + `https://*.supabase.co` (`event-media` public URL) + `blob:` (önizleme)              | `next.config.ts` remotePatterns; `ReviewForm.tsx:90` `URL.createObjectURL`               |
| `font-src`     | self (Manrope `next/font/google` build sırasında self-host edilir)                          | `app/layout.tsx:2` — runtime'da fonts.googleapis'a istek YOK                             |
| `style-src`    | self + `'unsafe-inline'` (Tailwind + framer-motion inline `style`)                          | `framer-motion` `style` prop'ları                                                        |
| `worker-src`   | self (Next.js chunk worker'ları)                                                            | Next 16 varsayılan davranış                                                              |
| `media-src`    | self                                                                                        | Kayıtta medya embed yok                                                                  |

**Bulunmayanlar (grep ile doğrulandı):** analytics, pixel, ödeme/iFrame,
harici font/CDN, `<iframe>` (Turnstile hariç), `getUserMedia`, `capture`,
`eval`, harici Worker.

## Belirsizlikler (neden uygulanmadı)

1. **Nonce gereksinimi:** Next.js App Router satır içi script'leri nonce
   olmadan `'unsafe-inline'` gerektirir; nonce ise `proxy.ts` +
   `headers()` entegrasyonu ve her yanıt için benzersiz değer demektir.
   `proxy.ts` değişikliği auth akışına dokunduğu için yetki gerektirir.
2. **`style-src`:** `'unsafe-inline'` bırakılmazsa framer-motion animasyonları
   kırılır (tasarım değişikliği riski). `style-src-attr` ayırma yöntemi
   denenmedi.
3. **`connect-src`:** Turbopack HMR (dev) kendi kaynağını kullanır;
   report-only politika dev ortamında gürültü yaratır.
4. **Raporlama:** `report-to`/`report-uri` için gerçek bir endpoint yok.

## Uygulanacak politika (taslak — onay bekliyor)

Endpoint hazır olduğunda `Content-Security-Policy-Report-Only` olarak
`next.config.ts` headers'ına eklenecek. Nonce SANSİNAL çalıştırma modu
proxy'ye taşınacak:

```
Content-Security-Policy-Report-Only:
  default-src 'self';
  script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com;
  style-src 'self' 'unsafe-inline';
  img-src 'self' blob: data: https://*.supabase.co;
  font-src 'self';
  connect-src 'self' https://*.supabase.co https://challenges.cloudflare.com;
  frame-src https://challenges.cloudflare.com;
  worker-src 'self' blob:;
  object-src 'none';
  base-uri 'self';
  form-action 'self';
  report-uri /api/csp-report
```

`'unsafe-inline'` script source'u bilinçli geçici tavizdir (Next satır içi
script'leri); nonce'a geçiş bu tavizi kaldırır.

## Test planı (uygulama öncesi)

1. Endpoint: `/api/csp-report` POST kabul eder, yalnızca JSON `report`
   alanı loglar; log'a `document-uri` + `blocked-uri` dışında veri yazılmaz.
   (Şu an bu endpoint YOK.)
2. `report-only` başlığını ekle; staging'de 30 dk çalıştır; raporları say.
3. Sayfaları tek tek tara: `/`, `/events`, `/gallery`, `/reviews`,
   `/contact`, `/join`, `/destek-ol`, `/bir-hayalim-var`, `/admin/login`,
   `/admin` (girişli) — konsolda **hiçbir** violation olmamalı.
4. Turnstile'ın 4 formda gerçekten çalıştığını doğrula (kayıt başarıyla
   gitmeli).
5. Kırıcı kaynak çıkarsa: ya `script-src-attr`/`style-src-attr` ayır,
   ya da o kaynağı açıkça ekle — asla körlemesine `'unsafe-inline'`
   kaldırmaya geçme.
6. Rapor sayısı 0'a indikten sonra **enforcing**'e geçişi ayrı görevde
   değerlendir; enforcing'i ben uygulamam, sen onaylarsın.

## Yapılması gerekenler (sırasıyla)

- [ ] Raporlama endpoint'i tasarla (kendi kararın; sahte yok).
- [ ] Bu taslağı `next.config.ts`'e **report-only** olarak ekle (onayınla).
- [ ] 30 dk gözlem → raporları değerlendir → politikayı daralt.
- [ ] Nonce altyapısı (`proxy.ts`) için ayrı yetki/al görevi.
