export type EditionId = "core" | "pro" | "lab";
export type EnclosureId = "open" | "enclosed";
export type MaterialPackId = "timber" | "anodized" | "carbon";

export interface BuildConfig {
  edition: EditionId;
  enclosure: EnclosureId;
  materialPack: MaterialPackId;
  monthlyBatches: number;
}

export interface PaybackResult {
  totalPriceCny: number;
  monthlyNetCny: number;
  paybackMonths: number;
  unitCostCny: number;
  recommendedBand: "Starter" | "Production" | "Industrial";
}

const EDITION_PRICE: Record<EditionId, number> = {
  core: 12800,
  pro: 19600,
  lab: 28400
};

const ENCLOSURE_PRICE: Record<EnclosureId, number> = {
  open: 0,
  enclosed: 2400
};

const PACK_PRICE: Record<MaterialPackId, number> = {
  timber: 900,
  anodized: 2100,
  carbon: 3600
};

const BATCH_MARGIN: Record<EditionId, number> = {
  core: 420,
  pro: 680,
  lab: 980
};

export function calculateBuildPayback(cfg: BuildConfig): PaybackResult {
  const safeBatches = Math.max(1, Math.min(80, Math.round(cfg.monthlyBatches)));
  const totalPriceCny = EDITION_PRICE[cfg.edition] + ENCLOSURE_PRICE[cfg.enclosure] + PACK_PRICE[cfg.materialPack];
  const packFactor = cfg.materialPack === "carbon" ? 1.25 : cfg.materialPack === "anodized" ? 1.12 : 1.0;
  const monthlyNetCny = Math.round(safeBatches * BATCH_MARGIN[cfg.edition] * packFactor);
  const paybackMonths = Number((totalPriceCny / Math.max(1, monthlyNetCny)).toFixed(1));
  const unitCostCny = Number((totalPriceCny / Math.max(1, safeBatches * 12)).toFixed(2));
  const recommendedBand = cfg.edition === "lab" ? "Industrial" : cfg.edition === "pro" ? "Production" : "Starter";
  return { totalPriceCny, monthlyNetCny, paybackMonths, unitCostCny, recommendedBand };
}
