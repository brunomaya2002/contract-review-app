# Contract Review App

A lightweight web app for asking questions about a contract. Upload a PDF, read it on the left, and chat about it on the right. Answers come from an [n8n](https://n8n.io) workflow and include the exact clauses they're based on.

Built with plain HTML, CSS and JavaScript. No frameworks, no npm, no build step.

## Key features

- **PDF upload**: drag and drop a contract, or click to browse. Only PDF files are accepted.
- **Side-by-side layout**: the contract preview and the chat sit next to each other, and each scrolls on its own.
- **Cited answers**: every question is sent with the contract to an n8n webhook. The reply shows:
  - **Response**: the answer, based only on the contract
  - **Citations**: the exact clauses, with their section or page, that support the answer
  - **Reasoning**: a short note on how the citations support the answer
- **Honest "not found" answers**: if the contract doesn't cover the question, the app says so instead of guessing.
- **Suggested questions**: one-click prompts such as "Who are the parties?" and "Key risks".
- **Clear errors**: timeouts, unreachable webhooks and unexpected replies show up as readable messages in the chat.
- **Private configuration**: the webhook address lives in `config.js`, which is never committed.

## Run it locally

1. **Download the project**

   ```bash
   git clone https://github.com/brunomaya2002/contract-review-app.git
   ```

   ```bash
   cd contract-review-app
   ```

2. **Add your webhook address**

   Copy the example config:

   ```bash
   cp config.example.js config.js
   ```

   Then open `config.js` and replace the placeholder with your n8n webhook URL.

3. **Open the app**

   Double-click `index.html` to open it in your browser. No server is needed.

## n8n webhook setup

The app sends a `POST` request as `multipart/form-data` with two fields:

| Field     | Contents                  |
|-----------|---------------------------|
| `file`    | The uploaded PDF contract |
| `message` | The user's question       |

The workflow must reply with JSON in this shape:

```json
{
  "response": "The answer, based only on the contract",
  "citation": ["Section 3.1 (Page 4): exact clause text"],
  "reasoning": "One or two sentences on how the citations support the response"
}
```

If the answer isn't in the contract, return `"This information is not mentioned in the contract."` with an empty `citation` list and an empty `reasoning`.

In the **Webhook** node, set **Allowed Origins (CORS)** to `*` so the browser is allowed to call it. Use the production webhook URL with the workflow activated. Test URLs (`/webhook-test/...`) only respond while n8n is listening for a test event.

## Project files

| File                | Purpose                                             |
|---------------------|-----------------------------------------------------|
| `index.html`        | Page structure                                      |
| `styles.css`        | Layout and navy and orange styling                  |
| `app.js`            | Upload, preview, chat and webhook logic             |
| `config.example.js` | Template for your private `config.js`               |
| `config.js`         | Your webhook address (git-ignored, create it yourself) |
