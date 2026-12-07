import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /*
   * `X-Powered-By: Next.js` sürüm bilgisi sızdırmasın.
   */
  poweredByHeader: false,

  /*
   * Uzak görsel optimizasyonu için izin verilen kaynaklar.
   *
   * Etkinlik kapakları ve etkinlik galerisi Supabase Storage'dan
   * geliyor (`event-media` bucket'ı, public URL). `next/image` bu
   * görselleri sunucu tarafında yeniden boyutlandırabilsin diye
   * alan adı burada açıkça listeleniyor; böylece devasa orijinaller
   * yerine gerçek render genişliğine göre varyant üretilir.
   */
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "ycxxopwtddzkmkjrwdii.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },

  /*
   * Temel yanıt başlıkları — davranış bozmayan, kanıtlanmış
   * başlıklar. Bilinçli olarak EKLENMEYENLER:
   *
   * - CSP: körlemesine eklenirse Next.js satır içi script'leri,
   *   Tailwind stilleri ve Turnstile iframe'i kırabilir. Kaynak
   *   envanteri çıkarıldı, nonce tabanlı CSP ayrı bir
   *   çalışmanın konusu (bkz. denetim raporu).
   * - Strict-Transport-Security: Vercel zaten
   *   `max-age=63072000` gönderiyor; ikinci başlık eklemek
   *   çakışma yaratır.
   * - camera/microphone Permissions-Policy: profil ve yorum
   *   formlarındaki fotoğraf seçimi (mobil dosya seçicide
   *   "Fotoğraf çek" seçeneği) risk alınmadan engellendi.
   */
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "X-Content-Type-Options",
            value: "nosniff",
          },
          {
            key: "X-Frame-Options",
            value: "SAMEORIGIN",
          },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value:
              "geolocation=(), payment=(), usb=(), accelerometer=(), gyroscope=(), magnetometer=()",
          },
          {
            key: "X-Permitted-Cross-Domain-Policies",
            value: "none",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
