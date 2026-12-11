import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

type PostgrestLikeError = {
    code?: string | null;
    message?: string | null;
};

/*
 * 42703 (undefined_column) ve PGRST204 (şema önbelleğinde kolon yok) — kolon
 * henüz mevcut değilken dönen hatalar. website_visibility geçişinde kolonun
 * var olup olmadığından emin olunamayan her yerde güvenli geri dönüş için
 * kullanılır. `column` verilirse hata mesajındaki kolon adı da eşlenir.
 */
export function isMissingColumnError(
    error: PostgrestLikeError | null | undefined,
    column?: string,
): boolean {
    if (!error) {
        return false;
    }

    if (error.code === "42703" || error.code === "PGRST204") {
        return true;
    }

    return Boolean(
        column &&
            error.message &&
            error.message.includes(column),
    );
}

/*
 * İki bağımsız görünürlük alanı vardır (docs/sql/05-website-visibility-gecis.sql):
 *
 *   - `visibility`         : Mobil uygulamanın alanı ('public' | 'private'). Sitenin
 *                            listeleme kararı artık bu alana bağlı DEĞİLDİR; alan
 *                            yalnızca uygulamanın kendi davranışı içindir.
 *   - `website_visibility` : Web sitesinin bağımsız alanı. Sitenin gösterdiği
 *                            tek durum `website_visibility = 'public'`'tür.
 *
 * Dönen küme: siteden gizlenecek etkinlik kimlikleri.
 *
 * Geçiş sırası:
 *   1) SQL çalışır (kolon + backfill + default 'private').
 *   2) Site kodu deploy edilir.
 * Ters sırada da kırılmaz: `website_visibility` kolonu yoksa (42703) sorgu
 * uygulamanın `visibility = 'private'` alanına döner — geçiş öncesi site
 * davranışının aynısı. O kolon da yoksa hiçbir şey gizlenmez, site eskisi
 * gibi çalışır.
 */
export async function websiteHiddenEventIds(
    supabase: SupabaseClient<Database>,
): Promise<Set<string>> {
    const { data, error } = await supabase
        .from("events")
        .select("id")
        .eq("website_visibility", "private");

    if (!error) {
        return new Set((data ?? []).map((row) => row.id));
    }

    if (!isMissingColumnError(error, "website_visibility")) {
        console.error("websiteHiddenEventIds: okunamadı:", {
            message: error.message,
            code: error.code,
        });
        return new Set();
    }

    // `website_visibility` kolonu yok (42703/PGRST204; SQL 05 henüz
    // çalışmadı): eski davranış.
    const { data: legacyData, error: legacyError } = await supabase
        .from("events")
        .select("id")
        .eq("visibility", "private");

    if (legacyError) {
        if (!isMissingColumnError(legacyError, "visibility")) {
            console.error("websiteHiddenEventIds: eski alan okunamadı:", {
                message: legacyError.message,
                code: legacyError.code,
            });
        }
        return new Set();
    }

    return new Set((legacyData ?? []).map((row) => row.id));
}
