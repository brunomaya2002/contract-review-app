// ===================== Contract upload & preview =====================
const fileInput = document.getElementById("fileInput");
const dropZone = document.getElementById("dropZone");
const dropError = document.getElementById("dropError");
const pdfViewer = document.getElementById("pdfViewer");
const fileNameEl = document.getElementById("fileName");
const fileSubEl = document.getElementById("fileSub");
const removeFileBtn = document.getElementById("removeFile");
const uploadNewBtn = document.getElementById("uploadNewBtn");
const statusEl = document.getElementById("status");
const statusText = document.getElementById("statusText");

let currentPdfUrl = null;
let currentFile = null; // the uploaded contract (indexed once by the ingestion webhook)

// Indexing state of the current contract: "none" | "indexing" | "ready" | "failed".
// The chat stays locked while indexing and after a failure.
let ingestState = "none";
let ingestToken = 0; // ignores results from an upload that was replaced or removed

function isPdf(file) {
  return file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

const STATUS_TEXT = {
  none: "Waiting for contract",
  indexing: "Indexing contract…",
  ready: "Ready",
  failed: "Indexing failed",
};

function setStatus(state) {
  ingestState = state;
  statusEl.classList.toggle("ready", state === "ready");
  statusEl.classList.toggle("indexing", state === "indexing");
  statusEl.classList.toggle("failed", state === "failed");
  statusText.textContent = STATUS_TEXT[state];
  updateSendState();
}

function showPdf(file) {
  if (!isPdf(file)) {
    const notPdf = "That file isn't a PDF. Please choose a .pdf contract.";
    // The drop zone (and its error line) is hidden while a contract is shown,
    // so report the problem in the chat instead
    if (dropZone.hidden) addMessage(notPdf, "bot error");
    else dropError.textContent = notPdf;
    return;
  }
  dropError.textContent = "";

  if (currentPdfUrl) URL.revokeObjectURL(currentPdfUrl);
  currentPdfUrl = URL.createObjectURL(file);
  currentFile = file;

  // The browser's built-in PDF viewer renders inside the iframe and scrolls on its own
  pdfViewer.src = currentPdfUrl;
  pdfViewer.hidden = false;
  dropZone.hidden = true;

  fileNameEl.textContent = file.name;
  fileNameEl.title = file.name;
  fileSubEl.textContent = `${formatSize(file.size)} · Uploaded just now`;
  removeFileBtn.hidden = false;
  uploadNewBtn.hidden = false;

  ingestContract(file);
}

// Sends the PDF to the ingestion webhook once. The chat unlocks only on success.
async function ingestContract(file) {
  const token = ++ingestToken;
  setStatus("indexing");

  try {
    if (!INGEST_WEBHOOK_URL) {
      throw new Error(
        "The ingestion webhook address isn't set up. Add INGEST_WEBHOOK_URL to config.js."
      );
    }
    const formData = new FormData();
    formData.append("data", file, file.name); // binary PDF, field name "data"
    await postToWebhook(INGEST_WEBHOOK_URL, formData);
  } catch (err) {
    if (token !== ingestToken) return; // a newer upload (or removal) took over
    setStatus("failed");
    addMessage(
      `Couldn't index "${file.name}". ${err.message} Use "Upload new PDF" to try again.`,
      "bot error"
    );
    return;
  }

  if (token !== ingestToken) return;
  setStatus("ready");
  const loadedMsg = addMessage(`Loaded "${file.name}". Ask me anything about it.`, "bot");
  loadPriorChat(file, loadedMsg);
}

// If this contract was discussed before, show that saved conversation
// above the "Loaded" message. Failures are logged quietly.
let priorChatToken = 0;
async function loadPriorChat(file, beforeEl) {
  const token = ++priorChatToken;
  const contractName = ChatStore.contractNameFromFile(file);
  let rows;
  try {
    rows = await ChatStore.listMessages(contractName);
  } catch (err) {
    console.warn("[Chat history] Could not load previous messages:", err);
    return;
  }
  // Ignore if another contract was loaded (or this one removed) meanwhile
  if (token !== priorChatToken || currentFile !== file || !rows.length) return;

  const fragment = document.createDocumentFragment();
  const count = rows.length === 1 ? "1 question" : `${rows.length} questions`;
  fragment.appendChild(createDivider(`Previous conversation · ${count}`));
  rows.forEach((row) => {
    fragment.appendChild(createMessageElement(row.question, "user"));
    fragment.appendChild(createAnswerElement(ChatStore.toAnswer(row)));
  });
  fragment.appendChild(createDivider("Now"));
  messages.insertBefore(fragment, beforeEl.isConnected ? beforeEl : null);
  scrollToBottom();
}

function clearPdf() {
  priorChatToken++; // cancel any history load still in flight
  ingestToken++; // ignore any indexing result still in flight
  if (currentPdfUrl) URL.revokeObjectURL(currentPdfUrl);
  currentPdfUrl = null;
  currentFile = null;

  pdfViewer.removeAttribute("src");
  pdfViewer.hidden = true;
  dropZone.hidden = false;

  fileNameEl.textContent = "No contract uploaded";
  fileNameEl.removeAttribute("title");
  fileSubEl.textContent = "Upload a PDF to preview it here";
  removeFileBtn.hidden = true;
  uploadNewBtn.hidden = true;
  fileInput.value = "";
  setStatus("none");
}

fileInput.addEventListener("change", () => {
  if (fileInput.files.length) showPdf(fileInput.files[0]);
  fileInput.value = ""; // allow re-selecting the same file later
});

["dragenter", "dragover"].forEach((evt) =>
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.add("dragover");
  })
);
["dragleave", "drop"].forEach((evt) =>
  dropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    dropZone.classList.remove("dragover");
  })
);
// The drop zone and "Upload new PDF" open the file picker by mouse or keyboard
function openFilePicker() {
  fileInput.click();
}
dropZone.addEventListener("click", openFilePicker);
dropZone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openFilePicker();
  }
});
uploadNewBtn.addEventListener("click", openFilePicker);

