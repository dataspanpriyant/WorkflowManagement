import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  seed,
  execute,
  cleanupZeroQuantityLots,
  type State,
  type Command,
  type User,
  type Role,
} from "./wms";
const root = process.env.WMS_DATA_DIR || path.join(process.cwd(), "data");
const file = path.join(root, "warehouse.json");
const NORTHSTAR_DATA_PROFILE = "northstar-operations-2026-11-v2";

function applyNorthstarOperationsProfile(state: State) {
  if (state.settings?.dataProfile === NORTHSTAR_DATA_PROFILE) return false;

  const warehouseNames: Record<string, string> = {
    PRIYANT1: "Mumbai Central Fulfilment Hub",
    PRIYANT2: "Delhi NCR Fulfilment Hub",
    PRIYANT3: "Bengaluru South Fulfilment Hub",
    PRIYANT4: "Chennai Regional Fulfilment Hub",
    PRIYANT5: "Kolkata East Fulfilment Hub",
    "WH-NORTH": "Northstar Distribution Center",
    "WH-SOUTH": "South Distribution Center",
  };
  for (const warehouse of state.warehouses) {
    warehouse.name = warehouseNames[warehouse.id] || warehouse.name;
  }

  const productProfiles: Record<string, Partial<State["products"][number]>> = {
    "PRD-001": { unit: "piece", productType: "Serialized", expiryTracking: false, serialTracking: true, minimum: 30, price: 2499 },
    "PRD-002": { unit: "set", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 24, price: 1299 },
    "PRD-003": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 24, price: 1799 },
    "PRD-004": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 20, price: 999 },
    "PRD-005": { unit: "box", productType: "Perishable", expiryTracking: true, serialTracking: false, minimum: 30, price: 699 },
    "PRD-006": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 20, price: 1499 },
    "PRD-007": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 36, price: 599 },
    "PRD-008": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 30, price: 899 },
    "PRD-009": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 18, price: 449 },
    "PRD-010": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 24, price: 799 },
    "WH-2401-BLK": { unit: "piece", productType: "Serialized", expiryTracking: false, serialTracking: true, minimum: 30, price: 2499 },
    "CP-1058-WHT": { unit: "set", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 24, price: 1299 },
    "EB-3310-OLV": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 24, price: 1799 },
    "LT-8820-SND": { unit: "piece", productType: "Non-perishable", expiryTracking: false, serialTracking: false, minimum: 20, price: 999 },
  };
  for (const product of state.products) {
    Object.assign(product, productProfiles[product.id] || {});
  }

  const cityByWarehouse: Record<string, string> = {
    PRIYANT1: "Mumbai",
    PRIYANT2: "Delhi NCR",
    PRIYANT3: "Bengaluru",
    PRIYANT4: "Chennai",
    PRIYANT5: "Kolkata",
    "WH-NORTH": "Northstar",
    "WH-SOUTH": "South",
  };
  for (const location of state.locations) {
    if (location.zone === "QUARANTINE") {
      location.name = "Quarantine hold area";
      continue;
    }
    const city = cityByWarehouse[location.warehouse] || location.warehouse;
    const area = location.zone || "Storage";
    const rack = location.rack || "R01";
    const kind = location.kind === "Pick face" ? "Pick face" : "Reserve storage";
    location.name = `${city} · ${kind} · Zone ${area} / ${rack}`;
  }

  const supplierProfiles = [
    { id: "SUP-01", name: "UrbanCart Imports" },
    { id: "SUP-02", name: "House & Habitat Co." },
    { id: "SUP-03", name: "ActiveLife Distribution" },
    { id: "SUP-04", name: "Eastern Consumer Goods" },
    { id: "SUP-05", name: "Bharat Home Essentials" },
  ];
  state.suppliers = supplierProfiles;
  const suppliersByProduct: Record<string, string> = {
    "PRD-001": "SUP-01", "PRD-002": "SUP-02", "PRD-003": "SUP-01", "PRD-004": "SUP-05",
    "PRD-005": "SUP-04", "PRD-006": "SUP-05", "PRD-007": "SUP-03", "PRD-008": "SUP-03",
    "PRD-009": "SUP-05", "PRD-010": "SUP-01",
  };
  const productName = (id: string) => state.products.find((product) => product.id === id)?.name || id;
  const warehouseForLot = (lot: State["lots"][number]) => {
    const location = state.locations.find((item) => item.id === lot.location);
    const receipt = lot.receiptId ? state.receipts.find((item) => item.id === lot.receiptId) : undefined;
    return location?.warehouse || receipt?.warehouse || state.warehouses[0]?.id || "";
  };
  const batchFor = (warehouse: string, product: string, index: number) => {
    const site = warehouse.replace(/^PRIYANT/, "WH").replace(/^WH-/, "").slice(0, 4).toUpperCase();
    return `${site}-${product.replace(/^[A-Z]+-/, "")}-2611-${String(index + 1).padStart(2, "0")}`;
  };

  for (const [index, receipt] of state.receipts.entries()) {
    const product = state.products.find((item) => item.id === receipt.product);
    receipt.supplier = suppliersByProduct[receipt.product] || "SUP-01";
    receipt.grn = `GRN-${receipt.warehouse.replace(/[^A-Z0-9]/gi, "-")}-${String(index + 1).padStart(3, "0")}`;
    receipt.note = `Inbound replenishment · ${productName(receipt.product)} · quality checked at receiving`;
    if (product?.expiryTracking === false) receipt.expiry = "2099-12-31";
    if (!receipt.batch || /^(1|123|RCVSESSION)/.test(receipt.batch)) receipt.batch = batchFor(receipt.warehouse, receipt.product, index);
    receipt.status = receipt.receivingLocation === "RECEIVING" ? "Awaiting put away" : "Stored";
  }
  for (const [index, lot] of state.lots.entries()) {
    const product = state.products.find((item) => item.id === lot.product);
    lot.warehouse = warehouseForLot(lot);
    const receipt = lot.receiptId ? state.receipts.find((item) => item.id === lot.receiptId) : undefined;
    if (receipt) {
      lot.batch = receipt.batch;
      lot.expiry = receipt.expiry;
    } else {
      if (!lot.batch || /^(1|123|RCVSESSION)/.test(lot.batch)) lot.batch = batchFor(lot.warehouse, lot.product, index);
      if (product?.expiryTracking === false) lot.expiry = "2099-12-31";
    }
    if (lot.location !== "RECEIVING") {
      lot.putAwayBy ||= "admin";
      lot.putAwayAt ||= "2026-11-24T10:30:00.000Z";
    }
  }

  state.stores = [
    { id: "STORE-01", name: "Northstar Mumbai Central" },
    { id: "STORE-02", name: "Northstar Delhi Saket" },
    { id: "STORE-03", name: "Northstar Bengaluru Indiranagar" },
    { id: "STORE-04", name: "Northstar Chennai T Nagar" },
    { id: "STORE-05", name: "Northstar Kolkata Salt Lake" },
  ];
  state.purchaseOrders = [
    { id: "PO-2026-1101", supplier: "SUP-01", product: "PRD-001", qty: 120, status: "Partially received", receivedQty: 50, createdAt: "2026-11-18T08:15:00.000Z", sentAt: "2026-11-18T09:00:00.000Z" },
    { id: "PO-2026-1102", supplier: "SUP-02", product: "PRD-002", qty: 160, status: "Sent", receivedQty: 0, createdAt: "2026-11-20T10:20:00.000Z", sentAt: "2026-11-20T11:00:00.000Z" },
    { id: "PO-2026-1103", supplier: "SUP-03", product: "PRD-008", qty: 80, status: "Received", receivedQty: 80, createdAt: "2026-11-12T07:40:00.000Z", sentAt: "2026-11-12T08:10:00.000Z", closedAt: "2026-11-22T15:20:00.000Z" },
    { id: "PO-2026-1104", supplier: "SUP-05", product: "PRD-006", qty: 100, status: "Sent", receivedQty: 0, createdAt: "2026-11-21T12:00:00.000Z", sentAt: "2026-11-21T12:30:00.000Z" },
  ];
  state.transfers = state.transfers?.length ? state.transfers : [
    { id: "TRF-2026-0041", source: "PRIYANT1", destination: "PRIYANT2", lines: [{ product: "PRD-003", qty: 24 }], status: "Received", requestedBy: "operator", requestedAt: "2026-11-20T09:00:00.000Z", approvedBy: "supervisor", approvedAt: "2026-11-20T10:00:00.000Z", dispatchedBy: "operator", dispatchedAt: "2026-11-21T06:30:00.000Z", receivedBy: "operator", receivedAt: "2026-11-21T15:10:00.000Z", sourceType: "Warehouse", destinationType: "Warehouse", sourceWarehouse: "PRIYANT1", destinationWarehouse: "PRIYANT2" },
    { id: "TRF-2026-0042", source: "PRIYANT4", destination: "PRIYANT5", lines: [{ product: "PRD-010", qty: 30 }], status: "Requested", requestedBy: "supervisor", requestedAt: "2026-11-25T07:45:00.000Z", dispatchedAt: "", receivedAt: "", sourceType: "Warehouse", destinationType: "Warehouse", sourceWarehouse: "PRIYANT4", destinationWarehouse: "PRIYANT5" },
  ];
  state.receivingSessions = [
    { id: "RCV-SESSION-2026-1118", supplier: "SUP-03", warehouse: "PRIYANT4", receivingLocation: "RECEIVING", expected: [{ product: "PRD-008", qty: 80 }], scanned: [{ product: "PRD-008", qty: 80 }], confirmed: true, step: "Confirm", scannedBy: "operator", scannedAt: "2026-11-18T08:20:00.000Z", verifiedBy: "supervisor", verifiedAt: "2026-11-18T09:10:00.000Z", confirmedBy: "admin", confirmedAt: "2026-11-18T09:20:00.000Z" },
    { id: "RCV-SESSION-2026-1124", supplier: "SUP-02", warehouse: "PRIYANT1", receivingLocation: "RECEIVING", expected: [{ product: "PRD-002", qty: 160 }], scanned: [{ product: "PRD-002", qty: 160 }], confirmed: true, step: "Confirm", scannedBy: "operator", scannedAt: "2026-11-24T10:00:00.000Z", verifiedBy: "supervisor", verifiedAt: "2026-11-24T10:30:00.000Z", confirmedBy: "admin", confirmedAt: "2026-11-24T10:40:00.000Z" },
    { id: "RCV-SESSION-2026-1125", supplier: "SUP-05", warehouse: "PRIYANT5", receivingLocation: "RECEIVING", expected: [{ product: "PRD-006", qty: 60 }], scanned: [], confirmed: false, step: "Scan", scannedBy: "operator", scannedAt: "2026-11-25T07:30:00.000Z" },
  ];
  const customerNames: Record<string, string> = {
    BOT1: "UrbanCart Online",
    BOT2: "Northstar Retail Stores",
    Priyant: "Bharat Home Store",
    "Priyant Shah": "Maya Shah",
  };
  for (const [index, order] of state.orders.entries()) {
    order.customer = customerNames[order.customer] || order.customer;
    order.warehouse ||= order.allocations.map((allocation) => state.lots.find((lot) => lot.id === allocation.lot)?.warehouse).find(Boolean);
    order.orderType ||= "Customer Order";
    order.createdBy ||= "admin";
    order.createdAt ||= `2026-11-${String(18 + (index % 7)).padStart(2, "0")}T${String(9 + index).padStart(2, "0")}:15:00.000Z`;
    order.assignee ||= "operator";
  }
  state.settings = { ...state.settings, receivingDefaultShelfLifeDays: state.settings?.receivingDefaultShelfLifeDays || 365, dataProfile: NORTHSTAR_DATA_PROFILE };
  state.rackGrids ||= [];
  state.layoutBlocks ||= [];
  state.layoutSections ||= [];
  state.events.unshift({ id: "EVT-DATA-PROFILE-2026-11", at: "2026-11-25T06:00:00.000Z", actor: "admin", action: "dataProfileApplied", reference: NORTHSTAR_DATA_PROFILE, detail: "Applied Northstar multi-warehouse operating data profile" });
  return true;
}

