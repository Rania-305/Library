// Tells the page where the Supabase project is, at /api/config. The values come from
// Vercel's settings, which the Supabase integration filled in, so they aren't in the repo.
//
// The project URL and the public (anon) key are safe in a browser, because row level
// security (supabase/schema.sql) limits each user to their own rows. The service_role
// key skips those rules, so it must never be sent: this file refuses to.

const URL_NAMES = ["SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL"];
const KEY_NAMES = ["SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"];

// The first of these settings that Vercel has.
function setting(names) {
  return names.map((name) => process.env[name]).find(Boolean) || "";
}

// True for a key that skips row level security: a new-style secret key, or an old-style
// key whose middle part says role "service_role".
function isSecret(key) {
  if (key.startsWith("sb_secret_")) return true;
  try {
    return JSON.parse(Buffer.from(key.split(".")[1], "base64url").toString()).role === "service_role";
  } catch {
    return false; // not that kind of key
  }
}

export default {
  async fetch() {
    const url = setting(URL_NAMES);
    const key = setting(KEY_NAMES);
    if (!url || !key || isSecret(key)) {
      console.error("Set SUPABASE_URL and SUPABASE_ANON_KEY (the public key) in Vercel's environment variables.");
      return Response.json({ error: "Login isn't set up." }, { status: 500 });
    }
    return Response.json({ url, key });
  },
};
