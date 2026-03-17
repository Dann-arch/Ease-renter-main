import { useEffect, useState } from "react";
import { Building2, Plus, MapPin, Loader2, ToggleLeft, ToggleRight, Pencil, Trash2, Download } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { generatePdf, fmtKES } from "@/lib/pdf-export";

interface PropertyWithUnits {
  id: string;
  name: string;
  address: string;
  property_type: string;
  is_active: boolean;
  total_units: number;
  created_at: string;
  occupied: number;
  vacant: number;
}

const Properties = () => {
  const [properties, setProperties] = useState<PropertyWithUnits[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: "", address: "", property_type: "residential" });
  const { user } = useAuth();
  const { toast } = useToast();

  const fetchProperties = async () => {
    setLoading(true);
    const { data: props, error } = await supabase
      .from("properties")
      .select("id, name, address, property_type, is_active, total_units, created_at")
      .order("created_at", { ascending: false });

    if (error) {
      toast({ title: "Error loading properties", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }

    const { data: units } = await supabase.from("units").select("property_id, status");

    const enriched = (props ?? []).map((p) => {
      const propUnits = (units ?? []).filter((u) => u.property_id === p.id);
      const occupied = propUnits.filter((u) => u.status === "occupied").length;
      return { ...p, occupied, vacant: propUnits.length - occupied };
    });

    setProperties(enriched);
    setLoading(false);
  };

  useEffect(() => { fetchProperties(); }, []);

  const openAdd = () => {
    setEditingId(null);
    setForm({ name: "", address: "", property_type: "residential" });
    setDialogOpen(true);
  };

  const openEdit = (p: PropertyWithUnits) => {
    setEditingId(p.id);
    setForm({ name: p.name, address: p.address, property_type: p.property_type });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.address) return;
    setSubmitting(true);

    if (editingId) {
      const { error } = await supabase.from("properties").update({
        name: form.name,
        address: form.address,
        property_type: form.property_type,
      }).eq("id", editingId);
      if (error) {
        toast({ title: "Error updating property", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Property updated" });
        setDialogOpen(false);
        fetchProperties();
      }
    } else {
      const { error } = await supabase.from("properties").insert({
        name: form.name,
        address: form.address,
        property_type: form.property_type,
        owner_id: user?.id,
      });
      if (error) {
        toast({ title: "Error adding property", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Property added successfully" });
        setDialogOpen(false);
        fetchProperties();
      }
    }
    setForm({ name: "", address: "", property_type: "residential" });
    setEditingId(null);
    setSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("properties").delete().eq("id", id);
    if (error) {
      toast({ title: "Error deleting property", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Property deleted" });
      fetchProperties();
    }
  };

  const toggleActive = async (id: string, currentActive: boolean) => {
    const { error } = await supabase.from("properties").update({ is_active: !currentActive }).eq("id", id);
    if (error) {
      toast({ title: "Error updating property", description: error.message, variant: "destructive" });
    } else {
      setProperties((prev) => prev.map((p) => p.id === id ? { ...p, is_active: !currentActive } : p));
    }
  };

  if (loading) {
    return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Properties</h1>
          <p className="text-sm text-muted-foreground">{properties.length} properties</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => {
            generatePdf({
              title: "Property Occupancy Report",
              filename: "properties-report",
              headers: ["Property", "Location", "Type", "Occupied", "Vacant", "Status"],
              rows: properties.map((p) => [p.name, p.address, p.property_type, p.occupied, p.vacant, p.is_active ? "Active" : "Inactive"]),
              summaryCards: [
                { label: "Properties", value: String(properties.length) },
                { label: "Total Occupied", value: String(properties.reduce((s, p) => s + p.occupied, 0)) },
                { label: "Total Vacant", value: String(properties.reduce((s, p) => s + p.vacant, 0)) },
              ],
            });
          }}><Download className="mr-2 h-4 w-4" />Export PDF</Button>
          <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" />Add Property</Button>
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? "Edit Property" : "Add New Property"}</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Property Name</Label>
              <Input placeholder="e.g. PK or BM" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Location</Label>
              <Input placeholder="e.g. Kilimani, Nairobi" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={form.property_type} onValueChange={(v) => setForm({ ...form, property_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="residential">Residential</SelectItem>
                  <SelectItem value="commercial">Commercial / Business</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={handleSave} disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingId ? "Update Property" : "Add Property"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {properties.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Building2 className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">No properties yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Click "Add Property" to get started.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {properties.map((property) => (
            <Card key={property.id} className={`overflow-hidden transition-all hover:shadow-lg ${!property.is_active ? "opacity-60" : ""}`}>
              <div className={`h-1.5 ${property.is_active ? "bg-gradient-to-r from-primary to-warning" : "bg-muted"}`} />
              <CardContent className="p-5">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-semibold text-foreground">{property.name}</h3>
                    <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" />{property.address}
                    </div>
                  </div>
                  <Badge variant="secondary" className="text-xs">{property.property_type}</Badge>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3">
                  <div className="text-center rounded-lg bg-success/10 p-2">
                    <p className="text-lg font-bold text-success">{property.occupied}</p>
                    <p className="text-xs text-muted-foreground">Occupied</p>
                  </div>
                  <div className="text-center rounded-lg bg-warning/10 p-2">
                    <p className="text-lg font-bold text-warning">{property.vacant}</p>
                    <p className="text-xs text-muted-foreground">Vacant</p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    <Badge variant={property.is_active ? "default" : "secondary"} className="text-xs">
                      {property.is_active ? "Active" : "Inactive"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(property)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive">
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete property?</AlertDialogTitle>
                          <AlertDialogDescription>This will permanently remove {property.name} and may affect related units and tenants.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(property.id)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                    <Button variant="ghost" size="sm" onClick={() => toggleActive(property.id, property.is_active)} className="text-xs h-8">
                      {property.is_active ? <ToggleRight className="mr-1 h-4 w-4 text-success" /> : <ToggleLeft className="mr-1 h-4 w-4 text-muted-foreground" />}
                      {property.is_active ? "Deactivate" : "Activate"}
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
};

export default Properties;
