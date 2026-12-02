import type { SimulationData, WarehouseScope } from "./simulation-types";
import { selectedLots, validWindowOrders, openPoLines, openPoSummary, dateDays } from "./simulation-common";

export type InventoryInputs = {
  warehouse: WarehouseScope; sku: string; category: string; batch: string;
  historyDays: number | null; expiryDays: number | null; leadDays: number | null;
  safetyUnits: number | null; discountPct: number | null; dailyDemandOverride: number | null; today: string;
};

export const validateInventory = (i: InventoryInputs) => {
  const errors: string[] = [];
  for (const [key, value] of Object.entries({ historyDays: i.historyDays, expiryDays: i.expiryDays, leadDays: i.leadDays, safetyUnits: i.safetyUnits, discountPct: i.discountPct }))
    if (value === null || !Number.isFinite(value) || value < 0) errors.push(`${key} must be a finite non-negative number`);
  for (const key of ["historyDays", "expiryDays", "leadDays"] as const)
    if (i[key] !== null && !Number.isInteger(i[key])) errors.push(`${key} must be a whole number`);
  if (i.historyDays === 0) errors.push("historyDays must be greater than 0");
  if (i.discountPct !== null && i.discountPct > 100) errors.push("discountPct must be at most 100");
  if (i.dailyDemandOverride !== null && (!Number.isFinite(i.dailyDemandOverride) || i.dailyDemandOverride < 0)) errors.push("dailyDemandOverride must be non-negative");
  return errors;
};

const riskBucket = (days: number) => days <= 7 ? "0–7d" : days <= 30 ? "8–30d" : days <= 90 ? "31–90d" : "91+d";

