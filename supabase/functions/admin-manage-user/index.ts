import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) throw new Error("Missing auth header");

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify caller is super_admin
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller } } = await userClient.auth.getUser();
    if (!caller) throw new Error("Unauthorized");

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: callerRole } = await adminClient
      .from("user_roles")
      .select("role")
      .eq("user_id", caller.id)
      .eq("role", "super_admin")
      .maybeSingle();

    if (!callerRole) throw new Error("Forbidden: super_admin only");

    const { action, userId, ...extra } = await req.json();

    let result: any = { success: true };

    switch (action) {
      case "suspend": {
        await adminClient
          .from("profiles")
          .update({ is_suspended: true })
          .eq("id", userId);
        // Log activity
        await adminClient.from("activity_logs").insert({
          user_id: caller.id,
          action: "suspend_user",
          entity_type: "user",
          entity_id: userId,
          details: { target_user: userId },
        });
        break;
      }

      case "unsuspend": {
        await adminClient
          .from("profiles")
          .update({ is_suspended: false })
          .eq("id", userId);
        await adminClient.from("activity_logs").insert({
          user_id: caller.id,
          action: "unsuspend_user",
          entity_type: "user",
          entity_id: userId,
          details: { target_user: userId },
        });
        break;
      }

      case "soft_delete": {
        await adminClient
          .from("profiles")
          .update({ deleted_at: new Date().toISOString(), is_suspended: true })
          .eq("id", userId);
        await adminClient.from("activity_logs").insert({
          user_id: caller.id,
          action: "delete_user",
          entity_type: "user",
          entity_id: userId,
          details: { target_user: userId },
        });
        break;
      }

      case "recover": {
        await adminClient
          .from("profiles")
          .update({ deleted_at: null, is_suspended: false })
          .eq("id", userId);
        await adminClient.from("activity_logs").insert({
          user_id: caller.id,
          action: "recover_user",
          entity_type: "user",
          entity_id: userId,
          details: { target_user: userId },
        });
        break;
      }

      case "reset_password": {
        // Send password reset email via admin API
        const { error } = await adminClient.auth.admin.generateLink({
          type: "recovery",
          email: extra.email,
        });
        if (error) throw error;
        await adminClient.from("activity_logs").insert({
          user_id: caller.id,
          action: "reset_password",
          entity_type: "user",
          entity_id: userId,
          details: { target_user: userId, email: extra.email },
        });
        result.message = "Password reset email sent";
        break;
      }

      case "get_activity_logs": {
        const { data: logs } = await adminClient
          .from("activity_logs")
          .select("*")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50);
        result.logs = logs ?? [];
        break;
      }

      case "get_all_activity_logs": {
        const { data: logs } = await adminClient
          .from("activity_logs")
          .select("*")
          .order("created_at", { ascending: false })
          .limit(100);
        result.logs = logs ?? [];
        break;
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }

    return new Response(JSON.stringify(result), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
