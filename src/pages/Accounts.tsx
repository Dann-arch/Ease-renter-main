import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Search, Users, ShieldBan, Trash2, RotateCcw, KeyRound, Activity, MoreHorizontal } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { format } from "date-fns";
import { toast } from "sonner";

interface Account {
  id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  created_at: string;
  role: string | null;
  is_suspended: boolean;
  deleted_at: string | null;
}

interface ActivityLog {
  id: string;
  user_id: string;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  details: any;
  created_at: string;
}

const roleBadgeClass: Record<string, string> = {
  super_admin: "bg-destructive/10 text-destructive border-destructive/20",
  property_manager: "bg-primary/10 text-primary border-primary/20",
  property_owner: "bg-accent/80 text-accent-foreground",
  field_officer: "bg-secondary text-secondary-foreground",
};

const actionLabels: Record<string, string> = {
  suspend_user: "Suspended user",
  unsuspend_user: "Unsuspended user",
  delete_user: "Deleted user",
  recover_user: "Recovered user",
  reset_password: "Reset password",
  login: "Logged in",
  create: "Created record",
  update: "Updated record",
  delete: "Deleted record",
};

type FilterTab = "active" | "suspended" | "deleted";

const Accounts = () => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<FilterTab>("active");
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Activity logs dialog
  const [logsOpen, setLogsOpen] = useState(false);
  const [logsUser, setLogsUser] = useState<Account | null>(null);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  // Confirm dialog
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<{ action: string; user: Account } | null>(null);

  const fetchAccounts = async () => {
    const [{ data: profiles }, { data: roles }] = await Promise.all([
      supabase.from("profiles").select("*"),
      supabase.from("user_roles").select("*"),
    ]);
    const roleMap = new Map(roles?.map((r: any) => [r.user_id, r.role]) ?? []);
    setAccounts(
      (profiles ?? []).map((p: any) => ({
        ...p,
        role: (roleMap.get(p.id) as string) ?? null,
      }))
    );
    setLoading(false);
  };

  useEffect(() => {
    fetchAccounts();
  }, []);

  const callAdmin = async (body: any) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) throw new Error("Not authenticated");
    const res = await supabase.functions.invoke("admin-manage-user", { body });
    if (res.error) throw new Error(res.error.message);
    if (res.data?.error) throw new Error(res.data.error);
    return res.data;
  };

  const handleAction = async (action: string, user: Account) => {
    if (["soft_delete", "suspend"].includes(action)) {
      setConfirmAction({ action, user });
      setConfirmOpen(true);
      return;
    }
    await executeAction(action, user);
  };

  const executeAction = async (action: string, user: Account) => {
    setActionLoading(user.id);
    try {
      await callAdmin({ action, userId: user.id, email: user.email });
      toast.success(
        action === "suspend" ? "Account suspended" :
        action === "unsuspend" ? "Account unsuspended" :
        action === "soft_delete" ? "Account deleted" :
        action === "recover" ? "Account recovered" :
        action === "reset_password" ? "Password reset email sent" : "Done"
      );
      await fetchAccounts();
    } catch (err: any) {
      toast.error(err.message || "Action failed");
    } finally {
      setActionLoading(null);
      setConfirmOpen(false);
      setConfirmAction(null);
    }
  };

  const openLogs = async (user: Account) => {
    setLogsUser(user);
    setLogsOpen(true);
    setLogsLoading(true);
    try {
      const data = await callAdmin({ action: "get_activity_logs", userId: user.id });
      setActivityLogs(data.logs ?? []);
    } catch {
      setActivityLogs([]);
    } finally {
      setLogsLoading(false);
    }
  };

  const filtered = accounts.filter((a) => {
    // Tab filter
    if (filterTab === "active" && (a.is_suspended || a.deleted_at)) return false;
    if (filterTab === "suspended" && (!a.is_suspended || a.deleted_at)) return false;
    if (filterTab === "deleted" && !a.deleted_at) return false;

    // Search filter
    const q = search.toLowerCase();
    if (!q) return true;
    return (
      a.full_name.toLowerCase().includes(q) ||
      (a.email?.toLowerCase().includes(q) ?? false) ||
      (a.role?.toLowerCase().includes(q) ?? false)
    );
  });

  const tabCounts = {
    active: accounts.filter((a) => !a.is_suspended && !a.deleted_at).length,
    suspended: accounts.filter((a) => a.is_suspended && !a.deleted_at).length,
    deleted: accounts.filter((a) => !!a.deleted_at).length,
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Accounts</h1>
          <p className="text-sm text-muted-foreground">{accounts.length} registered users</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-1 rounded-lg border border-border bg-muted p-1">
        {(["active", "suspended", "deleted"] as FilterTab[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilterTab(tab)}
            className={`flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors ${
              filterTab === tab
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
            <span className={`rounded-full px-2 py-0.5 text-xs ${
              filterTab === tab ? "bg-primary/10 text-primary" : "bg-muted-foreground/10"
            }`}>
              {tabCounts[tab]}
            </span>
          </button>
        ))}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search by name, email or role…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-12 text-muted-foreground">
          <Users className="h-10 w-10" />
          <p>No accounts found</p>
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((a) => (
                <TableRow key={a.id} className={a.deleted_at ? "opacity-60" : ""}>
                  <TableCell className="font-medium">{a.full_name || "—"}</TableCell>
                  <TableCell>{a.email || "—"}</TableCell>
                  <TableCell>{a.phone || "—"}</TableCell>
                  <TableCell>
                    {a.role ? (
                      <Badge variant="outline" className={roleBadgeClass[a.role] ?? ""}>
                        {a.role.replace(/_/g, " ").replace(/\b\w/g, (l) => l.toUpperCase())}
                      </Badge>
                    ) : (
                      <span className="text-muted-foreground text-xs">No role</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {a.deleted_at ? (
                      <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">Deleted</Badge>
                    ) : a.is_suspended ? (
                      <Badge variant="outline" className="bg-orange-500/10 text-orange-600 border-orange-500/20">Suspended</Badge>
                    ) : (
                      <Badge variant="outline" className="bg-emerald-500/10 text-emerald-600 border-emerald-500/20">Active</Badge>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {format(new Date(a.created_at), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" disabled={actionLoading === a.id}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onClick={() => openLogs(a)}>
                          <Activity className="mr-2 h-4 w-4" />
                          Activity Logs
                        </DropdownMenuItem>
                        {a.email && (
                          <DropdownMenuItem onClick={() => handleAction("reset_password", a)}>
                            <KeyRound className="mr-2 h-4 w-4" />
                            Reset Password
                          </DropdownMenuItem>
                        )}
                        {!a.deleted_at && !a.is_suspended && (
                          <DropdownMenuItem onClick={() => handleAction("suspend", a)} className="text-orange-600">
                            <ShieldBan className="mr-2 h-4 w-4" />
                            Suspend
                          </DropdownMenuItem>
                        )}
                        {a.is_suspended && !a.deleted_at && (
                          <DropdownMenuItem onClick={() => handleAction("unsuspend", a)}>
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Unsuspend
                          </DropdownMenuItem>
                        )}
                        {!a.deleted_at && (
                          <DropdownMenuItem onClick={() => handleAction("soft_delete", a)} className="text-destructive">
                            <Trash2 className="mr-2 h-4 w-4" />
                            Delete
                          </DropdownMenuItem>
                        )}
                        {a.deleted_at && (
                          <DropdownMenuItem onClick={() => handleAction("recover", a)} className="text-emerald-600">
                            <RotateCcw className="mr-2 h-4 w-4" />
                            Recover
                          </DropdownMenuItem>
                        )}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Confirm Dialog */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmAction?.action === "soft_delete" ? "Delete Account" : "Suspend Account"}
            </DialogTitle>
            <DialogDescription>
              {confirmAction?.action === "soft_delete"
                ? `Are you sure you want to delete ${confirmAction.user.full_name}'s account? The account can be recovered later.`
                : `Are you sure you want to suspend ${confirmAction?.user.full_name}'s account? They won't be able to log in.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!!actionLoading}
              onClick={() => confirmAction && executeAction(confirmAction.action, confirmAction.user)}
            >
              {actionLoading ? "Processing…" : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Activity Logs Dialog */}
      <Dialog open={logsOpen} onOpenChange={setLogsOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Activity Logs — {logsUser?.full_name}</DialogTitle>
            <DialogDescription>{logsUser?.email}</DialogDescription>
          </DialogHeader>
          {logsLoading ? (
            <div className="flex justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : activityLogs.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No activity logs found</p>
          ) : (
            <div className="space-y-3">
              {activityLogs.map((log) => (
                <div key={log.id} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <Activity className="mt-0.5 h-4 w-4 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {actionLabels[log.action] ?? log.action}
                    </p>
                    {log.entity_type && (
                      <p className="text-xs text-muted-foreground">
                        {log.entity_type} {log.entity_id ? `(${log.entity_id.slice(0, 8)}…)` : ""}
                      </p>
                    )}
                  </div>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {format(new Date(log.created_at), "MMM d, yyyy HH:mm")}
                  </span>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Accounts;