dropZone.addEventListener("drop", (e) => {
  const file = e.dataTransfer.files[0];
  if (file) showPdf(file);
});

// Stop the browser from opening a PDF dropped outside the drop zone
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

removeFileBtn.addEventListener("click", clearPdf);

// ===================== Chat =====================
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");
const messages = document.getElementById("messages");
const suggestions = document.getElementById("suggestions");

// Two n8n webhooks; addresses live in config.js, which is kept out of Git (see config.example.js).
// - Ingestion: receives the PDF once after upload (field "data") and indexes it.
// - Chat: receives only the question (field "message") and returns
//   { "response": string, "citation": string[], "reasoning": string }
// The backend keeps one shared vector store, so only one contract is loaded at a time.
const APP_CONFIG = window.APP_CONFIG || {};
const INGEST_WEBHOOK_URL = APP_CONFIG.INGEST_WEBHOOK_URL || "";
const CHAT_WEBHOOK_URL = APP_CONFIG.CHAT_WEBHOOK_URL || "";
const REQUEST_TIMEOUT_MS = 120000; // contract analysis can take a while

let isWaiting = false;

function scrollToBottom() {
  messages.scrollTop = messages.scrollHeight;
}

// Builds a chat bubble (shared by the live chat and the history panel)
function createMessageElement(text, sender) {
  const div = document.createElement("div");
  div.className = `message ${sender}`;
  div.textContent = text; // textContent avoids injecting HTML
  return div;
}

// A small centered label between groups of messages
function createDivider(text) {
  const div = document.createElement("div");
  div.className = "chat-divider";
  div.setAttribute("role", "separator");
  div.textContent = text;
  return div;
}

function addMessage(text, sender) {
  const div = createMessageElement(text, sender);
  messages.appendChild(div);
  scrollToBottom();
  return div;
}

function showTyping() {
  const div = document.createElement("div");
  div.className = "message bot typing";
  div.setAttribute("role", "status"); // so screen readers announce it
  div.setAttribute("aria-label", "Assistant is typing");
  div.innerHTML = "<span></span><span></span><span></span>";
  messages.appendChild(div);
  scrollToBottom();
  return div;
}

// Builds an answer bubble: response text, then citations and reasoning beneath it
// (shared by the live chat and the history panel)
function createAnswerElement({ response, citation, reasoning }) {
  const wrap = document.createElement("div");
  wrap.className = "message bot answer";

  const body = document.createElement("div");
  body.className = "answer-text";
  body.textContent = response;
  wrap.appendChild(body);

  if (citation.length) {
    const section = document.createElement("div");
    section.className = "answer-section";

    const label = document.createElement("div");
    label.className = "answer-label";
    label.textContent = citation.length === 1 ? "Citation" : `Citations (${citation.length})`;
    section.appendChild(label);

    const list = document.createElement("ul");
    list.className = "citations";
    citation.forEach((c) => {
      const li = document.createElement("li");
      li.textContent = c;
      list.appendChild(li);
    });
    section.appendChild(list);
    wrap.appendChild(section);
  }

  if (reasoning) {
    const section = document.createElement("div");
    section.className = "answer-section";

    const label = document.createElement("div");
    label.className = "answer-label";
    label.textContent = "Reasoning";
    section.appendChild(label);

    const p = document.createElement("p");
    p.className = "reasoning";
    p.textContent = reasoning;
    section.appendChild(p);
    wrap.appendChild(section);
  }

  return wrap;
}

