import { useEffect, useState } from "react";
import {
  Wallet, Search, Download, CheckCircle2, Clock, XCircle, Loader2, Plus, Pencil, Trash2, CreditCard, Banknote, Building, FileText,
} from "lucide-react";
import { generatePdf, fmtKES } from "@/lib/pdf-export";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { Tables } from "@/integrations/supabase/types";

type Payment = Tables<"payments"> & {
  tenants?: { full_name: string } | null;
  properties?: { name: string } | null;
};

interface TenantOption {
  id: string;
  full_name: string;
  property_id: string;
  property_name: string;
}

const paymentMethods = [
  { value: "mpesa", label: "M-Pesa", icon: Wallet },
  { value: "cash", label: "Cash", icon: Banknote },
  { value: "visa", label: "Visa / Card", icon: CreditCard },
  { value: "bank", label: "Bank Transfer", icon: Building },
  { value: "cheque", label: "Cheque", icon: FileText },
  { value: "other", label: "Other", icon: FileText },
];

const emptyForm = {
  tenant_id: "", property_id: "", amount: "", transaction_ref: "",
  status: "completed", payment_method: "cash", notes: "", receipt_number: "",
};

const Payments = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tenants, setTenants] = useState<TenantOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [methodFilter, setMethodFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const { toast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    const [payRes, tenRes] = await Promise.all([
      supabase.from("payments").select("*, tenants(full_name), properties(name)").order("paid_at", { ascending: false }),
      supabase.from("tenants").select("id, full_name, property_id, properties(name)").eq("status", "active"),
    ]);
    setPayments((payRes.data as Payment[]) ?? []);
    setTenants((tenRes.data ?? []).map((t: any) => ({ id: t.id, full_name: t.full_name, property_id: t.property_id, property_name: t.properties?.name ?? "" })));
    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const openAdd = () => { setEditingId(null); setForm(emptyForm); setDialogOpen(true); };

  const openEdit = (p: Payment) => {
    setEditingId(p.id);
    setForm({
      tenant_id: p.tenant_id, property_id: p.property_id, amount: String(p.amount),
      transaction_ref: p.transaction_ref ?? "", status: p.status, payment_method: p.payment_method,
      notes: "", receipt_number: "",
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    if (!form.tenant_id || !form.amount) return;
    setSubmitting(true);
    const tenant = tenants.find((t) => t.id === form.tenant_id);
    const ref = form.transaction_ref || form.receipt_number || null;
    const payload = {
      tenant_id: form.tenant_id,
      property_id: tenant?.property_id ?? form.property_id,
      amount: Number(form.amount),
      transaction_ref: ref,
      status: form.status,
      payment_method: form.payment_method,
    };

    if (editingId) {
      const { error } = await supabase.from("payments").update(payload).eq("id", editingId);
      if (error) toast({ title: "Error updating payment", description: error.message, variant: "destructive" });
      else { toast({ title: "Payment updated" }); setDialogOpen(false); fetchData(); }
    } else {
      const { error } = await supabase.from("payments").insert(payload);
      if (error) toast({ title: "Error recording payment", description: error.message, variant: "destructive" });
      else { toast({ title: "Payment recorded" }); setDialogOpen(false); fetchData(); }
    }
    setSubmitting(false);
  };

  const handleDelete = async (id: string) => {
    const { error } = await supabase.from("payments").delete().eq("id", id);
    if (error) toast({ title: "Error deleting payment", description: error.message, variant: "destructive" });
    else { toast({ title: "Payment deleted" }); fetchData(); }
  };

  const totalCollected = payments.filter((p) => p.status === "completed").reduce((s, p) => s + Number(p.amount), 0);
  const totalPending = payments.filter((p) => p.status === "pending").reduce((s, p) => s + Number(p.amount), 0);
  const totalFailed = payments.filter((p) => p.status === "failed").reduce((s, p) => s + Number(p.amount), 0);

  const summaryStats = [
    { label: "Total Collected", value: `KES ${totalCollected.toLocaleString()}`, icon: Wallet, color: "text-success", bg: "bg-success/10" },
    { label: "Pending", value: `KES ${totalPending.toLocaleString()}`, icon: Clock, color: "text-warning", bg: "bg-warning/10" },
    { label: "Failed", value: `KES ${totalFailed.toLocaleString()}`, icon: XCircle, color: "text-destructive", bg: "bg-destructive/10" },
  ];

  const filtered = payments.filter((p) => {
    const matchesSearch =
      (p.tenants?.full_name ?? "").toLowerCase().includes(search.toLowerCase()) ||
      (p.transaction_ref ?? "").toLowerCase().includes(search.toLowerCase());
    const matchesMethod = methodFilter === "all" || p.payment_method === methodFilter;
    return matchesSearch && matchesMethod;
  });

  const methodLabel = (method: string) => paymentMethods.find((m) => m.value === method)?.label ?? method;

  const statusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle2 className="h-4 w-4 text-success" />;
      case "pending": return <Clock className="h-4 w-4 text-warning" />;
      case "failed": return <XCircle className="h-4 w-4 text-destructive" />;
      default: return null;
    }
  };

  // Dynamic reference label based on method
  const refLabel = () => {
    switch (form.payment_method) {
      case "mpesa": return "M-Pesa Code";
      case "cheque": return "Cheque Number";
      case "bank": return "Bank Reference";
      case "visa": return "Card Auth Code";
      default: return "Receipt / Reference No.";
    }
  };

  if (loading) {
    return <div className="flex min-h-[400px] items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Payments</h1>
          <p className="text-sm text-muted-foreground">All payment records — M-Pesa, Cash, Visa, Cheque & more</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={openAdd}><Plus className="mr-2 h-4 w-4" />Record Payment</Button>
          <Button variant="outline" onClick={() => {
            generatePdf({
              title: "Payment Records",
              filename: "payments-report",
              headers: ["Tenant", "Property", "Amount", "Method", "Reference", "Date", "Status"],
              rows: filtered.map((p) => [
                p.tenants?.full_name ?? "—", p.properties?.name ?? "—",
                fmtKES(Number(p.amount)), methodLabel(p.payment_method),
                p.transaction_ref ?? "—", new Date(p.paid_at).toLocaleDateString(), p.status,
              ]),
              summaryCards: [
                { label: "Total Collected", value: fmtKES(totalCollected) },
                { label: "Pending", value: fmtKES(totalPending) },
                { label: "Failed", value: fmtKES(totalFailed) },
              ],
            });
          }}><Download className="mr-2 h-4 w-4" />Export</Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {summaryStats.map((stat) => (
          <Card key={stat.label}>
            <CardContent className="flex items-center gap-4 p-5">
              <div className={`rounded-lg p-3 ${stat.bg}`}><stat.icon className={`h-5 w-5 ${stat.color}`} /></div>
              <div>
                <p className="text-sm text-muted-foreground">{stat.label}</p>
                <p className="text-xl font-bold text-foreground">{stat.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Search by tenant or reference..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={methodFilter} onValueChange={setMethodFilter}>
          <SelectTrigger className="w-[180px]"><SelectValue placeholder="All Methods" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Methods</SelectItem>
            {paymentMethods.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      {/* Add/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{editingId ? "Edit Payment" : "Record Payment"}</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label>Tenant</Label>
              <Select value={form.tenant_id} onValueChange={(v) => { const t = tenants.find((t) => t.id === v); setForm({ ...form, tenant_id: v, property_id: t?.property_id ?? "" }); }}>
                <SelectTrigger><SelectValue placeholder="Select tenant" /></SelectTrigger>
                <SelectContent>
                  {tenants.map((t) => <SelectItem key={t.id} value={t.id}>{t.full_name} — {t.property_name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Payment Method</Label>
              <div className="grid grid-cols-3 gap-2">
                {paymentMethods.map((m) => {
                  const Icon = m.icon;
                  const isActive = form.payment_method === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => setForm({ ...form, payment_method: m.value })}
                      className={`flex flex-col items-center gap-1 rounded-lg border-2 p-3 text-xs font-medium transition-all ${
                        isActive
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:border-primary/40"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Amount (KES)</Label>
                <Input type="number" placeholder="e.g. 15000" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>{refLabel()}</Label>
                <Input placeholder={form.payment_method === "mpesa" ? "e.g. SLK7ABCDEF" : "Reference..."} value={form.transaction_ref} onChange={(e) => setForm({ ...form, transaction_ref: e.target.value })} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="failed">Failed</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Button className="w-full" onClick={handleSave} disabled={submitting}>
              {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
              {editingId ? "Update Payment" : "Record Payment"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {payments.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Wallet className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">No payments yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Click "Record Payment" to add one.</p>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tenant</TableHead>
                    <TableHead className="hidden md:table-cell">Property</TableHead>
                    <TableHead>Amount</TableHead>
                    <TableHead>Method</TableHead>
                    <TableHead className="hidden sm:table-cell">Reference</TableHead>
                    <TableHead className="hidden lg:table-cell">Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell><p className="font-medium text-foreground">{p.tenants?.full_name ?? "—"}</p></TableCell>
                      <TableCell className="hidden md:table-cell"><p className="text-sm">{p.properties?.name ?? "—"}</p></TableCell>
                      <TableCell className="font-semibold">KES {Number(p.amount).toLocaleString()}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs capitalize">{methodLabel(p.payment_method)}</Badge>
                      </TableCell>
                      <TableCell className="hidden sm:table-cell">
                        <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{p.transaction_ref ?? "—"}</code>
                      </TableCell>
                      <TableCell className="hidden lg:table-cell text-sm text-muted-foreground">
                        {new Date(p.paid_at).toLocaleDateString()}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5">
                          {statusIcon(p.status)}
                          <span className="text-sm capitalize">{p.status}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(p)}>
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
                                <AlertDialogTitle>Delete payment?</AlertDialogTitle>
                                <AlertDialogDescription>This will permanently remove this payment record.</AlertDialogDescription>
                              </AlertDialogHeader>
                              <AlertDialogFooter>
                                <AlertDialogCancel>Cancel</AlertDialogCancel>
                                <AlertDialogAction onClick={() => handleDelete(p.id)}>Delete</AlertDialogAction>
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

export default Payments;
