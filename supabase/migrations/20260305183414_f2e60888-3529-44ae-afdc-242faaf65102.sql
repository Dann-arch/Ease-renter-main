
-- Create owners table (contact records, no login)
CREATE TABLE public.owners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  id_number text,
  phone text,
  email text,
  address text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.owners ENABLE ROW LEVEL SECURITY;

-- RLS policies for owners
CREATE POLICY "Read owners" ON public.owners FOR SELECT TO authenticated
  USING (is_super_admin() OR is_property_manager());

CREATE POLICY "Create owners" ON public.owners FOR INSERT TO authenticated
  WITH CHECK (is_super_admin() OR is_property_manager());

CREATE POLICY "Update owners" ON public.owners FOR UPDATE TO authenticated
  USING (is_super_admin() OR is_property_manager());

CREATE POLICY "Delete owners" ON public.owners FOR DELETE TO authenticated
  USING (is_super_admin() OR is_property_manager());

-- Add owner_id FK to properties (links property to an owner contact record)
-- First drop the existing owner_id usage (it currently points to auth.users)
-- We'll add a new column for the contact-record owner
ALTER TABLE public.properties ADD COLUMN contact_owner_id uuid REFERENCES public.owners(id) ON DELETE SET NULL;

-- Trigger for updated_at on owners
CREATE TRIGGER update_owners_updated_at
  BEFORE UPDATE ON public.owners
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
