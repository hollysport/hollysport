"use client";

import { ChangeEvent, FormEvent, useState } from "react";
import {
    CheckCircle2,
    ImagePlus,
    Loader2,
    Star,
    X,
} from "lucide-react";

import TurnstileWidget from "@/components/security/TurnstileWidget";

type ApiResponse = {
    success?: boolean;
    message?: string;
    field?: string;
};

const membershipOptions = [
    "1 aydan kısa süredir",
    "1–3 aydır",
    "3–6 aydır",
    "6–12 aydır",
    "1 yıldır",
    "2 yıldır",
    "3 yıldır",
    "4 yıldır",
    "5 yıl ve üzeri",
];

const allowedImageTypes = [
    "image/jpeg",
    "image/png",
    "image/webp",
];

const maximumImageSize = 1024 * 1024;

export default function ReviewForm() {
    const [fullName, setFullName] = useState("");
    const [rating, setRating] = useState(0);
    const [hoveredRating, setHoveredRating] = useState(0);
    const [membershipDuration, setMembershipDuration] = useState("");
    const [comment, setComment] = useState("");
    const [photo, setPhoto] = useState<File | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [consent, setConsent] = useState(false);

    /* Bot tuzağı — kullanıcıya gösterilmez */
    const [website, setWebsite] = useState("");

    const [turnstileToken, setTurnstileToken] =
        useState<string | null>(null);
    const [turnstileResetKey, setTurnstileResetKey] =
        useState(0);

    const [isSubmitting, setIsSubmitting] = useState(false);
    const [successMessage, setSuccessMessage] = useState("");
    const [errorMessage, setErrorMessage] = useState("");

    function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
        const selectedFile = event.target.files?.[0];

        setErrorMessage("");

        if (!selectedFile) {
            return;
        }

        if (!allowedImageTypes.includes(selectedFile.type)) {
            event.target.value = "";
            setErrorMessage(
                "Fotoğraf JPG, PNG veya WEBP formatında olmalıdır.",
            );
            return;
        }

        if (selectedFile.size > maximumImageSize) {
            event.target.value = "";
            setErrorMessage("Fotoğraf boyutu en fazla 1 MB olabilir.");
            return;
        }

        if (photoPreview) {
            URL.revokeObjectURL(photoPreview);
        }

        setPhoto(selectedFile);
        setPhotoPreview(URL.createObjectURL(selectedFile));
    }

    function removePhoto() {
        if (photoPreview) {
            URL.revokeObjectURL(photoPreview);
        }

        setPhoto(null);
        setPhotoPreview(null);
    }

    function resetForm() {
        if (photoPreview) {
            URL.revokeObjectURL(photoPreview);
        }

        setFullName("");
        setRating(0);
        setHoveredRating(0);
        setMembershipDuration("");
        setComment("");
        setPhoto(null);
        setPhotoPreview(null);
        setConsent(false);
    }

    function resetTurnstile() {
        setTurnstileToken(null);
        setTurnstileResetKey((current) => current + 1);
    }

    async function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();

        setErrorMessage("");
        setSuccessMessage("");

        const cleanFullName = fullName.trim();
        const cleanComment = comment.trim();

        if (cleanFullName.length < 2) {
            setErrorMessage("Lütfen adını ve soyadını yaz.");
            return;
        }

        if (rating < 1 || rating > 5) {
            setErrorMessage("Lütfen 1 ile 5 arasında bir puan seç.");
            return;
        }

        if (!membershipDuration) {
            setErrorMessage("Lütfen ne zamandır üye olduğunu seç.");
            return;
        }

        if (cleanComment.length < 10) {
            setErrorMessage("Görüşün en az 10 karakter olmalıdır.");
            return;
        }

        if (cleanComment.length > 1000) {
            setErrorMessage("Görüşün en fazla 1000 karakter olabilir.");
            return;
        }

        if (!consent) {
            setErrorMessage(
                "Yayınlama ve veri işleme onayını vermelisin.",
            );
            return;
        }

        if (!turnstileToken) {
            setErrorMessage(
                "Lütfen güvenlik doğrulamasını tamamla.",
            );
            return;
        }

        setIsSubmitting(true);

        try {
            /*
             * Fotoğraf dâhil TÜM veri sunucuya multipart ile
             * gider; anon → Storage yüklemesi KALDIRILDI.
             * Yol, dosya doğrulaması ve Storage yazımı
             * sunucuda yapılır (bkz. app/api/forms/review).
             */
            const formData = new FormData();

            formData.append("fullName", cleanFullName);
            formData.append("rating", String(rating));
            formData.append(
                "membershipDuration",
                membershipDuration,
            );
            formData.append("comment", cleanComment);
            formData.append(
                "consent",
                consent ? "true" : "false",
            );
            formData.append(
                "turnstileToken",
                turnstileToken ?? "",
            );
            formData.append("website", website);

            if (photo) {
                formData.append("photo", photo);
            }

            const response = await fetch(
                "/api/forms/review",
                {
                    method: "POST",
                    body: formData,
                },
            );

            let result: ApiResponse;

            try {
                result =
                    (await response.json()) as ApiResponse;
            } catch {
                result = {
                    success: false,
                    message:
                        "Sunucudan geçerli bir yanıt alınamadı.",
                };
            }

            if (!response.ok || !result.success) {
                setErrorMessage(
                    result.message ??
                        "Görüş gönderilemedi. Lütfen birkaç dakika sonra tekrar dene.",
                );

                resetTurnstile();

                return;
            }

            resetForm();

            setSuccessMessage(
                result.message ??
                    "Görüşün incelemeye gönderildi. Admin onayından sonra yayınlanacaktır.",
            );

            resetTurnstile();
        } catch (error) {
            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Beklenmeyen bir hata oluştu.",
            );

            resetTurnstile();
        } finally {
            setIsSubmitting(false);
        }
    }

    return (
        <form
            onSubmit={handleSubmit}
            className="relative rounded-[2rem] border border-line bg-white p-6 sm:p-8"
        >
            {/*
              * Bot tuzağı (honeypot): gerçek kullanıcıda görünmez,
              * doldurulursa sunucu sahte başarı döner.
              */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute -left-[9999px] top-auto h-px w-px overflow-hidden"
            >
                <label htmlFor="review-website">
                    İnternet sitesi
                </label>

                <input
                    id="review-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={website}
                    onChange={(event) =>
                        setWebsite(event.target.value)
                    }
                />
            </div>

            <div>
                <p className="text-sm font-bold uppercase tracking-[0.22em] text-holly-ink">
                    Görüşünü paylaş
                </p>

                <h3 className="mt-3 text-2xl font-extrabold tracking-[-0.03em] text-ink sm:text-3xl">
                    Holly Sport deneyimini anlat.
                </h3>

                <p className="mt-3 text-sm leading-7 text-ink-soft">
                    Görüşün yayınlanmadan önce yönetim ekibi tarafından
                    incelenecektir.
                </p>
            </div>

            <div className="mt-8 grid gap-6">
                <div>
                    <label
                        htmlFor="review-full-name"
                        className="mb-2 block text-sm font-semibold text-ink"
                    >
                        Ad soyad
                    </label>

                    <input
                        id="review-full-name"
                        type="text"
                        value={fullName}
                        onChange={(event) =>
                            setFullName(event.target.value)
                        }
                        placeholder="Umut Küçük"
                        maxLength={80}
                        required
                        className="form-field min-h-13 w-full rounded-2xl border border-line bg-white px-4 outline-none transition focus:border-[#27D66B] focus:ring-4 focus:ring-[#27D66B]/15"
                    />
                </div>

                <div>
                    <span className="mb-3 block text-sm font-semibold text-ink">
                        Memnuniyet puanı
                    </span>

                    <div
                        className="flex items-center gap-2"
                        onMouseLeave={() => setHoveredRating(0)}
                    >
                        {[1, 2, 3, 4, 5].map((star) => {
                            const isActive =
                                star <= (hoveredRating || rating);

                            return (
                                <button
                                    key={star}
                                    type="button"
                                    onClick={() => setRating(star)}
                                    onMouseEnter={() =>
                                        setHoveredRating(star)
                                    }
                                    aria-label={`${star} yıldız`}
                                    className="rounded-lg p-1 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#27D66B]"
                                >
                                    <Star
                                        className={`h-8 w-8 transition ${isActive
                                                ? "fill-[#FFD54A] text-[#FFD54A]"
                                                : "text-ink-soft/40"
                                            }`}
                                    />
                                </button>
                            );
                        })}

                        <span className="ml-2 text-sm text-ink-soft">
                            {rating > 0
                                ? `${rating} / 5`
                                : "Puan seç"}
                        </span>
                    </div>
                </div>

                <div>
                    <label
                        htmlFor="review-membership-duration"
                        className="mb-2 block text-sm font-semibold text-ink"
                    >
                        Ne zamandır Holly Sport üyesisin?
                    </label>

                    <select
                        id="review-membership-duration"
                        value={membershipDuration}
                        onChange={(event) =>
                            setMembershipDuration(
                                event.target.value,
                            )
                        }
                        required
                        className="form-field min-h-13 w-full rounded-2xl border border-line bg-white px-4 outline-none transition focus:border-[#27D66B] focus:ring-4 focus:ring-[#27D66B]/15"
                    >
                        <option value="">
                            Üyelik süresini seç
                        </option>

                        {membershipOptions.map((option) => (
                            <option key={option} value={option}>
                                {option}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <div className="mb-2 flex items-center justify-between gap-4">
                        <label
                            htmlFor="review-comment"
                            className="block text-sm font-semibold text-ink"
                        >
                            Görüşün
                        </label>

                        <span className="text-xs text-ink-soft">
                            {comment.length}/1000
                        </span>
                    </div>

                    <textarea
                        id="review-comment"
                        value={comment}
                        onChange={(event) =>
                            setComment(event.target.value)
                        }
                        placeholder="Holly Sport ile yaşadığın deneyimi paylaş..."
                        minLength={10}
                        maxLength={1000}
                        rows={6}
                        required
                        className="form-field w-full resize-none rounded-2xl border border-line bg-white px-4 py-4 outline-none transition focus:border-[#27D66B] focus:ring-4 focus:ring-[#27D66B]/15"
                    />
                </div>

                <div>
                    <span className="mb-2 block text-sm font-semibold text-ink">
                        Fotoğraf
                        <span className="ml-2 font-normal text-ink-soft">
                            isteğe bağlı
                        </span>
                    </span>

                    {photoPreview ? (
                        <div className="relative h-32 w-32 overflow-hidden rounded-2xl border border-line">
                            <img
                                src={photoPreview}
                                alt="Seçilen profil fotoğrafı"
                                className="h-full w-full object-cover"
                            />

                            <button
                                type="button"
                                onClick={removePhoto}
                                aria-label="Fotoğrafı kaldır"
                                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-red-500"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                    ) : (
                        <label
                            htmlFor="review-photo"
                            className="flex min-h-32 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-shell px-5 text-center transition hover:border-[#27D66B]/60 hover:bg-[#27D66B]/5"
                        >
                            <ImagePlus className="h-7 w-7 text-holly-ink" />

                            <span className="mt-3 text-sm font-semibold text-ink">
                                Fotoğraf ekle
                            </span>

                            <span className="mt-1 text-xs text-ink-soft">
                                JPG, PNG veya WEBP · En fazla 1 MB
                            </span>
                        </label>
                    )}

                    <input
                        id="review-photo"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handlePhotoChange}
                        className="sr-only"
                    />
                </div>

                <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-line bg-shell p-4">
                    <input
                        type="checkbox"
                        checked={consent}
                        onChange={(event) =>
                            setConsent(event.target.checked)
                        }
                        required
                        className="mt-1 h-4 w-4 accent-[#27D66B]"
                    />

                    <span className="text-sm leading-6 text-ink-soft">
                        Adımın, görüşümün ve eklediğim fotoğrafın
                        Holly Sport internet sitesinde yayınlanmasını
                        kabul ediyorum.
                    </span>
                </label>
            </div>

            {errorMessage && (
                <div className="mt-6 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                    {errorMessage}
                </div>
            )}

            {successMessage && (
                <div className="mt-6 flex items-start gap-3 rounded-2xl border border-[#27D66B]/30 bg-[#27D66B]/10 px-4 py-4 text-sm text-holly-ink">
                    <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />

                    <span>{successMessage}</span>
                </div>
            )}

            <div className="mt-6 rounded-2xl border border-line bg-shell p-4">
                <TurnstileWidget
                    action="review_form"
                    resetKey={turnstileResetKey}
                    theme="light"
                    onTokenChange={(token) => {
                        setTurnstileToken(token);
                    }}
                />
            </div>

            <button
                type="submit"
                disabled={isSubmitting || !turnstileToken}
                className="mt-7 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-full bg-[#27D66B] px-7 text-sm font-extrabold text-ink transition hover:bg-[#1fc461] disabled:cursor-not-allowed disabled:opacity-50"
            >
                {isSubmitting ? (
                    <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Gönderiliyor
                    </>
                ) : (
                    "Görüşümü Gönder"
                )}
            </button>
        </form>
    );
}