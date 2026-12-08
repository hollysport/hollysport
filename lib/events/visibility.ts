import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/*
 * Site ve mobil uygulama aynı veritabanını kullanır: uygulamada açılan
 * etkinlik sitede de listelenir. Uygulamanın "özel etkinlik" seçeneği
 * (events.visibility = 'private') yalnız davetli/onaylı üyelere açıktır;
 * sitede listelenmez ve detay sayfası açılmaz.
 *
 * `visibility` sütunu uygulamanın göçüyle gelir. Göç canlıya uygulanmadan
 * önce sütun yoktur (sorgu 42703 döner): o zaman gizlenecek etkinlik de
 * yoktur, site eskisi gibi çalışır.
 */
export async function privateEventIds(
    supabase: SupabaseClient<Database>,
): Promise<Set<string>> {
    const { data, error } = await supabase
        .from("events")
        .select("id")
        .eq("visibility", "private");

    if (error) {
        if (error.code !== "42703") {
            console.error("privateEventIds: okunamadı:", {
                message: error.message,
                code: error.code,
            });
        }
        return new Set();
    }

    return new Set((data ?? []).map((row) => row.id));
}
