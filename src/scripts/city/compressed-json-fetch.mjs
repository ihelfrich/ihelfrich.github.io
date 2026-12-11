const installed = new WeakMap();

/** Transparently decode build-time gzip JSON assets before existing readers see them. */
export function installCompressedCityJsonFetch(target = globalThis) {
  if (installed.has(target)) return installed.get(target);
  if (typeof target.fetch !== "function") throw new TypeError("A fetch implementation is required.");
  const originalFetch = target.fetch.bind(target);
  const wrappedFetch = async (input, init) => {
    const response = await originalFetch(input, init);
    const requested = typeof input === "string" || input instanceof URL ? String(input) : input?.url;
    if (!requested || !response.ok || !response.body) return response;
    let url;
    try { url = new URL(requested, target.location?.href || "https://ihelfrich.github.io/"); }
    catch { return response; }
    let pageOrigin;
    try { pageOrigin = new URL(target.location?.href || "https://ihelfrich.github.io/").origin; }
    catch { return response; }
    if (url.origin !== pageOrigin || !url.pathname.startsWith("/st-louis/") || !url.pathname.endsWith(".json.gz")) return response;
    if (typeof DecompressionStream !== "function") throw new Error("This browser cannot decode the compressed City data files.");
    const headers = new Headers(response.headers);
    const alreadyDecoded = headers.get("content-encoding")?.toLowerCase().split(/\s*,\s*/).includes("gzip");
    headers.delete("content-length");
    headers.delete("content-encoding");
    headers.set("content-type", "application/json; charset=utf-8");
    const body = alreadyDecoded ? response.body : response.body.pipeThrough(new DecompressionStream("gzip"));
    return new Response(body, { status: response.status, statusText: response.statusText, headers });
  };
  target.fetch = wrappedFetch;
  installed.set(target, wrappedFetch);
  return wrappedFetch;
}
