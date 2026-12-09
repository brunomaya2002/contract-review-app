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
let currentFile = null; // the uploaded contract, sent to the webhook with each question

function isPdf(file) {
  return file && (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf"));
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function setStatus(ready) {
  statusEl.classList.toggle("ready", ready);
  statusText.textContent = ready ? "Ready" : "Waiting for contract";
}

function showPdf(file) {
  if (!isPdf(file)) {
    dropError.textContent = "That file isn't a PDF. Please choose a .pdf contract.";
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
  setStatus(true);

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
  setStatus(false);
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

// n8n webhook that receives the contract + question and returns
// { "response": string, "citation": string[], "reasoning": string }
// The address lives in config.js, which is kept out of Git (see config.example.js).
const WEBHOOK_URL = (window.APP_CONFIG && window.APP_CONFIG.WEBHOOK_URL) || "";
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

async function askWebhook(file, question) {
  const formData = new FormData();
  formData.append("file", file, file.name);
  formData.append("message", question);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(WEBHOOK_URL, {
      method: "POST",
      body: formData, // the browser sets the multipart Content-Type automatically
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`The webhook returned an error (HTTP ${res.status}).`);
    }
    let data;
    try {
      data = await res.json();
    } catch {
      throw new Error("The webhook response wasn't valid JSON.");
    }
    return parseAnswer(data);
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

async function sendMessage(text) {
  text = text.trim();
  if (!text || isWaiting) return;

  addMessage(text, "user");
  chatInput.value = "";
  autoResize();

  if (!currentFile) {
    addMessage("Please upload a PDF contract first, then ask your question.", "bot");
    updateSendState();
    return;
  }

  if (!WEBHOOK_URL) {
    addMessage(
      "The webhook address isn't set up. Copy config.example.js to config.js and add your n8n webhook URL.",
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
    const answer = await askWebhook(currentFile, text);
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

function updateSendState() {
  sendBtn.disabled = isWaiting || chatInput.value.trim() === "";
  suggestions.querySelectorAll(".chip").forEach((chip) => (chip.disabled = isWaiting));
}

chatInput.addEventListener("input", () => {
  autoResize();
  updateSendState();
});

updateSendState();
