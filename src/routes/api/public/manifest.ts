import { createFileRoute } from "@tanstack/react-router";
import { storeIdSchema, storeStartUrl } from "@/lib/kasir-candu";

// Public, read-only installation metadata. No employee or store data is returned.
export const Route = createFileRoute("/api/public/manifest")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const parsed = storeIdSchema.safeParse(new URL(request.url).searchParams.get("store"));
        if (!parsed.success) return new Response("Link toko tidak valid", { status: 400 });
        return new Response(
          JSON.stringify({
            id: storeStartUrl(parsed.data),
            name: "Gajian Candu — Absensi Karyawan",
            short_name: "Gajian Candu",
            lang: "id",
            start_url: storeStartUrl(parsed.data),
            scope: "/",
            display: "standalone",
            background_color: "#fbfaf3",
            theme_color: "#0f6b4f",
            icons: [
              { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
              { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
              {
                src: "/icon-maskable-512.png",
                sizes: "512x512",
                type: "image/png",
                purpose: "maskable",
              },
            ],
          }),
          { headers: { "Content-Type": "application/manifest+json", "Cache-Control": "no-store" } },
        );
      },
    },
  },
});
