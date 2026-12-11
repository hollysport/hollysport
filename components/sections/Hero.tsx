"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Heart } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";

const containerVariants = {
    hidden: {},
    visible: {
        transition: {
            delayChildren: 0.15,
            staggerChildren: 0.12,
        },
    },
};

const itemVariants = {
    hidden: {
        opacity: 0,
        y: 28,
    },
    visible: {
        opacity: 1,
        y: 0,
        transition: {
            duration: 0.7,
            ease: [0.22, 1, 0.36, 1] as const,
        },
    },
};

export default function Hero() {
    const shouldReduceMotion = useReducedMotion();

    return (
        <section className="relative flex min-h-[100svh] items-end overflow-hidden bg-ink">
            <motion.div
                aria-hidden="true"
                initial={
                    shouldReduceMotion
                        ? false
                        : {
                            opacity: 0,
                            scale: 1.09,
                        }
                }
                animate={{
                    opacity: 1,
                    scale: 1.03,
                }}
                transition={{
                    duration: 1.4,
                    ease: [0.22, 1, 0.36, 1],
                }}
                className="absolute inset-0 will-change-transform"
            >
                <Image
                    src="/images/hero-background-v2.jpg"
                    alt=""
                    fill
                    priority
                    sizes="100vw"
                    className="object-cover object-center"
                />
            </motion.div>

            <div
                aria-hidden="true"
                className="absolute inset-0 bg-black/35"
            />

            <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/55 to-black/15"
            />

            <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black via-black/30 to-black/15"
            />

            <motion.div
                aria-hidden="true"
                initial={shouldReduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 1.2, delay: 0.3 }}
                className="absolute inset-0 bg-[radial-gradient(circle_at_75%_35%,rgba(39,214,107,0.16),transparent_35%)]"
            />

            <motion.div
                variants={containerVariants}
                initial={shouldReduceMotion ? false : "hidden"}
                animate="visible"
                className="relative z-10 mx-auto w-full max-w-7xl px-6 pb-16 sm:pb-20 lg:px-8 lg:pb-24 [@media(max-height:560px)]:pt-28"
            >
                <motion.p
                    variants={itemVariants}
                    className="mb-5 text-sm font-bold uppercase tracking-[0.24em] text-[#27D66B]"
                >
                    Holly Sport Topluluğu
                </motion.p>

                <motion.h1
                    variants={itemVariants}
                    className="max-w-5xl text-5xl font-extrabold leading-[0.95] tracking-[-0.05em] text-white sm:text-6xl lg:text-8xl"
                >
                    Engelleri kaldırıyoruz.
                </motion.h1>

                <motion.p
                    variants={itemVariants}
                    className="mt-7 max-w-xl text-lg leading-8 text-white/70 sm:text-xl"
                >
                    Holly varsa engel yok! Sporu herkes için ulaşılabilir
                    hâle getiriyor, hareketin birleştirici gücüyle güçlü
                    bir topluluk oluşturuyoruz.
                </motion.p>

                <motion.div
                    variants={itemVariants}
                    className="mt-9 flex flex-col gap-3 sm:flex-row"
                >
                    <motion.div
                        whileTap={{
                            scale: 0.97,
                        }}
                        className="sm:inline-flex"
                    >
                        <Link
                            href="/destek-ol"
                            className="tap-scale inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#27D66B] px-7 py-3 text-sm font-bold text-ink transition duration-300 hover:-translate-y-0.5 hover:bg-[#1fc461] sm:w-auto"
                        >
                            <Heart
                                aria-hidden="true"
                                className="h-4.5 w-4.5 fill-current"
                            />

                            Destek Ol
                        </Link>
                    </motion.div>

                    <motion.div
                        whileTap={{
                            scale: 0.97,
                        }}
                        className="sm:inline-flex"
                    >
                        <Link
                            href="/join"
                            className="holly-arrow-button group inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-full border border-white bg-transparent px-7 py-3 text-sm font-bold text-white transition hover:border-white hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black sm:w-auto"
                        >
                            Topluluğa Katıl

                            <ArrowRight
                                aria-hidden="true"
                                strokeWidth={2.2}
                                className="holly-arrow-icon h-4.5 w-4.5 group-hover:translate-x-1"
                            />
                        </Link>
                    </motion.div>
                </motion.div>
            </motion.div>
        </section>
    );
}