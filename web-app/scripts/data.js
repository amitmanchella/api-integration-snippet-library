const RAW_BASE =
  "https://raw.githubusercontent.com/amitmanchella/api-integration-snippet-library/main/";
let indexCache = null;
const mdCache = new Map();
async function source(relativePath) {
  const local = await fetch(
    new URL("../" + relativePath, window.location.href),
  );
  if (local.ok && !local.headers.get("content-type")?.includes("text/html"))
    return local;
  const remote = await fetch(RAW_BASE + relativePath);
  if (!remote.ok) throw new Error("Unable to load the vendor catalog.");
  return remote;
}
export async function loadIndex() {
  if (!indexCache)
    indexCache = await (await source("metadata-index.json")).json();
  return indexCache;
}
export async function loadSnippet(relativePath) {
  if (!mdCache.has(relativePath))
    mdCache.set(relativePath, await (await source(relativePath)).text());
  return mdCache.get(relativePath);
}
