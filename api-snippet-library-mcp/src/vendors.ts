import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

export interface VendorMetadata {
  vendorName: string;
  snippetPath: string;
  language?: string;
  topics?: string[];
  lastUpdated?: string;
}

export interface Vendor extends VendorMetadata {
  snippetContent: string;
}

const DEFAULT_VENDORS_DIR = fileURLToPath(new URL("../../vendors", import.meta.url));

export function resolveVendorsDir(): string {
  return path.resolve(process.env.API_SNIPPET_VENDORS_DIR || DEFAULT_VENDORS_DIR);
}

function readJSONIfExists(filePath: string): Partial<VendorMetadata> | null {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, "utf-8"));
    }
  } catch (e) {
    console.warn(`Failed to parse JSON at ${filePath}:`, e);
  }
  return null;
}

export function readVendors(vendorsDir: string = resolveVendorsDir()): Vendor[] {
  const vendors: Vendor[] = [];
  if (!fs.existsSync(vendorsDir)) {
    console.error("Vendors directory not found:", vendorsDir);
    return vendors;
  }
  const libraryRoot = path.dirname(vendorsDir);
  const vendorDirs = fs
    .readdirSync(vendorsDir)
    .filter((f) => fs.statSync(path.join(vendorsDir, f)).isDirectory());
  for (const vendor of vendorDirs) {
    const vendorPath = path.join(vendorsDir, vendor);
    const snippetPath = path.join(vendorPath, "snippet.md");
    const metadataPath = path.join(vendorPath, "metadata.json");
    if (!fs.existsSync(snippetPath)) {
      console.warn(`No snippet.md found for vendor: ${vendor}`);
      continue;
    }
    const snippetContent = fs.readFileSync(snippetPath, "utf-8");
    const metadata = readJSONIfExists(metadataPath) || {};
    const vendorName = metadata.vendorName || vendor;
    const relativeSnippetPath = metadata.snippetPath || path.relative(libraryRoot, snippetPath);
    vendors.push({
      ...metadata,
      vendorName,
      snippetContent,
      snippetPath: relativeSnippetPath,
    });
  }
  return vendors;
}
