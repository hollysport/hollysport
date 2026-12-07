/*
 * `lib/supabase/server.ts` stub'u — SSR oturum client'ı yerine
 * sahte auth client. `app/admin/login/actions.ts` testleri için.
 */
import { createFakeSupabase } from "./fake-db.mjs";

export const authState = {
    signInCalls: [],
    signOutCalls: 0,
    signInError: null,
    userId: "00000000-0000-4000-8000-000000000001",
};

export function resetAuthState() {
    authState.signInCalls.length = 0;
    authState.signOutCalls = 0;
    authState.signInError = null;
    authState.userId = "00000000-0000-4000-8000-000000000001";
}

export async function createClient() {
    const supabase = createFakeSupabase();

    return {
        ...supabase,
        auth: {
            async signInWithPassword({ email, password }) {
                authState.signInCalls.push({ email, password });

                if (authState.signInError) {
                    return {
                        data: { user: null, session: null },
                        error: authState.signInError,
                    };
                }

                return {
                    data: {
                        user: { id: authState.userId },
                        session: null,
                    },
                    error: null,
                };
            },
            async signOut() {
                authState.signOutCalls += 1;
                return { error: null };
            },
        },
    };
}
