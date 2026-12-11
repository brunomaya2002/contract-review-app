// ===================== Download Responses =====================
// Exports the most recent saved answers from Supabase `chat_messages`
// as config.json, oldest first, with only question/response/citation/reasoning.
(() => {
  const dialog = document.getElementById("downloadDialog");
  const openBtn = document.getElementById("downloadBtn");
  const closeBtn = document.getElementById("downloadClose");
  const cancelBtn = document.getElementById("downloadCancel");
  const retryBtn = document.getElementById("downloadRetry");
  const countEl = document.getElementById("downloadCount");
  const optionsEl = document.getElementById("downloadOptions");
  const optionBtns = [...optionsEl.querySelectorAll("button[data-limit]")];
  const errorEl = document.getElementById("downloadError");
  const errorText = document.getElementById("downloadErrorText");

  const FILE_NAME = "config.json";

  let savedCount = 0;
  let busy = false;
  let token = 0; // ignores results that arrive after the dialog was closed or reopened

  function plural(n) {
    return `${n} saved response${n === 1 ? "" : "s"}`;
  }

  function showError(message) {
    errorText.textContent = message;
    errorEl.hidden = false;
  }

  function hideError() {
    errorEl.hidden = true;
    errorText.textContent = "";
  }

  // Presets larger than the saved count are disabled; "All" needs at least one
  function updateOptions() {
    optionBtns.forEach((btn) => {
      const limit = btn.dataset.limit;
      btn.disabled = busy || savedCount === 0 || (limit !== "all" && Number(limit) > savedCount);
    });
  }

  function setBusy(isBusy, activeBtn) {
    busy = isBusy;
    optionsEl.setAttribute("aria-busy", String(isBusy));
    optionBtns.forEach((btn) => btn.classList.toggle("is-loading", isBusy && btn === activeBtn));
    updateOptions();
  }

  async function loadCount() {
    const myToken = ++token;
    hideError();
    retryBtn.hidden = true;
    savedCount = 0;
    countEl.textContent = "Checking saved responses…";
    setBusy(true);

    try {
      const total = await ChatStore.countResponses();
      if (myToken !== token) return;
      savedCount = total;
      countEl.textContent =
        total === 0
          ? "There are no saved responses yet. Ask a question about a contract, and its answer will be saved here."
          : `You have ${plural(total)}.`;
    } catch (err) {
      if (myToken !== token) return;
      console.warn("[Download] Could not count saved responses:", err);
      countEl.textContent = "";
      showError("We couldn't check your saved responses. Check your connection and try again.");
      retryBtn.hidden = false;
    } finally {
      if (myToken === token) setBusy(false);
    }
  }

  function saveFile(rows) {
    const blob = new Blob([JSON.stringify(rows, null, 2) + "\n"], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = FILE_NAME;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function download(btn) {
    if (busy) return;
    const limit = btn.dataset.limit === "all" ? null : Number(btn.dataset.limit);
    const myToken = ++token;
    hideError();
    setBusy(true, btn);

    try {
      const rows = await ChatStore.listRecentResponses(limit);
      if (myToken !== token) return;
      if (!rows.length) {
        savedCount = 0;
        countEl.textContent = "There are no saved responses yet, so there's nothing to download.";
        return;
      }
      saveFile(rows);
      dialog.close();
    } catch (err) {
      if (myToken !== token) return;
      console.warn("[Download] Could not load saved responses:", err);
      showError("We couldn't download your responses, so no file was created. Check your connection and try again.");
    } finally {
      if (myToken === token) setBusy(false);
    }
  }

  openBtn.addEventListener("click", () => {
    dialog.showModal();
    loadCount();
  });
  closeBtn.addEventListener("click", () => dialog.close());
  cancelBtn.addEventListener("click", () => dialog.close());
  retryBtn.addEventListener("click", loadCount);
  optionBtns.forEach((btn) => btn.addEventListener("click", () => download(btn)));

  // Clicking the dimmed backdrop closes the dialog
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });

  dialog.addEventListener("close", () => {
    token++; // anything still loading is ignored
    setBusy(false);
  });
})();