/**
 * Keep the default Bengaluru scope useful in demos and screenshots.
 * These are real domain records, not dashboard-only counters, so every card
 * remains connected to receiving, inventory, picking, packing, and dispatch.
 */
function ensurePocDashboardData(state: State) {
  const warehouse = "PRIYANT3";
  const storageLot = state.lots.find((lot) => lot.id === "DEMO-LOT-005");
  const pickLot = state.lots.find((lot) => lot.id === "DEMO-LOT-006");
  const receivingLocation = "RECEIVING";
  let changed = false;
  const posWarehouse = "PRIYANT1";
  const posDemoLots: State["lots"] = [
    { id: "POS-DEMO-003", product: "PRD-003", batch: "POS-MUM-003", expiry: "2099-12-31", location: "P1-THN-03", warehouse: posWarehouse, qty: 18, reserved: 0 },
    { id: "POS-DEMO-004", product: "PRD-004", batch: "POS-MUM-004", expiry: "2099-12-31", location: "P1-PUN-04", warehouse: posWarehouse, qty: 35, reserved: 0 },
    { id: "POS-DEMO-005", product: "PRD-005", batch: "POS-MUM-005", expiry: "2027-11-30", location: "143", warehouse: posWarehouse, qty: 12, reserved: 0 },
    { id: "POS-DEMO-006", product: "PRD-006", batch: "POS-MUM-006", expiry: "2099-12-31", location: "PRIYANT1/A/R2/R1C1", warehouse: posWarehouse, qty: 50, reserved: 0 },
    { id: "POS-DEMO-007", product: "PRD-007", batch: "POS-MUM-007", expiry: "2099-12-31", location: "PRIYANT1/B/B%2001/R03-01/R1C1", warehouse: posWarehouse, qty: 28, reserved: 0 },
    { id: "POS-DEMO-008", product: "PRD-008", batch: "POS-MUM-008", expiry: "2099-12-31", location: "PRIYANT1/B/B%2001/R03-01/R2C1", warehouse: posWarehouse, qty: 14, reserved: 0 },
    { id: "POS-DEMO-009", product: "PRD-009", batch: "POS-MUM-009", expiry: "2099-12-31", location: "PRIYANT1/B/B%2001/R03-01/R2C2", warehouse: posWarehouse, qty: 22, reserved: 0 },
    { id: "POS-DEMO-010", product: "PRD-010", batch: "POS-MUM-010", expiry: "2099-12-31", location: "PRIYANT1/B/B%2001/R03-01/R2C3", warehouse: posWarehouse, qty: 8, reserved: 0 },
  ];
  for (const lot of posDemoLots) {
    if (!state.lots.some((item) => item.id === lot.id)) {
      state.lots.push(lot);
      changed = true;
    }
  }
  if (!state.locations.some((location) => location.id === "P3-RECEIVING")) {
    state.locations.push({
      id: "P3-RECEIVING",
      name: "Bengaluru · Receiving dock · Inbound check-in",
      warehouse,
      capacity: 80,
      kind: "Storage",
      zone: "Inbound",
      rack: "DOCK-01",
      row: 1,
      column: 1,
    });
    changed = true;
  }
  if (!state.receipts.some((receipt) => receipt.id === "DEMO-RCV-PRIYANT3-001")) {
    state.receipts.push({
      id: "DEMO-RCV-PRIYANT3-001",
      supplier: "SUP-04",
      product: "PRD-005",
      expected: 66,
      received: 66,
      damaged: 0,
      accepted: 66,
      batch: "BLR-26-001",
      expiry: "2027-11-30",
      status: "Stored",
      grn: "GRN-BLR-001",
      note: "Inbound replenishment · quality checked and put away",
      warehouse,
      receivingLocation: "P3-BLR-01",
      purchaseOrder: "PO-2026-1125",
      manufacturingDate: "2026-10-01",
      putAwayBy: "operator",
      putAwayAt: "2026-11-24T10:30:00.000Z",
    });
    changed = true;
  }
  if (!state.receipts.some((receipt) => receipt.id === "DEMO-RCV-PRIYANT3-002")) {
    state.receipts.push({
      id: "DEMO-RCV-PRIYANT3-002",
      supplier: "SUP-05",
      product: "PRD-006",
      expected: 83,
      received: 83,
      damaged: 0,
      accepted: 83,
      batch: "BLR-26-002",
      expiry: "2099-12-31",
      status: "Stored",
      grn: "GRN-BLR-002",
      note: "Inbound replenishment · barcode and quantity verified",
      warehouse,
      receivingLocation: "P3-ELE-02",
      purchaseOrder: "PO-2026-1125",
      putAwayBy: "operator",
      putAwayAt: "2026-11-24T11:15:00.000Z",
    });
    changed = true;
  }
  if (!state.receipts.some((receipt) => receipt.id === "DEMO-RCV-PRIYANT3-003")) {
    state.receipts.push({
      id: "DEMO-RCV-PRIYANT3-003",
      supplier: "SUP-05",
      product: "PRD-009",
      expected: 48,
      received: 44,
      damaged: 4,
      accepted: 40,
      batch: "BLR-26-003",
      expiry: "2099-12-31",
      status: "Quality hold",
      grn: "GRN-BLR-003",
      note: "Short receipt · four units held for supplier review",
      warehouse,
      receivingLocation,
      purchaseOrder: "PO-2026-1125",
      rejected: 4,
    });
    changed = true;
  }
  if (!state.lots.some((lot) => lot.id === "DEMO-LOT-PRIYANT3-RECEIVING")) {
    state.lots.push({
      id: "DEMO-LOT-PRIYANT3-RECEIVING",
      product: "PRD-009",
      receiptId: "DEMO-RCV-PRIYANT3-003",
      batch: "BLR-26-003",
      expiry: "2099-12-31",
      location: receivingLocation,
      warehouse,
      qty: 40,
      reserved: 0,
    });
    changed = true;
  }
  if (storageLot && !storageLot.receiptId) {
    storageLot.receiptId = "DEMO-RCV-PRIYANT3-001";
    storageLot.reserved = Math.max(storageLot.reserved, 12);
    changed = true;
  }
  if (pickLot && !pickLot.receiptId) {
    pickLot.receiptId = "DEMO-RCV-PRIYANT3-002";
    pickLot.reserved = Math.max(pickLot.reserved, 18);
    changed = true;
  }
  if (!state.purchaseOrders.some((purchaseOrder) => purchaseOrder.id === "PO-2026-1125")) {
    state.purchaseOrders.push({
      id: "PO-2026-1125",
      supplier: "SUP-05",
      product: "PRD-006",
      qty: 108,
      lines: [
        { product: "PRD-006", qty: 60, receivedQty: 60 },
        { product: "PRD-009", qty: 48, receivedQty: 44 },
      ],
      warehouse,
      invoiceReference: "INV-BHE-1125",
      invoiceAmount: 122400,
      invoiceTax: 22032,
      status: "Partially received",
      receivedQty: 104,
      createdAt: "2026-11-22T08:15:00.000Z",
      sentAt: "2026-11-22T09:00:00.000Z",
    });
    changed = true;
  }
  if (!state.receivingSessions.some((session) => session.id === "RCV-SESSION-PRIYANT3-1125")) {
    state.receivingSessions.push({
      id: "RCV-SESSION-PRIYANT3-1125",
      supplier: "SUP-05",
      warehouse,
      receivingLocation,
      expected: [{ product: "PRD-009", qty: 48 }],
      scanned: [{ product: "PRD-009", qty: 44 }],
      confirmed: false,
      step: "Inspect",
      scannedBy: "operator",
      scannedAt: "2026-11-25T07:30:00.000Z",
    });
    changed = true;
  }
  const addOrder = (order: State["orders"][number]) => {
    if (!state.orders.some((existing) => existing.id === order.id)) {
      state.orders.push(order);
      changed = true;
    }
  };
  addOrder({
    id: "ORD-DEMO-BLR-001",
    customer: "Bengaluru Retail Partner",
    product: "PRD-006",
    qty: 18,
    picked: 0,
    allocations: pickLot ? [{ lot: pickLot.id, product: "PRD-006", qty: 18 }] : [],
    status: "Reserved",
    assignee: "operator",
    weight: 7.2,
    dimensions: "40 × 30 × 20 cm",
    material: "Corrugated carton",
    courier: "BlueDart",
    tracking: "",
    delivery: "2026-11-28",
    orderType: "Customer Order",
    warehouse,
    lines: [{ product: "PRD-006", qty: 18, picked: 0, packed: 0 }],
    createdBy: "admin",
    createdAt: "2026-11-25T06:45:00.000Z",
  });
  addOrder({
    id: "ORD-DEMO-BLR-002",
    customer: "Northstar Indiranagar Store",
    product: "PRD-005",
    qty: 12,
    picked: 12,
    allocations: storageLot ? [{ lot: storageLot.id, product: "PRD-005", qty: 12 }] : [],
    status: "Packed",
    assignee: "operator",
    weight: 5.4,
    dimensions: "35 × 25 × 18 cm",
    material: "Mailer carton",
    courier: "Delhivery",
    tracking: "",
    delivery: "2026-11-27",
    orderType: "Customer Order",
    warehouse,
    lines: [{ product: "PRD-005", qty: 12, picked: 12, packed: 12 }],
    createdBy: "admin",
    createdAt: "2026-11-24T11:30:00.000Z",
    pickedBy: "Alex Chen",
    pickedAt: "2026-11-25T05:45:00.000Z",
    packedBy: "Alex Chen",
    packedAt: "2026-11-25T06:20:00.000Z",
  });
  addOrder({
    id: "ORD-DEMO-BLR-003",
    customer: "Bengaluru Retail Partner",
    product: "PRD-005",
    qty: 6,
    picked: 6,
    allocations: storageLot ? [{ lot: storageLot.id, product: "PRD-005", qty: 6 }] : [],
    status: "Dispatched",
    assignee: "operator",
    weight: 2.8,
    dimensions: "30 × 20 × 15 cm",
    material: "Mailer carton",
    courier: "BlueDart",
    tracking: "BD-BLR-20261125-003",
    delivery: "2026-11-26",
    orderType: "Customer Order",
    warehouse,
    lines: [{ product: "PRD-005", qty: 6, picked: 6, packed: 6 }],
    createdBy: "admin",
    createdAt: "2026-11-23T09:00:00.000Z",
    pickedBy: "Alex Chen",
    pickedAt: "2026-11-24T10:00:00.000Z",
    packedBy: "Alex Chen",
    packedAt: "2026-11-24T10:20:00.000Z",
    dispatchedBy: "Jordan Miller",
    dispatchedAt: "2026-11-25T04:30:00.000Z",
    manifestReference: "MAN-BLR-1125-03",
  });
  const addEvent = (event: State["events"][number]) => {
    if (!state.events.some((existing) => existing.id === event.id)) {
      state.events.unshift(event);
      changed = true;
    }
  };
  addEvent({ id: "EVT-DEMO-BLR-RECEIPT", at: "2026-11-25T07:30:00.000Z", actor: "Alex Chen", action: "receiptStarted", reference: "PO-2026-1125", detail: "Receiving started for 44 units of Terracotta Planter; 4 units held for review" });
  addEvent({ id: "EVT-DEMO-BLR-PICK", at: "2026-11-25T05:45:00.000Z", actor: "Alex Chen", action: "pick", reference: "ORD-DEMO-BLR-002", detail: "Picked 12/12 units of PRD-005 for Northstar Indiranagar Store" });
  addEvent({ id: "EVT-DEMO-BLR-PACK", at: "2026-11-25T06:20:00.000Z", actor: "Alex Chen", action: "pack", reference: "ORD-DEMO-BLR-002", detail: "Packed and verified 12 units for dispatch" });
  addEvent({ id: "EVT-DEMO-BLR-DISPATCH", at: "2026-11-25T04:30:00.000Z", actor: "Jordan Miller", action: "dispatch", reference: "ORD-DEMO-BLR-003", detail: "Dispatched 6 units via BlueDart · manifest MAN-BLR-1125-03" });
  return changed;
}
export function save(s: State) {
  fs.mkdirSync(root, { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(s, null, 2));
  fs.renameSync(tmp, file);
}
export function load(): State {
  if (!fs.existsSync(file)) {
    const s = seed();
    s.users = [
      {
        id: "admin",
        name: "Jordan Miller",
        role: "Admin",
        password: "",
        active: true,
      },
      {
        id: "supervisor",
        name: "Morgan Lee",
        role: "Supervisor",
        password: "",
        active: true,
      },
      {
        id: "operator",
        name: "Alex Chen",
        role: "Operator",
        password: "",
        active: true,
      },
      {
        id: "viewer",
        name: "Sam Taylor",
        role: "Viewer",
        password: "",
        active: true,
      },
    ];
    applyNorthstarOperationsProfile(s);
    save(s);
  }
  const state: State = JSON.parse(fs.readFileSync(file, "utf8"));
  state.stores ||= [
    { id: "STORE-01", name: "Northstar Central" },
    { id: "STORE-02", name: "Northstar South" },
  ];
  state.transfers ||= [];
  state.receivingSessions ||= [];
  state.sampleProducts ||= seed().sampleProducts;
  state.eslDevices ||= seed().eslDevices || [];
  state.posTerminals ||= seed().posTerminals || [];
  for (const product of state.products) {
    product.unit ||= "unit";
    product.productType ||= "Non-perishable";
    product.expiryTracking ??= true;
    product.serialTracking ??= false;
  }
  state.purchaseOrders ||= [];
  for (const purchaseOrder of state.purchaseOrders) {
    purchaseOrder.status ||= "Sent";
    purchaseOrder.receivedQty ||= 0;
  }
  for (const receipt of state.receipts) {
    receipt.warehouse ||= state.warehouses[0]?.id || "";
    receipt.receivingLocation ||= "RECEIVING";
  }
  for (const order of state.orders) {
    order.orderType ||= "Customer Order";
    order.lines ||= [{ product: order.product, qty: order.qty, picked: order.picked, packed: order.status === "Packed" || order.status === "Dispatched" ? order.picked : 0 }];
    for (const allocation of order.allocations) allocation.product ||= order.product;
  }
  const cleanup = cleanupZeroQuantityLots(state);
  const profileApplied = applyNorthstarOperationsProfile(state);
  const pocDataAdded = ensurePocDashboardData(state);
  if (cleanup.removed.length || profileApplied || pocDataAdded) save(state);
  return state;
}
export function publicState(s: State) {
  return { ...s, users: s.users.map(({ password: _, ...u }) => u) };
}
export function transact(c: Command, user: User) {
  const s = load();
  if (c.type === "userUpdate") {
    if (user.role !== "Admin") throw Error("Admin access required");
    const row = s.users.find((u) => u.id === c.id);
    if (!row) throw Error("User not found");
    const role = String(c.role) as Role;
    const name = String(c.name || "").trim();
    const active = c.active === "Active";
    if (!name || !["Admin", "Supervisor", "Operator", "Viewer"].includes(role))
      throw Error("Valid name and role required");
    if (row.id === user.id && (role !== "Admin" || !active))
      throw Error("You cannot revoke your own admin access");
    if (
      s.orders.some((o) => o.assignee === row.id && o.status === "Reserved") &&
      (!active || role === "Viewer")
    )
      throw Error("Reassign outstanding picking tasks first");
    Object.assign(row, {
      name,
      role,
      active,
    });
    s.events.unshift({
      id: randomBytes(8).toString("hex"),
      at: new Date().toISOString(),
      actor: user.id,
      action: "userUpdate",
      reference: row.id,
      detail: "Updated staff name, role or account status",
    });
    save(s);

    return s;
  }
  if (c.type === "user") {
    if (user.role !== "Admin") throw Error("Admin access required");
    const id = String(c.id || "").trim(),
      name = String(c.name || "").trim(),
      role = String(c.role) as Role;
    if (
      !id ||
      !name ||
      !["Admin", "Supervisor", "Operator", "Viewer"].includes(role)
    )
      throw Error("Valid ID, name and role are required");
    if (s.users.some((u) => u.id === id)) throw Error("User ID already exists");
    s.users.push({ id, name, role, password: "", active: true });
    s.events.unshift({
      id: randomBytes(8).toString("hex"),
      at: new Date().toISOString(),
      actor: user.id,
      action: "user",
      reference: id,
      detail: `Created ${role} user ${name}`,
    });
    save(s);
    return s;
  }
  try {
    const next = execute(s, c, user);
    save(next);
    return next;
  } catch (error) {
    if (c.type === "import" && user.role === "Admin") {
      s.syncs.unshift({
        id: randomBytes(8).toString("hex"),
        system: String(c.system || ""),
        key: String(c.key || ""),
        status: "Failed",
        detail: error instanceof Error ? error.message : "Import failed",
        at: new Date().toISOString(),
        attempts:
          (s.syncs.find((x) => x.system === c.system && x.key === c.key)
            ?.attempts || 0) + 1,
      });
      save(s);
    }
    throw error;
  }
}
export function sessions() {
  const p = path.join(root, "sessions.json");
  return {
    read: () => fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, { user: string; expires: number }> : {},
    write: (v: Record<string, { user: string; expires: number }>) => { fs.mkdirSync(root, { recursive: true }); fs.writeFileSync(p, JSON.stringify(v)); },
  };
}
