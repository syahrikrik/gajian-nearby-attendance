import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  check: vi.fn(),
  submit: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: { component: ComponentType }) => ({
    options,
    useSearch: () => ({ store: "7adc15a3-a4d6-4cb1-95f5-225cd01f2efe" }),
    useLoaderData: () => ({ ok: true, store: { name: "Toko pengujian" } }),
  }),
}));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/attendance.functions", () => ({
  checkEmployee: mocks.check,
  submitAttendance: mocks.submit,
  getStore: vi.fn(),
}));
vi.mock("@/hooks/use-geolocation", () => ({
  useGeolocation: () => ({
    state: { status: "ok", latitude: -6, longitude: 106, accuracy: 10 },
    retry: vi.fn(),
  }),
}));
vi.mock("@/components/SelfieCamera", () => ({
  SelfieCamera: ({ onCapture }: { onCapture: (photo: string) => void }) => (
    <button onClick={() => onCapture("data:image/jpeg;base64,dGVzdA==")}>Foto uji</button>
  ),
}));

import { Route } from "@/routes/index";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Pergantian karyawan setelah absensi", () => {
  it.each(["masuk", "pulang"])("mengosongkan NIK setelah absen %s berhasil", async (kind) => {
    mocks.check.mockResolvedValue({
      found: true,
      name: "Karyawan uji",
      position: null,
      today: { masuk: kind === "pulang" ? "2026-12-23T01:00:00Z" : null, pulang: null },
      gps: { required: true, hasBranchAnchor: true, radiusMeters: 100 },
      branchName: "Cabang uji",
      storeName: "Toko pengujian",
    });
    mocks.submit.mockResolvedValue({
      ok: true, kind, name: "Karyawan uji", recordedAt: "2026-12-23T10:00:00Z", distanceM: 10,
    });
    const Portal = Route.options.component as ComponentType;
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}><Portal /></QueryClientProvider>);
    fireEvent.change(screen.getByLabelText("NIK"), { target: { value: "252510" } });
    fireEvent.click(screen.getByRole("button", { name: "Lanjutkan" }));
    fireEvent.click(await screen.findByRole("button", { name: "Foto uji" }));
    fireEvent.click(screen.getByRole("button", { name: kind === "masuk" ? "Absen Masuk" : "Absen Pulang" }));
    fireEvent.click(await screen.findByRole("button", { name: "Selesai" }));
    await waitFor(() => expect(screen.getByLabelText("NIK")).toHaveValue(""));
    expect(screen.getByLabelText("NIK")).toHaveFocus();
    fireEvent.change(screen.getByLabelText("NIK"), { target: { value: "1002" } });
    expect(screen.getByLabelText("NIK")).toHaveValue("1002");
  });
});