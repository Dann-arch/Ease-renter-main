import { useEffect, useState } from "react";
import { Plus, Loader2, Shield, Search, Trash2, Phone, Mail } from "lucide-react";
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

interface AgentRow {
  user_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  assignments: { property_id: string; property_name: string }[];
}

const Agents = () => {
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [properties, setProperties] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [assignAgent, setAssignAgent] = useState("");
  const [assignProp, setAssignProp] = useState("");
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    const [rolesRes, profilesRes, assignmentsRes, propRes] = await Promise.all([
      supabase.from("user_roles").select("user_id").eq("role", "field_officer"),
      supabase.from("profiles").select("id, full_name, email, phone"),
      supabase.from("property_assignments").select("user_id, property_id, properties(name)"),
      supabase.from("properties").select("id, name").eq("is_active", true),
    ]);

    const fieldOfficerIds = (rolesRes.data ?? []).map((r) => r.user_id);
    const profiles = profilesRes.data ?? [];
    const assignments = (assignmentsRes.data ?? []) as any[];

    const agentList: AgentRow[] = fieldOfficerIds.map((uid) => {
      const profile = profiles.find((p) => p.id === uid);
      const userAssignments = assignments
        .filter((a) => a.user_id === uid)
        .map((a) => ({ property_id: a.property_id, property_name: a.properties?.name ?? "Unknown" }));
      return {
        user_id: uid,
        full_name: profile?.full_name ?? "Unknown",
        email: profile?.email ?? null,
        phone: profile?.phone ?? null,
        assignments: userAssignments,
      };
    });

    setAgents(agentList);
    setProperties(propRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const handleAssign = async () => {
    if (!assignAgent || !assignProp) return;
    setSubmitting(true);
    const { error } = await supabase.from("property_assignments").insert({ user_id: assignAgent, property_id: assignProp });
    if (error) {
      toast({ title: "Error assigning property", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Property assigned to agent" });
      setDialogOpen(false);
      setAssignAgent("");
      setAssignProp("");
      fetchData();
    }
    setSubmitting(false);
  };

  const handleUnassign = async (userId: string, propertyId: string) => {
    const { error } = await supabase.from("property_assignments").delete().eq("user_id", userId).eq("property_id", propertyId);
    if (error) {
      toast({ title: "Error removing assignment", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Assignment removed" });
      fetchData();
    }
  };

  const handleRemoveAgent = async (userId: string) => {
    // Remove all assignments, then remove role
    await supabase.from("property_assignments").delete().eq("user_id", userId);
    const { error } = await supabase.from("user_roles").delete().eq("user_id", userId).eq("role", "field_officer");
    if (error) {
      toast({ title: "Error removing agent", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Agent removed" });
      fetchData();
    }
  };

  const filtered = agents.filter((a) =>
    a.full_name.toLowerCase().includes(search.toLowerCase()) ||
    (a.email ?? "").toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Field Agents</h1>
          <p className="text-sm text-muted-foreground">{agents.length} field officers</p>
        </div>
        <Button onClick={() => setDialogOpen(true)}><Plus className="mr-2 h-4 w-4" />Assign Property</Button>
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search agents..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Assign Property to Agent</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Field Agent</Label>
              <Select value={assignAgent} onValueChange={setAssignAgent}>
                <SelectTrigger><SelectValue placeholder="Select agent" /></SelectTrigger>
                <SelectContent>
                  {agents.map((a) => <SelectItem key={a.user_id} value={a.user_id}>{a.full_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Property</Label>
              <Select value={assignProp} onValueChange={setAssignProp}>
                <SelectTrigger><SelectValue placeholder="Select property" /></SelectTrigger>
                <SelectContent>
                  {properties.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <Button className="w-full" onClick={handleAssign} disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              Assign Property
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {agents.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Shield className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">No field agents yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Field officers will appear here after they sign up with the "Field Officer" role.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead className="hidden sm:table-cell">Contact</TableHead>
                    <TableHead>Assigned Properties</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((agent) => (
                    <TableRow key={agent.user_id}>
                      <TableCell className="font-medium text-foreground">{agent.full_name}</TableCell>
                      <TableCell className="hidden sm:table-cell">
                        {agent.phone && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Phone className="h-3 w-3" />{agent.phone}</div>}
                        {agent.email && <div className="flex items-center gap-1 text-xs text-muted-foreground"><Mail className="h-3 w-3" />{agent.email}</div>}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {agent.assignments.length === 0 && <span className="text-xs text-muted-foreground">None</span>}
                          {agent.assignments.map((a) => (
                            <Badge key={a.property_id} variant="secondary" className="text-xs">
                              {a.property_name}
                              <button className="ml-1 text-destructive hover:text-destructive/80" onClick={() => handleUnassign(agent.user_id, a.property_id)} title="Remove assignment">×</button>
                            </Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => { setAssignAgent(agent.user_id); setDialogOpen(true); }}>
                            <Plus className="mr-1 h-3 w-3" /> Assign
                          </Button>
                          <AlertDialog>
                            <AlertDialogTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive">
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </AlertDialogTrigger>
                            <AlertDialogContent>
                              <AlertDialogHeader>
                                <AlertDialogTitle>Remove agent?</AlertDialogTitle>
                                <AlertDialogDescription>This will remove {agent.full_name}'s field officer role and all property assignments.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleRemoveAgent(agent.user_id)}>Remove</AlertDialogAction>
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

export default Agents;
