import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/lib/supabase/database.types";

/*
 * Site ve mobil uygulama aynı veritabanını ve aynı hesabı kullanır.
 * Profil sayfası, uygulamada biriken bilgileri (kullanıcı adı, puan,
 * aylık sıra, rozet vitrini) salt okunur özet olarak gösterir; puan ve
 * rozet uygulamada kazanılır, düzenleme uygulamada yapılır.
 *
 * Uygulamanın göçleri canlıya uygulanmadan önce sütunlar/fonksiyonlar
 * yoktur: o zaman özet null döner ve kart hiç gösterilmez.
 */
export type AppSummary = {
    username: string | null;
    bio: string | null;
    balance: number;
    monthPoints: number;
    monthRank: number | null;
    badgeCount: number;
    showcase: string[];
};

type BadgeDef = { id: string; name: string };
type BadgeItem = { badge_id: string; level: number; showcase_pos: number | null };

export async function loadAppSummary(
    supabase: SupabaseClient<Database>,
    userId: string,
): Promise<AppSummary | null> {
    const [profileRes, pointsRes, badgesRes] = await Promise.all([
        supabase.from("profiles").select("username, bio").eq("id", userId).maybeSingle(),
        supabase.rpc("my_points"),
        supabase.rpc("my_badges"),
    ]);

    // Uygulama verisi yok (göç uygulanmamış ya da kişi uygulamayı hiç kullanmamış).
    if (pointsRes.error || !pointsRes.data) {
        if (pointsRes.error && pointsRes.error.code !== "PGRST202") {
            console.error("loadAppSummary: my_points okunamadı:", {
                message: pointsRes.error.message,
                code: pointsRes.error.code,
            });
        }
        return null;
    }

    const points = pointsRes.data as {
        balance?: number;
        month_points?: number;
        month_rank?: number | null;
    };
    const bundle = (badgesRes.error ? null : badgesRes.data) as {
        defs?: BadgeDef[];
        items?: BadgeItem[];
    } | null;
    const names = new Map((bundle?.defs ?? []).map((d) => [d.id, d.name]));
    const earned = (bundle?.items ?? []).filter((b) => b.level >= 1);
    const showcase = earned
        .filter((b) => b.showcase_pos)
        .sort((a, b) => (a.showcase_pos ?? 9) - (b.showcase_pos ?? 9))
        .map((b) => names.get(b.badge_id) ?? b.badge_id);

    return {
        username: profileRes.error ? null : profileRes.data?.username ?? null,
        bio: profileRes.error ? null : profileRes.data?.bio ?? null,
        balance: Number(points.balance ?? 0),
        monthPoints: Number(points.month_points ?? 0),
        monthRank: points.month_rank ?? null,
        badgeCount: earned.length,
        showcase,
    };
}
