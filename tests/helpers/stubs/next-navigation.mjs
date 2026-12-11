/*
 * `next/navigation` stub'u — gerçek `redirect()` de gibi
 * NEXT_REDIRECT hatası fırlatır; testler bunu yakalar ve
 * hedef URL'yi `digest` üzerinden doğrular.
 */
export function redirect(url) {
    const error = new Error("NEXT_REDIRECT");
    error.digest = `NEXT_REDIRECT;${url};replace;`;
    throw error;
}

export function notFound() {
    const error = new Error("NEXT_NOT_FOUND");
    error.digest = "NEXT_NOT_FOUND;";
    throw error;
}

export function permanentRedirect(url) {
    const error = new Error("NEXT_REDIRECT");
    error.digest = `NEXT_REDIRECT;${url};replace;`;
    throw error;
}
