import { Award, Smartphone, Star, Trophy } from "lucide-react";

import type { AppSummary } from "@/lib/auth/app-summary";

/*
 * Profil sayfasında uygulamadaki hesabın özeti (salt okunur). Site ve
 * uygulama aynı hesabı kullanır; puan ve rozet uygulamada kazanılır.
 * Tasarım: profil kartlarıyla aynı yüzey ve yeşil vurgu.
 */
export default function AppSummaryCard({ summary }: { summary: AppSummary }) {
    const stats = [
        { icon: Star, label: "Puan bakiyen", value: summary.balance.toLocaleString("tr-TR") },
        {
            icon: Trophy,
            label: "Bu ay",
            value: summary.monthRank ? `#${summary.monthRank} · ${summary.monthPoints} puan` : `${summary.monthPoints} puan`,
        },
        { icon: Award, label: "Rozet", value: String(summary.badgeCount) },
    ];

    return (
        <section className="mx-auto mb-6 max-w-5xl overflow-hidden rounded-3xl border border-line bg-shell">
            <div className="flex flex-wrap items-center gap-4 border-b border-line p-5 sm:p-7">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-[#27D66B]/30 bg-[#27D66B]/10 text-holly-ink">
                    <Smartphone className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                    <span className="text-xs font-semibold uppercase tracking-[0.25em] text-holly-ink">
                        Uygulamadaki hesabın
                    </span>
                    <h2 className="mt-1 truncate text-lg font-bold sm:text-xl">
                        {summary.username ? `@${summary.username}` : "Holly Sport uygulaması"}
                    </h2>
                    {summary.bio ? <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{summary.bio}</p> : null}
                </div>
            </div>

            <dl className="grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                {stats.map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex items-center gap-3 p-5 sm:p-6">
                        <Icon className="h-5 w-5 shrink-0 text-holly-ink" />
                        <div className="min-w-0">
                            <dt className="text-xs font-semibold uppercase tracking-[0.15em] text-ink-soft">{label}</dt>
                            <dd className="mt-0.5 truncate text-base font-bold">{value}</dd>
                        </div>
                    </div>
                ))}
            </dl>

            {summary.showcase.length > 0 ? (
                <div className="flex flex-wrap gap-2 border-t border-line p-5 sm:px-7">
                    {summary.showcase.map((name) => (
                        <span key={name} className="rounded-full border border-[#27D66B]/40 bg-[#27D66B]/10 px-3 py-1 text-xs font-semibold text-holly-ink">
                            {name}
                        </span>
                    ))}
                </div>
            ) : null}

            <p className="border-t border-line px-5 py-4 text-xs text-ink-soft sm:px-7">
                Site ve uygulama aynı hesabı kullanır. Puan, rozet ve etkinlik sohbetleri uygulamada; kullanıcı adını ve
                rozet vitrinini uygulamadan düzenlersin.
            </p>
        </section>
    );
}
