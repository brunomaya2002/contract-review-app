// ===================== Chat history storage (Supabase) =====================
// Saves each answered question to `chat_messages` and reads history back.
// Saving never throws: failures are logged quietly so the chat keeps working.
const ChatStore = (() => {
  const TABLE = "chat_messages";
  const SUMMARY_VIEW = "chat_contract_summaries"; // one row per contract (count + last activity)
  const MAX_MESSAGES_PER_CONTRACT = 200;
  const MAX_CONTRACTS = 100;
  const UNTITLED = "Untitled contract";

  // "  Master Services Agreement.pdf " -> "Master Services Agreement"
  function contractNameFromFile(file) {
    const raw = file && typeof file.name === "string" ? file.name : "";
    const withoutExt = raw.replace(/\.[^./\\]+$/, "");
    const name = withoutExt.replace(/\s+/g, " ").trim().slice(0, 255);
    return name || UNTITLED;
  }

  function cleanCitations(citation) {
    return Array.isArray(citation)
      ? citation.filter((c) => typeof c === "string" && c.trim() !== "")
      : [];
  }

  // Fire-and-forget: resolves true/false, never rejects
  function saveExchange({ contractName, question, answer }) {
    if (!SupabaseDB.isConfigured) {
      console.warn("[Chat history] Supabase isn't configured; message not saved.");
      return Promise.resolve(false);
    }
    const citation = cleanCitations(answer.citation);
    const row = {
      contract_name: contractName || UNTITLED,
      question,
      response: answer.response,
      citation: citation.length ? citation : null,
      reasoning: answer.reasoning ? answer.reasoning : null,
    };
    return SupabaseDB.insert(TABLE, row)
      .then(() => {
        document.dispatchEvent(new CustomEvent("chatstore:saved", { detail: { contractName: row.contract_name } }));
        return true;
      })
      .catch((err) => {
        console.warn("[Chat history] Could not save message:", err);
        return false;
      });
  }

  // Contracts with history, most recent activity first
  async function listContracts() {
    const rows = await SupabaseDB.select(
      SUMMARY_VIEW,
      `select=contract_name,question_count,last_message_at&order=last_message_at.desc&limit=${MAX_CONTRACTS}`
    );
    return Array.isArray(rows) ? rows : [];
  }

  // The latest messages for one contract, returned oldest first
  async function listMessages(contractName) {
    const rows = await SupabaseDB.select(
      TABLE,
      "select=id,question,response,citation,reasoning,created_at" +
        `&contract_name=eq.${encodeURIComponent(contractName)}` +
        `&order=created_at.desc,id.desc&limit=${MAX_MESSAGES_PER_CONTRACT}`
    );
    return Array.isArray(rows) ? rows.reverse() : [];
  }

  // Database row -> the { response, citation[], reasoning } shape the chat renders
  function toAnswer(row) {
    return {
      response: row.response || "",
      citation: cleanCitations(row.citation),
      reasoning: typeof row.reasoning === "string" ? row.reasoning.trim() : "",
    };
  }

  // ---------- Download Responses ----------
  const PAGE_SIZE = 1000; // Supabase returns at most 1000 rows per request

  // How many responses are saved in total
  function countResponses() {
    return SupabaseDB.count(TABLE);
  }

  // The most recent `limit` responses (or all when limit is null), fetched
  // newest first and returned oldest first, without id or created_at
  async function listRecentResponses(limit) {
    const rows = [];
    while (limit === null || rows.length < limit) {
      const take = limit === null ? PAGE_SIZE : Math.min(PAGE_SIZE, limit - rows.length);
      const page = await SupabaseDB.select(
        TABLE,
        `select=question,response,citation,reasoning&order=created_at.desc,id.desc&limit=${take}&offset=${rows.length}`
      );
      if (!Array.isArray(page)) break;
      rows.push(...page);
      if (page.length < take) break; // no more rows
    }
    return rows.reverse().map((row) => ({
      question: row.question || "",
      response: row.response || "",
      citation: cleanCitations(row.citation),
      reasoning: typeof row.reasoning === "string" ? row.reasoning.trim() : "",
    }));
  }

  return {
    contractNameFromFile,
    saveExchange,
    listContracts,
    listMessages,
    toAnswer,
    countResponses,
    listRecentResponses,
    MAX_MESSAGES_PER_CONTRACT,
  };
})();
