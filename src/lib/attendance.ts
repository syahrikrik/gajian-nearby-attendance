// Client-safe attendance rules shared by the page and the server functions.

export type AttendanceKind = "masuk" | "pulang";

export interface TodayStatus {
  masuk: string | null;
  pulang: string | null;
}

export interface OfficeInfo {
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
}

export const NIK_PATTERN = /^[A-Za-z0-9._-]{2,40}$/;

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** The working day (YYYY-MM-DD) in WIB (UTC+7) for a moment in time. */
export function wibDateString(date: Date): string {
  return new Date(date.getTime() + WIB_OFFSET_MS).toISOString().slice(0, 10);
}

/** Which attendance comes next today: masuk first, then pulang, then nothing. */
export function nextKind(today: TodayStatus): AttendanceKind | null {
  if (!today.masuk) return "masuk";
  if (!today.pulang) return "pulang";
  return null;
}

/** Great-circle distance in meters between two GPS points. */
export function distanceMeters(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
): number {
  const R = 6371000;
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Attendance is only accepted within the office radius. */
export function isWithinOffice(
  position: { latitude: number; longitude: number },
  office: OfficeInfo,
): boolean {
  return distanceMeters(position, office) <= office.radiusM;
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`;
}

export function formatWibTime(iso: string): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(new Date(iso))
    .replace(".", ":");
}

export const KIND_LABEL: Record<AttendanceKind, string> = {
  masuk: "Masuk",
  pulang: "Pulang",
};
