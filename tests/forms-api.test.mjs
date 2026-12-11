/*
 * Form API rotaları — otomatik testler (yerel, yan etkisiz).
 *
 * Çalışma ilkesi:
 * - Turnstile, rate-limit ve Supabase (admin/server) stub'ludur;
 *   Cloudflare'e ve CANLI VERİTABANINA/STORAGE'a hiçbir istek gitmez.
 * - Testler yalnızca rota mantığını doğrular: Origin/Host, içerik
 *   boyutu, honeypot, alan doğrulaması, onay (`consent`/`kvkk`),
 *   Turnstile action eşleşmesi, rate limit, magic bytes doğrulaması,
 *   sunucu-üretimi UUID path, yetim fotoğraf temizliği ve
 *   log maskeleme.
 *
 * Çalıştırma: `npm test`
 */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { POST as contactPost } from "@/app/api/forms/contact/route";
import { POST as registrationPost } from "@/app/api/forms/registration/route";
import { POST as reviewPost } from "@/app/api/forms/review/route";

import { dbState, resetDbState } from "./helpers/stubs/fake-db.mjs";
import {
    rateLimitState,
    resetRateLimit,
} from "./helpers/stubs/form-rate-limit.mjs";
import {
    resetTurnstile,
    setTurnstileResult,
    turnstileState,
} from "./helpers/stubs/turnstile.mjs";

const HOST = "localhost:3000";
const ORIGIN_OK = "http://localhost:3000";

const CONTACT_URL = "http://localhost:3000/api/forms/contact";
const REVIEW_URL = "http://localhost:3000/api/forms/review";
const REGISTRATION_URL = "http://localhost:3000/api/forms/registration";

const UUID_PATTERN =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

beforeEach(() => {
    resetDbState();
    resetRateLimit();
    resetTurnstile();
});

function postJSON(
    url,
    payload,
    { origin = ORIGIN_OK, contentLength } = {},
) {
    const headers = {
        "content-type": "application/json",
        host: HOST,
        origin,
    };

    if (contentLength !== undefined) {
        headers["content-length"] = String(contentLength);
    }

    const body =
        typeof payload === "string" ? payload : JSON.stringify(payload);

    return new Request(url, { method: "POST", headers, body });
}

function postMultipart(url, fields, { file, origin = ORIGIN_OK } = {}) {
    const form = new FormData();

    for (const [key, value] of Object.entries(fields)) {
        form.append(key, value);
    }

    if (file) {
        form.append("photo", file);
    }

    return new Request(url, {
        method: "POST",
        headers: { host: HOST, origin },
        body: form,
    });
}

function oversizedRequest(url) {
    /* Sınır, gövde PARÇALANMADAN önce content-length ile kontrol edilir */
    return new Request(url, {
        method: "POST",
        headers: {
            host: HOST,
            origin: ORIGIN_OK,
            "content-type": "application/json",
            "content-length": "1600000",
        },
        body: "{}",
    });
}

/* Yalnızca magic bytes için kullanılan sahte içerikler */
const PNG_BYTES = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48,
    0x44, 0x52,
]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 16]);
const WEBP_BYTES = new Uint8Array([
    0x52, 0x49, 0x46, 0x46, 0, 0, 0, 32, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0,
]);
const SVG_BYTES = new TextEncoder().encode(
    '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
);

function pngFile(name = "foto.png", type = "image/png") {
    return new File([PNG_BYTES], name, { type });
}

function validContactPayload() {
    return {
        fullName: "Test Kişi",
        email: "test.kisi@example.com",
        phone: "0555 111 22 33",
        category: "general",
        subject: "Otomatik test mesajı",
        question: "Bu bir otomatik test sorusudur, lütfen dikkate alınmaz.",
        kvkkAccepted: true,
    };
}

