import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const allowedOrigins = new Set([
  "https://unheard-wcgs.onrender.com",
  "http://localhost:5180",
  "http://localhost:5173",
]);

const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function responseHeaders(origin: string | null) {
  const safeOrigin = origin && allowedOrigins.has(origin)
    ? origin
    : "https://unheard-wcgs.onrender.com";

  return {
    "Access-Control-Allow-Origin": safeOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
}

function json(body: Record<string, unknown>, status: number, headers: Record<string, string>) {
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  const headers = responseHeaders(origin);

  if (origin && !allowedOrigins.has(origin)) {
    return json({ error: "Origin not allowed." }, 403, headers);
  }
  if (request.method === "OPTIONS") return new Response("ok", { headers });
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, headers);

  try {
    const body = await request.json().catch(() => ({}));
    const identifier = typeof body?.identifier === "string" ? body.identifier.trim() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!identifier || !password || identifier.length > 254 || password.length > 256) {
      return json({ error: "Enter your login and password." }, 400, headers);
    }

    let email = "";
    if (identifier.includes("@")) {
      email = identifier.toLowerCase();
    } else {
      const normalized = identifier.replace(/^@/, "").toLowerCase();
      const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

      let profileId: string | null = null;
      if (uuidPattern.test(normalized)) {
        profileId = normalized;
      } else if (/^[a-z0-9_.-]{2,32}$/.test(normalized)) {
        const { data: profile, error: profileError } = await admin
          .from("profiles")
          .select("id")
          .eq("handle", normalized)
          .maybeSingle();
        if (profileError) {
          return json({ error: "Unable to sign in. Check your details and try again." }, 400, headers);
        }
        profileId = profile?.id ?? null;
      }

      if (!profileId) return json({ error: "Invalid login or password." }, 400, headers);

      const { data: userData, error: userError } = await admin.auth.admin.getUserById(profileId);
      if (userError || !userData?.user?.email) {
        return json({ error: "Invalid login or password." }, 400, headers);
      }
      email = userData.user.email;
    }

    // Supabase Auth verifies the password and applies its own token endpoint rate limits.
    // The email is never returned by this function; only a valid auth session is.
    const tokenResponse = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": "Bearer " + SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ email, password }),
    });

    const tokenData = await tokenResponse.json().catch(() => ({}));
    if (!tokenResponse.ok) {
      const status = tokenResponse.status === 429 ? 429 : 400;
      return json({
        error: status === 429 ? "Too many attempts. Try again later." : "Invalid login or password.",
      }, status, headers);
    }

    return json(tokenData, 200, headers);
  } catch {
    return json({ error: "Unable to sign in right now. Try again." }, 500, headers);
  }
});
