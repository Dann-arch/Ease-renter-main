import { useEffect, useState } from "react";
import { Plus, Loader2, UserCircle, Search, Pencil, Trash2, Phone, Mail, MapPin } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger,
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

interface Owner {
  id: string;
  full_name: string;
  id_number: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  created_at: string;
}

interface Property {
  id: string;
  name: string;
  contact_owner_id: string | null;
}

const emptyForm = { full_name: "", id_number: "", phone: "", email: "", address: "" };

const Owners = () => {
  const [owners, setOwners] = useState<Owner[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingOwner, setEditingOwner] = useState<Owner | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [assignPropId, setAssignPropId] = useState("");
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    const [ownerRes, propRes] = await Promise.all([
      supabase.from("owners").select("*").order("created_at", { ascending: false }),
      supabase.from("properties").select("id, name, contact_owner_id"),
    ]);
    setOwners((ownerRes.data as Owner[]) ?? []);
    setProperties((propRes.data as Property[]) ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openAdd = () => {
    setEditingOwner(null);
    setForm(emptyForm);
    setAssignPropId("");
    setDialogOpen(true);
  };

  const openEdit = (owner: Owner) => {
    setEditingOwner(owner);
    setForm({
      full_name: owner.full_name,
      id_number: owner.id_number ?? "",
      phone: owner.phone ?? "",
      email: owner.email ?? "",
      address: owner.address ?? "",
    });
    const assigned = properties.find((p) => p.contact_owner_id === owner.id);
    setAssignPropId(assigned?.id ?? "");
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.full_name) return;
    setSubmitting(true);

    if (editingOwner) {
      const { error } = await supabase.from("owners").update({
        full_name: form.full_name,
        id_number: form.id_number || null,
        phone: form.phone || null,
        email: form.email || null,
        address: form.address || null,
      }).eq("id", editingOwner.id);
      if (error) {
        toast({ title: "Error updating owner", description: error.message, variant: "destructive" });
        setSubmitting(false);
        return;
      }
    } else {
      const { data, error } = await supabase.from("owners").insert({
        full_name: form.full_name,
        id_number: form.id_number || null,
        phone: form.phone || null,
        email: form.email || null,
        address: form.address || null,
      }).select("id").single();
      if (error) {
        toast({ title: "Error adding owner", description: error.message, variant: "destructive" });
        setSubmitting(false);
        return;
      }
      // Assign property if selected
      if (assignPropId && data) {
        await supabase.from("properties").update({ contact_owner_id: data.id }).eq("id", assignPropId);
      }
    }

    // Update property assignment for edit
    if (editingOwner) {
      // Unassign old properties
      const oldProps = properties.filter((p) => p.contact_owner_id === editingOwner.id);
      for (const p of oldProps) {
        if (p.id !== assignPropId) {
          await supabase.from("properties").update({ contact_owner_id: null }).eq("id", p.id);
        }
      }
      if (assignPropId) {
        await supabase.from("properties").update({ contact_owner_id: editingOwner.id }).eq("id", assignPropId);
      }
    }

    toast({ title: editingOwner ? "Owner updated" : "Owner added successfully" });
    setForm(emptyForm);
    setDialogOpen(false);
    setEditingOwner(null);
    fetchData();
    setSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("owners").delete().eq("id", id);
    if (error) {
      toast({ title: "Error deleting owner", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Owner deleted" });
      fetchData();
    }
  };

  const filtered = owners.filter((o) =>
    o.full_name.toLowerCase().includes(search.toLowerCase()) ||
    (o.phone ?? "").includes(search) ||
    (o.email ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const getAssignedProperty = (ownerId: string) => properties.find((p) => p.contact_owner_id === ownerId);

  if (loading) {
    return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Property Owners</h1>
          <p className="text-sm text-muted-foreground">{owners.length} owners</p>
        </div>
        <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" />Add Owner</Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search by name, phone or email..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editingOwner ? "Edit Owner" : "Add New Owner"}</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Full Name</Label>
              <Input placeholder="e.g. John Kamau" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>ID Number</Label>
                <Input placeholder="e.g. 12345678" value={form.id_number} onChange={(e) => setForm({ ...form, id_number: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input placeholder="0712 345 678" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Email</Label>
                <Input placeholder="email@example.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Address / Location</Label>
                <Input placeholder="e.g. Kilimani, Nairobi" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Assign Property</Label>
              <Select value={assignPropId} onValueChange={setAssignPropId}>
                <SelectTrigger><SelectValue placeholder="Select property (optional)" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No property</SelectItem>
                  {properties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={handleSave} disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingOwner ? "Update Owner" : "Add Owner"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {owners.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <UserCircle className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">No owners yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Add property owners as contact records.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Contact</TableHead>
                    <TableHead>ID No.</TableHead>
                    <TableHead>Property</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((owner) => {
                    const assignedProp = getAssignedProperty(owner.id);
                    return (
                      <TableRow key={owner.id}>
                        <TableCell>
                          <p className="font-medium text-foreground">{owner.full_name}</p>
                          {owner.address && <p className="flex items-center gap-1 text-xs text-muted-foreground"><MapPin className="h-3 w-3" />{owner.address}</p>}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {owner.phone && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="h-3 w-3" />{owner.phone}</div>}
                          {owner.email && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Mail className="h-3 w-3" />{owner.email}</div>}
                        </TableCell>
                        <TableCell className="text-sm">{owner.id_number ?? "—"}</TableCell>
                        <TableCell className="text-sm font-medium">{assignedProp?.name ?? "—"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(owner)}>
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Delete owner?</AlertDialogTitle>
                                  <AlertDialogDescription>This will permanently remove {owner.full_name}.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(owner.id)}>Delete</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Owners;