function validReviewFields() {
    return {
        fullName: "Test Kişi",
        rating: "5",
        membershipDuration: "1 yıldır",
        comment: "Otomatik test yorumu — bu metin kaydedilmez.",
        consent: "true",
        website: "",
    };
}

function validRegistrationPayload() {
    return {
        eventId: "11111111-2222-4333-8444-555555555555",
        fullName: "Test Kullanıcı",
        email: "KAYIT.ORNEK@EXAMPLE.COM",
        phone: "0532 123 45 67",
        gender: "prefer_not_to_say",
        notes: "",
        consentAccepted: true,
    };
}

async function captureConsoleError(t, run) {
    const captured = [];

    t.mock.method(console, "error", (...args) => {
        captured.push(
            args
                .map((value) =>
                    typeof value === "string"
                        ? value
                        : JSON.stringify(value) ?? String(value),
                )
                .join(" "),
        );
    });

    await run();

    return captured.join("\n");
}

/* ===================================================================== */
/* 1) İletişim formu — /api/forms/contact                                */
/* ===================================================================== */

test("contact: içerik boyutu sınırı (413) hiçbir iş yapmadan döner", async () => {
    const response = await contactPost(postJSON(CONTACT_URL, validContactPayload(), { contentLength: 999_999 }));

    assert.equal(response.status, 413);
    assert.equal(dbState.inserts.length, 0);
    assert.equal(turnstileState.calls.length, 0);
    assert.equal(rateLimitState.calls.length, 0);
});

test("contact: Origin/Host uyuşmazlığı 403 döner", async () => {
    const response = await contactPost(
        postJSON(CONTACT_URL, validContactPayload(), {
            origin: "https://evil.example",
        }),
    );

    assert.equal(response.status, 403);
    assert.equal(dbState.inserts.length, 0);
});

test("contact: bozuk JSON 400 döner", async () => {
    const response = await contactPost(postJSON(CONTACT_URL, "{bozuk json"));

    assert.equal(response.status, 400);
    assert.equal(dbState.inserts.length, 0);
});

test("contact: honeypot doldurulursa sahte başarı + sıfır kayıt", async () => {
    const response = await contactPost(
        postJSON(CONTACT_URL, { website: "spam.example" }),
    );

    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.success, true);

    /* Alanlar boşken bile "başarı" → kayıt/dogrulama hiç başlamadı */
    assert.equal(dbState.inserts.length, 0);
    assert.equal(turnstileState.calls.length, 0);
    assert.equal(rateLimitState.calls.length, 0);
});

test("contact: alan doğrulamaları 400 + doğru field adı döner", async () => {
    const cases = [
        [{ fullName: "" }, "fullName"],
        [{ email: "degil-bir-email" }, "email"],
        [{ phone: "12345" }, "phone"],
        [{ category: "hack" }, "category"],
        [{ subject: "ab" }, "subject"],
        [{ question: "kısa" }, "question"],
        [{ kvkkAccepted: false }, "kvkkAccepted"],
    ];

    for (const [override, field] of cases) {
        const response = await contactPost(
            postJSON(CONTACT_URL, { ...validContactPayload(), ...override }),
        );

        assert.equal(response.status, 400, `field=${field}`);

        const body = await response.json();
        assert.equal(body.field, field);

        /* Yanıtta gönderilen kişisel veri geri yansıtılır mı? */
        assert.equal(
            JSON.stringify(body).includes("test.kisi@example.com"),
            false,
        );
    }

    assert.equal(dbState.inserts.length, 0);
    assert.equal(turnstileState.calls.length, 0);
});

test("contact: gerçek olmayan KVKK onayı true olarak kaydedilmez", async () => {
    const response = await contactPost(
        postJSON(CONTACT_URL, { ...validContactPayload(), kvkkAccepted: false }),
    );

    assert.equal(response.status, 400);
    assert.equal(dbState.inserts.length, 0);
});

