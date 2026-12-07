import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const projectRoot = process.cwd();

const stubs = new Map([
    ["server-only", new URL("./stubs/server-only.mjs", import.meta.url).href],
    [
        "@/lib/security/turnstile",
        new URL("./stubs/turnstile.mjs", import.meta.url).href,
    ],
    [
        "@/lib/security/form-rate-limit",
        new URL("./stubs/form-rate-limit.mjs", import.meta.url).href,
    ],
    [
        "@/lib/supabase/admin",
        new URL("./stubs/admin.mjs", import.meta.url).href,
    ],
    [
        "@/lib/supabase/server",
        new URL("./stubs/supabase-server.mjs", import.meta.url).href,
    ],
    ["next/headers", new URL("./stubs/next-headers.mjs", import.meta.url).href],
    ["next/cache", new URL("./stubs/next-cache.mjs", import.meta.url).href],
    [
        "next/navigation",
        new URL("./stubs/next-navigation.mjs", import.meta.url).href,
    ],
]);

function resolveFile(candidate) {
    const candidates = [
        candidate,
        `${candidate}.ts`,
        `${candidate}.tsx`,
        `${candidate}.js`,
        `${candidate}.mjs`,
        path.join(candidate, "index.ts"),
    ];

    for (const file of candidates) {
        if (existsSync(file)) {
            return file;
        }
    }

    return null;
}

export async function resolve(specifier, context, nextResolve) {
    const stub = stubs.get(specifier);

    if (stub) {
        return { url: stub, shortCircuit: true };
    }

    /* Düz Node'da `next/server` harita gerektirir */
    if (specifier === "next/server") {
        return nextResolve("next/server.js", context);
    }

    if (specifier.startsWith("@/")) {
        const resolved = resolveFile(
            path.join(projectRoot, specifier.slice(2)),
        );

        if (resolved) {
            return {
                url: pathToFileURL(resolved).href,
                shortCircuit: true,
            };
        }
    }

    return nextResolve(specifier, context);
}
