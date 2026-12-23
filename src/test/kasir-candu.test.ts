import { afterEach, describe, expect, it, vi } from "vitest";
import { gpsConfigurationError, storeStartUrl } from "@/lib/kasir-candu";
import { checkEmployeeByNik, getKasirStore, recordAttendance } from "@/lib/attendance.server";

const storeId = "11111111-1111-4111-8111-111111111111";
const gps = { required: true, hasBranchAnchor: true, radiusMeters: 100 };
const lookup = {
  ok: true,
  store: { id: storeId, name: "Toko pengujian" },
  employee: {
    nik: "EMP-01",
    fullName: "Karyawan pengujian",
    position: null,
    branchName: "Cabang pengujian",
  },
  attendance: null,
  gps,
};
const input = {
  storeId,
  nik: "EMP-01",
  kind: "masuk" as const,
  photo: `data:image/jpeg;base64,${"A".repeat(120)}`,
  latitude: -6,
  longitude: 106,
  accuracy: 10,
};
function respond(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status });
}
afterEach(() => vi.unstubAllGlobals());

describe("koneksi Kasir Candu", () => {
  it("membaca toko sesuai parameter link tanpa fallback", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond({ ok: true, store: lookup.store }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await getKasirStore(storeId)).toEqual({ ok: true, store: lookup.store });
    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      `https://kasir.candulabs.id/api/public/gajian?store=${storeId}`,
    );
    expect((await getKasirStore(undefined)).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("menjaga parameter toko saat PWA dibuka", () => {
    expect(storeStartUrl(storeId)).toBe(`/?store=${storeId}`);
    expect(storeStartUrl("https://evil.example")).toBe("/");
  });
  it("memakai NIK dan status shift Kasir Candu", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(respond({ ...lookup, attendance: { checkInAt: "2026-12-23T01:00:00Z" } }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await checkEmployeeByNik(storeId, "EMP-01");
    expect(result.found && result.today.masuk).toBe("2026-12-23T01:00:00Z");
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({
      action: "lookup_employee",
      storeId,
      nik: "EMP-01",
    });
  });
  it("wajib GPS dengan titik cabang dan maksimal 100 meter", () => {
    expect(gpsConfigurationError(gps)).toBeNull();
    expect(gpsConfigurationError({ ...gps, radiusMeters: 101 })).not.toBeNull();
    expect(gpsConfigurationError({ ...gps, required: false })).not.toBeNull();
    expect(gpsConfigurationError({ ...gps, hasBranchAnchor: false })).not.toBeNull();
  });
  it("menolak pengiriman saat konfigurasi radius melanggar aturan", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(respond({ ...lookup, gps: { ...gps, radiusMeters: 200 } }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await recordAttendance(input)).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("mengirim masuk, foto dan GPS hanya ke toko yang dipilih", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(lookup))
      .mockResolvedValueOnce(
        respond({
          ok: true,
          mode: "check_in",
          timestamp: "2026-12-23T01:00:00Z",
          employeeName: "Karyawan pengujian",
          distanceM: 50,
        }),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await recordAttendance(input)).toEqual({
      ok: true,
      kind: "masuk",
      recordedAt: "2026-12-23T01:00:00Z",
      name: "Karyawan pengujian",
      distanceM: 50,
    });
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1].body)).toEqual({
      action: "check_in",
      storeId,
      nik: input.nik,
      selfieData: input.photo,
      latitude: -6,
      longitude: 106,
    });
  });
  it("mengirim pulang untuk shift aktif dan mengikuti penolakan jarak dari Kasir", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond({ ...lookup, attendance: { checkInAt: "2026-12-23T01:00:00Z" } }),
      )
      .mockResolvedValueOnce(
        respond({ error: "Jarak Anda 150 m dari lokasi cabang (maksimal 100 m)." }, 400),
      );
    vi.stubGlobal("fetch", fetchMock);
    expect(await recordAttendance({ ...input, kind: "pulang" })).toEqual({
      ok: false,
      error: "Jarak Anda 150 m dari lokasi cabang (maksimal 100 m).",
    });
    expect(JSON.parse(fetchMock.mock.calls[1]?.[1].body).action).toBe("check_out");
  });
  it("tidak mengganti pulang menjadi masuk ketika shift berubah", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(lookup));
    vi.stubGlobal("fetch", fetchMock);
    expect((await recordAttendance({ ...input, kind: "pulang" })).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("tidak memakai data contoh jika Kasir Candu tidak dapat dihubungi", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect((await checkEmployeeByNik(storeId, "EMP-01")).found).toBe(false);
    expect((await recordAttendance(input)).ok).toBe(false);
  });
});
