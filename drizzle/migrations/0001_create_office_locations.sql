CREATE TABLE public.office_locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  radius_m integer NOT NULL DEFAULT 100,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.office_locations TO service_role;
ALTER TABLE public.office_locations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.attendance_records ADD COLUMN distance_m double precision;

INSERT INTO public.office_locations (name, latitude, longitude, radius_m) VALUES
  ('Kantor (lokasi sementara: Monas, Jakarta)', -6.175392, 106.827153, 100);