test("contact: Turnstile token yokken 400; rate limit ve kayıt çalışmaz", async () => {
    const response = await contactPost(postJSON(CONTACT_URL, validContactPayload()));

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "turnstile");

    assert.equal(rateLimitState.calls.length, 0);
    assert.equal(dbState.inserts.length, 0);
});

test("contact: Turnstile başarısızsa 400; kayıt yok", async () => {
    setTurnstileResult({ success: false, errors: ["invalid-input-response"] });

    const response = await contactPost(
        postJSON(CONTACT_URL, { ...validContactPayload(), turnstileToken: "tok" }),
    );

    assert.equal(response.status, 400);
    assert.equal(dbState.inserts.length, 0);
    assert.equal(rateLimitState.calls.length, 0);
});

test("contact: rate limit aşılırsa 429; kayıt yok", async () => {
    rateLimitState.allowed = false;

    const response = await contactPost(
        postJSON(CONTACT_URL, { ...validContactPayload(), turnstileToken: "tok" }),
    );

    assert.equal(response.status, 429);
    assert.equal(dbState.inserts.length, 0);
});

test("contact: başarılı gönderim — action/rate-limit eşleşmesi + beklenen insert", async () => {
    const response = await contactPost(
        postJSON(CONTACT_URL, { ...validContactPayload(), turnstileToken: "tok" }),
    );

    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.success, true);

    /* Turnstile action eşleşmesi */
    assert.equal(turnstileState.calls.length, 1);
    assert.equal(turnstileState.calls[0].expectedAction, "contact_form");

    /* Rate limit parametreleri */
    assert.equal(rateLimitState.calls.length, 1);
    assert.equal(rateLimitState.calls[0].formKey, "contact_form");
    assert.equal(rateLimitState.calls[0].limit, 3);
    assert.equal(rateLimitState.calls[0].windowSeconds, 600);

    /* Insert: admin panelinin beklediği kolonlar */
    assert.equal(dbState.inserts.length, 1);
    assert.equal(dbState.inserts[0].table, "contact_questions");

    const row = dbState.inserts[0].row;

    assert.deepEqual(Object.keys(row).sort(), [
        "category",
        "email",
        "full_name",
        "kvkk_accepted",
        "phone",
        "question",
        "subject",
    ]);

    assert.equal(row.kvkk_accepted, true);
    assert.equal(row.email, "test.kisi@example.com");
    assert.equal(row.phone, "+905551112233");
    /* status bilinçli olarak yazılmaz → DB varsayılanı ('pending') */
    assert.equal("status" in row, false);
});

test("contact: kayıt hatasında log PII maskele yanıtı genel tutar", async (t) => {
    dbState.insertErrors.set("contact_questions", {
        message: "duplicate key value violates unique constraint",
        code: "23505",
        details:
            "Failing row contains (Test Kişi, test.kisi@example.com, +905551112233)",
        hint: "Key (email)=(test.kisi@example.com) already exists.",
    });

    const logs = await captureConsoleError(t, async () => {
        const response = await contactPost(
            postJSON(CONTACT_URL, {
                ...validContactPayload(),
                turnstileToken: "tok",
            }),
        );

        assert.equal(response.status, 500);

        const body = await response.json();
        /* Genel hata metni — kişisel veri içermez */
        assert.equal(JSON.stringify(body).includes("test.kisi@example.com"), false);
    });

    assert.equal(logs.includes("test.kisi@example.com"), false, logs);
    assert.equal(logs.includes("+905551112233"), false, logs);
    assert.ok(logs.includes("gizlendi"), logs);
});

/* ===================================================================== */
/* 2) Yorum formu — /api/forms/review (sunucu tarafı fotoğraf yükleme)   */
/* ===================================================================== */

test("review: içerik boyutu sınırı (413) hiçbir iş yapmadan döner", async () => {
    const response = await reviewPost(oversizedRequest(REVIEW_URL));

    assert.equal(response.status, 413);
    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
});

