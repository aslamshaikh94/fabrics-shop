ALTER TABLE public.customers
ADD COLUMN IF NOT EXISTS measurements jsonb NOT NULL
DEFAULT '{"unit":"in","shirt":{},"pants":{}}'::jsonb;