export function calculateInventoryExpiry(data: SimulationData, i: InventoryInputs) {
  const { orders, excludedNoDate } = validWindowOrders(data, i.warehouse, i.today, i.historyDays ?? 0);
  const lots = selectedLots(data, i.warehouse), po = openPoLines(data, i.warehouse), poSummary = openPoSummary(data, i.warehouse, i.today, i.leadDays ?? 0);
  const products = data.products.filter(p => (i.sku === "ALL" || p.id === i.sku) && (!i.category || i.category === "ALL" || p.category === i.category));
  const results = products.map(product => {
    const productLots = lots.filter(l => l.product === product.id && (!i.batch || i.batch === "ALL" || l.batch === i.batch));
    const ordered = orders.reduce((sum, order) => sum + order.lines.filter(line => line.product === product.id).reduce((n, line) => n + line.qty, 0), 0);
    const demand = i.dailyDemandOverride !== null && products.length === 1 ? i.dailyDemandOverride : i.historyDays ? ordered / i.historyDays : null;
    const trackingKnown = product.expiryTracking !== undefined;
    const tracking = product.expiryTracking === true;
    const openPoQty = po.filter(line => line.product === product.id).reduce((sum, line) => sum + line.remaining, 0);
    if (!trackingKnown) return { product: product.id, name: product.name, price: product.price, tracking, trackingKnown, demand, usableStock: null, expiringQty: null, atRiskQty: null, atRiskValue: null, expiredQty: null, expiredValue: null, unverifiedQty: null, coverDays: null, openPoQty, sellableStock: null, reorderPoint: demand === null ? null : demand * (i.leadDays ?? 0) + (i.safetyUnits ?? 0), reorder: null, lotDetails: [] as { days: number | null; qty: number; consumable: number; atRisk: number; bucket: string }[] };
    const enriched = productLots.map(lot => ({ lot, days: tracking ? dateDays(lot.expiry, i.today) : null, qty: Math.max(0, lot.qty - lot.reserved) }));
    const usableStock = tracking ? enriched.filter(x => x.days === null || x.days >= 0).reduce((sum, x) => sum + x.qty, 0) : enriched.reduce((sum, x) => sum + x.qty, 0);
    const expiring = tracking ? enriched.filter(x => x.days !== null && x.days >= 0 && x.days <= (i.expiryDays ?? -1)) : [];
    const simulatedDemand = demand !== null && expiring.length ? demand * (1 + (i.discountPct ?? 0) / 100) : demand;
    let consumedEarlier = 0;
    const fefo = tracking ? enriched.filter(x => x.days !== null && x.days >= 0).sort((a, b) => (a.days ?? 0) - (b.days ?? 0)).map(x => {
      const consumable = Math.min(x.qty, Math.max(0, (simulatedDemand ?? 0) * ((x.days ?? 0) + 1) - consumedEarlier));
      consumedEarlier += consumable;
      return { ...x, consumable, atRisk: x.qty - consumable, bucket: riskBucket(x.days ?? 0) };
    }) : [];
    const atRiskQty = fefo.filter(x => x.days !== null && x.days <= (i.expiryDays ?? -1)).reduce((sum, x) => sum + x.atRisk, 0);
    const expiredQty = tracking ? enriched.filter(x => x.days !== null && x.days < 0).reduce((sum, x) => sum + x.qty, 0) : 0;
    const unverifiedQty = tracking ? enriched.filter(x => x.days === null).reduce((sum, x) => sum + x.qty, 0) : 0;
    const priceKnown = Number.isFinite(product.price);
    const atRiskValue = priceKnown ? atRiskQty * product.price : null;
    const expiredValue = priceKnown ? expiredQty * product.price : null;
    const coverDays = demand !== null && demand > 0 ? usableStock / demand : null;
    const sellableStock = usableStock - fefo.filter(x => x.days !== null && x.days <= (i.leadDays ?? -1)).reduce((sum, x) => sum + x.atRisk, 0);
    const reorderPoint = demand !== null ? demand * (i.leadDays ?? 0) + (i.safetyUnits ?? 0) : null;
    return { product: product.id, name: product.name, price: product.price, tracking, trackingKnown, demand, usableStock, expiringQty: expiring.reduce((sum, x) => sum + x.qty, 0), atRiskQty, atRiskValue, expiredQty, expiredValue, unverifiedQty, coverDays, openPoQty, sellableStock, reorderPoint, reorder: demand !== null && reorderPoint !== null ? sellableStock + openPoQty <= reorderPoint : null, lotDetails: fefo.map(x => ({ days: x.days, qty: x.qty, consumable: x.consumable, atRisk: x.atRisk, bucket: x.bucket })) };
  });
  const unknownTracking = results.some(x => !x.trackingKnown);
  const unknownPrice = results.some(x => x.tracking && x.atRiskValue === null);
  const covered = results.filter(x => x.coverDays !== null);
  const buckets: Record<string, number | "No data"> = unknownTracking
    ? { "Exp": "No data", "0–7d": "No data", "8–30d": "No data", "31–90d": "No data", "91+d": "No data", "Unv": "No data" }
    : { "Exp": 0, "0–7d": 0, "8–30d": 0, "31–90d": 0, "91+d": 0, "Unv": 0 };
  const timeline: Record<string, { qty: number; value: number | null }> = { "0–7d": { qty: 0, value: 0 }, "8–30d": { qty: 0, value: 0 }, "31–90d": { qty: 0, value: 0 }, "91+d": { qty: 0, value: 0 } };
  if (!unknownTracking) for (const row of results.filter(x => x.tracking)) {
    const productLots = lots.filter(l => l.product === row.product && (!i.batch || i.batch === "ALL" || l.batch === i.batch));
    for (const lot of productLots) {
      const days = dateDays(lot.expiry, i.today), quantity = Math.max(0, lot.qty - lot.reserved);
      if (days === null) buckets.Unv = Number(buckets.Unv) + quantity;
      else if (days < 0) buckets.Exp = Number(buckets.Exp) + quantity;
    }
    for (const lot of row.lotDetails) if (lot.days !== null) {
      buckets[lot.bucket] = Number(buckets[lot.bucket]) + lot.qty;
      timeline[lot.bucket].qty += lot.atRisk;
      if (timeline[lot.bucket].value !== null) timeline[lot.bucket].value = Number.isFinite(row.price) ? Number(timeline[lot.bucket].value) + lot.atRisk * row.price : null;
    }
  }
  const anyNoDataDemand = results.some(x => x.demand === null);
  const expiringQty = unknownTracking ? "No data" : results.reduce((sum, x) => sum + (x.expiringQty ?? 0), 0);
  const atRiskValue = unknownTracking || unknownPrice ? "No data" : results.reduce((sum, x) => sum + (x.atRiskValue ?? 0), 0);
  const expiredQty = unknownTracking ? "No data" : results.reduce((sum, x) => sum + (x.expiredQty ?? 0), 0);
  const expiredValue = unknownTracking || results.some(x => x.tracking && x.expiredValue === null) ? "No data" : results.reduce((sum, x) => sum + (x.expiredValue ?? 0), 0);
  return {
    products: results, expiringQty, atRiskValue,
    averageStockCoverDays: covered.length ? covered.reduce((sum, x) => sum + (x.coverDays ?? 0), 0) / covered.length : "No data",
    excludedCoverSkus: results.length - covered.length, reorderSkus: results.filter(x => x.reorder === true).length,
    unassessedSkus: results.filter(x => x.demand === null).map(x => x.name), expiredQty, expiredValue,
    buckets, expiryTimeline: timeline, excludedNoDate,
    openPoLines: po, openPoQty: po.reduce((sum, line) => sum + line.remaining, 0), overdueInbound: poSummary.overdueQty, undatedInbound: poSummary.undatedQty,
    demandStatus: anyNoDataDemand ? "Some SKUs have no demand history" : null,
  };
}
