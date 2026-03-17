import { useEffect, useState } from "react";
import {
  Building2, Users, Wallet, AlertTriangle, Loader2, Home, Wrench, TrendingUp,
  CheckCircle2, Clock, XCircle, CreditCard, Banknote,
} from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";

const formatKES = (value: number) => `${(value / 1000000).toFixed(1)}M`;

const Dashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [userName, setUserName] = useState("");
  const [propertyCount, setPropertyCount] = useState(0);
  const [tenantCount, setTenantCount] = useState(0);
  const [unitCount, setUnitCount] = useState(0);
  const [occupiedCount, setOccupiedCount] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);
  const [totalArrears, setTotalArrears] = useState(0);
  const [maintenanceStats, setMaintenanceStats] = useState({ pending: 0, inProgress: 0, completed: 0 });
  const [recentPayments, setRecentPayments] = useState<any[]>([]);
  const [revenueData, setRevenueData] = useState<{ month: string; revenue: number; collected: number }[]>([]);
  const [methodBreakdown, setMethodBreakdown] = useState<{ method: string; total: number; count: number }[]>([]);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      const [propRes, tenantRes, unitRes, paymentRes, arrearsRes, maintRes, recentPayRes, profileRes] = await Promise.all([
        supabase.from("properties").select("id", { count: "exact", head: true }),
        supabase.from("tenants").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("units").select("id, status"),
        supabase.from("payments").select("amount, payment_method, status").eq("status", "completed"),
        supabase.from("tenants").select("balance").gt("balance", 0),
        supabase.from("maintenance_requests").select("status"),
        supabase.from("payments").select("*, tenants(full_name), properties(name)").order("paid_at", { ascending: false }).limit(5),
        user ? supabase.from("profiles").select("full_name").eq("id", user.id).maybeSingle() : Promise.resolve({ data: null }),
      ]);

      setUserName(profileRes.data?.full_name ?? "");

      setPropertyCount(propRes.count ?? 0);
      setTenantCount(tenantRes.count ?? 0);

      const allUnits = unitRes.data ?? [];
      setUnitCount(allUnits.length);
      setOccupiedCount(allUnits.filter((u) => u.status === "occupied").length);

      const completedPayments = paymentRes.data ?? [];
      setTotalCollected(completedPayments.reduce((sum, p) => sum + Number(p.amount), 0));
      setTotalArrears(arrearsRes.data?.reduce((sum, t) => sum + Number(t.balance), 0) ?? 0);

      // Maintenance stats
      const mData = maintRes.data ?? [];
      setMaintenanceStats({
        pending: mData.filter((m) => m.status === "pending").length,
        inProgress: mData.filter((m) => m.status === "in_progress").length,
        completed: mData.filter((m) => m.status === "completed").length,
      });

      // Recent payments
      setRecentPayments(recentPayRes.data ?? []);

      // Method breakdown
      const methodMap: Record<string, { total: number; count: number }> = {};
      completedPayments.forEach((p) => {
        if (!methodMap[p.payment_method]) methodMap[p.payment_method] = { total: 0, count: 0 };
        methodMap[p.payment_method].total += Number(p.amount);
        methodMap[p.payment_method].count += 1;
      });
      setMethodBreakdown(Object.entries(methodMap).map(([method, data]) => ({ method, ...data })));

      // Monthly revenue
      const { data: payments } = await supabase
        .from("payments")
        .select("amount, paid_at, status")
        .order("paid_at", { ascending: true });

      if (payments && payments.length > 0) {
        const monthMap: Record<string, { revenue: number; collected: number }> = {};
        payments.forEach((p) => {
          const d = new Date(p.paid_at);
          const key = d.toLocaleString("en", { month: "short", year: "2-digit" });
          if (!monthMap[key]) monthMap[key] = { revenue: 0, collected: 0 };
          monthMap[key].revenue += Number(p.amount);
          if (p.status === "completed") monthMap[key].collected += Number(p.amount);
        });
        setRevenueData(Object.entries(monthMap).map(([month, data]) => ({ month, ...data })));
      }

      setLoading(false);
    };
    fetchData();
  }, []);

  const formatAmount = (val: number) => {
    if (val >= 1000000) return `KES ${(val / 1000000).toFixed(2)}M`;
    if (val >= 1000) return `KES ${(val / 1000).toFixed(0)}K`;
    return `KES ${val}`;
  };

  const occupancyRate = unitCount > 0 ? Math.round((occupiedCount / unitCount) * 100) : 0;

  const stats = [
    { label: "Total Properties", value: String(propertyCount), icon: Building2, iconBg: "bg-primary/15", iconColor: "text-primary", gradient: "from-primary/20 to-warning/10" },
    { label: "Active Tenants", value: String(tenantCount), icon: Users, iconBg: "bg-accent/15", iconColor: "text-accent", gradient: "from-accent/20 to-accent/5" },
    { label: "Rent Collected", value: formatAmount(totalCollected), icon: Wallet, iconBg: "bg-success/15", iconColor: "text-success", gradient: "from-success/20 to-success/5" },
    { label: "Outstanding Arrears", value: formatAmount(totalArrears), icon: AlertTriangle, iconBg: "bg-warning/15", iconColor: "text-warning", gradient: "from-warning/20 to-warning/5" },
  ];

  const methodIcon = (method: string) => {
    switch (method) {
      case "mpesa": return <Wallet className="h-4 w-4 text-success" />;
      case "cash": return <Banknote className="h-4 w-4 text-primary" />;
      case "visa": return <CreditCard className="h-4 w-4 text-accent" />;
      default: return <TrendingUp className="h-4 w-4 text-muted-foreground" />;
    }
  };

  const statusIcon = (status: string) => {
    switch (status) {
      case "completed": return <CheckCircle2 className="h-3.5 w-3.5 text-success" />;
      case "pending": return <Clock className="h-3.5 w-3.5 text-warning" />;
      case "failed": return <XCircle className="h-3.5 w-3.5 text-destructive" />;
      default: return null;
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          {userName ? `Welcome back, ${userName.split(" ")[0]}!` : "Dashboard"}
        </h1>
        <p className="text-sm text-muted-foreground">Here's your property overview.</p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} className="relative overflow-hidden border-none shadow-md">
            <div className={`absolute inset-0 bg-gradient-to-br ${stat.gradient} opacity-50 pointer-events-none`} />
            <CardContent className="relative p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
                  <p className="mt-1 text-2xl font-extrabold text-foreground">{stat.value}</p>
                </div>
                <div className={`rounded-xl p-2.5 ${stat.iconBg}`}>
                  <stat.icon className={`h-5 w-5 ${stat.iconColor}`} />
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Occupancy & Maintenance Row */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {/* Occupancy */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Home className="h-4 w-4 text-primary" />Occupancy Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-end justify-between">
                <span className="text-3xl font-bold text-foreground">{occupancyRate}%</span>
                <span className="text-sm text-muted-foreground">{occupiedCount}/{unitCount} units</span>
              </div>
              <Progress value={occupancyRate} className="h-3" />
              <div className="flex justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-primary" />Occupied: {occupiedCount}</span>
                <span className="flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-muted" />Vacant: {unitCount - occupiedCount}</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Maintenance */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><Wrench className="h-4 w-4 text-warning" />Maintenance</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex-1 rounded-lg bg-warning/10 p-3 text-center">
                  <p className="text-2xl font-bold text-warning">{maintenanceStats.pending}</p>
                  <p className="text-xs text-muted-foreground">Pending</p>
                </div>
                <div className="flex-1 rounded-lg bg-accent/10 p-3 text-center">
                  <p className="text-2xl font-bold text-accent">{maintenanceStats.inProgress}</p>
                  <p className="text-xs text-muted-foreground">In Progress</p>
                </div>
                <div className="flex-1 rounded-lg bg-success/10 p-3 text-center">
                  <p className="text-2xl font-bold text-success">{maintenanceStats.completed}</p>
                  <p className="text-xs text-muted-foreground">Done</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Payment Methods Breakdown */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base"><CreditCard className="h-4 w-4 text-accent" />By Payment Method</CardTitle>
          </CardHeader>
          <CardContent>
            {methodBreakdown.length === 0 ? (
              <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {methodBreakdown.map((m) => (
                  <div key={m.method} className="flex items-center justify-between rounded-lg border border-border/50 px-3 py-2">
                    <div className="flex items-center gap-2">
                      {methodIcon(m.method)}
                      <span className="text-sm font-medium capitalize text-foreground">{m.method}</span>
                      <Badge variant="secondary" className="text-[10px]">{m.count}</Badge>
                    </div>
                    <span className="text-sm font-semibold text-foreground">KES {m.total.toLocaleString()}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Revenue Chart */}
      {revenueData.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Revenue Trend</CardTitle>
              <Badge variant="secondary" className="text-xs">Payment history</Badge>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueData}>
                  <defs>
                    <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(32, 80%, 50%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(32, 80%, 50%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="collectedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(145, 60%, 40%)" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="hsl(145, 60%, 40%)" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(35, 20%, 88%)" />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="hsl(220, 10%, 46%)" />
                  <YAxis tickFormatter={formatKES} tick={{ fontSize: 12 }} stroke="hsl(220, 10%, 46%)" />
                  <Tooltip formatter={(value: number) => `KES ${(value / 1000).toFixed(0)}K`} />
                  <Area type="monotone" dataKey="revenue" stroke="hsl(32, 80%, 50%)" fill="url(#revenueGrad)" strokeWidth={2} name="Total" />
                  <Area type="monotone" dataKey="collected" stroke="hsl(145, 60%, 40%)" fill="url(#collectedGrad)" strokeWidth={2} name="Collected" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Recent Payments */}
      {recentPayments.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Recent Payments</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tenant</TableHead>
                  <TableHead className="hidden sm:table-cell">Property</TableHead>
                  <TableHead>Amount</TableHead>
                  <TableHead>Method</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="hidden md:table-cell">Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {recentPayments.map((p: any) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium text-foreground">{p.tenants?.full_name ?? "—"}</TableCell>
                    <TableCell className="hidden sm:table-cell text-sm text-muted-foreground">{p.properties?.name ?? "—"}</TableCell>
                    <TableCell className="font-semibold">KES {Number(p.amount).toLocaleString()}</TableCell>
                    <TableCell><Badge variant="outline" className="text-xs capitalize">{p.payment_method}</Badge></TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {statusIcon(p.status)}
                        <span className="text-xs capitalize">{p.status}</span>
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell text-xs text-muted-foreground">{new Date(p.paid_at).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {propertyCount === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12 text-center">
            <Building2 className="h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-semibold text-foreground">No properties yet</h3>
            <p className="mt-1 text-sm text-muted-foreground">Head to the Properties page to add your first property.</p>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default Dashboard;
