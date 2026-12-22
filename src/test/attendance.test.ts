import { describe, expect, it } from "vitest";

import { distanceMeters, isWithinOffice, nextKind, wibDateString } from "@/lib/attendance";

const office = { name: "Kantor", latitude: -6.175392, longitude: 106.827153, radiusM: 100 };

describe("aturan absensi", () => {
  it("menerima absen di dalam jarak kantor dan menolak di luar", () => {
    // ~55 m di utara kantor
    expect(isWithinOffice({ latitude: -6.1749, longitude: 106.827153 }, office)).toBe(true);
    // ~220 m di utara kantor
    expect(isWithinOffice({ latitude: -6.1734, longitude: 106.827153 }, office)).toBe(false);
  });

  it("menghitung jarak dalam meter", () => {
    const d = distanceMeters(office, { latitude: -6.1734, longitude: 106.827153 });
    expect(d).toBeGreaterThan(210);
    expect(d).toBeLessThan(230);
  });

  it("urutan absen: masuk, lalu pulang, lalu selesai", () => {
    expect(nextKind({ masuk: null, pulang: null })).toBe("masuk");
    expect(nextKind({ masuk: "2026-12-22T01:00:00Z", pulang: null })).toBe("pulang");
    expect(nextKind({ masuk: "2026-12-22T01:00:00Z", pulang: "2026-12-22T10:00:00Z" })).toBeNull();
  });

  it("hari kerja mengikuti WIB", () => {
    // 22 Des 18:30 UTC = 23 Des 01:30 WIB
    expect(wibDateString(new Date("2026-12-22T18:30:00Z"))).toBe("2026-12-23");
    expect(wibDateString(new Date("2026-12-22T16:59:00Z"))).toBe("2026-12-22");
  });
});
