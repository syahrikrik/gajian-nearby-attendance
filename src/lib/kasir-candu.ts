import { z } from "zod";

export const STORE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const storeIdSchema = z.string().regex(STORE_PATTERN, "Link toko tidak valid.");
export const gpsSchema = z.object({
  required: z.boolean(),
  hasBranchAnchor: z.boolean(),
  radiusMeters: z.number().positive(),
});
export type BranchGps = z.infer<typeof gpsSchema>;

export function gpsConfigurationError(gps: BranchGps): string | null {
  if (!gps.required || !gps.hasBranchAnchor) {
    return "Absen belum tersedia. Pemilik harus mengaktifkan GPS dan mengatur titik lokasi cabang di Kasir Candu.";
  }
  if (gps.radiusMeters > 100) {
    return "Absen belum tersedia. Pemilik harus mengatur radius cabang maksimal 100 meter di Kasir Candu.";
  }
  return null;
}

export function storeStartUrl(storeId: string): string {
  return STORE_PATTERN.test(storeId) ? `/?store=${encodeURIComponent(storeId)}` : "/";
}