function addAnswer(answer) {
  messages.appendChild(createAnswerElement(answer));
  scrollToBottom();
}

// Checks the webhook JSON and normalizes it to { response, citation[], reasoning }
function parseAnswer(data) {
  // n8n sometimes wraps the item in an array
  if (Array.isArray(data)) data = data[0];
  if (!data || typeof data !== "object" || typeof data.response !== "string") {
    throw new Error("The webhook returned an unexpected format.");
  }
  return {
    response: data.response,
    citation: Array.isArray(data.citation)
      ? data.citation.filter((c) => typeof c === "string" && c.trim() !== "")
      : [],
    reasoning: typeof data.reasoning === "string" ? data.reasoning.trim() : "",
  };
}

// POSTs form-data to a webhook with a timeout and readable error messages.
// Resolves with whatever `readBody(res)` returns (it runs inside the same timeout).
async function postToWebhook(url, formData, readBody = async () => {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(url, {
      method: "POST",
      body: formData, // the browser sets the multipart Content-Type automatically
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`The webhook returned an error (HTTP ${res.status}).`);
    }
    return await readBody(res);
  } catch (err) {
    if (err.name === "AbortError") {
      throw new Error("The request timed out. Please try again.");
    }
    if (err instanceof TypeError) {
      // fetch() throws TypeError for network failures and blocked (CORS) requests
      throw new Error("Couldn't reach the webhook. Check your connection and that the n8n workflow is active.");
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

// Sends only the question; the contract was already indexed at upload
async function askWebhook(question) {
  const formData = new FormData();
  formData.append("message", question);

  return postToWebhook(CHAT_WEBHOOK_URL, formData, async (res) => {
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error("The webhook response wasn't valid JSON.");
    }
    return parseAnswer(data);
  });
}

async function sendMessage(text) {
  text = text.trim();
  if (!text || isWaiting || isChatLocked()) return;

  addMessage(text, "user");
  chatInput.value = "";
  autoResize();

  if (!currentFile) {
    addMessage("Please upload a PDF contract first, then ask your question.", "bot");
    updateSendState();
    return;
  }

  if (!CHAT_WEBHOOK_URL) {
    addMessage(
      "The chat webhook address isn't set up. Copy config.example.js to config.js and add CHAT_WEBHOOK_URL.",
      "bot error"
    );
    updateSendState();
    return;
  }

  isWaiting = true;
  updateSendState();
  const typing = showTyping();
  const contractName = ChatStore.contractNameFromFile(currentFile); // as of when the question was asked

  try {
    const answer = await askWebhook(text);
    typing.remove();
    addAnswer(answer);
    // Save in the background; never blocks or affects the chat (errors are logged quietly)
    try {
      ChatStore.saveExchange({ contractName, question: text, answer });
    } catch (saveErr) {
      console.warn("[Chat history] Could not save message:", saveErr);
    }
  } catch (err) {
    typing.remove();
    addMessage(err.message, "bot error");
  } finally {
    isWaiting = false;
    updateSendState();
  }
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendMessage(chatInput.value);
});

// Enter sends, Shift+Enter adds a new line
chatInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage(chatInput.value);
  }
});

// Suggested questions send immediately
suggestions.addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (chip) sendMessage(chip.textContent);
});

function autoResize() {
  chatInput.style.height = "auto";
  chatInput.style.height = chatInput.scrollHeight + "px";
}

// Locked while the contract is being indexed, or after indexing failed
function isChatLocked() {
  return ingestState === "indexing" || ingestState === "failed";
}

function updateSendState() {
  const locked = isChatLocked();
  chatInput.disabled = locked;
  chatInput.placeholder =
    ingestState === "indexing"
      ? "Indexing contract…"
      : ingestState === "failed"
        ? "Upload the contract again to continue"
        : "Type your question…";
  sendBtn.disabled = isWaiting || locked || chatInput.value.trim() === "";
  suggestions
    .querySelectorAll(".chip")
    .forEach((chip) => (chip.disabled = isWaiting || locked));
}

chatInput.addEventListener("input", () => {
  autoResize();
  updateSendState();
});

updateSendState();
