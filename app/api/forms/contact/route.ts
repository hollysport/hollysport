import { NextResponse } from "next/server";

import {
    checkFormRateLimit,
    getClientIp,
} from "@/lib/security/form-rate-limit";
import { verifyTurnstileToken } from "@/lib/security/turnstile";
import { redactDbErrorText } from "@/lib/security/log-redact";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

/*
 * İletişim formu (`/contact` → QuestionForm)
 *
 * Eski akış: istemci doğrudan `contact_questions` tablosuna
 * anon insert atıyordu (Turnstile, origin ve rate-limit yok).
 *
 * Yeni akış: içerik boyutu → Origin/Host → JSON → honeypot →
 * alan doğrulaması → Turnstile → rate limit → service-role
 * insert. Mevcut /api/forms/{support,dream,registration}
 * deseniyle birebir aynı sıra.
 */

const allowedCategories = [
    "general",
    "event",
    "membership",
    "volunteer",
    "support",
    "corporate",
    "other",
] as const;

type ContactFormPayload = {
    fullName?: unknown;
    email?: unknown;
    phone?: unknown;
    category?: unknown;
    subject?: unknown;
    question?: unknown;
    kvkkAccepted?: unknown;
    turnstileToken?: unknown;
    /* Honeypot — normal kullanıcıda görünmez */
    website?: unknown;
};

function getText(value: unknown) {
    return typeof value === "string" ? value.trim() : "";
}

function isValidEmail(email: string) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function normalizeTurkishPhone(phone: string) {
    const digits = phone.replace(/\D/g, "");

    let localNumber = digits;

    if (localNumber.startsWith("90")) {
        localNumber = localNumber.slice(2);
    }

    if (localNumber.startsWith("0")) {
        localNumber = localNumber.slice(1);
    }

    if (!/^5\d{9}$/.test(localNumber)) {
        return null;
    }

    return `+90${localNumber}`;
}

function validateRequestOrigin(request: Request) {
    const origin = request.headers.get("origin");
    const requestHost = request.headers.get("host");

    if (!origin || !requestHost) {
        return true;
    }

    try {
        return new URL(origin).host === requestHost;
    } catch {
        return false;
    }
}

