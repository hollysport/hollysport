/*
 * `lib/supabase/admin.ts` stub'u — service-role client yerine
 * sahte istemci döndürür (canlı DB/Storage'a hiçbir istek yok).
 */
import { createFakeSupabase } from "./fake-db.mjs";

export function createAdminClient() {
    return createFakeSupabase();
}
