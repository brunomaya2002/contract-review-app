// ===================== Chat history panel =====================
// Lists contracts that have saved chats (from Supabase) and opens one
// contract's full conversation, rendered with the same bubbles as the live chat.
(() => {
  const dialog = document.getElementById("historyDialog");
  const openBtn = document.getElementById("historyBtn");
  const closeBtn = document.getElementById("historyClose");
  const backBtn = document.getElementById("historyBack");
  const titleEl = document.getElementById("historyTitle");
  const subEl = document.getElementById("historySub");
  const body = document.getElementById("historyBody");
  const stateEl = document.getElementById("historyState");
  const listEl = document.getElementById("historyList");
  const conversationEl = document.getElementById("historyConversation");
  const messagesEl = document.getElementById("historyMessages");

  const LIST_TITLE = "Chat history";
  const LIST_SUB = "Past conversations, grouped by contract.";

  let requestToken = 0; // ignores responses that arrive after the view changed

  // ---------- Formatting ----------
  function formatWhen(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const now = new Date();
    const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const dayDiff = Math.round((startOfDay(now) - startOfDay(date)) / 86400000);
    if (dayDiff === 0) return `Today, ${time}`;
    if (dayDiff === 1) return `Yesterday, ${time}`;
    const sameYear = date.getFullYear() === now.getFullYear();
    const day = date.toLocaleDateString([], { month: "short", day: "numeric", ...(sameYear ? {} : { year: "numeric" }) });
    return `${day}, ${time}`;
  }

  function plural(n, word) {
    return `${n} ${word}${n === 1 ? "" : "s"}`;
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // ---------- Shared states: loading / empty / error ----------
  function showOnly(part) {
    stateEl.hidden = part !== "state";
    listEl.hidden = part !== "list";
    conversationEl.hidden = part !== "conversation";
  }

  function renderLoading(kind) {
    stateEl.replaceChildren();
    const wrap = el("div", `skeleton-group ${kind === "conversation" ? "skeleton-chat" : "skeleton-list"}`);
    wrap.setAttribute("aria-hidden", "true");
    const rows = kind === "conversation" ? ["right", "left", "right", "left"] : ["row", "row", "row"];
    rows.forEach((type) => wrap.appendChild(el("div", `skeleton skeleton-${type}`)));
    stateEl.append(el("span", "visually-hidden", kind === "conversation" ? "Loading conversation…" : "Loading chat history…"), wrap);
    body.setAttribute("aria-busy", "true");
    showOnly("state");
  }

  function renderEmpty() {
    stateEl.replaceChildren();
    const box = el("div", "history-empty");
    const icon = el("div", "drop-icon");
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML =
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    box.append(
      icon,
      el("p", "drop-title", "No chat history yet"),
      el("p", "drop-sub", "Upload a contract and ask a question. Your conversations will appear here.")
    );
    stateEl.appendChild(box);
    body.setAttribute("aria-busy", "false");
    showOnly("state");
  }

  function renderError(message, onRetry) {
    stateEl.replaceChildren();
    const box = el("div", "history-error");
    const alert = el("div", "form-alert");
    alert.setAttribute("role", "alert");
    alert.innerHTML =
      '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    alert.appendChild(el("span", "", message));
    const retry = el("button", "btn btn-subtle", "Try again");
    retry.type = "button";
    retry.addEventListener("click", onRetry);
    box.append(alert, retry);
    stateEl.appendChild(box);
    body.setAttribute("aria-busy", "false");
    showOnly("state");
    retry.focus();
  }

  // ---------- List view ----------
  function setListHeader() {
    backBtn.hidden = true;
    titleEl.textContent = LIST_TITLE;
    subEl.textContent = LIST_SUB;
  }

  async function showList() {
    const token = ++requestToken;
    setListHeader();
    renderLoading("list");
    try {
      const contracts = await ChatStore.listContracts();
      if (token !== requestToken) return;
      if (!contracts.length) return renderEmpty();
      renderList(contracts);
    } catch (err) {
      if (token !== requestToken) return;
      console.warn("[Chat history] Could not load contracts:", err);
      renderError("We couldn't load your chat history. Check your connection and try again.", showList);
    }
  }

  function renderList(contracts) {
    listEl.replaceChildren();
    contracts.forEach((c) => {
      const li = el("li");
      const btn = el("button", "history-item");
      btn.type = "button";

      const badge = el("span", "file-badge", "PDF");
      badge.setAttribute("aria-hidden", "true");

      const text = el("span", "history-item-text");
      const name = el("span", "history-item-name", c.contract_name);
      name.title = c.contract_name;
      const meta = el(
        "span",
        "history-item-meta",
        `${plural(c.question_count, "question")} · Last message ${formatWhen(c.last_message_at)}`
      );
      text.append(name, meta);

      const chevron = el("span", "history-item-chevron");
      chevron.setAttribute("aria-hidden", "true");
      chevron.innerHTML =
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>';

      btn.append(badge, text, chevron);
      btn.addEventListener("click", () => showConversation(c));
      li.appendChild(btn);
      listEl.appendChild(li);
    });
    body.setAttribute("aria-busy", "false");
    showOnly("list");
  }

  // ---------- Conversation view ----------
  async function showConversation(contract) {
    const token = ++requestToken;
    backBtn.hidden = false;
    titleEl.textContent = contract.contract_name;
    subEl.textContent = `${plural(contract.question_count, "question")} · Last message ${formatWhen(contract.last_message_at)}`;
    renderLoading("conversation");
    backBtn.focus();

    try {
      const rows = await ChatStore.listMessages(contract.contract_name);
      if (token !== requestToken) return;
      if (!rows.length) return renderEmpty();

      messagesEl.replaceChildren();
      if (contract.question_count > rows.length) {
        messagesEl.appendChild(createDivider(`Showing the latest ${rows.length} of ${contract.question_count} questions`));
      }
      rows.forEach((row) => {
        // Same bubble builders as the live chat (defined in app.js)
        messagesEl.appendChild(createMessageElement(row.question, "user"));
        messagesEl.appendChild(createAnswerElement(ChatStore.toAnswer(row)));
      });
      body.setAttribute("aria-busy", "false");
      showOnly("conversation");
      body.scrollTop = 0;
    } catch (err) {
      if (token !== requestToken) return;
      console.warn("[Chat history] Could not load conversation:", err);
      renderError("We couldn't load this conversation. Check your connection and try again.", () =>
        showConversation(contract)
      );
    }
  }

  // ---------- Open / close ----------
  openBtn.addEventListener("click", () => {
    if (dialog.open) return;
    dialog.showModal();
    closeBtn.focus();
    showList(); // always refetch, so newly saved chats appear
  });

  closeBtn.addEventListener("click", () => dialog.close());
  backBtn.addEventListener("click", () => {
    showList();
    closeBtn.focus();
  });

  // Clicking the dimmed backdrop closes the dialog
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener("close", () => {
    requestToken++; // drop any response still in flight
    setListHeader();
  });
})();
