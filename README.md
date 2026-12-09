# Contract Review App

A lightweight web app for asking questions about a contract. Upload a PDF, read it on the left, and chat about it on the right. Answers come from an [n8n](https://n8n.io) workflow and include the exact clauses they're based on.

Built with plain HTML, CSS and JavaScript. No frameworks, no npm, no build step.

## Key features

- **PDF upload**: drag and drop a contract, or click to browse. Only PDF files are accepted.
- **Side-by-side layout**: the contract preview and the chat sit next to each other, and each scrolls on its own.
- **Index once, then chat**: right after upload, the PDF is sent once to an n8n ingestion webhook. While it's indexing, the status shows "Indexing contract…" and the chat is locked. If indexing fails, the app shows an error and you can upload the contract again.
- **Cited answers**: each question (just the text, not the file) is sent to an n8n chat webhook. The reply shows:
  - **Response**: the answer, based only on the contract
  - **Citations**: the exact clauses, with their section or page, that support the answer
  - **Reasoning**: a short note on how the citations support the answer
- **Honest "not found" answers**: if the contract doesn't cover the question, the app says so instead of guessing.
- **Suggested questions**: one-click prompts such as "Who are the parties?" and "Key risks".
- **Clear errors**: timeouts, unreachable webhooks and unexpected replies show up as readable messages in the chat.
- **Private configuration**: the webhook addresses and Supabase settings live in `config.js`, which is never committed.

## Run it locally

1. **Download the project**

   ```bash
   git clone https://github.com/brunomaya2002/contract-review-app.git
   ```

   ```bash
   cd contract-review-app
   ```

2. **Add your settings**

   Copy the example config:

   ```bash
   cp config.example.js config.js
   ```

   Then open `config.js` and fill in:
   - `INGEST_WEBHOOK_URL`: your n8n ingestion webhook
   - `CHAT_WEBHOOK_URL`: your n8n chat webhook
   - `SUPABASE_URL` and `SUPABASE_ANON_KEY`: your Supabase project URL and its publishable (anon) key. Never use a secret or service-role key here.

3. **Open the app**

   Double-click `index.html` to open it in your browser. No server is needed.

## n8n webhook setup

The app uses two webhooks. Both receive a `POST` request as `multipart/form-data`.

### 1. Ingestion webhook (once per upload)

| Field  | Contents                           |
|--------|------------------------------------|
| `data` | The uploaded PDF contract (binary) |

The workflow should index the contract and reply with any `2xx` status. The backend keeps a single shared vector store that is cleared and rewritten on every upload, so only one contract is loaded at a time. There's no session or document ID.

### 2. Chat webhook (every question)

| Field     | Contents            |
|-----------|---------------------|
| `message` | The user's question |

The workflow must reply with JSON in this shape:

```json
{
  "response": "The answer, based only on the contract",
  "citation": ["Section 3.1 (Page 4): exact clause text"],
  "reasoning": "One or two sentences on how the citations support the response"
}
```

If the answer isn't in the contract, return `"This information is not mentioned in the contract."` with an empty `citation` list and an empty `reasoning`.

In **both** Webhook nodes, set **Allowed Origins (CORS)** to `*` so the browser is allowed to call it. Use the production webhook URLs with the workflows activated. Test URLs (`/webhook-test/...`) only respond while n8n is listening for a test event.

## Project files

| File                | Purpose                                             |
|---------------------|-----------------------------------------------------|
| `index.html`        | Page structure                                      |
| `styles.css`        | Layout and navy and orange styling                  |
| `app.js`            | Upload, preview, indexing, chat and webhook logic   |
| `feedback.js`       | Feedback form                                       |
| `history.js`        | Chat history panel                                  |
| `chat-store.js`     | Saves and loads chat messages                       |
| `supabase-client.js`| Talks to Supabase using the publishable key only    |
| `config.example.js` | Template for your private `config.js`               |
| `config.js`         | Your webhook addresses and Supabase settings (git-ignored, create it yourself) |
