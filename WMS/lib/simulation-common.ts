import type { Order } from "./wms";
import type { Lot } from "./wms";
import type { SimulationData, WarehouseScope } from "./simulation-types";
export type OpenPoLine = { product: string; qty: number; receivedQty?: number };
export type OpenPo = { id: string; product?: string; qty?: number; receivedQty?: number; lines?: OpenPoLine[]; warehouse?: string; status?: string; expectedDate?: string };
export const isFiniteNonNegative = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;
export const isPositive = (value: unknown): value is number => isFiniteNonNegative(value) && value > 0;
export const asNumber = (value: unknown): number | null => value !== "" && value !== null && value !== undefined && Number.isFinite(Number(value)) ? Number(value) : null;
export const deepEqual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
export function scopedOrders(data: Pick<SimulationData, "orders">, warehouse: WarehouseScope): Order[] { return data.orders.filter((order) => warehouse === "ALL" || order.warehouse === warehouse); }
export function validWindowOrders(data: Pick<SimulationData, "orders">, warehouse: WarehouseScope, today: string, historyDays: number) {
 const start = new Date(`${today}T00:00:00`).getTime() - historyDays * 86400000, end = new Date(`${today}T23:59:59.999`).getTime();
 const selected = scopedOrders(data, warehouse).filter((order) => !["Cancelled", "Draft"].includes(order.status));
 const orders = selected.filter((order) => { if (!order.createdAt) return false; const stamp = new Date(order.createdAt).getTime(); return Number.isFinite(stamp) && stamp >= start && stamp <= end; });
 return { orders, excludedNoDate: selected.filter((order) => !order.createdAt).length };
}
export function openPoLines(data: Pick<SimulationData, "purchaseOrders">, warehouse: WarehouseScope) {
 const lines: { poId: string; product: string; remaining: number; expectedDate?: string }[] = [];
 for (const po of data.purchaseOrders as OpenPo[]) {
  if (!(po.status === "Sent" || po.status === "Partially received") || (warehouse !== "ALL" && po.warehouse !== warehouse)) continue;
  const poLines = po.lines?.length ? po.lines : po.product ? [{ product: po.product, qty: po.qty ?? NaN, receivedQty: po.receivedQty }] : [];
  for (const line of poLines) if (Number.isFinite(line.qty)) lines.push({ poId: po.id, product: line.product, remaining: Math.max(0, line.qty - (line.receivedQty ?? 0)), expectedDate: po.expectedDate });
 }
 return lines;
}
export function openPoSummary(data: Pick<SimulationData, "purchaseOrders">, warehouse: WarehouseScope, today: string, horizonDays: number) {
 const end = new Date(`${today}T00:00:00`).getTime() + horizonDays * 86400000, lines = openPoLines(data, warehouse), start = new Date(`${today}T00:00:00`).getTime();
 const dueLines = lines.filter((line) => line.expectedDate && new Date(`${line.expectedDate}T00:00:00`).getTime() >= start && new Date(`${line.expectedDate}T00:00:00`).getTime() <= end);
 return { dueQty: dueLines.reduce((sum, line) => sum + line.remaining, 0), overdueQty: lines.filter((line) => line.expectedDate && line.expectedDate < today).reduce((sum, line) => sum + line.remaining, 0), undatedQty: lines.filter((line) => !line.expectedDate).reduce((sum, line) => sum + line.remaining, 0), dueLines };
}
export function selectedLots(data: Pick<SimulationData, "lots" | "locations">, warehouse: WarehouseScope) { return data.lots.filter((lot) => { const location = data.locations.find((item) => item.id === lot.location); return warehouse === "ALL" || lot.warehouse === warehouse || location?.warehouse === warehouse; }); }
export function dateDays(expiry: string, today: string) { const e = new Date(`${expiry}T00:00:00`), t = new Date(`${today}T00:00:00`); if (!expiry || !Number.isFinite(e.getTime())) return null; return Math.floor((e.getTime() - t.getTime()) / 86400000); }
export function fefoConsumable(lots:Lot[],expiryTracked:boolean,today:string,dailyDemand:number){const rows=lots.map(l=>({lot:l,days:expiryTracked?dateDays(l.expiry,today):null,usableQty:Math.max(0,l.qty-l.reserved)}));const untracked=rows.filter(x=>!expiryTracked),unverified=rows.filter(x=>expiryTracked&&x.days===null),valid=rows.filter(x=>expiryTracked&&x.days!==null&&x.days>=0).sort((a,b)=>(a.days??0)-(b.days??0));let consumed=0;const tracked=valid.map(x=>{const consumable=Math.min(x.usableQty,Math.max(0,dailyDemand*((x.days??0)+1)-consumed));consumed+=consumable;return{...x,consumable};});return [...untracked.map(x=>({...x,consumable:x.usableQty})),...unverified.map(x=>({...x,consumable:x.usableQty})),...tracked];}
