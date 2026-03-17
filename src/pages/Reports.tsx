import { useEffect, useState } from "react";
import {
  BarChart3, Building2, UserCircle, Shield, Loader2, TrendingUp, Users, Wallet, Download,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { generatePdf, fmtKES } from "@/lib/pdf-export";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";

type ReportView = "properties" | "owners" | "agents";

interface PropertyReport {
  id: string;
  name: string;
  address: string;
  totalUnits: number;
  occupied: number;
  vacant: number;
  totalCollected: number;
  totalOutstanding: number;
}

interface OwnerReport {
  id: string;
  full_name: string;
  phone: string | null;
  properties: string[];
  totalCollected: number;
  totalOutstanding: number;
  totalUnits: number;
}

interface AgentReport {
  user_id: string;
  full_name: string;
  phone: string | null;
  assignedProperties: string[];
  totalUnits: number;
  occupied: number;
}

const Reports = () => {
  const [view, setView] = useState<ReportView>("properties");
  const [loading, setLoading] = useState(true);
  const [propertyReports, setPropertyReports] = useState<PropertyReport[]>([]);
  const [ownerReports, setOwnerReports] = useState<OwnerReport[]>([]);
  const [agentReports, setAgentReports] = useState<AgentReport[]>([]);

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      const [propsRes, unitsRes, tenantsRes, paymentsRes, ownersRes, assignRes, profilesRes, rolesRes] = await Promise.all([
        supabase.from("properties").select("id, name, address, contact_owner_id"),
        supabase.from("units").select("id, property_id, status"),
        supabase.from("tenants").select("id, property_id, balance"),
        supabase.from("payments").select("id, property_id, amount, status"),
        supabase.from("owners").select("id, full_name, phone"),
        supabase.from("property_assignments").select("user_id, property_id, properties(name)"),
        supabase.from("profiles").select("id, full_name, phone"),
        supabase.from("user_roles").select("user_id").eq("role", "field_officer"),
      ]);

      const props = propsRes.data ?? [];
      const units = unitsRes.data ?? [];
      const tenants = tenantsRes.data ?? [];
      const payments = paymentsRes.data ?? [];
      const owners = ownersRes.data ?? [];
      const assignments = (assignRes.data ?? []) as any[];
      const profiles = profilesRes.data ?? [];
      const foIds = (rolesRes.data ?? []).map((r) => r.user_id);

      // Property reports
      const pReports: PropertyReport[] = props.map((p) => {
        const pUnits = units.filter((u) => u.property_id === p.id);
        const occupied = pUnits.filter((u) => u.status === "occupied").length;
        const collected = payments.filter((pay) => pay.property_id === p.id && pay.status === "completed").reduce((s, pay) => s + Number(pay.amount), 0);
        const outstanding = tenants.filter((t) => t.property_id === p.id).reduce((s, t) => s + Number(t.balance), 0);
        return { id: p.id, name: p.name, address: p.address, totalUnits: pUnits.length, occupied, vacant: pUnits.length - occupied, totalCollected: collected, totalOutstanding: outstanding };
      });
      setPropertyReports(pReports);

      // Owner reports
      const oReports: OwnerReport[] = owners.map((o) => {
        const ownedProps = props.filter((p) => p.contact_owner_id === o.id);
        const ownedPropIds = ownedProps.map((p) => p.id);
        const collected = payments.filter((pay) => ownedPropIds.includes(pay.property_id) && pay.status === "completed").reduce((s, pay) => s + Number(pay.amount), 0);
        const outstanding = tenants.filter((t) => ownedPropIds.includes(t.property_id)).reduce((s, t) => s + Number(t.balance), 0);
        const totalUnits = units.filter((u) => ownedPropIds.includes(u.property_id)).length;
        return { id: o.id, full_name: o.full_name, phone: o.phone, properties: ownedProps.map((p) => p.name), totalCollected: collected, totalOutstanding: outstanding, totalUnits };
      });
      setOwnerReports(oReports);

      // Agent reports
      const aReports: AgentReport[] = foIds.map((uid) => {
        const profile = profiles.find((p) => p.id === uid);
        const userAssign = assignments.filter((a) => a.user_id === uid);
        const assignedPropIds = userAssign.map((a) => a.property_id);
        const assignedPropNames = userAssign.map((a) => (a as any).properties?.name ?? "Unknown");
        const agentUnits = units.filter((u) => assignedPropIds.includes(u.property_id));
        return { user_id: uid, full_name: profile?.full_name ?? "Unknown", phone: profile?.phone ?? null, assignedProperties: assignedPropNames, totalUnits: agentUnits.length, occupied: agentUnits.filter((u) => u.status === "occupied").length };
      });
      setAgentReports(aReports);
      setLoading(false);
    };
    fetchAll();
  }, []);

  if (loading) {
    return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  const totalCollected = propertyReports.reduce((s, p) => s + p.totalCollected, 0);
  const totalOutstanding = propertyReports.reduce((s, p) => s + p.totalOutstanding, 0);
  const totalOccupied = propertyReports.reduce((s, p) => s + p.occupied, 0);
  const totalVacant = propertyReports.reduce((s, p) => s + p.vacant, 0);

  const handleExportPdf = () => {
    if (view === "properties") {
      generatePdf({
        title: "Property Report — Rent Collection & Occupancy",
        filename: "property-report",
        headers: ["Property", "Location", "Units", "Occupied", "Vacant", "Collected", "Outstanding"],
        rows: propertyReports.map((p) => [p.name, p.address, p.totalUnits, p.occupied, p.vacant, fmtKES(p.totalCollected), fmtKES(p.totalOutstanding)]),
        summaryCards: [
          { label: "Total Collected", value: fmtKES(totalCollected) },
          { label: "Outstanding", value: fmtKES(totalOutstanding) },
          { label: "Occupied", value: String(totalOccupied) },
          { label: "Vacant", value: String(totalVacant) },
        ],
      });
    } else if (view === "owners") {
      generatePdf({
        title: "Owner Report — Collections & Arrears",
        filename: "owner-report",
        headers: ["Owner", "Phone", "Properties", "Units", "Collected", "Outstanding"],
        rows: ownerReports.map((o) => [o.full_name, o.phone ?? "—", o.properties.join(", ") || "None", o.totalUnits, fmtKES(o.totalCollected), fmtKES(o.totalOutstanding)]),
        summaryCards: [
          { label: "Total Collected", value: fmtKES(totalCollected) },
          { label: "Outstanding", value: fmtKES(totalOutstanding) },
        ],
      });
    } else {
      generatePdf({
        title: "Field Agent Report — Property Assignments",
        filename: "agent-report",
        headers: ["Agent", "Phone", "Assigned Properties", "Total Units", "Occupied", "Occupancy %"],
        rows: agentReports.map((a) => [a.full_name, a.phone ?? "—", a.assignedProperties.join(", ") || "None", a.totalUnits, a.occupied, a.totalUnits > 0 ? `${Math.round((a.occupied / a.totalUnits) * 100)}%` : "N/A"]),
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Reports</h1>
          <p className="text-sm text-muted-foreground">Financial & operational overview</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExportPdf}><Download className="mr-2 h-4 w-4" />Export PDF</Button>
          <Select value={view} onValueChange={(v) => setView(v as ReportView)}>
            <SelectTrigger className="w-[200px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="properties"><div className="flex items-center gap-2"><Building2 className="h-4 w-4" />By Property</div></SelectItem>
              <SelectItem value="owners"><div className="flex items-center gap-2"><UserCircle className="h-4 w-4" />By Owner</div></SelectItem>
              <SelectItem value="agents"><div className="flex items-center gap-2"><Shield className="h-4 w-4" />By Agent</div></SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-success/10 p-3"><Wallet className="h-5 w-5 text-success" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Total Collected</p>
              <p className="text-xl font-bold text-foreground">KES {totalCollected.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-destructive/10 p-3"><TrendingUp className="h-5 w-5 text-destructive" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Outstanding</p>
              <p className="text-xl font-bold text-foreground">KES {totalOutstanding.toLocaleString()}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-primary/10 p-3"><Users className="h-5 w-5 text-primary" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Occupied Units</p>
              <p className="text-xl font-bold text-foreground">{totalOccupied}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-4 p-5">
            <div className="rounded-lg bg-warning/10 p-3"><Building2 className="h-5 w-5 text-warning" /></div>
            <div>
              <p className="text-sm text-muted-foreground">Vacant Units</p>
              <p className="text-xl font-bold text-foreground">{totalVacant}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Property Reports */}
      {view === "properties" && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Property Reports</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Property</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead className="text-center">Units</TableHead>
                    <TableHead className="text-center">Occupied</TableHead>
                    <TableHead className="text-center">Vacant</TableHead>
                    <TableHead className="text-right">Collected</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {propertyReports.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium text-foreground">{p.name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{p.address}</TableCell>
                      <TableCell className="text-center">{p.totalUnits}</TableCell>
                      <TableCell className="text-center"><Badge variant="default" className="bg-success/20 text-success">{p.occupied}</Badge></TableCell>
                      <TableCell className="text-center"><Badge variant="secondary">{p.vacant}</Badge></TableCell>
                      <TableCell className="text-right font-semibold text-success">KES {p.totalCollected.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-semibold text-destructive">KES {p.totalOutstanding.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                  {propertyReports.length === 0 && (
                    <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No properties found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Owner Reports */}
      {view === "owners" && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Owner Reports</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Owner</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Properties</TableHead>
                    <TableHead className="text-center">Units</TableHead>
                    <TableHead className="text-right">Collected</TableHead>
                    <TableHead className="text-right">Outstanding</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {ownerReports.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell className="font-medium text-foreground">{o.full_name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{o.phone ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {o.properties.length === 0 ? <span className="text-xs text-muted-foreground">None</span> : o.properties.map((name) => <Badge key={name} variant="secondary" className="text-xs">{name}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">{o.totalUnits}</TableCell>
                      <TableCell className="text-right font-semibold text-success">KES {o.totalCollected.toLocaleString()}</TableCell>
                      <TableCell className="text-right font-semibold text-destructive">KES {o.totalOutstanding.toLocaleString()}</TableCell>
                    </TableRow>
                  ))}
                  {ownerReports.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No owners found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Agent Reports */}
      {view === "agents" && (
        <Card>
          <CardHeader><CardTitle className="text-lg">Field Agent Reports</CardTitle></CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Agent</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Assigned Properties</TableHead>
                    <TableHead className="text-center">Total Units</TableHead>
                    <TableHead className="text-center">Occupied</TableHead>
                    <TableHead className="text-center">Occupancy Rate</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agentReports.map((a) => (
                    <TableRow key={a.user_id}>
                      <TableCell className="font-medium text-foreground">{a.full_name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{a.phone ?? "—"}</TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {a.assignedProperties.length === 0 ? <span className="text-xs text-muted-foreground">None</span> : a.assignedProperties.map((name, i) => <Badge key={i} variant="secondary" className="text-xs">{name}</Badge>)}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">{a.totalUnits}</TableCell>
                      <TableCell className="text-center">{a.occupied}</TableCell>
                      <TableCell className="text-center">
                        <Badge variant={a.totalUnits > 0 ? "default" : "secondary"}>
                          {a.totalUnits > 0 ? `${Math.round((a.occupied / a.totalUnits) * 100)}%` : "N/A"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                  {agentReports.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No field agents found</TableCell></TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Reports;
