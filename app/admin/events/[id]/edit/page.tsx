import Link from "next/link";
import { notFound } from "next/navigation";
import EventForm, {
  type EventFormInitialData,
} from "@/components/admin/event-form";
import { isMissingColumnError } from "@/lib/events/visibility";
import { requireAdmin } from "@/lib/auth/require-admin";

type EditEventPageProps = {
  params: Promise<{
    id: string;
  }>;
};

export default async function EditEventPage({
  params,
}: EditEventPageProps) {
  const { id } = await params;
  const { supabase } = await requireAdmin();

  const eventColumns = `
      id,
      slug,
      title,
      category,
      short_description,
      description,
      location,
      address,
      starts_at,
      ends_at,
      registration_deadline,
      capacity,
      participant_count,
      level,
      is_free,
      fee_amount,
      currency,
      price_note,
      cover_image_path,
      registration_open,
      featured,
      status,
      published_at
    `;

  /*
   * website_visibility (docs/sql/05-website-visibility-gecis.sql) kolonu yoksa
   * (42703/PGRST204) alanısız tekrar sorgulanır; düzenleme sayfası hata vermez
   * ve form site görünürlüğü alanını göndermez, mevcut değer korunur.
   */
  let { data: event, error } = await supabase
    .from("events")
    .select(`${eventColumns}, website_visibility`)
    .eq("id", id)
    .maybeSingle();

  if (error && isMissingColumnError(error, "website_visibility")) {
    ({ data: event, error } = await supabase
      .from("events")
      .select(eventColumns)
      .eq("id", id)
      .maybeSingle());
  }

  if (error || !event) {
    notFound();
  }

  const { count: galleryCount } = await supabase
    .from("event_images")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("event_id", id);

  return (
    <main className="min-h-screen bg-white px-6 py-10 text-ink md:px-10 lg:px-16">
      <div className="mx-auto max-w-5xl">
        <header className="border-b border-line pb-9">
          <Link
            href="/admin/events"
            className="text-sm font-semibold uppercase tracking-wider text-ink-soft transition-colors hover:text-holly-ink"
          >
            ← Etkinliklere dön
          </Link>

          <span className="mt-10 block text-sm font-semibold uppercase tracking-[0.3em] text-holly-ink">
            Etkinlik Yönetimi
          </span>

          <h1 className="mt-4 text-4xl font-bold tracking-tight md:text-6xl">
            Etkinliği düzenle
          </h1>

          <p className="mt-4 text-lg text-ink-soft">{event.title}</p>
        </header>

        <EventForm
          initialEvent={event as EventFormInitialData}
          initialGalleryCount={galleryCount ?? 0}
        />
      </div>
    </main>
  );
}