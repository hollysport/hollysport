/*
 * `lib/security/turnstile.ts` stub'u — ağ çağrısı YAPMAZ.
 * Rotanın hangi `expectedAction` ile doğrulama istediğini kaydeder.
 */
export const turnstileState = {
    calls: [],
    result: { success: true, errors: [] },
};

export function resetTurnstile() {
    turnstileState.calls.length = 0;
    turnstileState.result = { success: true, errors: [] };
}

export function setTurnstileResult(result) {
    turnstileState.result = result;
}

export async function verifyTurnstileToken(options) {
    turnstileState.calls.push(options);
    return turnstileState.result;
}
