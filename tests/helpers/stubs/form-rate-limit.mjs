/*
 * `lib/security/form-rate-limit.ts` stub'u — RPC/YAZMA YAPMAZ.
 * Çağrı argümanlarını (formKey, limit, windowSeconds) kaydeder.
 */
export const rateLimitState = {
    calls: [],
    allowed: true,
    throwError: null,
};

export function resetRateLimit() {
    rateLimitState.calls.length = 0;
    rateLimitState.allowed = true;
    rateLimitState.throwError = null;
}

export function getClientIp() {
    return "203.0.113.10";
}

export async function checkFormRateLimit(options) {
    if (rateLimitState.throwError) {
        throw rateLimitState.throwError;
    }

    rateLimitState.calls.push(options);
    return rateLimitState.allowed;
}
