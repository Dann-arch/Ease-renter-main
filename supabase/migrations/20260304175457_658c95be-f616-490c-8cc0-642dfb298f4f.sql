
-- Add is_active to properties
ALTER TABLE public.properties ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

-- Create units table
CREATE TABLE public.units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id uuid NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  unit_number text NOT NULL,
  size text,
  rent numeric NOT NULL DEFAULT 0,
  deposit numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'vacant',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(property_id, unit_number)
);

-- Add unit_id to tenants (nullable for migration)
ALTER TABLE public.tenants ADD COLUMN IF NOT EXISTS unit_id uuid REFERENCES public.units(id);

-- Enable RLS on units
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;

-- RLS policies for units (same pattern as properties)
CREATE POLICY "Read units" ON public.units FOR SELECT TO authenticated
  USING (
    is_super_admin() OR is_property_manager() OR user_owns_property(property_id) OR is_assigned_to_property(property_id)
  );

CREATE POLICY "Create units" ON public.units FOR INSERT TO authenticated
  WITH CHECK (
    is_super_admin() OR is_property_manager() OR user_owns_property(property_id)
  );

CREATE POLICY "Update units" ON public.units FOR UPDATE TO authenticated
  USING (
    is_super_admin() OR is_property_manager() OR user_owns_property(property_id)
  );

CREATE POLICY "Delete units" ON public.units FOR DELETE TO authenticated
  USING (
    is_super_admin() OR is_property_manager()
  );

-- Updated_at trigger for units
CREATE TRIGGER update_units_updated_at
  BEFORE UPDATE ON public.units
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();
