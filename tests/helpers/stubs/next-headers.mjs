/*
 * `next/headers` stub'u — test Next istek bağlamı dışında
 * çalıştığı için gerçek `headers()` fırlatır.
 */
export async function headers() {
    return new Headers({
        host: "localhost:3000",
        origin: "http://localhost:3000",
        "x-forwarded-for": "203.0.113.10",
        "user-agent": "hollysport-test",
    });
}

export async function draftMode() {
    return { isEnabled: false, enable() {}, disable() {} };
}
