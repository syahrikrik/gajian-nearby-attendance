import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { NIK_PATTERN } from "./attendance";
import { storeIdSchema } from "./kasir-candu";
import { checkEmployeeByNik, getKasirStore, recordAttendance } from "./attendance.server";

const nikSchema = z.string().trim().regex(NIK_PATTERN);

export const getStore = createServerFn({ method: "GET" })
  .inputValidator((d) => z.object({ storeId: storeIdSchema.optional() }).parse(d))
  .handler(async ({ data }) => getKasirStore(data.storeId));

// Public by design: employees identify with their NIK only (no sign-in).
export const checkEmployee = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ storeId: storeIdSchema, nik: nikSchema }).parse(d))
  .handler(async ({ data }) => checkEmployeeByNik(data.storeId, data.nik));

export const submitAttendance = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        storeId: storeIdSchema,
        kind: z.enum(["masuk", "pulang"]),
        nik: nikSchema,
        photo: z.string().min(100).max(1_500_000),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracy: z.number().min(0).max(100_000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => recordAttendance(data));
