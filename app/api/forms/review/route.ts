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
 * Topluluk yorumu (`/reviews` → ReviewForm)
 *
 * Sıra (mevcut /api/forms/{support,dream,registration} deseniyle aynı):
 *   içerik boyutu → Origin/Host → multipart parse → honeypot →
 *   alan doğrulaması → fotoğraf doğrulaması (magic bytes) →
 *   Turnstile → rate limit → YÜKLEME → insert.
 *
 * FOTOĞRAF (2026-10-21 değişikliği):
 * - Eskiden istemci anon anahtarla `review-photos`'a yükleme
 *   yapıyordu; artık dosya SUNUCUYA multipart ile gelir, burada
 *   doğrulanır ve service-role ile aynı bucket'a yazılır.
 *   → Anonim Storage yazma iznine bağımlılık kalktı (politika
 *     değişikliği GEREKMİYOR; service-role RLS'i bypass eder).
 * - Yüklerken istemciden gelen dosya adı / path ASLA kullanılmaz:
 *   yol sunucuda `crypto.randomUUID()` + magic bytes'tan türetilen
 *   uzantıyla üretilir.
 * - Güvenilir MIME türüne tek başına güvenilmez: bayrak bayrağı
 *   (magic bytes) doğrulanır; SVG vb. tüm diğer türler reddedilir.
 * - Yükleme EN SON aşamada (Turnstile + rate limit sonrası) yapılır;
 *   kayıt başarısız olursa yüklenen dosya derhal silinir → yetim
 *   fotoğraf kalmaz.
 *
 * İZİN VERİLEN BİÇİMLER: JPG (JPEG), PNG, WebP — 1 MB sınırı.
 */

const BUCKET = "review-photos";

/* multipart: ~1 MB fotoğraf + alanlar + sarmalayıcı */
const MAX_REQUEST_BYTES = 1_500_000;
/* istemci ile aynı fotoğraf üst sınırı */
const MAX_PHOTO_BYTES = 1024 * 1024;

const allowedMembershipDurations = [
    "1 aydan kısa süredir",
    "1–3 aydır",
    "3–6 aydır",
    "6–12 aydır",
    "1 yıldır",
    "2 yıldır",
    "3 yıldır",
    "4 yıldır",
    "5 yıl ve üzeri",
] as const;

type DetectedImage = {
    mime: string;
    extension: string;
};

/*
 * Magic bytes tespiti — dosyanın İÇERİĞİNE bakılır,
 * istemcinin bildirdiği `Content-Type` / dosya adına değil.
 */
function detectImageType(bytes: Uint8Array): DetectedImage | null {
    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
    ) {
        return { mime: "image/png", extension: "png" };
    }

    // JPEG: FF D8 FF
    if (
        bytes.length >= 3 &&
        bytes[0] === 0xff &&
        bytes[1] === 0xd8 &&
        bytes[2] === 0xff
    ) {
        return { mime: "image/jpeg", extension: "jpg" };
    }

    // WebP: "RIFF" .... "WEBP"
    if (
        bytes.length >= 12 &&
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
    ) {
        return { mime: "image/webp", extension: "webp" };
    }

    return null;
}

/*
 * SVG / HTML / XML tabanlı dosyalar (XSS vektörü) açıkça
 * reddedilir — magic bytes kontrolü zaten reddeder; bu ek
 * kontrol hata mesajını netleştirir.
 */
