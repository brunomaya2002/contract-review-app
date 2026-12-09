// Copy this file to config.js and fill in your own values.
// config.js is listed in .gitignore, so your real settings stay on your computer.
window.APP_CONFIG = {
  // n8n webhook that indexes the PDF once, right after upload (field "data")
  INGEST_WEBHOOK_URL: "https://YOUR-N8N-INSTANCE/webhook/YOUR-INGEST-WEBHOOK-ID",
  // n8n webhook that answers each question (field "message")
  CHAT_WEBHOOK_URL: "https://YOUR-N8N-INSTANCE/webhook/YOUR-CHAT-WEBHOOK-ID",

  // Supabase project URL and its publishable (anon) key.
  // Find both in Supabase: Project Settings → API Keys.
  // Use ONLY the publishable/anon key here, never a secret or service-role key.
  SUPABASE_URL: "https://YOUR-PROJECT-REF.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_YOUR-KEY",
};
