import { z } from "zod";
import { gpsConfigurationError, gpsSchema } from "./kasir-candu";
import type { AttendanceKind, TodayStatus } from "./attendance";

// Fixed destination: caller input must never determine the host or endpoint.
const API_URL = "https://kasir.candulabs.id/api/public/gajian";
const storeSchema = z.object({ id: z.string(), name: z.string() });
const lookupSchema = z.object({
  ok: z.literal(true),
  store: storeSchema,
  employee: z.object({
    nik: z.string(),
    fullName: z.string(),
    position: z.string().nullable(),
    branchName: z.string(),
  }),
  attendance: z.object({ checkInAt: z.string() }).nullable(),
  gps: gpsSchema,
});
const receiptSchema = z.object({
  ok: z.literal(true),
  mode: z.enum(["check_in", "check_out"]),
  timestamp: z.string().datetime({ offset: true }),
  employeeName: z.string(),
  distanceM: z.number().nonnegative().nullable(),
});

async function requestKasir(body?: object, storeId?: string): Promise<unknown> {
  try {
    const response = await fetch(
      body ? API_URL : `${API_URL}?store=${encodeURIComponent(storeId ?? "")}`,
      {
        method: body ? "POST" : "GET",
        headers: { "Content-Type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
        signal: AbortSignal.timeout(15000),
        redirect: "error",
        cache: "no-store",
      },
    );
    const payload: unknown = await response.json();
    if (!response.ok) {
      // Forward only expected user-facing validation errors; hide internal provider details.
      const error = z.object({ error: z.string() }).safeParse(payload);
      if (
        [400, 404, 409, 429].includes(response.status) &&
        error.success &&
        /^(NIK|Toko tidak|Anda |Belum ada|Jarak Anda|Lokasi GPS|Foto selfie|Terlalu banyak|Check-in sudah)/.test(
          error.data.error,
        )
      ) {
        return { ok: false, error: error.data.error };
      }
      return {
        ok: false,
        error: "Kasir Candu belum dapat melayani absensi. Hubungi pemilik atau coba lagi.",
      };
    }
    return payload;
  } catch {
    return { ok: false, error: "Tidak dapat terhubung ke Kasir Candu. Coba lagi." };
  }
}

function responseError(payload: unknown): string {
  const parsed = z.object({ error: z.string() }).safeParse(payload);
  return parsed.success
    ? parsed.data.error
    : "Respons Kasir Candu tidak sesuai. Coba lagi atau hubungi pemilik.";
}

export async function getKasirStore(storeId: string | undefined) {
  if (!storeId)
    return {
      ok: false as const,
      error:
        "Link absensi tidak lengkap. Minta link dengan parameter toko dari pemilik Kasir Candu.",
    };
  const payload = await requestKasir(undefined, storeId);
  const parsed = z.object({ ok: z.literal(true), store: storeSchema }).safeParse(payload);
  if (!parsed.success) return { ok: false as const, error: responseError(payload) };
  return { ok: true as const, store: parsed.data.store };
}

export async function checkEmployeeByNik(storeId: string, nik: string) {
  const payload = await requestKasir({ action: "lookup_employee", storeId, nik });
  const parsed = lookupSchema.safeParse(payload);
  if (!parsed.success) return { found: false as const, error: responseError(payload) };
  const { employee, attendance, gps, store } = parsed.data;
  const today: TodayStatus = { masuk: attendance?.checkInAt ?? null, pulang: null };
  return {
    found: true as const,
    name: employee.fullName,
    position: employee.position,
    branchName: employee.branchName,
    today,
    gps,
    storeName: store.name,
  };
}

export async function recordAttendance(input: {
  storeId: string;
  nik: string;
  kind: AttendanceKind;
  photo: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
}) {
  // Re-read provider state: never trust client GPS settings or shift state.
  const employee = await checkEmployeeByNik(input.storeId, input.nik);
  if (!employee.found) return { ok: false as const, error: employee.error };
  const gpsError = gpsConfigurationError(employee.gps);
  if (gpsError) return { ok: false as const, error: gpsError };
  const expected = employee.today.masuk ? "pulang" : "masuk";
  if (input.kind !== expected)
    return {
      ok: false as const,
      error: "Status absensi berubah. Periksa NIK kembali sebelum mengirim.",
    };
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(input.photo)) {
    return { ok: false as const, error: "Foto tidak valid. Silakan ambil ulang swafoto." };
  }
  const payload = await requestKasir({
    action: input.kind === "masuk" ? "check_in" : "check_out",
    storeId: input.storeId,
    nik: input.nik,
    selfieData: input.photo,
    latitude: input.latitude,
    longitude: input.longitude,
  });
  const parsed = receiptSchema.safeParse(payload);
  if (!parsed.success) return { ok: false as const, error: responseError(payload) };
  return {
    ok: true as const,
    kind: parsed.data.mode === "check_in" ? ("masuk" as const) : ("pulang" as const),
    recordedAt: parsed.data.timestamp,
    distanceM: parsed.data.distanceM,
    name: parsed.data.employeeName,
  };
}
