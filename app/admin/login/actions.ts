"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { checkFormRateLimit } from "@/lib/security/form-rate-limit";

/*
 * Brute-force koruması: mevcut form rate-limit RPC'si
 * (`check_and_record_form_rate_limit`) yeniden kullanılır.
 *
 * - Fail-open: RPC/ortam hatasında giriş BLOKLANMAZ, yalnızca
 *   loglanır. Böylece rate-limit altyapısı bir arızada gerçek
 *   admini dışarıda bırakmaz.
 * - Sınır kasıtlı olarak formlardan geniş: 5 deneme / 15 dk.
 * - redirect() try/catch içine alınmaz (Next NEXT_REDIRECT
 *   hatasını yutmasın).
 */
const LOGIN_RATE_LIMIT = {
  formKey: "admin_login",
  limit: 5,
  windowSeconds: 900,
} as const;

export async function login(formData: FormData) {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    redirect("/admin/login?error=missing-fields");
  }

  let rateLimitAllowed = true;

  try {
    const requestHeaders = await headers();
    const request = new Request(
      "http://internal/admin-login",
      { headers: requestHeaders },
    );

    rateLimitAllowed = await checkFormRateLimit({
      request,
      ...LOGIN_RATE_LIMIT,
    });
  } catch (rateLimitError) {
    // Fail-open: engellenme yerine log
    console.error(
      "admin login: rate-limit kontrol edilemedi:",
      {
        message:
          rateLimitError instanceof Error
            ? rateLimitError.message
            : String(rateLimitError),
      },
    );
  }

  if (!rateLimitAllowed) {
    redirect("/admin/login?error=rate-limited");
  }

  const supabase = await createClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });

  if (error || !data.user) {
    redirect("/admin/login?error=invalid-credentials");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  if (profileError || profile?.role !== "admin") {
    await supabase.auth.signOut();
    redirect("/admin/login?error=not-admin");
  }

  revalidatePath("/", "layout");
  redirect("/admin");
}