export async function POST(request: Request) {
    try {
        const contentLength = Number(
            request.headers.get("content-length") ?? "0",
        );

        if (contentLength > 20_000) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Gönderilen veri çok büyük.",
                },
                {
                    status: 413,
                },
            );
        }

        if (!validateRequestOrigin(request)) {
            return NextResponse.json(
                {
                    success: false,
                    message: "Geçersiz form isteği.",
                },
                {
                    status: 403,
                },
            );
        }

        let body: ContactFormPayload;

        try {
            body =
                (await request.json()) as ContactFormPayload;
        } catch {
            return NextResponse.json(
                {
                    success: false,
                    message: "Form bilgileri okunamadı.",
                },
                {
                    status: 400,
                },
            );
        }

        const fullName = getText(body.fullName);
        const email = getText(body.email).toLowerCase();
        const phone = getText(body.phone);
        const category = getText(body.category);
        const subject = getText(body.subject);
        const question = getText(body.question);
        const turnstileToken = getText(
            body.turnstileToken,
        );

        /*
         * Bot tuzağı: bu alan kullanıcı arayüzünde yok.
         * Doldurulan botlara sahte başarı cevabı verilir,
         * kayıt yapılmaz.
         */
        const website = getText(body.website);

        if (website) {
            return NextResponse.json({
                success: true,
                message:
                    "Sorun başarıyla gönderildi. Holly Sport ekibi seninle iletişime geçecek.",
            });
        }

        if (fullName.length < 3 || fullName.length > 100) {
            return NextResponse.json(
                {
                    success: false,
                    field: "fullName",
                    message:
                        "Ad soyad en az 3 karakter olmalıdır.",
                },
                {
                    status: 400,
                },
            );
        }

        if (email.length > 160 || !isValidEmail(email)) {
            return NextResponse.json(
                {
                    success: false,
                    field: "email",
                    message:
                        "Geçerli bir e-posta adresi gir.",
                },
                {
                    status: 400,
                },
            );
        }

        let normalizedPhone: string | null = null;

        if (phone) {
            normalizedPhone = normalizeTurkishPhone(phone);

            if (!normalizedPhone) {
                return NextResponse.json(
                    {
                        success: false,
                        field: "phone",
                        message:
                            "Telefon numarasını 05XX XXX XX XX formatında gir.",
                    },
                    {
                        status: 400,
                    },
                );
            }
        }

        if (
            !allowedCategories.includes(
                category as (typeof allowedCategories)[number],
            )
        ) {
            return NextResponse.json(
                {
                    success: false,
                    field: "category",
                    message: "Geçerli bir konu seç.",
                },
                {
                    status: 400,
                },
            );
        }

        if (subject.length < 3 || subject.length > 150) {
            return NextResponse.json(
                {
                    success: false,
                    field: "subject",
                    message:
                        "Başlık 3 ile 150 karakter arasında olmalıdır.",
                },
                {
                    status: 400,
                },
            );
        }

        if (
            question.length < 10 ||
            question.length > 2000
        ) {
            return NextResponse.json(
                {
                    success: false,
                    field: "question",
                    message:
                        "Soru 10 ile 2000 karakter arasında olmalıdır.",
                },
                {
                    status: 400,
                },
            );
        }

        if (body.kvkkAccepted !== true) {
            return NextResponse.json(
                {
                    success: false,
                    field: "kvkkAccepted",
                    message:
                        "KVKK Aydınlatma Metni’ni kabul etmelisin.",
                },
                {
                    status: 400,
                },
            );
        }

        if (!turnstileToken) {
            return NextResponse.json(
                {
                    success: false,
                    field: "turnstile",
                    message:
                        "Lütfen güvenlik doğrulamasını tamamla.",
                },
                {
                    status: 400,
                },
            );
        }

        const ipAddress = getClientIp(request);

        const turnstileResult =
            await verifyTurnstileToken({
                token: turnstileToken,
                ipAddress,
                expectedAction: "contact_form",
            });

        if (!turnstileResult.success) {
            console.error(
                "İletişim formu Turnstile hatası:",
                turnstileResult.errors,
            );

            return NextResponse.json(
                {
                    success: false,
                    field: "turnstile",
                    message:
                        "Güvenlik doğrulaması başarısız oldu. Sayfayı yenileyip tekrar dene.",
                },
                {
                    status: 400,
                },
            );
        }

        const rateLimitAllowed =
            await checkFormRateLimit({
                request,
                formKey: "contact_form",
                limit: 3,
                windowSeconds: 600,
            });

        if (!rateLimitAllowed) {
            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Çok fazla mesaj gönderdin. 10 dakika sonra tekrar dene.",
                },
                {
                    status: 429,
                },
            );
        }

        const supabase = createAdminClient();

        const { error } = await supabase
            .from("contact_questions")
            .insert({
                full_name: fullName,
                email,
                phone: normalizedPhone,
                category,
                subject,
                question,
                kvkk_accepted: true,
            });

        if (error) {
            /* Postgres `details` satır içeriği taşıyabilir → maskeleyerek logla */
            console.error("İletişim formu kayıt hatası:", {
                message: error.message,
                code: error.code,
                details: redactDbErrorText(error.details),
                hint: redactDbErrorText(error.hint),
            });

            return NextResponse.json(
                {
                    success: false,
                    message:
                        "Mesaj şu anda kaydedilemedi. Lütfen tekrar dene.",
                },
                {
                    status: 500,
                },
            );
        }

        return NextResponse.json({
            success: true,
            message:
                "Sorun başarıyla gönderildi. Holly Sport ekibi seninle iletişime geçecek.",
        });
    } catch (error) {
        console.error(
            "İletişim formu beklenmeyen hata:",
            error,
        );

        return NextResponse.json(
            {
                success: false,
                message:
                    "Beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar dene.",
            },
            {
                status: 500,
            },
        );
    }
}
