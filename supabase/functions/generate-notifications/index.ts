import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    // 1. Lease expiry warnings (leases ending within 30 days)
    const { data: expiringLeases } = await supabase
      .from("tenants")
      .select("id, full_name, lease_end, property_id, properties(name)")
      .eq("status", "active")
      .not("lease_end", "is", null)
      .lte("lease_end", in30Days.toISOString().split("T")[0])
      .gte("lease_end", now.toISOString().split("T")[0]);

    // 2. Overdue rent (tenants with balance > 0)
    const { data: overdueRent } = await supabase
      .from("tenants")
      .select("id, full_name, balance, property_id, properties(name)")
      .eq("status", "active")
      .gt("balance", 0);

    // 3. Pending maintenance requests older than 3 days
    const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
    const { data: staleMaintenance } = await supabase
      .from("maintenance_requests")
      .select("id, title, property_id, properties(name), created_at")
      .eq("status", "pending")
      .lte("created_at", threeDaysAgo.toISOString());

    // Get all admin/manager users to notify
    const { data: managers } = await supabase
      .from("user_roles")
      .select("user_id")
      .in("role", ["super_admin", "property_manager"]);

    const managerIds = managers?.map((m) => m.user_id) ?? [];
    if (managerIds.length === 0) {
      return new Response(JSON.stringify({ message: "No managers to notify" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const notifications: Array<{
      user_id: string;
      title: string;
      message: string;
      type: string;
      link?: string;
    }> = [];

    // Generate lease expiry notifications
    for (const tenant of expiringLeases ?? []) {
      const daysLeft = Math.ceil(
        (new Date(tenant.lease_end!).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
      );
      for (const uid of managerIds) {
        notifications.push({
          user_id: uid,
          title: "Lease Expiring Soon",
          message: `${tenant.full_name}'s lease at ${(tenant as any).properties?.name ?? "Unknown"} expires in ${daysLeft} day${daysLeft !== 1 ? "s" : ""}.`,
          type: "lease_expiry",
          link: "/tenants",
        });
      }
    }

    // Generate overdue rent notifications
    for (const tenant of overdueRent ?? []) {
      for (const uid of managerIds) {
        notifications.push({
          user_id: uid,
          title: "Overdue Rent",
          message: `${tenant.full_name} owes KES ${Number(tenant.balance).toLocaleString()} at ${(tenant as any).properties?.name ?? "Unknown"}.`,
          type: "overdue_rent",
          link: "/payments",
        });
      }
    }

    // Generate stale maintenance notifications
    for (const req of staleMaintenance ?? []) {
      for (const uid of managerIds) {
        notifications.push({
          user_id: uid,
          title: "Pending Maintenance",
          message: `"${req.title}" at ${(req as any).properties?.name ?? "Unknown"} has been pending for over 3 days.`,
          type: "maintenance",
          link: "/maintenance",
        });
      }
    }

    // Clear old unread notifications of same types to avoid duplicates, then insert
    if (notifications.length > 0) {
      const today = now.toISOString().split("T")[0];
      // Delete today's auto-generated notifications to avoid duplicates
      await supabase
        .from("notifications")
        .delete()
        .in("type", ["lease_expiry", "overdue_rent", "maintenance"])
        .gte("created_at", today);

      const { error } = await supabase.from("notifications").insert(notifications);
      if (error) throw error;
    }

    return new Response(
      JSON.stringify({ generated: notifications.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
