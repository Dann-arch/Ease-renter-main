import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

/**
 * M-Pesa C2B Callback (Confirmation + Validation)
 * Safaricom POSTs here when a customer pays to your till.
 * This is a PUBLIC endpoint — no JWT required.
 */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const path = url.pathname.split("/").pop(); // "validation" or "confirmation"

  try {
    const body = await req.json();
    console.log(`[M-Pesa C2B] ${path} payload:`, JSON.stringify(body));

    // --- VALIDATION endpoint ---
    // Safaricom asks: "Should I accept this payment?"
    // Return ResultCode 0 to accept, any other to reject
    if (path === "validation") {
      return new Response(
        JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- CONFIRMATION endpoint ---
    // Payment has been completed; record it
    if (path === "confirmation") {
      const {
        TransID,
        TransAmount,
        BillRefNumber,
        MSISDN, // payer phone e.g. 2547XXXXXXXX
        FirstName,
        TransTime,
        BusinessShortCode,
      } = body;

      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
      );

      // Normalise phone: 2547XXXXXXXX → 07XXXXXXXX or +2547XXXXXXXX
      const phoneNormalised = normalisePhone(MSISDN);

      // Try to match tenant by phone number
      const { data: tenant } = await supabase
        .from("tenants")
        .select("id, property_id, full_name, phone")
        .or(
          `phone.eq.${phoneNormalised},phone.eq.${MSISDN},phone.eq.+${MSISDN},phone.eq.0${MSISDN.slice(3)}`
        )
        .eq("status", "active")
        .limit(1)
        .maybeSingle();

      if (!tenant) {
        // Also try matching by BillRefNumber (tenant could enter unit code)
        const { data: tenantByRef } = await supabase
          .from("tenants")
          .select("id, property_id, full_name")
          .or(
            `unit_number.ilike.${BillRefNumber},full_name.ilike.%${BillRefNumber}%`
          )
          .eq("status", "active")
          .limit(1)
          .maybeSingle();

        if (tenantByRef) {
          await recordPayment(supabase, {
            tenantId: tenantByRef.id,
            propertyId: tenantByRef.property_id,
            amount: Number(TransAmount),
            transRef: TransID,
            paidAt: parseTransTime(TransTime),
          });

          console.log(
            `[M-Pesa C2B] Matched by ref "${BillRefNumber}" → ${tenantByRef.full_name}`
          );
        } else {
          console.warn(
            `[M-Pesa C2B] No tenant match for phone ${MSISDN} or ref "${BillRefNumber}". Recording as unallocated.`
          );
          // Still record the payment with a null-safe fallback
          // We need a property_id though — skip if we can't determine one
          // Log for manual reconciliation
          await logUnmatchedPayment(supabase, {
            transId: TransID,
            amount: Number(TransAmount),
            phone: MSISDN,
            billRef: BillRefNumber,
            firstName: FirstName,
            transTime: TransTime,
          });
        }
      } else {
        await recordPayment(supabase, {
          tenantId: tenant.id,
          propertyId: tenant.property_id,
          amount: Number(TransAmount),
          transRef: TransID,
          paidAt: parseTransTime(TransTime),
        });

        console.log(
          `[M-Pesa C2B] Matched by phone → ${tenant.full_name} (${TransID})`
        );
      }

      return new Response(
        JSON.stringify({ ResultCode: 0, ResultDesc: "Success" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "Unknown path" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[M-Pesa C2B] Error:", err);
    return new Response(
      JSON.stringify({ ResultCode: 0, ResultDesc: "Accepted" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

// ── helpers ──────────────────────────────────────────────

function normalisePhone(msisdn: string): string {
  // 2547XXXXXXXX → 07XXXXXXXX
  if (msisdn.startsWith("254")) {
    return "0" + msisdn.slice(3);
  }
  return msisdn;
}

function parseTransTime(t: string): string {
  // "20260308123045" → "2026-03-08T12:30:45"
  if (!t || t.length < 14) return new Date().toISOString();
  const y = t.slice(0, 4);
  const m = t.slice(4, 6);
  const d = t.slice(6, 8);
  const h = t.slice(8, 10);
  const min = t.slice(10, 12);
  const s = t.slice(12, 14);
  return `${y}-${m}-${d}T${h}:${min}:${s}+03:00`;
}

async function recordPayment(
  supabase: any,
  opts: {
    tenantId: string;
    propertyId: string;
    amount: number;
    transRef: string;
    paidAt: string;
  }
) {
  const { error } = await supabase.from("payments").insert({
    tenant_id: opts.tenantId,
    property_id: opts.propertyId,
    amount: opts.amount,
    transaction_ref: opts.transRef,
    payment_method: "mpesa",
    status: "completed",
    paid_at: opts.paidAt,
  });

  if (error) {
    console.error("[M-Pesa C2B] Insert payment error:", error.message);
  }

  // Update tenant balance
  const { data: tenant } = await supabase
    .from("tenants")
    .select("balance")
    .eq("id", opts.tenantId)
    .single();

  if (tenant) {
    const newBalance = Number(tenant.balance) - opts.amount;
    await supabase
      .from("tenants")
      .update({ balance: newBalance })
      .eq("id", opts.tenantId);
  }
}

async function logUnmatchedPayment(
  supabase: any,
  opts: {
    transId: string;
    amount: number;
    phone: string;
    billRef: string;
    firstName: string;
    transTime: string;
  }
) {
  // Store as a notification for admins to manually reconcile
  // Get all super_admin / property_manager users
  const { data: admins } = await supabase
    .from("user_roles")
    .select("user_id")
    .in("role", ["super_admin", "property_manager"]);

  if (admins && admins.length > 0) {
    const notifications = admins.map((a: any) => ({
      user_id: a.user_id,
      title: "Unmatched M-Pesa Payment",
      message: `KES ${opts.amount.toLocaleString()} from ${opts.firstName} (${opts.phone}), Ref: ${opts.transId}, Account: "${opts.billRef}". Please allocate manually.`,
      type: "warning",
      link: "/payments",
    }));

    await supabase.from("notifications").insert(notifications);
  }
}