test("review: Origin/Host uyuşmazlığı 403 döner", async () => {
    const response = await reviewPost(
        postMultipart(REVIEW_URL, validReviewFields(), {
            origin: "https://evil.example",
        }),
    );

    assert.equal(response.status, 403);
    assert.equal(dbState.uploads.length, 0);
});

test("review: honeypot doldurulursa sahte başarı + sıfır yükleme/kayıt", async () => {
    const response = await reviewPost(
        postMultipart(REVIEW_URL, { website: "spam.example" }, { file: pngFile() }),
    );

    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.success, true);

    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
    assert.equal(turnstileState.calls.length, 0);
});

test("review: alan doğrulamaları 400 + doğru field adı döner", async () => {
    const cases = [
        [{ rating: "0" }, "rating"],
        [{ rating: "abc" }, "rating"],
        [{ membershipDuration: "5 aydır" }, "membershipDuration"],
        [{ comment: "kısa" }, "comment"],
        [{ fullName: "" }, "fullName"],
    ];

    for (const [override, field] of cases) {
        const response = await reviewPost(
            postMultipart(REVIEW_URL, { ...validReviewFields(), ...override }),
        );

        assert.equal(response.status, 400, `field=${field}`);

        const body = await response.json();
        assert.equal(body.field, field);
        assert.equal(
            JSON.stringify(body).includes("test.kisi@example.com"),
            false,
        );
    }

    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
});

test("review: işaretlenmemiş onay 400 döner ve asla true yazılmaz", async () => {
    const response = await reviewPost(
        postMultipart(REVIEW_URL, { ...validReviewFields(), consent: "false" }),
    );

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "consent");

    assert.equal(dbState.inserts.length, 0);
    assert.equal(dbState.uploads.length, 0);
});

test("review: SVG dosyası (image/png diye sunulsa bile) reddedilir", async () => {
    const response = await reviewPost(
        postMultipart(REVIEW_URL, validReviewFields(), {
            file: new File([SVG_BYTES], "sophisticated.png", {
                type: "image/png",
            }),
        }),
    );

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "photo");
    assert.ok(body.message.toLowerCase().includes("desteklenmiyor"));

    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
});

test("review: magic bytes ile bildirilen MIME türü çelişirse reddedilir", async () => {
    const response = await reviewPost(
        postMultipart(REVIEW_URL, validReviewFields(), {
            file: new File([PNG_BYTES], "foto.png", { type: "image/jpeg" }),
        }),
    );

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "photo");

    assert.equal(dbState.uploads.length, 0);
});

test("review: 1 MB üzeri fotoğraf reddedilir (istek sınırı içinde olsa bile)", async () => {
    const big = new Uint8Array(1_100_000);
    big.set(PNG_BYTES, 0);

    const response = await reviewPost(
        postMultipart(REVIEW_URL, validReviewFields(), {
            file: new File([big], "kocaman.png", { type: "image/png" }),
        }),
    );

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "photo");
    assert.ok(body.message.includes("1 MB"));

    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
});

test("review: Turnstile token yokken YÜKLEME YAPILMAZ (yetim dosya imkânsız)", async () => {
    const response = await reviewPost(
        postMultipart(REVIEW_URL, validReviewFields(), { file: pngFile() }),
    );

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "turnstile");

    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
    assert.equal(rateLimitState.calls.length, 0);
});

test("review: rate limit aşılırsa 429; yükleme ve kayıt yok", async () => {
    rateLimitState.allowed = false;

    const response = await reviewPost(
        postMultipart(REVIEW_URL, { ...validReviewFields(), turnstileToken: "tok" }, {
            file: pngFile(),
        }),
    );

    assert.equal(response.status, 429);
    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts.length, 0);
});

