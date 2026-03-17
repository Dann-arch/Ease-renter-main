import { useEffect, useState } from "react";
import { Plus, Loader2, Home, Search, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface Unit {
  id: string;
  property_id: string;
  unit_number: string;
  size: string | null;
  rent: number;
  deposit: number;
  status: string;
  created_at: string;
  properties?: { name: string } | null;
}

const emptyForm = { property_id: "", unit_number: "", size: "", rent: "", deposit: "" };

const Units = () => {
  const [units, setUnits] = useState<Unit[]>([]);
  const [properties, setProperties] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [search, setSearch] = useState("");
  const [filterProperty, setFilterProperty] = useState<string>("all");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    const [unitRes, propRes] = await Promise.all([
      supabase.from("units").select("*, properties(name)").order("unit_number"),
      supabase.from("properties").select("id, name").eq("is_active", true),
    ]);
    setUnits((unitRes.data as Unit[]) ?? []);
    setProperties(propRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openAdd = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (unit: Unit) => {
    setEditingId(unit.id);
    setForm({
      property_id: unit.property_id,
      unit_number: unit.unit_number,
      size: unit.size ?? "",
      rent: String(unit.rent),
      deposit: String(unit.deposit),
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.unit_number || (!editingId && !form.property_id)) return;
    setSubmitting(true);

    if (editingId) {
      const { error } = await supabase.from("units").update({
        unit_number: form.unit_number,
        size: form.size || null,
        rent: parseFloat(form.rent) || 0,
        deposit: parseFloat(form.deposit) || 0,
      }).eq("id", editingId);
      if (error) {
        toast({ title: "Error updating unit", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Unit updated" });
        setDialogOpen(false);
        fetchData();
      }
    } else {
      const { error } = await supabase.from("units").insert({
        property_id: form.property_id,
        unit_number: form.unit_number,
        size: form.size || null,
        rent: parseFloat(form.rent) || 0,
        deposit: parseFloat(form.deposit) || 0,
      });
      if (error) {
        toast({ title: "Error adding unit", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Unit added successfully" });
        setDialogOpen(false);
        fetchData();
      }
    }
    setForm(emptyForm);
    setEditingId(null);
    setSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("units").delete().eq("id", id);
    if (error) {
      toast({ title: "Error deleting unit", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Unit deleted" });
      fetchData();
    }
  };

  const filtered = units.filter((u) => {
    const matchSearch = u.unit_number.toLowerCase().includes(search.toLowerCase()) ||
      (u.properties?.name ?? "").toLowerCase().includes(search.toLowerCase());
    const matchProp = filterProperty === "all" || u.property_id === filterProperty;
    return matchSearch && matchProp;
  });

  const statusColor = (status: string) => {
    switch (status) {
      case "occupied": return "bg-success/10 text-success";
      case "vacant": return "bg-warning/10 text-warning";
      default: return "bg-muted text-muted-foreground";
    }
  };

  if (loading) {
    return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Units</h1>
          <p className="text-sm text-muted-foreground">{units.length} units across all properties</p>
        </div>
        <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" />Add Unit</Button>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingId ? "Edit Unit" : "Add New Unit"}</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            {!editingId && (
              <div className="space-y-2">
                <Label>Property</Label>
                <Select value={form.property_id} onValueChange={(v) => setForm({ ...form, property_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select property" /></SelectTrigger>
                  <SelectContent>
                    {properties.map((p) => (
                      <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Unit Number</Label>
                <Input placeholder="e.g. PK1 or BM4" value={form.unit_number} onChange={(e) => setForm({ ...form, unit_number: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Size</Label>
                <Input placeholder="e.g. Bedsitter, 1BR" value={form.size} onChange={(e) => setForm({ ...form, size: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Monthly Rent (KES)</Label>
                <Input type="number" placeholder="15000" value={form.rent} onChange={(e) => setForm({ ...form, rent: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Deposit (KES)</Label>
                <Input type="number" placeholder="15000" value={form.deposit} onChange={(e) => setForm({ ...form, deposit: e.target.value })} />
              </div>
            </div>
            <Button className="w-full" onClick={handleSave} disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingId ? "Update Unit" : "Add Unit"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by unit number or property..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={filterProperty} onValueChange={setFilterProperty}>
          <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="All Properties" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Properties</SelectItem>
            {properties.map((p) => (
              <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {units.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Home className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">No units yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Add a property first, then create units under it.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Unit</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead>Size</TableHead>
                    <TableHead>Rent</TableHead>
                    <TableHead>Deposit</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((unit) => (
                    <TableRow key={unit.id}>
                      <TableCell className="font-semibold text-foreground">{unit.unit_number}</TableCell>
                      <TableCell>{unit.properties?.name ?? "—"}</TableCell>
                      <TableCell>{unit.size ?? "—"}</TableCell>
                      <TableCell className="font-medium">KES {Number(unit.rent).toLocaleString()}</TableCell>
                      <TableCell>KES {Number(unit.deposit).toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={statusColor(unit.status)}>{unit.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(unit)}>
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
                                <AlertDialogTitle>Delete unit?</AlertDialogTitle>
                                <AlertDialogDescription>This will permanently remove unit {unit.unit_number}.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(unit.id)}>Delete</AlertDialogAction>
                              </AlertDialogFooter>
                            </AlertDialogContent>
                          </AlertDialog>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Units;
