/**
 * iOS Universal Links: paylaşılan etkinlik linki (https://hollysport.net/events/...)
 * iPhone'da Holly Sport uygulaması kuruluysa uygulamada açılır, değilse sitede.
 * Apple bu dosyayı uzantısız adresten JSON olarak okur; bu yüzden statik dosya yerine route.
 * appID = Apple Team ID + paket kimliği (uygulama: app.json ios.bundleIdentifier).
 */
const APPLE_TEAM_ID = "WBRDG35Q8Y";
const IOS_BUNDLE_ID = "com.hollysport.app";

export const dynamic = "force-static";

export function GET() {
    return Response.json(
        {
            applinks: {
                details: [
                    {
                        appIDs: [`${APPLE_TEAM_ID}.${IOS_BUNDLE_ID}`],
                        components: [{ "/": "/events/*" }],
                    },
                ],
            },
        },
        {
            headers: {
                "Cache-Control": "public, max-age=3600",
            },
        },
    );
}
