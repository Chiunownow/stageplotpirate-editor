import catalogJson from '../data/catalog.json';
import presetsJson from '../data/presets.json';
import type { UploadedAsset } from '../types';

export interface CatalogItem {
  id: string;
  asset: string;
  title: string;
  w: number;
  h: number;
  thumb: string;
}

export interface CatalogCategory {
  id: string;
  name: string;
  nameZh: string;
  items: CatalogItem[];
}

export interface CatalogAsset {
  key: string;
  title: string;
  w: number;
  h: number;
  src: string;
  thumb: string;
  categories: string[];
}

export type CustomCatalogAsset = CatalogAsset & UploadedAsset & { custom: true };

export interface PresetItem {
  asset: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Preset {
  id: string;
  name: string;
  nameZh: string;
  w: number;
  h: number;
  preview: string;
  items: PresetItem[];
}

export const CATALOG = catalogJson as unknown as {
  version: number;
  source: string;
  license: string;
  stats: { categories: number; assets: number; libraryEntries: number; presets: number };
  categories: CatalogCategory[];
  assets: Record<string, CatalogAsset>;
};

export const PRESETS = presetsJson as unknown as Preset[];
export const ASSETS = CATALOG.assets;
export const CATEGORIES = CATALOG.categories;

const CUSTOM_ASSETS: Record<string, CustomCatalogAsset> = {};

export function toCustomCatalogAsset(asset: UploadedAsset): CustomCatalogAsset {
  return { ...asset, categories: ['custom'], custom: true };
}

export function registerCustomAsset(asset: UploadedAsset | CustomCatalogAsset): void {
  CUSTOM_ASSETS[asset.key] = 'custom' in asset ? (asset as CustomCatalogAsset) : toCustomCatalogAsset(asset);
}

export function registerCustomAssets(assets: UploadedAsset[]): void {
  for (const asset of assets) registerCustomAsset(asset);
}

export function unregisterCustomAsset(key: string): void {
  delete CUSTOM_ASSETS[key];
}

export function listCustomAssets(): CustomCatalogAsset[] {
  return Object.values(CUSTOM_ASSETS).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function assetHref(src: string | undefined): string {
  if (!src) return '';
  if (/^(https?:|data:|blob:)/.test(src)) return src;
  try {
    return new URL(src, document.baseURI).href;
  } catch {
    return src;
  }
}

export function getAsset(key: string | undefined): CatalogAsset | undefined {
  if (!key) return undefined;
  return CUSTOM_ASSETS[key] || ASSETS[key];
}

export function getPreset(id: string): Preset | undefined {
  return PRESETS.find((p) => p.id === id);
}

export function categoryById(id: string): CatalogCategory | undefined {
  return CATEGORIES.find((c) => c.id === id);
}

const SEARCH_INDEX: { key: string; title: string; asset: CatalogAsset; zh: string }[] = [];
for (const cat of CATEGORIES) {
  for (const entry of cat.items) {
    const asset = ASSETS[entry.asset];
    if (!asset) continue;
    SEARCH_INDEX.push({
      key: entry.id,
      title: entry.title,
      asset,
      zh: cat.nameZh,
    });
  }
}

export interface AssetSearchResult {
  item: CatalogItem;
  asset: CatalogAsset;
  category: CatalogCategory;
  score: number;
}

export function searchAssets(query: string, options: { category?: string | null; limit?: number } = {}): AssetSearchResult[] {
  const q = query.trim().toLowerCase();
  const limit = options.limit ?? 240;
  const results: AssetSearchResult[] = [];
  const seen = new Set<string>();
  for (const cat of CATEGORIES) {
    if (options.category && cat.id !== options.category) continue;
    for (const item of cat.items) {
      const key = item.id;
      if (seen.has(key)) continue;
      seen.add(key);
      const asset = ASSETS[item.asset];
      if (!asset) continue;
      let score = 0;
      if (q) {
        const title = item.title.toLowerCase();
        const hay = `${title} ${asset.key.toLowerCase()} ${cat.name.toLowerCase()} ${cat.nameZh}`;
        if (title === q) score = 100;
        else if (title.startsWith(q)) score = 80;
        else if (title.split(/\s+/).some((w) => w.startsWith(q))) score = 60;
        else if (hay.includes(q)) score = 30;
        else continue;
      }
      results.push({ item, asset, category: cat, score });
      if (!q && results.length >= limit * 4) break;
    }
    if (!q && results.length >= limit * 4) break;
  }
  if (q) results.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title));
  return results.slice(0, limit);
}

export function findAssetsByTitle(title: string): CatalogItem[] {
  const q = title.trim().toLowerCase();
  if (!q) return [];
  const exact: CatalogItem[] = [];
  const partial: CatalogItem[] = [];
  const seen = new Set<string>();
  for (const cat of CATEGORIES) {
    for (const item of cat.items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const t = item.title.toLowerCase();
      if (t === q) exact.push(item);
      else if (t.includes(q)) partial.push(item);
    }
  }
  return [...exact, ...partial].slice(0, 40);
}

export const CATEGORY_INDEX: Record<string, CatalogCategory> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c]),
);
