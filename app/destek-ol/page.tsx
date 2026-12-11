import type { Metadata } from "next";
import Link from "next/link";

import Navbar from "@/components/layout/navbar";
import Footer from "@/components/layout/footer";
import SupportForm from "@/components/support/SupportForm";

export const metadata: Metadata = {
    title: "Destek Ol | Holly Sport",
    description:
        "Holly Sport topluluğuna gönüllü, kurumsal veya bireysel destek ver.",
};

export default function SupportPage() {
    return (
        <>
            <Navbar />

            <main className="min-h-screen bg-shell">
                <section className="bg-white py-20 text-ink sm:py-24">
                    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                        <p className="text-sm font-semibold uppercase tracking-[0.25em] text-orange-700">
                            Holly Sport’a Destek Ol
                        </p>

                        <h1 className="mt-4 max-w-4xl text-4xl font-bold tracking-tight sm:text-6xl">
                            Birlikte daha güçlü bir spor topluluğu
                            oluşturalım.
                        </h1>

                        <p className="mt-6 max-w-2xl text-base leading-7 text-ink-soft sm:text-lg">
                            Gönüllü emeğin, uzmanlığın, ekipmanın veya
                            kurumsal desteğinle Holly Sport’un daha
                            fazla insana ulaşmasına katkı
                            sağlayabilirsin.
                        </p>

                        <div className="mt-12 max-w-3xl rounded-3xl border border-line bg-shell p-6 sm:p-9">
                            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl">
                                Bir kahve de senden olsun! ☕
                            </h2>

                            <div className="mt-5 space-y-4 text-base leading-7 text-ink-soft">
                                <p>
                                    Holly Sport, hiçbir kurum veya
                                    kuruluşa bağlı olmayan, gönüllülük
                                    esasıyla yürütülen bağımsız bir spor
                                    topluluğudur.
                                </p>

                                <p>
                                    Topluluğumuzun tek destekçileri yine
                                    bizleriz. Holly Sport’un
                                    sürdürülebilirliğine katkı sağlamak
                                    ve daha fazla gence yeni imkanlar
                                    sunabilmek için bize bir kahve
                                    ısmarlayabilirsin. ☕
                                </p>
                            </div>

                            <p className="mt-6 text-sm leading-6 text-ink/70">
                                Kahve davetini iletmek veya destek
                                hakkında konuşmak için{" "}
                                <Link
                                    href="/contact"
                                    className="font-semibold text-orange-700 underline-offset-4 transition hover:underline"
                                >
                                    iletişim sayfasından
                                </Link>{" "}
                                bize ulaşabilirsin.
                            </p>
                        </div>
                    </div>
                </section>

                <section className="py-16 sm:py-20">
                    <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-[0.7fr_1.3fr] lg:px-8">
                        <div>
                            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-orange-700">
                                Destek Başvurusu
                            </p>

                            <h2 className="mt-3 text-3xl font-bold text-ink">
                                Sana uygun destek türünü seç.
                            </h2>

                            <p className="mt-5 leading-7 text-ink-soft">
                                Başvurun gönderildikten sonra Holly
                                Sport ekibi bilgilerini inceleyecek ve
                                seninle iletişime geçecek.
                            </p>
                        </div>

                        <SupportForm />
                    </div>
                </section>
            </main>

            <Footer />
        </>
    );
}