// Copy this file to config.js and fill in your own values.
// config.js is listed in .gitignore, so your real settings stay on your computer.
window.APP_CONFIG = {
  // n8n webhook that answers contract questions
  WEBHOOK_URL: "https://YOUR-N8N-INSTANCE/webhook/YOUR-WEBHOOK-ID",

  // Supabase project URL and its publishable (anon) key.
  // Find both in Supabase: Project Settings → API Keys.
  // Use ONLY the publishable/anon key here, never a secret or service-role key.
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_YOUR-KEY",
};