test("review: başarılı gönderim — yol sunucuda UUID ile üretilir (istemci dosya adı yok sayılır)", async () => {
    const response = await reviewPost(
        postMultipart(
            REVIEW_URL,
            { ...validReviewFields(), turnstileToken: "tok" },
            { file: pngFile("kullanici-adi.PNG") },
        ),
    );

    assert.equal(response.status, 200);

    const body = await response.json();
    assert.equal(body.success, true);

    assert.equal(turnstileState.calls[0].expectedAction, "review_form");
    assert.equal(rateLimitState.calls[0].formKey, "review_form");
    assert.equal(rateLimitState.calls[0].limit, 3);

    /* Yüklenen dosya */
    assert.equal(dbState.uploads.length, 1);

    const upload = dbState.uploads[0];
    assert.equal(upload.bucket, "review-photos");
    assert.ok(UUID_PATTERN.test(upload.path.split(".")[0]), upload.path);
    assert.ok(upload.path.endsWith(".png"), upload.path);
    assert.equal(upload.path.includes("kullanici-adi"), false);
    assert.equal(upload.contentType, "image/png");

    /* Kayıt */
    assert.equal(dbState.inserts.length, 1);
    assert.equal(dbState.inserts[0].table, "community_reviews");

    const row = dbState.inserts[0].row;

    assert.deepEqual(Object.keys(row).sort(), [
        "approved_at",
        "comment",
        "consent",
        "full_name",
        "membership_duration",
        "photo_path",
        "rating",
        "status",
    ]);

    assert.equal(row.photo_path, upload.path);
    assert.equal(row.consent, true);
    assert.equal(row.status, "pending");
    assert.equal(row.approved_at, null);
    assert.equal(row.rating, 5);

    /* Fotoğrafsız gönderim: upload yok, photo_path null */
    resetDbState();

    const responseWithoutPhoto = await reviewPost(
        postMultipart(REVIEW_URL, {
            ...validReviewFields(),
            turnstileToken: "tok",
        }),
    );

    assert.equal(responseWithoutPhoto.status, 200);
    assert.equal(dbState.uploads.length, 0);
    assert.equal(dbState.inserts[0].row.photo_path, null);
});

test("review: JPEG/WebP magic bytes doğru uzantı ve contentType ile yüklenir", async () => {
    const variants = [
        [JPEG_BYTES, "image/jpeg", ".jpg"],
        [WEBP_BYTES, "image/webp", ".webp"],
    ];

    for (const [bytes, mime, extension] of variants) {
        resetDbState();

        const response = await reviewPost(
            postMultipart(
                REVIEW_URL,
                { ...validReviewFields(), turnstileToken: "tok" },
                { file: new File([bytes], "duz-gun.jpg", { type: mime }) },
            ),
        );

        assert.equal(response.status, 200, mime);

        const upload = dbState.uploads[0];
        assert.ok(upload.path.endsWith(extension), upload.path);
        assert.equal(upload.contentType, mime);
        assert.equal(dbState.inserts[0].row.photo_path, upload.path);
    }
});

test("review: kayıt başarısızsa yüklenen fotoğraf geri silinir (yetim kalmaz)", async (t) => {
    dbState.insertErrors.set("community_reviews", {
        message: "insert failed",
        code: "XX000",
        details: "Failing row contains (Test Kişi, test.kisi@example.com)",
        hint: "Key (comment)=(test.kisi@example.com) placeholder",
    });

    const logs = await captureConsoleError(t, async () => {
        const response = await reviewPost(
            postMultipart(
                REVIEW_URL,
                { ...validReviewFields(), turnstileToken: "tok" },
                { file: pngFile() },
            ),
        );

        assert.equal(response.status, 500);
    });

    assert.equal(dbState.uploads.length, 1);
    assert.equal(dbState.removes.length, 1);
    assert.deepEqual(dbState.removes[0].paths, [dbState.uploads[0].path]);

    /* Log maskelemesi */
    assert.equal(logs.includes("test.kisi@example.com"), false, logs);
    assert.ok(logs.includes("gizlendi"), logs);
});

