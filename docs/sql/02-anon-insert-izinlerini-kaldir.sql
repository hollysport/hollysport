/*
 * GEÇERSİZ — 2026-10-22'DE YERİNE GEÇTİ: 04-anon-yazma-politikalari-kaldirma-plani.sql
 *
 * Neden: Bu dosyadaki politika adları YER TUTUCUYDU. Dashboard denetiminde
 * gerçek adlar alındı ve tüm plan tek dosyada toplandı:
 *   - community_reviews → "reviews_public_insert"
 *   - contact_questions → "questions_public_insert"
 *   - storage.objects   → "Public can upload review photos"
 * (event_registrations maddesi de 2026-10-22 talimatıyla plandan ÇIKARILDI:
 *  o politika değiştirilmeyecek.)
 *
 * Tek geçerli plan: docs/sql/04-anon-yazma-politikalari-kaldirma-plani.sql
 * Henüz hiçbir drop çalıştırılmadı.
 */
