import type { SimulationData, WarehouseScope } from "./simulation-types";
import { selectedLots, validWindowOrders, openPoSummary, fefoConsumable } from "./simulation-common";

export type OrderVolumeInputs = {
  warehouse: WarehouseScope; growthPct: number | null; historyDays: number | null;
  forecastDays: number | null; pickers: number | null; shiftHours: number | null;
  productivePct: number | null; pickRate: number | null; includeOpenPo: boolean;
  today: string; overloadPct?: number; warningPct?: number;
};

export const validateOrderVolume = (i: OrderVolumeInputs) => {
  const errors: string[] = [];
  for (const [key, value] of Object.entries({ growthPct: i.growthPct, historyDays: i.historyDays, forecastDays: i.forecastDays, pickers: i.pickers, shiftHours: i.shiftHours, productivePct: i.productivePct, pickRate: i.pickRate }))
    if (value === null || !Number.isFinite(value)) errors.push(`${key} is required and must be finite`);
  for (const key of ["historyDays", "forecastDays", "pickers"] as const)
    if (i[key] !== null && (!Number.isInteger(i[key]) || i[key]! < 0)) errors.push(`${key} must be a non-negative integer`);
  for (const key of ["historyDays", "forecastDays", "shiftHours", "pickRate"] as const)
    if (i[key] !== null && i[key]! <= 0) errors.push(`${key} must be greater than 0`);
  if (i.growthPct !== null && i.growthPct < -100) errors.push("growthPct must be at least -100");
  if (i.productivePct !== null && (i.productivePct < 0 || i.productivePct > 100)) errors.push("productivePct must be between 0 and 100");
  for (const [key, value] of Object.entries({ overloadPct: i.overloadPct, warningPct: i.warningPct }))
    if (value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100)) errors.push(`${key} must be between 0 and 100`);
  return errors;
};

export function calculateOrderVolume(data: SimulationData, i: OrderVolumeInputs) {
  const { orders, excludedNoDate } = validWindowOrders(data, i.warehouse, i.today, i.historyDays ?? 0);
  const validOrders = orders.length;
  const totalLines = orders.reduce((sum, order) => sum + order.lines.length, 0);
  const baseOrdersPerDay = validOrders && i.historyDays ? validOrders / i.historyDays : null;
  const simulatedOrdersPerDay = baseOrdersPerDay !== null && i.growthPct !== null ? baseOrdersPerDay * (1 + i.growthPct / 100) : null;
  const averageLinesPerOrder = validOrders ? totalLines / validOrders : null;
  const demandLinesPerDay = simulatedOrdersPerDay !== null && averageLinesPerOrder !== null ? simulatedOrdersPerDay * averageLinesPerOrder : null;
  const capacityPerPicker = i.shiftHours !== null && i.productivePct !== null && i.pickRate !== null ? i.shiftHours * (i.productivePct / 100) * i.pickRate : null;
  const capacity = capacityPerPicker !== null && i.pickers !== null ? i.pickers * capacityPerPicker : null;
  let loadPct: number | "No data" | "No capacity" = "No data";
  if (validOrders > 0 && demandLinesPerDay !== null && capacity !== null) {
    if (capacity === 0 && demandLinesPerDay > 0) loadPct = "No capacity";
    else if (capacity > 0) loadPct = demandLinesPerDay / capacity * 100;
  }
  const backlogLinesPerDay = demandLinesPerDay === null || capacity === null ? null : loadPct === "No capacity" ? demandLinesPerDay : Math.max(0, demandLinesPerDay - capacity);
  const currentDemand = baseOrdersPerDay !== null && averageLinesPerOrder !== null ? baseOrdersPerDay * averageLinesPerOrder : null;
  const currentBacklogLinesPerDay = currentDemand === null || capacity === null ? null : capacity === 0 && currentDemand > 0 ? currentDemand : Math.max(0, currentDemand - capacity);
  const pickersNeeded = demandLinesPerDay === null || capacityPerPicker === null || capacityPerPicker === 0 ? "No data" : Math.ceil(demandLinesPerDay / capacityPerPicker);
  const forecastDays = i.forecastDays ?? 0, lots = selectedLots(data, i.warehouse);
  const skuShortages = data.products.map(product => {
    const skuUnitsPerDay = i.historyDays ? orders.reduce((sum, order) => sum + order.lines.filter(line => line.product === product.id).reduce((n, line) => n + line.qty, 0), 0) / i.historyDays : null;
    const demandPerDay = skuUnitsPerDay !== null && i.growthPct !== null ? skuUnitsPerDay * (1 + i.growthPct / 100) : null;
    const demandUnits = demandPerDay !== null ? demandPerDay * forecastDays : null;
    if (product.expiryTracking === undefined) return { product: product.id, name: product.name, demandUnits, availableUnits: null, shortage: "No data" as const };
    const availableUnits = fefoConsumable(lots.filter(lot => lot.product === product.id), product.expiryTracking, i.today, demandPerDay ?? 0).reduce((sum, lot) => sum + lot.consumable, 0);
    return { product: product.id, name: product.name, demandUnits, availableUnits, shortage: demandUnits === null ? "No data" as const : Math.max(0, demandUnits - availableUnits) };
  });
  const po = openPoSummary(data, i.warehouse, i.today, forecastDays);
  if (i.includeOpenPo) for (const sku of skuShortages) if (typeof sku.shortage === "number") sku.shortage = Math.max(0, (sku.demandUnits ?? 0) - (sku.availableUnits ?? 0) - po.dueLines.filter(line => line.product === sku.product).reduce((sum, line) => sum + line.remaining, 0));
  const loadBand = typeof loadPct !== "number" ? loadPct : loadPct > (i.overloadPct ?? 100) ? "Overload" : loadPct >= (i.warningPct ?? 85) ? "Warning" : "OK";
  return {
    validOrders, excludedNoDate, baseOrdersPerDay, simulatedOrdersPerDay, demandLinesPerDay,
    capacityPerPicker, capacity, loadPct, loadBand, backlogLinesPerDay, currentBacklogLinesPerDay,
    pickersNeeded, shortageSkus: skuShortages.filter(sku => typeof sku.shortage === "number" && sku.shortage > 0).sort((a, b) => (b.shortage as number) - (a.shortage as number)).slice(0, 5),
    openPoDue: po.dueQty, overdueInbound: po.overdueQty, undatedInbound: po.undatedQty,
  };
}
