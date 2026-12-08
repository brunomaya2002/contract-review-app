// ===================== Feedback form =====================
// Opens from the navbar's "Feedback" button in a modal <dialog>.
// Submissions currently go to a MOCK handler (see submitFeedback below);
// replace that one function when connecting Supabase.
(() => {
  const dialog = document.getElementById("feedbackDialog");
  const openBtn = document.getElementById("feedbackBtn");
  const closeBtn = document.getElementById("feedbackClose");
  const cancelBtn = document.getElementById("feedbackCancel");

  const form = document.getElementById("feedbackForm");
  const fields = document.getElementById("feedbackFields");
  const submitBtn = document.getElementById("feedbackSubmit");
  const submitLabel = submitBtn.querySelector(".btn-label");
  const errorBox = document.getElementById("feedbackError");

  const ratingGroup = document.getElementById("ratingGroup");
  const ratingInputs = [...form.querySelectorAll('input[name="rating"]')];
  const ratingError = document.getElementById("ratingError");
  const comment = document.getElementById("feedbackComment");
  const commentError = document.getElementById("commentError");
  const commentCount = document.getElementById("commentCount");
  const nameInput = document.getElementById("feedbackName");
  const email = document.getElementById("feedbackEmail");
  const emailError = document.getElementById("emailError");

  const successView = document.getElementById("feedbackSuccess");
  const successTitle = document.getElementById("feedbackSuccessTitle");
  const againBtn = document.getElementById("feedbackAgain");
  const doneBtn = document.getElementById("feedbackDone");

  const COMMENT_MAX = Number(comment.maxLength) || 1000;
  const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  let isSubmitting = false; // blocks duplicate submissions and closing mid-request
  let hasAttempted = false; // show errors live only after the first submit attempt

  // ---------- Mock submit (temporary) ----------
  // Simulates a network request. Add ?mockFeedback=fail to the page URL
  // to test the error state.
  function submitFeedback(payload) {
    const shouldFail = new URLSearchParams(window.location.search).get("mockFeedback") === "fail";
    return new Promise((resolve, reject) => {
      setTimeout(() => {
        if (shouldFail) {
          reject(new Error("Mock submission failed"));
        } else {
          console.info("[Feedback mock] Would submit:", payload);
          resolve({ ok: true });
        }
      }, 1200);
    });
  }

  // ---------- Validation ----------
  function getRating() {
    const checked = ratingInputs.find((input) => input.checked);
    return checked ? Number(checked.value) : null;
  }

  function setError(errorEl, message, inputs) {
    errorEl.textContent = message;
    inputs.forEach((input) => {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    });
  }

  // Returns the first invalid control, or null when the form is valid
  function validate() {
    let firstInvalid = null;

    const rating = getRating();
    const ratingMsg = rating ? "" : "Please choose a rating from 1 to 5.";
    setError(ratingError, ratingMsg, ratingInputs);
    ratingGroup.classList.toggle("invalid", Boolean(ratingMsg));
    if (ratingMsg) firstInvalid = ratingInputs[0];

    const text = comment.value.trim();
    let commentMsg = "";
    if (!text) commentMsg = "Please enter your feedback.";
    else if (text.length > COMMENT_MAX) commentMsg = `Please keep your feedback under ${COMMENT_MAX} characters.`;
    setError(commentError, commentMsg, [comment]);
    if (commentMsg && !firstInvalid) firstInvalid = comment;

    const emailValue = email.value.trim();
    const emailMsg =
      emailValue && !EMAIL_PATTERN.test(emailValue)
        ? "Please enter a valid email address, or leave it blank."
        : "";
    setError(emailError, emailMsg, [email]);
    if (emailMsg && !firstInvalid) firstInvalid = email;

    return firstInvalid;
  }

  function updateCount() {
    commentCount.textContent = `${comment.value.length} / ${COMMENT_MAX}`;
  }

  // ---------- States ----------
  function setLoading(on) {
    isSubmitting = on;
    fields.disabled = on;
    submitBtn.disabled = on;
    cancelBtn.disabled = on;
    closeBtn.disabled = on;
    submitBtn.classList.toggle("is-loading", on);
    submitLabel.textContent = on ? "Sending…" : "Submit feedback";
    form.setAttribute("aria-busy", String(on));
  }

  function showSubmitError() {
    errorBox.hidden = false;
    submitBtn.focus();
  }

  function showSuccess() {
    form.hidden = true;
    successView.hidden = false;
    successTitle.focus();
  }

  function resetForm() {
    form.reset();
    hasAttempted = false;
    [ratingError, commentError, emailError].forEach((el) => (el.textContent = ""));
    [...ratingInputs, comment, email].forEach((el) => el.removeAttribute("aria-invalid"));
    ratingGroup.classList.remove("invalid");
    errorBox.hidden = true;
    updateCount();
    form.hidden = false;
    successView.hidden = true;
  }

  // ---------- Open / close ----------
  function openDialog() {
    if (dialog.open) return;
    dialog.showModal();
    if (!form.hidden) (ratingInputs.find((i) => i.checked) || ratingInputs[0]).focus();
  }

  function closeDialog() {
    if (isSubmitting) return;
    dialog.close();
    resetIfSent(); // reset right away; the "close" event below fires a moment later
  }

  // After a successful send, start fresh next time; otherwise keep the draft
  function resetIfSent() {
    if (!successView.hidden) resetForm();
  }

  openBtn.addEventListener("click", openDialog);
  closeBtn.addEventListener("click", closeDialog);
  cancelBtn.addEventListener("click", closeDialog);
  doneBtn.addEventListener("click", closeDialog);

  // Esc key: blocked while a submission is in progress
  dialog.addEventListener("cancel", (e) => {
    if (isSubmitting) e.preventDefault();
  });

  // Clicking the dimmed backdrop closes the dialog
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) closeDialog();
  });

  // Covers closing with the Esc key
  dialog.addEventListener("close", resetIfSent);

  againBtn.addEventListener("click", () => {
    resetForm();
    ratingInputs[0].focus();
  });

  // ---------- Live feedback ----------
  comment.addEventListener("input", updateCount);
  form.addEventListener("input", () => {
    if (hasAttempted) validate();
  });
  form.addEventListener("change", () => {
    if (hasAttempted) validate();
  });

  // ---------- Submit ----------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return; // prevent duplicate submissions

    hasAttempted = true;
    errorBox.hidden = true;

    const firstInvalid = validate();
    if (firstInvalid) {
      firstInvalid.focus();
      return;
    }

    const payload = {
      rating: getRating(),
      comment: comment.value.trim(),
      name: nameInput.value.trim() || null,
      email: email.value.trim() || null,
      submittedAt: new Date().toISOString(),
    };

    setLoading(true);
    try {
      await submitFeedback(payload);
      setLoading(false);
      if (dialog.open) showSuccess();
      else resetForm(); // dialog was closed some other way while sending
    } catch (err) {
      setLoading(false);
      showSubmitError();
    }
  });

  updateCount();
})();
