import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  UserRound,
} from "lucide-react";
import { z } from "zod";
import { gpsConfigurationError, STORE_PATTERN, type BranchGps } from "@/lib/kasir-candu";
import { toast } from "sonner";

import { SelfieCamera } from "@/components/SelfieCamera";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useGeolocation } from "@/hooks/use-geolocation";
import {
  KIND_LABEL,
  NIK_PATTERN,
  formatDistance,
  formatWibTime,
  nextKind,
  type AttendanceKind,
  type TodayStatus,
} from "@/lib/attendance";
import { checkEmployee, getStore, submitAttendance } from "@/lib/attendance.functions";

export const Route = createFileRoute("/")({
  validateSearch: z.object({ store: z.string().optional() }),
  loaderDeps: ({ search }) => ({ store: search.store }),
  loader: ({ deps }) =>
    STORE_PATTERN.test(deps.store ?? "")
      ? getStore({ data: { storeId: deps.store! } })
      : Promise.resolve({
          ok: false as const,
          error:
            "Link absensi tidak lengkap atau tidak valid. Minta link dengan parameter toko dari pemilik Kasir Candu.",
        }),
  errorComponent: () => (
    <p role="alert" className="p-6">
      Tidak dapat memuat toko. Muat ulang untuk mencoba lagi.
    </p>
  ),
  notFoundComponent: () => <p className="p-6">Toko tidak ditemukan.</p>,
  head: ({ loaderData }) => ({
    links: [
      {
        rel: "manifest",
        href: loaderData?.ok
          ? `/api/public/manifest?store=${encodeURIComponent(loaderData.store.id)}`
          : "/manifest.webmanifest",
      },
    ],
    meta: [
      { title: "Absen Karyawan — Gajian Candu" },
      {
        name: "description",
        content:
          "Absen masuk dan pulang karyawan Gajian Candu: ketik NIK, ambil swafoto, dan lokasi GPS tercatat otomatis.",
      },
      { property: "og:title", content: "Absen Karyawan — Gajian Candu" },
      {
        property: "og:description",
        content:
          "Absen masuk dan pulang karyawan Gajian Candu: ketik NIK, ambil swafoto, dan lokasi GPS tercatat otomatis.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

interface Employee {
  nik: string;
  name: string;
  position: string | null;
  today: TodayStatus;
  gps: BranchGps;
  branchName: string;
  storeName: string;
}

interface Receipt {
  kind: AttendanceKind;
  recordedAt: string;
  distanceM: number | null;
  name: string;
  photo: string;
}

function useNow() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

function Header({ storeName }: { storeName?: string }) {
  const now = useNow();
  const time = now
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      })
        .format(now)
        .replaceAll(".", ":")
    : "--:--:--";
  const date = now
    ? new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(now)
    : " ";

  return (
    <header className="rounded-b-[2rem] bg-(image:--gradient-hero) px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 text-primary-foreground shadow-soft">
      <div className="relative mx-auto max-w-md">
        <img
          src="/logo-mark.png"
          alt="Logo candulabs.id"
          className="pointer-events-none absolute top-0 right-0 w-[6.75rem] select-none sm:w-[7.75rem]"
        />
        <div className="pr-[7.25rem] sm:pr-[8.25rem]">
          <h1 className="pt-2 text-[1.75rem] leading-none font-extrabold tracking-tight text-white sm:text-[2rem]">
            candulabs.id
          </h1>
          <p className="mt-1 truncate text-sm font-bold text-accent">
            {storeName ?? "Absensi Karyawan"}
          </p>
          <p className="mt-3 text-sm font-medium capitalize text-white/90">{date}</p>
        </div>
        <div className="mt-1 flex items-center gap-3">
          <span className="text-[2.65rem] leading-none font-extrabold tracking-tight text-white tabular-nums sm:text-5xl">
            {time}
          </span>
          <span className="mt-2 rounded-full bg-accent px-2.5 py-0.5 text-xs font-extrabold text-accent-foreground">
            WIB
          </span>
        </div>
      </div>
    </header>
  );
}

function TodayCard({ today }: { today: TodayStatus }) {
  const items: { kind: AttendanceKind; icon: typeof LogIn }[] = [
    { kind: "masuk", icon: LogIn },
    { kind: "pulang", icon: LogOut },
  ];
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map(({ kind, icon: Icon }) => {
        const at = today[kind];
        return (
          <div key={kind} className="rounded-2xl bg-secondary px-4 py-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Icon className="size-3.5" aria-hidden /> {KIND_LABEL[kind]}
            </p>
            <p className="mt-1 text-xl font-bold tabular-nums">{at ? formatWibTime(at) : "—"}</p>
          </div>
        );
      })}
    </div>
  );
}

function Index() {
  const { store } = Route.useSearch();
  return <AttendancePortal key={store ?? ""} />;
}

function AttendancePortal() {
  const { store: storeId = "" } = Route.useSearch();
  const storeResult = Route.useLoaderData();
  const [nik, setNik] = useState("");
  const [nikError, setNikError] = useState<string | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);

  const kind = employee ? nextKind(employee.today) : null;
  const capturing = employee !== null && kind !== null && receipt === null;
  const { state: geo, retry: retryGeo } = useGeolocation(capturing);

  const check = useServerFn(checkEmployee);
  const submit = useServerFn(submitAttendance);

  const checkMutation = useMutation({
    mutationFn: (value: string) => check({ data: { storeId, nik: value } }),
    onSuccess: (res, value) => {
      if (!res.found) {
        setNikError(res.error);
        return;
      }
      setEmployee({ nik: value, ...res });
    },
    onError: () => toast.error("Gagal memeriksa NIK. Periksa koneksi internet Anda."),
  });

  const submitMutation = useMutation({
    mutationFn: (input: {
      storeId: string;
      kind: AttendanceKind;
      nik: string;
      photo: string;
      latitude: number;
      longitude: number;
      accuracy: number | null;
    }) => submit({ data: input }),
    onSuccess: (res, input) => {
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setNik("");
      setReceipt({ ...res, photo: input.photo });
    },
    onError: () => toast.error("Gagal mengirim absen. Periksa koneksi internet Anda."),
  });

  const onSubmitNik = (e: FormEvent) => {
    e.preventDefault();
    if (!storeResult.ok) return;
    const value = nik.trim();
    if (!NIK_PATTERN.test(value)) {
      setNikError("NIK berisi 2–40 huruf, angka, titik, garis bawah, atau tanda hubung.");
      return;
    }
    setNikError(null);
    checkMutation.mutate(value);
  };

  const reset = () => {
    setNik("");
    setEmployee(null);
    setPhoto(null);
    setReceipt(null);
    setNikError(null);
  };

  const gpsError = employee ? gpsConfigurationError(employee.gps) : null;
  const canSubmit = capturing && photo !== null && geo.status === "ok" && gpsError === null;

  return (
    <div className="min-h-dvh bg-background pb-[max(2rem,env(safe-area-inset-bottom))]">
      <Header {...(storeResult.ok ? { storeName: storeResult.store.name } : {})} />

      <main className="mx-auto -mt-4 max-w-md px-4">
        {!storeResult.ok && (
          <section
            role="alert"
            className="rounded-3xl border border-border bg-card p-5 shadow-soft"
          >
            <h2 className="text-xl font-bold">Link toko diperlukan</h2>
            <p className="mt-2 text-sm text-muted-foreground">{storeResult.error}</p>
          </section>
        )}
        {storeResult.ok && !employee && (
          <form
            onSubmit={onSubmitNik}
            className="rounded-3xl border border-border bg-card p-5 shadow-soft"
            noValidate
          >
            <h2 className="text-xl font-bold">Absen sekarang</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Ketik NIK Anda, lalu ambil swafoto. Lokasi tercatat otomatis.
            </p>
            <div className="mt-5 space-y-2">
              <Label htmlFor="nik">NIK</Label>
              <Input
                id="nik"
                name="nik"
                autoFocus
                inputMode="text"
                autoComplete="off"
                maxLength={40}
                placeholder="Contoh: 1001"
                value={nik}
                onChange={(e) => {
                  setNik(e.target.value);
                  setNikError(null);
                }}
                aria-invalid={nikError !== null}
                aria-describedby={nikError ? "nik-error" : undefined}
                className="h-14 rounded-2xl px-4 text-2xl font-bold tracking-widest tabular-nums md:text-2xl"
              />
              {nikError && (
                <p id="nik-error" role="alert" className="text-sm font-medium text-destructive">
                  {nikError}
                </p>
              )}
            </div>
            <Button
              type="submit"
              className="mt-5 h-14 w-full rounded-2xl text-base font-bold"
              disabled={checkMutation.isPending}
            >
              {checkMutation.isPending ? (
                <>
                  <Loader2 className="animate-spin" aria-hidden /> Memeriksa…
                </>
              ) : (
                <>
                  Lanjut <ArrowRight aria-hidden />
                </>
              )}
            </Button>
          </form>
        )}

        {employee && !receipt && (
          <section className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-soft">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-foreground">
                  <UserRound className="size-5" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-base font-bold">{employee.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    NIK {employee.nik}
                    {employee.position ? ` · ${employee.position}` : ""}
                  </p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={reset}>
                Ganti NIK
              </Button>
            </div>

            <p className="text-sm text-muted-foreground">
              {employee.branchName} · Data dari Kasir Candu
            </p>
            <TodayCard today={employee.today} />
            {gpsError && (
              <p role="alert" className="text-sm text-destructive">
                {gpsError}
              </p>
            )}

            {kind === null ? (
              <div className="rounded-2xl bg-secondary p-4 text-center">
                <CheckCircle2 className="mx-auto size-8 text-success" aria-hidden />
                <p className="mt-2 font-bold">Absen hari ini sudah lengkap</p>
                <p className="text-sm text-muted-foreground">Sampai jumpa besok!</p>
              </div>
            ) : (
              <>
                <SelfieCamera photo={photo} onChange={setPhoto} />

                <div className="rounded-2xl border border-border p-4">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                    <div className="flex min-w-0 items-start gap-2">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                      <div className="min-w-0 text-sm" aria-live="polite">
                        {geo.status === "ok" ? (
                          <>
                            <p className="font-bold text-success">Lokasi GPS berhasil diperoleh</p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              Jarak ke cabang diperiksa Kasir Candu saat absen dikirim (maksimal{" "}
                              {employee.gps.radiusMeters <= 100 ? employee.gps.radiusMeters : 100}{" "}
                              m).
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                              {geo.latitude.toFixed(6)}, {geo.longitude.toFixed(6)} · akurasi ±
                              {Math.round(geo.accuracy)} m
                            </p>
                          </>
                        ) : geo.status === "error" ? (
                          <p className="font-medium text-destructive">{geo.message}</p>
                        ) : (
                          <p className="text-muted-foreground">Mencari lokasi Anda…</p>
                        )}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      onClick={retryGeo}
                      aria-label="Perbarui lokasi"
                    >
                      <RefreshCw aria-hidden />
                    </Button>
                  </div>
                </div>

                <Button
                  type="button"
                  className="h-14 w-full rounded-2xl text-base font-bold"
                  disabled={!canSubmit || submitMutation.isPending}
                  onClick={() => {
                    if (!photo || !kind || geo.status !== "ok") return;
                    submitMutation.mutate({
                      storeId,
                      kind,
                      nik: employee.nik,
                      photo,
                      latitude: geo.latitude,
                      longitude: geo.longitude,
                      accuracy: Number.isFinite(geo.accuracy) ? geo.accuracy : null,
                    });
                  }}
                >
                  {submitMutation.isPending ? (
                    <>
                      <Loader2 className="animate-spin" aria-hidden /> Mengirim…
                    </>
                  ) : (
                    <>Absen {KIND_LABEL[kind]}</>
                  )}
                </Button>
                {!photo && (
                  <p className="text-center text-xs text-muted-foreground">
                    Ambil swafoto dulu untuk melanjutkan.
                  </p>
                )}
              </>
            )}
          </section>
        )}

        {receipt && (
          <section className="rounded-3xl border border-border bg-card p-6 text-center shadow-soft">
            <CheckCircle2 className="mx-auto size-14 text-success" aria-hidden />
            <h2 className="mt-3 text-2xl font-extrabold">
              Absen {KIND_LABEL[receipt.kind]} tercatat
            </h2>
            <p className="mt-1 text-muted-foreground">{receipt.name}</p>
            <p className="mt-2 text-sm text-muted-foreground">Tersimpan di Kasir Candu</p>
            <p className="mt-4 text-5xl font-extrabold tracking-tight tabular-nums">
              {formatWibTime(receipt.recordedAt)}
            </p>
            <p className="text-xs font-semibold text-muted-foreground">WIB</p>
            <div className="mt-5 flex items-center justify-center gap-3">
              <img
                src={receipt.photo}
                alt="Swafoto absen"
                className="size-16 rounded-2xl object-cover"
              />
              <p className="text-left text-sm text-muted-foreground">
                <MapPin className="mr-1 inline size-4 text-primary" aria-hidden />
                {receipt.distanceM === null
                  ? "Lokasi tercatat"
                  : `${formatDistance(receipt.distanceM)} dari kantor`}
              </p>
            </div>
            <Button
              type="button"
              className="mt-6 h-14 w-full rounded-2xl text-base font-bold"
              onClick={reset}
            >
              Selesai
            </Button>
          </section>
        )}

        <p className="mt-6 text-center text-xs text-muted-foreground">
          Butuh bantuan? Hubungi admin atau atasan Anda.
        </p>
      </main>
    </div>
  );
}