function looksLikeXmlSvg(bytes: Uint8Array) {
    const head = Buffer.from(bytes.subarray(0, 512))
        .toString("latin1")
        .toLowerCase();

    return (
        head.includes("<svg") ||
        head.includes("<?xml") ||
        head.includes("<!doctype svg") ||
        head.includes("<html")
    );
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

function jsonError(
    status: number,
    message: string,
    field?: string,
) {
    return NextResponse.json(
        field
            ? { success: false, field, message }
            : { success: false, message },
        { status },
    );
}

const SUCCESS_MESSAGE =
    "Görüşün incelemeye gönderildi. Admin onayından sonra yayınlanacaktır.";

export async function POST(request: Request) {
    try {
        const contentLength = Number(
            request.headers.get("content-length") ?? "0",
        );

        if (contentLength > MAX_REQUEST_BYTES) {
            return jsonError(
                413,
                "Gönderilen veri çok büyük.",
            );
        }

        if (!validateRequestOrigin(request)) {
            return jsonError(403, "Geçersiz form isteği.");
        }

        let form: FormData;

        try {
            form = await request.formData();
        } catch {
            return jsonError(
                400,
                "Form bilgileri okunamadı.",
            );
        }

        const getText = (key: string) => {
            const value = form.get(key);
            return typeof value === "string"
                ? value.trim()
                : "";
        };

        const fullName = getText("fullName");
        const membershipDuration = getText(
            "membershipDuration",
        );
        const comment = getText("comment");
        const consent = getText("consent");
        const turnstileToken = getText("turnstileToken");

        /*
         * Bot tuzağı: bu alan kullanıcı arayüzünde yok.
         * Doldurulan botlara sahte başarı cevabı verilir,
         * fotoğraf yüklenmez ve kayıt yapılmaz.
         */
        const website = getText("website");

        if (website) {
            return NextResponse.json({
                success: true,
                message: SUCCESS_MESSAGE,
            });
        }

        if (fullName.length < 2 || fullName.length > 100) {
            return jsonError(
                400,
                "Ad soyad 2 ile 100 karakter arasında olmalıdır.",
                "fullName",
            );
        }

        const ratingValue = Number(getText("rating"));
        const rating = Math.round(ratingValue);

        if (
            !Number.isFinite(ratingValue) ||
            !Number.isInteger(rating) ||
            rating < 1 ||
            rating > 5
        ) {
            return jsonError(
                400,
                "Lütfen 1 ile 5 arasında bir puan seç.",
                "rating",
            );
        }

        if (
            !allowedMembershipDurations.includes(
                membershipDuration as (typeof allowedMembershipDurations)[number],
            )
        ) {
            return jsonError(
                400,
                "Lütfen ne zamandır üye olduğunu seç.",
                "membershipDuration",
            );
        }

        if (
            comment.length < 10 ||
            comment.length > 1000
        ) {
            return jsonError(
                400,
                "Görüşün 10 ile 1000 karakter arasında olmalıdır.",
                "comment",
            );
        }

        /*
         * Yayın onayı GERÇEKTEN kutucuğu işaretleyen
         * kullanıcıdan gelir; işaretlenmediyse `true` yazılmaz.
         */
        if (consent !== "true") {
            return jsonError(
                400,
                "Yayınlama ve veri işleme onayını vermelisin.",
                "consent",
            );
        }

        /* ---------------- Fotoğraf (opsiyonel) ---------------- */

        let photoBytes: Uint8Array | null = null;
        let photoExtension: string | null = null;
        let photoMime: string | null = null;

        const photoValue = form.get("photo");

        if (
            photoValue !== null &&
            photoValue !== undefined &&
            photoValue !== ""
        ) {
            if (
                typeof photoValue === "string" ||
                typeof (photoValue as File).arrayBuffer !==
                    "function"
            ) {
                return jsonError(
                    400,
                    "Geçersiz dosya yükleme biçimi.",
                    "photo",
                );
            }

            const file = photoValue as File;

            if (file.size <= 0) {
                return jsonError(
                    400,
                    "Seçilen dosya boş.",
                    "photo",
                );
            }

            if (file.size > MAX_PHOTO_BYTES) {
                return jsonError(
                    400,
                    "Fotoğraf boyutu en fazla 1 MB olabilir.",
                    "photo",
                );
            }

            const buffer = new Uint8Array(
                await file.arrayBuffer(),
            );

            const detected = detectImageType(buffer);

            if (!detected) {
                const message = looksLikeXmlSvg(buffer)
                    ? "Bu dosya türü desteklenmiyor. JPG, PNG veya WEBP seç."
                    : "Dosya içeriği JPG, PNG veya WEBP olarak tanınmadı.";

                return jsonError(400, message, "photo");
            }

            /*
             * Bildirilen Content-Type gerçek içerikle
             * çelişiyorsa reddet (poliglöt / sahte başlık
             * istismarına karşı).
             */
            const declaredType = (
                file.type ?? ""
            ).toLowerCase();

            if (
                declaredType &&
                declaredType !== detected.mime
            ) {
                return jsonError(
                    400,
                    "Dosya türü bilgisi içeriğiyle uyuşmuyor. Fotoğrafı yeniden seç.",
                    "photo",
                );
            }

            photoBytes = buffer;
            photoExtension = detected.extension;
            photoMime = detected.mime;
        }

        /* ---------------- Turnstile ---------------- */

        if (!turnstileToken) {
            return jsonError(
                400,
                "Lütfen güvenlik doğrulamasını tamamla.",
                "turnstile",
            );
        }

        const ipAddress = getClientIp(request);

        const turnstileResult =
            await verifyTurnstileToken({
                token: turnstileToken,
                ipAddress,
                expectedAction: "review_form",
            });

        if (!turnstileResult.success) {
            console.error(
                "Görüş formu Turnstile hatası:",
                turnstileResult.errors,
            );

            return jsonError(
                400,
                "Güvenlik doğrulaması başarısız oldu. Sayfayı yenileyip tekrar dene.",
                "turnstile",
            );
        }

        const rateLimitAllowed =
            await checkFormRateLimit({
                request,
                formKey: "review_form",
                limit: 3,
                windowSeconds: 600,
            });

        if (!rateLimitAllowed) {
            return jsonError(
                429,
                "Çok fazla görüş gönderdin. 10 dakika sonra tekrar dene.",
            );
        }

        /* ---------------- Yükleme + kayıt ---------------- */

        const supabase = createAdminClient();

        /*
         * Yol TAMAMEN sunucuda üretilir: istemcinin gönderdiği
         * dosya adı / path değeri kullanılmaz.
         */
        const photoPath = photoBytes
            ? `${crypto.randomUUID()}.${photoExtension}`
            : null;

        if (photoBytes && photoPath && photoMime) {
            const { error: uploadError } =
                await supabase.storage
                    .from(BUCKET)
                    .upload(photoPath, photoBytes, {
                        cacheControl: "3600",
                        upsert: false,
                        contentType: photoMime,
                    });

            if (uploadError) {
                console.error(
                    "Görüş formu fotoğraf yükleme hatası:",
                    {
                        message: uploadError.message,
                        statusCode: uploadError.statusCode,
                    },
                );

                return jsonError(
                    500,
                    "Fotoğraf yüklenemedi. Lütfen tekrar dene.",
                    "photo",
                );
            }
        }

        const { error } = await supabase
            .from("community_reviews")
            .insert({
                full_name: fullName,
                rating,
                membership_duration: membershipDuration,
                comment,
                photo_path: photoPath,
                consent: true,
                status: "pending",
                approved_at: null,
            });

        if (error) {
            /*
             * Kayıt başarısız → az önce yüklenen fotoğraf
             * yetim kalmasın diye geri alınır (best-effort;
             * temizlik hatası yalnızca loglanır, yanıt
             * kullanıcıyı bloklamaz).
             */
            if (photoPath) {
                const { error: removeError } =
                    await supabase.storage
                        .from(BUCKET)
                        .remove([photoPath]);

                if (removeError) {
                    console.error(
                        "Görüş formu yetim fotoğraf temizliği başarısız:",
                        {
                            message: removeError.message,
                        },
                    );
                } else {
                    console.warn(
                        "Görüş formu: kayıt hatası nedeniyle yüklenen fotoğraf silindi.",
                    );
                }
            }

            console.error("Görüş formu kayıt hatası:", {
                message: error.message,
                code: error.code,
                details: redactDbErrorText(error.details),
                hint: redactDbErrorText(error.hint),
            });

            return jsonError(
                500,
                "Görüşün şu anda kaydedilemedi. Lütfen tekrar dene.",
            );
        }

        return NextResponse.json({
            success: true,
            message: SUCCESS_MESSAGE,
        });
    } catch (error) {
        console.error(
            "Görüş formu beklenmeyen hata:",
            error,
        );

        return jsonError(
            500,
            "Beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar dene.",
        );
    }
}
