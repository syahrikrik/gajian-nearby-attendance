import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { NIK_PATTERN } from "./attendance";
import { checkEmployeeByNik, recordAttendance } from "./attendance.server";

const nikSchema = z.string().trim().regex(NIK_PATTERN);

// Public by design: employees identify with their NIK only (no sign-in).
export const checkEmployee = createServerFn({ method: "POST" })
  .inputValidator((d) => z.object({ nik: nikSchema }).parse(d))
  .handler(async ({ data }) => checkEmployeeByNik(data.nik));

export const submitAttendance = createServerFn({ method: "POST" })
  .inputValidator((d) =>
    z
      .object({
        nik: nikSchema,
        photo: z.string().min(100).max(1_500_000),
        latitude: z.number().min(-90).max(90),
        longitude: z.number().min(-180).max(180),
        accuracy: z.number().min(0).max(100_000).nullable(),
      })
      .parse(d),
  )
  .handler(async ({ data }) => recordAttendance(data));
