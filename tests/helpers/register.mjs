import { register } from "node:module";

/*
 * Test süreci için modül çözümleme katmanı:
 * - `@/` proje kök kısayolu (tsconfig alias'ının karşılığı)
 * - `server-only` → boş stub (Next dışı düz Node'da normalde fırlatır)
 * - harici bağımlılıklar (Turnstile, rate-limit, Supabase admin/server,
 *   next/headers|cache|navigation) → gözlemlenebilir sahte modüller
 *
 * Böylece testler TAMAMEN yerel çalışır: canlı Supabase'ye,
 * Cloudflare'e ve Storage'a hiçbir istek/gönderim yapılmaz.
 */
register("./loader.mjs", import.meta.url);
