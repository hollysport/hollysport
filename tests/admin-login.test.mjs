/*
 * Admin login rate limit — regresyon testleri (yerel, yan etkisiz).
 *
 * `app/admin/login/actions.ts` gerçek kodu çalışır; yalnızca
 * rate-limit, Supabase server client, next/headers, next/cache ve
 * next/navigation stub'ludur. Canlı auth/DB'ye hiçbir istek gitmez.
 */
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { login } from "@/app/admin/login/actions";

import { dbState, resetDbState } from "./helpers/stubs/fake-db.mjs";
import {
    rateLimitState,
    resetRateLimit,
} from "./helpers/stubs/form-rate-limit.mjs";
import {
    authState,
    resetAuthState,
} from "./helpers/stubs/supabase-server.mjs";

beforeEach(() => {
    resetDbState();
    resetRateLimit();
    resetAuthState();

    /* Admin oturumu için varsayılan: rol = admin */
    dbState.selectRows.set("profiles", { role: "admin" });
});

function loginFormData(email, password) {
    const form = new FormData();

    if (email !== undefined) {
        form.set("email", email);
    }

    if (password !== undefined) {
        form.set("password", password);
    }

    return form;
}

async function captureRedirect(run) {
    let thrown = null;

    try {
        await run();
    } catch (error) {
        thrown = error;
    }

    assert.ok(thrown, "Beklenen NEXT_REDIRECT fırlatılmadı");
    return String(thrown.digest ?? thrown.message);
}

test("login: rate limit'e takılınca signIn çağrılmaz, rate-limited döner", async () => {
    rateLimitState.allowed = false;

    const digest = await captureRedirect(() =>
        login(loginFormData("admin@example.com", "ornek-sifre")),
    );

    assert.ok(digest.includes("error=rate-limited"), digest);
    assert.equal(authState.signInCalls.length, 0);
    assert.equal(dbState.selectRows.size, 1); /* sadece beforeEach profili */
});

test("login: rate limit altyapı hatasında fail-open olur (giriş engellenmez)", async () => {
    rateLimitState.throwError = new Error(
        "FORM_RATE_LIMIT_SALT tanımlanmamış.",
    );

    const digest = await captureRedirect(() =>
        login(loginFormData("admin@example.com", "ornek-sifre")),
    );

    assert.ok(digest.includes("/admin"), digest);
    assert.equal(authState.signInCalls.length, 1);

    assert.equal(rateLimitState.calls.length, 0);
});

test("login: başarıda formKey/limit/window sabitleri korunur", async () => {
    const digest = await captureRedirect(() =>
        login(loginFormData(" ADMIN@EXAMPLE.COM ", "ornek-sifre")),
    );

    assert.ok(digest.includes("/admin"), digest);

    assert.equal(rateLimitState.calls.length, 1);
    assert.equal(rateLimitState.calls[0].formKey, "admin_login");
    assert.equal(rateLimitState.calls[0].limit, 5);
    assert.equal(rateLimitState.calls[0].windowSeconds, 900);

    /* E-posta normalize edilerek gönderilir (PII loglanmaz) */
    assert.equal(authState.signInCalls.length, 1);
    assert.equal(authState.signInCalls[0].email, "admin@example.com");
});

test("login: yanlış kimlik bilgisi invalid-credentials döner (akış korunur)", async () => {
    authState.signInError = {
        message: "Invalid login credentials",
    };

    const digest = await captureRedirect(() =>
        login(loginFormData("admin@example.com", "yanlis-sifre")),
    );

    assert.ok(digest.includes("error=invalid-credentials"), digest);
});

test("login: admin olmayan rol not-admin döner ve oturum kapatılır (akış korunur)", async () => {
    dbState.selectRows.set("profiles", { role: "member" });

    const digest = await captureRedirect(() =>
        login(loginFormData("admin@example.com", "ornek-sifre")),
    );

    assert.ok(digest.includes("error=not-admin"), digest);
    assert.equal(authState.signOutCalls, 1);
});

test("login: eksik alanlarda signIn çağrılmaz", async () => {
    const digest = await captureRedirect(() =>
        login(loginFormData("admin@example.com", "")),
    );

    assert.ok(digest.includes("error=missing-fields"), digest);
    assert.equal(authState.signInCalls.length, 0);
});
