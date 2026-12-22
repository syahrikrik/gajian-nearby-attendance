import { supabaseAdmin } from "@/integrations/supabase/client.server";
import {
  distanceMeters,
  nextKind,
  wibDateString,
  type AttendanceKind,
  type OfficeInfo,
  type TodayStatus,
} from "./attendance";

export type CheckResult =
  | { found: false }
  | {
      found: true;
      name: string;
      position: string | null;
      today: TodayStatus;
      office: OfficeInfo | null;
    };

export type SubmitResult =
  | { ok: true; kind: AttendanceKind; recordedAt: string; distanceM: number; name: string }
  | { ok: false; error: string };

async function findEmployee(nik: string) {
  const { data, error } = await supabaseAdmin
    .from("employees")
    .select("id, full_name, position")
    .eq("nik", nik)
    .eq("is_active", true)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function getOffice(): Promise<OfficeInfo | null> {
  const { data, error } = await supabaseAdmin
    .from("office_locations")
    .select("name, latitude, longitude, radius_m")
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    name: data.name,
    latitude: data.latitude,
    longitude: data.longitude,
    radiusM: data.radius_m,
  };
}

async function getToday(employeeId: string, workDate: string): Promise<TodayStatus> {
  const { data, error } = await supabaseAdmin
    .from("attendance_records")
    .select("kind, recorded_at")
    .eq("employee_id", employeeId)
    .eq("work_date", workDate);
  if (error) throw new Error(error.message);
  const today: TodayStatus = { masuk: null, pulang: null };
  for (const row of data) {
    if (row.kind === "masuk") today.masuk = row.recorded_at;
    if (row.kind === "pulang") today.pulang = row.recorded_at;
  }
  return today;
}

export async function checkEmployeeByNik(nik: string): Promise<CheckResult> {
  const employee = await findEmployee(nik);
  if (!employee) return { found: false };
  const [today, office] = await Promise.all([
    getToday(employee.id, wibDateString(new Date())),
    getOffice(),
  ]);
  return { found: true, name: employee.full_name, position: employee.position, today, office };
}

function decodeJpegDataUrl(dataUrl: string): Uint8Array | null {
  const prefix = "data:image/jpeg;base64,";
  if (!dataUrl.startsWith(prefix)) return null;
  try {
    const binary = atob(dataUrl.slice(prefix.length));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
    return bytes;
  } catch {
    return null;
  }
}

export async function recordAttendance(input: {
  nik: string;
  photo: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
}): Promise<SubmitResult> {
  const employee = await findEmployee(input.nik);
  if (!employee) return { ok: false, error: "NIK tidak terdaftar." };

  const office = await getOffice();
  if (!office) return { ok: false, error: "Lokasi kantor belum diatur. Hubungi admin." };

  const distanceM = distanceMeters(input, office);
  if (distanceM > office.radiusM) {
    return {
      ok: false,
      error: `Anda berada ${Math.round(distanceM)} m dari kantor. Absen hanya bisa dalam jarak ${office.radiusM} m.`,
    };
  }

  const now = new Date();
  const workDate = wibDateString(now);
  const kind = nextKind(await getToday(employee.id, workDate));
  if (!kind) return { ok: false, error: "Absen masuk dan pulang hari ini sudah tercatat." };

  const bytes = decodeJpegDataUrl(input.photo);
  if (!bytes) return { ok: false, error: "Foto tidak valid. Silakan ambil ulang swafoto." };

  const photoPath = `${workDate}/${input.nik}-${kind}-${crypto.randomUUID()}.jpg`;
  const upload = await supabaseAdmin.storage
    .from("selfies")
    .upload(photoPath, bytes, { contentType: "image/jpeg" });
  if (upload.error) {
    console.error("selfie upload failed", upload.error);
    return { ok: false, error: "Gagal menyimpan foto. Coba lagi." };
  }

  const { error } = await supabaseAdmin.from("attendance_records").insert({
    employee_id: employee.id,
    kind,
    work_date: workDate,
    photo_path: photoPath,
    latitude: input.latitude,
    longitude: input.longitude,
    accuracy_m: input.accuracy,
    distance_m: distanceM,
    recorded_at: now.toISOString(),
  });
  if (error) {
    await supabaseAdmin.storage.from("selfies").remove([photoPath]);
    if (error.code === "23505") {
      return { ok: false, error: "Absen ini sudah tercatat sebelumnya." };
    }
    console.error("attendance insert failed", error);
    return { ok: false, error: "Gagal menyimpan absen. Coba lagi." };
  }

  return { ok: true, kind, recordedAt: now.toISOString(), distanceM, name: employee.full_name };
}
