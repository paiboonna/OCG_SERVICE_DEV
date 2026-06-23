const API_PREFIX = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");

export function apiUrl(url) {
  if (!API_PREFIX || typeof url !== "string" || !url.startsWith("/api")) {
    return url;
  }

  return `${API_PREFIX}${url}`;
}

export function installApiFetchPrefix() {
  if (!API_PREFIX || typeof window === "undefined" || window.__afdcApiFetchPrefixed) {
    return;
  }

  const originalFetch = window.fetch.bind(window);

  window.fetch = (input, init) => {
    if (typeof input === "string") {
      return originalFetch(apiUrl(input), init);
    }

    if (input instanceof Request && input.url.startsWith(window.location.origin + "/api")) {
      const nextUrl = input.url.replace(window.location.origin, "");
      return originalFetch(new Request(apiUrl(nextUrl), input), init);
    }

    return originalFetch(input, init);
  };

  window.__afdcApiFetchPrefixed = true;
}
