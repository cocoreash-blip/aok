const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

async function loadDestination() {
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const res = await fetch(`${supabaseUrl}/rest/v1/site_content?id=eq.1&select=data`, {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    });
    if (!res.ok) return "";
    const rows = await res.json();
    const saved = rows?.[0]?.data?.contact?.receiveEmail;
    return typeof saved === "string" ? saved.trim() : "";
  } catch (_err) {
    return "";
  }
}

async function loadResendKey() {
  // Read from env first (if provisioned), then from the project's secret vault.
  const fromEnv = Deno.env.get("RESEND_API_KEY");
  if (fromEnv) return fromEnv;
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const res = await fetch(`${supabaseUrl}/rest/v1/rpc/get_resend_api_key`, {
      method: "POST",
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" },
      body: "{}",
    });
    if (!res.ok) return "";
    const key = await res.json();
    return typeof key === "string" ? key : "";
  } catch (_err) {
    return "";
  }
}

async function sendEmail({ subject, html, replyTo }) {
  const destination = await loadDestination();
  const resendApiKey = await loadResendKey();
  if (!destination || !resendApiKey) return false;
  try {
    const body = {
      from: "Website Notifications <onboarding@resend.dev>",
      to: destination,
      subject,
      html,
    };
    if (replyTo) body.reply_to = replyTo;
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch (_err) {
    return false;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const payload = await req.json();
    const type = payload.type || "quote";

    if (type === "review") {
      const { name, email, location, rating, text } = payload;
      if (!name || !text) {
        return new Response(
          JSON.stringify({ error: "Name and review text are required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const ratingNum = Math.min(5, Math.max(1, Number(rating) || 5));
      const stars = "★".repeat(ratingNum);
      const html = `
        <h2>New Customer Review Submitted</h2>
        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
        ${location ? `<p><strong>Location:</strong> ${escapeHtml(location)}</p>` : ""}
        <p><strong>Rating:</strong> ${stars} (${ratingNum}/5)</p>
        ${email ? `<p><strong>Email:</strong> ${escapeHtml(email)}</p>` : ""}
        <hr>
        <p>${escapeHtml(text).replace(/\n/g, "<br>")}</p>
        <hr>
        <p style="color:#888">Approve it in the admin panel to show it on the site.</p>
      `;
      // Reviews are saved by the website itself; this call is notification-only.
      const emailed = await sendEmail({
        subject: `New Review from ${name} (${ratingNum}/5)`,
        html,
      });
      return new Response(JSON.stringify({ success: true, emailed }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Default: quote request from the contact form
    const { name, email, company, message } = payload;
    if (!name || !email || !message) {
      return new Response(
        JSON.stringify({ error: "Name, email, and message are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const storeRes = await fetch(`${supabaseUrl}/rest/v1/quote_requests`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        name: String(name).slice(0, 200),
        email: String(email).slice(0, 320),
        company: company ? String(company).slice(0, 200) : null,
        message: String(message).slice(0, 5000),
      }),
    });

    if (!storeRes.ok) {
      const details = await storeRes.text();
      return new Response(
        JSON.stringify({ error: "Could not save your request", details }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const emailed = await sendEmail({
      subject: `New Quote Request from ${name}${company ? ` (${company})` : ""}`,
      replyTo: email,
      html: `
        <h2>New Quote Request</h2>
        <p><strong>Name:</strong> ${escapeHtml(name)}</p>
        ${company ? `<p><strong>Company:</strong> ${escapeHtml(company)}</p>` : ""}
        <p><strong>Email:</strong> ${escapeHtml(email)}</p>
        <hr>
        <h3>Message</h3>
        <p>${escapeHtml(message).replace(/\n/g, "<br>")}</p>
      `,
    });

    return new Response(JSON.stringify({ success: true, emailed }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
