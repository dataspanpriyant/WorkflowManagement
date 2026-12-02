import type { SimulationData, WarehouseScope } from "./simulation-types";
import { validWindowOrders, selectedLots } from "./simulation-common";
import { assessAisleCongestion, classifyAbc, laborPaybackDays, layoutVerdict } from "./layout-decision-reasoner";
export type LayoutMove={id:string;product:string;from:string;to:string;qty:number;action:"Move"|"Swap";swapProduct?:string;batch?:string;swapBatch?:string};
export type LayoutInputs={warehouse:WarehouseScope;zone:string;product:string;currentBin:string;targetBin:string;quantity:number|null;action:"Move"|"Swap";historyDays:number|null;walkingSpeed:number|null;moveMinutes:number|null;laborRate:number|null;abcA:number;abcB:number;goldenMin:number;goldenMax:number;congestionPct:number;minimumRacks:number;moves:LayoutMove[];today:string};
export const validateLayout=(i:LayoutInputs)=>{const e:string[]=[];if(i.quantity===null||!Number.isFinite(i.quantity)||i.quantity<0||!Number.isInteger(i.quantity))e.push("Quantity must be a non-negative whole number");if(i.historyDays===null||!Number.isInteger(i.historyDays)||i.historyDays<=0)e.push("History must be a positive whole number");for(const[k,v]of Object.entries({walkingSpeed:i.walkingSpeed,moveMinutes:i.moveMinutes,laborRate:i.laborRate}))if(v!==null&&(!Number.isFinite(v)||v<0))e.push(`${k} must be finite and non-negative`);if(!Number.isInteger(i.minimumRacks)||!Number.isInteger(i.goldenMin)||!Number.isInteger(i.goldenMax))e.push("Rack and shelf thresholds must be whole numbers");for(const[k,v]of Object.entries({abcA:i.abcA,abcB:i.abcB,congestionPct:i.congestionPct}))if(!Number.isFinite(v)||v<0||v>100)e.push(`${k} must be between 0 and 100`);return e;};
export function applyScenarioMoves(data: SimulationData, warehouse: WarehouseScope, moves: LayoutMove[]) {
  const bins = data.locations.filter(location => warehouse === "ALL" || location.warehouse === warehouse);
  const lots = data.lots.filter(lot => bins.some(bin => bin.id === lot.location));
  const quantity = new Map(bins.map(bin => [bin.id, lots.filter(lot => lot.location === bin.id).reduce((sum, lot) => sum + lot.qty, 0)]));
  const products = new Map<string, Set<string>>();
  const productAvailable = new Map<string, Map<string, number>>();
  const batchQuantity = new Map<string, Map<string, number>>();
  for (const bin of bins) {
    const inBin = lots.filter(lot => lot.location === bin.id);
    const productIds = new Set(inBin.filter(lot => lot.qty > 0).map(lot => lot.product));
    products.set(bin.id, productIds);
    const available = new Map<string, number>();
    const batches = new Map<string, number>();
    for (const product of productIds) {
      available.set(product, inBin.filter(lot => lot.product === product).reduce((sum, lot) => sum + Math.max(0, lot.qty - lot.reserved), 0));
      for (const lot of inBin.filter(lot => lot.product === product)) batches.set(`${product}|${lot.batch}`, (batches.get(`${product}|${lot.batch}`) || 0) + lot.qty);
    }
    productAvailable.set(bin.id, available);
    batchQuantity.set(bin.id, batches);
  }
  const errors: string[] = [], applied: LayoutMove[] = [];
  for (const move of moves) {
    const from = bins.find(bin => bin.id === move.from), to = bins.find(bin => bin.id === move.to);
    if (!from || !to) { errors.push(`${move.id}: bin is outside the selected warehouse`); continue; }
    if (to.blocked || to.zone?.toLowerCase().includes("quarantine")) { errors.push(`${move.id}: target bin is blocked or quarantine`); continue; }
    const sourceProducts = products.get(from.id) || new Set<string>(), targetProducts = products.get(to.id) || new Set<string>();
    const sourceBatches = [...(batchQuantity.get(from.id) || new Map()).keys()].filter(key => key.startsWith(`${move.product}|`));
    if (sourceBatches.length !== 1 || move.batch && sourceBatches[0] !== `${move.product}|${move.batch}`) { errors.push(`${move.id}: current bin must contain one identifiable product batch`); continue; }
    const sourceBatchKey = sourceBatches[0], sourceBatch = sourceBatchKey.split("|").slice(1).join("|");
    if (move.action === "Swap") {
      const destinationBatches = move.swapProduct ? [...(batchQuantity.get(to.id) || new Map()).keys()].filter(key => key.startsWith(`${move.swapProduct}|`)) : [];
      const targetKey = destinationBatches[0], targetBatch = targetKey?.split("|").slice(1).join("|");
      const targetQty = quantity.get(to.id) || 0, sourceQty = quantity.get(from.id) || 0;
      if (!move.swapProduct || targetProducts.size !== 1 || !targetProducts.has(move.swapProduct) || sourceProducts.size !== 1 || destinationBatches.length !== 1 || sourceQty !== move.qty || targetQty !== move.qty || (productAvailable.get(from.id)?.get(move.product) || 0) < sourceQty || (productAvailable.get(to.id)?.get(move.swapProduct) || 0) < targetQty) {
        errors.push(`${move.id}: the entered quantity must clear both single-product bins to avoid lot mixing`); continue;
      }
      if (sourceBatch !== move.batch && move.batch || targetBatch !== move.swapBatch && move.swapBatch) { errors.push(`${move.id}: swap batch changed`); continue; }
      if (sourceQty > (to.capacity ?? 0) || targetQty > (from.capacity ?? 0)) { errors.push(`${move.id}: swap exceeds bin capacity`); continue; }
      quantity.set(from.id, targetQty); quantity.set(to.id, sourceQty);
      products.set(from.id, new Set([move.swapProduct])); products.set(to.id, new Set([move.product]));
      productAvailable.set(from.id, new Map([[move.swapProduct, productAvailable.get(to.id)?.get(move.swapProduct) || 0]]));
      productAvailable.set(to.id, new Map([[move.product, productAvailable.get(from.id)?.get(move.product) || 0]]));
      batchQuantity.set(from.id, new Map([[`${move.swapProduct}|${targetBatch}`, targetQty]]));
      batchQuantity.set(to.id, new Map([[`${move.product}|${sourceBatch}`, sourceQty]]));
      applied.push(move); continue;
    }
    if ((productAvailable.get(from.id)?.get(move.product) || 0) < move.qty) { errors.push(`${move.id}: insufficient available product stock in current bin`); continue; }
    if ((quantity.get(to.id) || 0) + move.qty > to.capacity) { errors.push(`${move.id}: target bin capacity would be exceeded`); continue; }
    if (targetProducts.size && !targetProducts.has(move.product)) { errors.push(`${move.id}: target bin contains a different product`); continue; }
    const targetBatches = [...(batchQuantity.get(to.id) || new Map()).keys()].filter(key => key.startsWith(`${move.product}|`));
    if (targetBatches.length && !targetBatches.includes(sourceBatchKey)) { errors.push(`${move.id}: target bin contains a different lot batch`); continue; }
    quantity.set(from.id, (quantity.get(from.id) || 0) - move.qty); quantity.set(to.id, (quantity.get(to.id) || 0) + move.qty);
    productAvailable.get(from.id)?.set(move.product, (productAvailable.get(from.id)?.get(move.product) || 0) - move.qty);
    productAvailable.get(to.id)?.set(move.product, (productAvailable.get(to.id)?.get(move.product) || 0) + move.qty);
    batchQuantity.get(from.id)?.set(sourceBatchKey, (batchQuantity.get(from.id)?.get(sourceBatchKey) || 0) - move.qty);
    batchQuantity.get(to.id)?.set(sourceBatchKey, (batchQuantity.get(to.id)?.get(sourceBatchKey) || 0) + move.qty);
    if ((batchQuantity.get(from.id)?.get(sourceBatchKey) || 0) === 0) { batchQuantity.get(from.id)?.delete(sourceBatchKey); if (![...(batchQuantity.get(from.id)?.keys() || [])].some(key => key.startsWith(`${move.product}|`))) sourceProducts.delete(move.product); }
    targetProducts.add(move.product); products.set(from.id, sourceProducts); products.set(to.id, targetProducts); applied.push(move);
  }
  return { valid: errors.length === 0, errors, applied, binQuantities: Object.fromEntries(quantity) };
}function dist(a:{row?:number;column?:number},b:{row?:number;column?:number}){return Number.isFinite(a.row)&&Number.isFinite(a.column)&&Number.isFinite(b.row)&&Number.isFinite(b.column)?Math.abs(a.row!-b.row!)+Math.abs(a.column!-b.column!):null;}
export function calculateLayout(data:SimulationData,i:LayoutInputs,today:string){const zoneData={...data,locations:data.locations.filter(l=>i.zone==="ALL"||!i.zone||l.zone===i.zone)};const moves=applyScenarioMoves(zoneData,i.warehouse,i.moves);const scoped=zoneData.locations.filter(l=>i.warehouse==="ALL"||l.warehouse===i.warehouse);const scopedLots=selectedLots(data,i.warehouse);const {orders,excludedNoDate}=validWindowOrders(data,i.warehouse,today,i.historyDays??0);const picks=new Map<string,number>();for(const order of orders)for(const line of order.lines)if(line.picked>0)picks.set(line.product,(picks.get(line.product)||0)+1);const picksPerDay=new Map([...picks].map(([p,n])=>[p,i.historyDays? n/i.historyDays:0]));const productLocation=new Map<string,string>();for(const [product,bin]of scopedLots.filter(l=>zoneData.locations.some(loc=>loc.id===l.location)&&l.qty>0).map(l=>[l.product,l.location] as const))if(!productLocation.has(product))productLocation.set(product,bin);const proposedLoc=new Map(productLocation);for(const m of moves.applied)if(m.action==="Move")proposedLoc.set(m.product,m.to);else if(m.action==="Swap"&&m.swapProduct){proposedLoc.set(m.product,m.to);proposedLoc.set(m.swapProduct,m.from);}
const points=scoped.filter(l=>l.kind==="Pick face"),dispatch=scoped.filter(l=>/dispatch/i.test(l.zone||"")||/dispatch/i.test(l.name||""));const distance=(locations:Map<string,string>)=>{if(!points.length||!dispatch.length)return null;let sum=0;for(const[p,binId]of locations){const frequency=picksPerDay.get(p)||0;if(!frequency)continue;const bin=scoped.find(x=>x.id===binId);if(!bin)return null;const pick=points[0],ship=dispatch[0],a=dist(pick,bin),b=dist(bin,ship);if(a===null||b===null)return null;sum+=(a+b)*frequency;}return sum;};const baseline=distance(productLocation),proposed=distance(proposedLoc);const distanceSaved=baseline!==null&&proposed!==null?baseline-proposed:null;const capacityIssues=Object.entries(moves.binQuantities).filter(([id,q])=>{const bin=scoped.find(l=>l.id===id);return !!bin&&(q>bin.capacity||bin.blocked===true||/quarantine/i.test(bin.zone||""));}).length;const movedCount=moves.applied.length;const timeSaved=i.walkingSpeed!==null&&i.walkingSpeed>0&&distanceSaved!==null?distanceSaved/i.walkingSpeed/60:null;const laborHours=i.moveMinutes!==null&&i.moveMinutes!==undefined?movedCount*i.moveMinutes/60:null;const payback=laborPaybackDays(movedCount,i.moveMinutes,timeSaved===null?null:timeSaved/60);const rackPicks=new Map<string,number>();for(const[p,n]of picksPerDay){const loc=scoped.find(l=>l.id===(productLocation.get(p)||""));if(loc?.rack)rackPicks.set(loc.rack,(rackPicks.get(loc.rack)||0)+n);}const totalPicks=[...picksPerDay.values()].reduce((s,n)=>s+n,0);const congestion=assessAisleCongestion(rackPicks,totalPicks,i.congestionPct,i.minimumRacks);const distanceSavedPct=baseline===null||baseline===0||proposed===null?"No data":distanceSaved!/baseline*100;const abc=classifyAbc(data,picksPerDay,i.abcA,i.abcB);return{moves,movesApplied:moves.applied.length,travelDistance:proposed===null?"No data":proposed,pickTimeSaved:timeSaved===null?"No data":timeSaved,distanceSavedPct,capacityIssues,baselineDistance:baseline===null?"No data":baseline,proposedDistance:proposed===null?"No data":proposed,timeSavedPerDayHours:timeSaved===null?"No data":timeSaved/60,paybackDays:payback,laborCost:i.laborRate===null?null:laborHours===null?null:laborHours*i.laborRate,abc,goldenZone:scoped.map(l=>({bin:l.id,shelf:l.shelf,compliant:[...picksPerDay.keys()].filter(p=>productLocation.get(p)===l.id&&abc[p]==="A").length?l.shelf!==undefined&&l.shelf>=i.goldenMin&&l.shelf<=i.goldenMax:null})),congestedRacks:congestion.congestedRacks,congestionNote:congestion.note,activeRackCount:congestion.activeRacks,verdict:layoutVerdict(distanceSavedPct,capacityIssues,congestion.congestedRacks,payback),excludedNoDate,picksPerDay:Object.fromEntries(picksPerDay)};}