test("review: yükleme hatasında 500 + kayıt yapılmaz", async (t) => {
    dbState.uploadError = { message: "storage denied" };

    await captureConsoleError(t, async () => {
        const response = await reviewPost(
            postMultipart(
                REVIEW_URL,
                { ...validReviewFields(), turnstileToken: "tok" },
                { file: pngFile() },
            ),
        );

        assert.equal(response.status, 500);

        const body = await response.json();
        assert.equal(body.field, "photo");
    });

    assert.equal(dbState.inserts.length, 0);
    assert.equal(dbState.removes.length, 0);
});

/* ===================================================================== */
/* 3) Etkinlik kayıt akışı — regresyon (/api/forms/registration)         */
/* ===================================================================== */

function configureOpenEvent() {
    dbState.selectRows.set("events", {
        id: "11111111-2222-4333-8444-555555555555",
        status: "published",
        ends_at: new Date(Date.now() + 86_400_000).toISOString(),
        registration_deadline: null,
        capacity: null,
        participant_count: 0,
        registration_open: true,
    });
}

test("registration: honeypot sahte başarı + kayıt yok (regresyon)", async () => {
    const response = await registrationPost(
        postJSON(REGISTRATION_URL, { website: "spam.example" }),
    );

    assert.equal(response.status, 200);
    assert.equal(dbState.inserts.length, 0);
});

test("registration: geçersiz etkinlik kimliği 400 (regresyon)", async () => {
    const response = await registrationPost(
        postJSON(REGISTRATION_URL, { ...validRegistrationPayload(), eventId: "yok" }),
    );

    assert.equal(response.status, 400);
    assert.equal(dbState.inserts.length, 0);
});

test("registration: gerçek olmayan onay true olarak kaydedilmez (regresyon)", async () => {
    const response = await registrationPost(
        postJSON(REGISTRATION_URL, {
            ...validRegistrationPayload(),
            consentAccepted: false,
        }),
    );

    assert.equal(response.status, 400);

    const body = await response.json();
    assert.equal(body.field, "consentAccepted");
    assert.equal(dbState.inserts.length, 0);
});

test("registration: Turnstile token yokken 400 (regresyon)", async () => {
    configureOpenEvent();

    const response = await registrationPost(
        postJSON(REGISTRATION_URL, validRegistrationPayload()),
    );

    assert.equal(response.status, 400);
    assert.equal(dbState.selectRows.size, 1); /* DB'ye hiç dokunulmadı */
    assert.equal(dbState.inserts.length, 0);
});

test("registration: başarılı başvuru — insert kolonları ve onay aynı (regresyon)", async () => {
    configureOpenEvent();

    const response = await registrationPost(
        postJSON(REGISTRATION_URL, {
            ...validRegistrationPayload(),
            turnstileToken: "tok",
        }),
    );

    assert.equal(response.status, 200);

    assert.equal(turnstileState.calls[0].expectedAction, "registration_form");
    assert.equal(rateLimitState.calls[0].formKey, "registration_form");

    assert.equal(dbState.inserts.length, 1);
    assert.equal(dbState.inserts[0].table, "event_registrations");

    const row = dbState.inserts[0].row;

    assert.equal(row.status, "pending");
    assert.equal(row.consent_accepted, true);
    assert.equal(row.user_id, null);
    assert.equal(row.email, "kayit.ornek@example.com");
    assert.equal(row.phone, "+905321234567");
});

test("registration: kayıtları kapalı etkinlik 400 döner (regresyon)", async () => {
    configureOpenEvent();
    dbState.selectRows.get("events").registration_open = false;

    const response = await registrationPost(
        postJSON(REGISTRATION_URL, {
            ...validRegistrationPayload(),
            turnstileToken: "tok",
        }),
    );

    assert.equal(response.status, 400);
    assert.equal(dbState.inserts.length, 0);
});
