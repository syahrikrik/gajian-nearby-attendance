import { useCallback, useEffect, useState } from "react";

export type GeoState =
  | { status: "idle" | "loading" }
  | { status: "ok"; latitude: number; longitude: number; accuracy: number }
  | { status: "error"; message: string };

export function useGeolocation(enabled: boolean) {
  const [state, setState] = useState<GeoState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setState({ status: "idle" });
      return;
    }
    if (!("geolocation" in navigator)) {
      setState({ status: "error", message: "Perangkat ini tidak mendukung GPS." });
      return;
    }
    setState({ status: "loading" });
    const id = navigator.geolocation.watchPosition(
      (pos) =>
        setState({
          status: "ok",
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      (err) =>
        setState({
          status: "error",
          message:
            err.code === err.PERMISSION_DENIED
              ? "Izin lokasi ditolak. Izinkan akses lokasi di pengaturan browser."
              : "Lokasi belum didapat. Pastikan GPS aktif lalu coba lagi.",
        }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, retry };
}
