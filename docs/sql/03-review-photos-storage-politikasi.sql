/*
 * GEÇERSİZ — 2026-10-22'DE YERİNE GEÇTİ: 04-anon-yazma-politikalari-kaldirma-plani.sql
 *
 * Neden: Bu dosyadaki Storage politika adı YER TUTUCUYDU. Gerçek ad
 * dashboard'dan alındı: "Public can upload review photos" (storage.objects).
 * Tüm kaldırma planı + korunacaklar + rollback tek dosyada:
 * docs/sql/04-anon-yazma-politikalari-kaldirma-plani.sql
 *
 * ÖNEMLI (04'te de geçerli): anon SELECT ve "Public can read approved
 * review photos" KORUNUR — imzalı URL üretimi buna bağlı. Henüz hiçbir
 * drop çalıştırılmadı.
 */
