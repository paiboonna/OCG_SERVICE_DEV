const {
  externalSearchAllowedDomains,
  externalSearchEnabled,
  externalSearchLimit,
  externalSearchProvider,
} = require("./config");

function isReady() {
  if (!externalSearchEnabled) return false;
  if (externalSearchProvider !== "brave") return false;
  const apiKey = String(process.env.BRAVE_SEARCH_API_KEY || "").trim();
  return Boolean(apiKey) && !/^your_|^xxxxx|placeholder/i.test(apiKey);
}

function getExternalSearchStatus() {
  return {
    enabled: externalSearchEnabled,
    provider: externalSearchProvider,
    ready: isReady(),
    limit: externalSearchLimit,
    allowedDomains: externalSearchAllowedDomains,
    keyEnv: externalSearchProvider === "brave" ? "BRAVE_SEARCH_API_KEY" : "",
  };
}

function domainAllowed(url) {
  if (!externalSearchAllowedDomains.length) return true;

  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    return externalSearchAllowedDomains.some((domain) => {
      const normalized = domain.replace(/^www\./, "");
      return host === normalized || host.endsWith(`.${normalized}`);
    });
  } catch {
    return false;
  }
}

function cleanText(value) {
  return String(value || "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function resultToContext(result, index) {
  const title = cleanText(result.title) || `External source ${index + 1}`;
  const url = String(result.url || "").trim();
  const description = cleanText(result.description);
  const extra = cleanText(result.extra_snippets?.join(" "));
  const age = cleanText(result.age);
  const content = [title, description, extra, age ? `Published/age: ${age}` : ""]
    .filter(Boolean)
    .join("\n");

  return {
    id: `external:${index + 1}:${url}`,
    sourceType: "external",
    documentId: url,
    folder: "external",
    fileName: title,
    relativePath: url || title,
    index: index + 1,
    title,
    url,
    provider: externalSearchProvider,
    content,
    score: 1,
  };
}

async function searchBrave(query, options = {}) {
  const limit = Math.max(1, Math.min(Number(options.limit || externalSearchLimit || 5), 10));
  const params = new URLSearchParams({
    q: query,
    count: String(limit),
    text_decorations: "false",
    search_lang: "th",
    country: "TH",
  });

  const response = await fetch(`https://api.search.brave.com/res/v1/web/search?${params}`, {
    headers: {
      Accept: "application/json",
      "X-Subscription-Token": process.env.BRAVE_SEARCH_API_KEY,
    },
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = new Error(data?.message || data?.error?.message || text || response.statusText);
    error.status = response.status;
    throw error;
  }

  return (data?.web?.results || [])
    .filter((item) => item?.url && domainAllowed(item.url))
    .slice(0, limit)
    .map(resultToContext);
}

async function searchExternal(query, options = {}) {
  if (!String(query || "").trim()) return [];

  if (!externalSearchEnabled) {
    return [];
  }

  if (!isReady()) {
    const error = new Error(
      externalSearchProvider === "brave"
        ? "External search is enabled but BRAVE_SEARCH_API_KEY is not configured"
        : `Unsupported external search provider: ${externalSearchProvider}`
    );
    error.status = 400;
    throw error;
  }

  if (externalSearchProvider === "brave") {
    return searchBrave(query, options);
  }

  return [];
}

module.exports = {
  getExternalSearchStatus,
  searchExternal,
};
