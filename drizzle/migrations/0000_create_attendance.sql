CREATE TABLE public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nik text NOT NULL UNIQUE,
  full_name text NOT NULL,
  position text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.employees TO service_role;
ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.attendance_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.employees(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('masuk', 'pulang')),
  work_date date NOT NULL,
  photo_path text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  accuracy_m double precision,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (employee_id, work_date, kind)
);
CREATE INDEX attendance_records_work_date_idx ON public.attendance_records (work_date);
GRANT ALL ON public.attendance_records TO service_role;
ALTER TABLE public.attendance_records ENABLE ROW LEVEL SECURITY;

INSERT INTO public.employees (nik, full_name, position) VALUES
  ('1001', 'Budi Santoso', 'Staf Gudang'),
  ('1002', 'Siti Rahmawati', 'Kasir'),
  ('1003', 'Agus Pratama', 'Supervisor');