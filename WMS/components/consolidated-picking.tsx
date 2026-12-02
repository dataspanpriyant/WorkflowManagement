"use client";

import { useMemo, useState, useEffect } from "react";
import { Download, CheckCircle, Loader2, Printer } from "lucide-react";
import type { State, Order, Command, Role } from "@/lib/wms";
import { lotWarehouse, naturalSort } from "@/lib/wms";
import {
  ORDER_DATE_FIELD,
  toLocalDateString,
  formatPickListDate,
} from "@/lib/picking-utils";
import styles from "./consolidated-picking.module.css";

export type PublicState = Omit<State, "users"> & {
  users: Omit<State["users"][number], "password">[];
};

export type Session = { id: string; name: string; role: Role };

export interface ConsolidatedPickingProps {
  state: PublicState;
  user: Session;
  warehouseScope: string;
  action: (
    command: Command,
    finish?: boolean,
    onFailure?: (message: string) => void,
    onSuccess?: (result: { detail?: string }) => void
  ) => Promise<boolean>;
  refresh: () => Promise<void>;
  onOrdersUpdated?: () => void;
}

export interface PickRowItem {
  rowKey: string;
  orderId: string;
  customer: string;
  warehouseId: string;
  warehouseName: string;
  sku: string;
  productName: string;
  barcode: string;
  specification: string;
  orderedQty: number;
  remainingQty: number;
  pickedQty: number;
  locationZone: string;
  locationCoords: string;
  locationString: string;
  rawOrder: Order;
  sourceRows?: PickRowItem[];
}

export default function ConsolidatedPicking({
  state: s,
  user,
  warehouseScope,
  action,
  refresh,
}: ConsolidatedPickingProps) {
  // Dropdown states
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>(warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope);
  const [selectedDay, setSelectedDay] = useState<string>("");
  const [selectedProduct, setSelectedProduct] = useState<string>("ALL");

  // Short pick editing state: rowKey -> { pickedQty: number, reason: string }
  const [shortPicks, setShortPicks] = useState<Record<string, { pickedQty: number; reason: string }>>({});
  // Track which rows are currently in tap/edit mode
  const [editingRows, setEditingRows] = useState<Set<string>>(new Set());

  // Execution states
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>("");
  const [executionSummary, setExecutionSummary] = useState<string>("");
  // Track failed orders to keep in view: orderId -> failureReason
  const [failedOrders, setFailedOrders] = useState<Record<string, string>>({});

  useEffect(() => {
    const nextWarehouse = warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope;
    if (nextWarehouse !== selectedWarehouse) {
      setSelectedWarehouse(nextWarehouse);
      setSelectedDay("");
      setSelectedProduct("ALL");
      setFailedOrders({});
      setExecutionSummary("");
    }
  }, [warehouseScope, s.warehouses, selectedWarehouse]);

  // Products map for O(1) metadata lookup
  const productMap = useMemo(() => {
    const map = new Map<string, (typeof s.products)[number]>();
    for (const p of s.products) {
      map.set(p.id, p);
    }
    return map;
  }, [s.products]);

  // Warehouses map
  const warehouseMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const w of s.warehouses) {
      map.set(w.id, w.name);
    }
    return map;
  }, [s.warehouses]);

  // Helper: test if order is open
  const isOpenOrder = (o: Order) =>
    ["Reserved", "Picking", "Short picked"].includes(o.status);

  // Helper: Operator sees only unassigned orders and orders assigned to themselves
  const isOrderVisibleToUser = (o: Order) => {
    if (user.role === "Operator") {
      return !o.assignee || o.assignee === user.id || o.assignee === user.name;
    }
    return true; // Admin and Supervisor see all open orders
  };

  // Helper: test if order belongs to warehouse
  const isOrderInWarehouse = (o: Order, wId: string) => {
    if (o.warehouse) return o.warehouse === wId;
    return (o.allocations || []).some((a) => {
      const lot = s.lots.find((l) => l.id === a.lot);
      return lot && lotWarehouse(s, lot) === wId;
    });
  };

  // Open orders for selected warehouse visible to user
  const warehouseOpenOrders = useMemo(() => {
    if (!selectedWarehouse) return [];
    return s.orders.filter(
      (o) =>
        isOpenOrder(o) &&
        isOrderInWarehouse(o, selectedWarehouse) &&
        isOrderVisibleToUser(o)
    );
  }, [s.orders, s.lots, selectedWarehouse, user.role, user.id, user.name]);

  // Distinct days with open order counts
  const availableDays = useMemo(() => {
    const dayMap = new Map<string, number>();
    for (const o of warehouseOpenOrders) {
      const localDay = toLocalDateString(o[ORDER_DATE_FIELD]);
      if (localDay) {
        dayMap.set(localDay, (dayMap.get(localDay) || 0) + 1);
      }
    }

    // Sort chronologically (oldest day first for display in dropdown)
    const sortedDates = Array.from(dayMap.keys()).sort();
    return sortedDates.map((date, idx) => ({
      date,
      dayNumber: idx + 1,
      orderCount: dayMap.get(date) || 0,
      label: `Day ${idx + 1} · ${date} · ${dayMap.get(date)} order${(dayMap.get(date) || 0) !== 1 ? "s" : ""}`,
    }));
  }, [warehouseOpenOrders]);

  // Default day selection: default to today (or first day if today has no orders), never oldest day
  useEffect(() => {
    if (availableDays.length > 0) {
      const todayStr = toLocalDateString(new Date().toISOString());
      const hasToday = availableDays.some((d) => d.date === todayStr);

      if (!availableDays.some((d) => d.date === selectedDay)) {
        setSelectedDay(hasToday ? todayStr : availableDays[0].date);
      }
    } else {
      setSelectedDay("");
    }
  }, [availableDays, selectedDay]);

  // Open orders filtered by selected Day
  const dayOrders = useMemo(() => {
    if (!selectedDay) return [];
    return warehouseOpenOrders.filter(
      (o) => toLocalDateString(o[ORDER_DATE_FIELD]) === selectedDay
    );
  }, [warehouseOpenOrders, selectedDay]);

  // Distinct products in that day's orders
  const availableProducts = useMemo(() => {
    const pSet = new Set<string>();
    for (const o of dayOrders) {
      const lines = o.lines?.length
        ? o.lines
        : [{ product: o.product, qty: o.qty, picked: o.picked || 0, packed: 0 }];
      for (const line of lines) {
        pSet.add(line.product);
      }
    }

    return Array.from(pSet)
      .map((sku) => {
        const prod = productMap.get(sku);
        return {
          sku,
          name: prod?.name || sku,
          label: `${prod?.name || sku} (${sku})`,
        };
      })
      .sort((a, b) => naturalSort([a, b], (x) => x.name)[0] === a ? -1 : 1);
  }, [dayOrders, productMap]);

  // Reset product selection if selected product not in day's orders
  useEffect(() => {
    if (selectedProduct !== "ALL" && !availableProducts.some((p) => p.sku === selectedProduct)) {
      setSelectedProduct("ALL");
    }
  }, [availableProducts, selectedProduct]);

  // Build raw list of pick row items
  const pickRows = useMemo((): PickRowItem[] => {
    if (!selectedWarehouse || !selectedDay) return [];

    const rows: PickRowItem[] = [];

    for (const order of dayOrders) {
      if (Object.keys(failedOrders).length > 0 && !failedOrders[order.id]) {
        continue;
      }

      const lines = order.lines?.length
        ? order.lines
        : [{ product: order.product, qty: order.qty, picked: order.picked || 0, packed: 0 }];

      for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex];
        const sku = line.product;

        if (selectedProduct !== "ALL" && sku !== selectedProduct) {
          continue;
        }

        const prod = productMap.get(sku);
        const prodName = prod?.name || sku;
        const barcode = prod?.barcode || "";
        const specification = [prod?.category, prod?.brand].filter(Boolean).join(" / ") || prod?.category || "";

        // Format storage location: Zone and Rack · Row · Col
        const lineAllocations = (order.allocations || []).filter((a) => a.product === sku);
        let zonePart = "";
        let coordPart = "";

        for (const alloc of lineAllocations) {
          const lot = s.lots.find((l) => l.id === alloc.lot);
          if (!lot) continue;
          const loc = s.locations.find((l) => l.id === lot.location);
          if (!loc) continue;

          if (loc.zone) {
            zonePart = loc.zone.startsWith("Zone") ? loc.zone : `Zone ${loc.zone}`;
          }

          const parts: string[] = [];
          if (loc.rack) {
            const rNum = parseInt(loc.rack, 10);
            parts.push(`Rack ${isNaN(rNum) ? loc.rack : rNum}`);
          }
          if (loc.row != null) {
            parts.push(`Row ${loc.row}`);
          }
          if (loc.column != null) {
            parts.push(`Col ${loc.column}`);
          } else if (loc.section) {
            parts.push(`Bin ${loc.section}`);
          }

          if (parts.length > 0) {
            coordPart = parts.join(" · ");
          }
        }

        const finalZone = zonePart || "NA";
        const finalCoords = coordPart;
        const finalLocationString = zonePart
          ? coordPart
            ? `${zonePart} · ${coordPart}`
            : zonePart
          : "NA";

        const rowKey = `${order.id}-${sku}-${lineIndex}`;

        rows.push({
          rowKey,
          orderId: order.id,
          customer: order.customer || "Unspecified",
          warehouseId: selectedWarehouse,
          warehouseName: warehouseMap.get(selectedWarehouse) || selectedWarehouse,
          sku,
          productName: prodName,
          barcode,
          specification,
          orderedQty: line.qty,
          remainingQty: Math.max(0, line.qty - (line.picked || 0)),
          pickedQty: line.picked || 0,
          locationZone: finalZone,
          locationCoords: finalCoords,
          locationString: finalLocationString,
          rawOrder: order,
        });
      }
    }

    return rows.filter((row) => row.remainingQty > 0);
  }, [
    selectedWarehouse,
    selectedDay,
    selectedProduct,
    dayOrders,
    failedOrders,
    productMap,
    warehouseMap,
    s.lots,
    s.locations,
  ]);

  const sortRows = (rows: PickRowItem[]) => [...rows].sort((a, b) => {
      const c1 = (a.productName || "").localeCompare(b.productName || "", undefined, { sensitivity: "base", numeric: true });
      if (c1 !== 0) return c1;
      const c2 = (a.customer || "").localeCompare(b.customer || "", undefined, { sensitivity: "base", numeric: true });
      if (c2 !== 0) return c2;
      const c3 = (a.orderId || "").localeCompare(b.orderId || "", undefined, { sensitivity: "base", numeric: true });
      if (c3 !== 0) return c3;
      const itemA = a.barcode || a.sku || "";
      const itemB = b.barcode || b.sku || "";
      return itemA.localeCompare(itemB, undefined, { sensitivity: "base", numeric: true });
    });

  // Keep one row per order for the pick action, but combine repeated SKU/location lines for collection and printing.
  const actionRows = useMemo(() => sortRows(pickRows), [pickRows]);
  const sortedRows = useMemo(() => {
    const combined = new Map<string, PickRowItem[]>();
    for (const row of actionRows) {
      const key = `${row.sku}|${row.locationString}`;
      const group = combined.get(key) || [];
      group.push(row);
      combined.set(key, group);
    }
    return sortRows(Array.from(combined.values()).map((rows) => {
      const first = rows[0];
      const orderIds = rows.map((row) => row.orderId);
      const customers = [...new Set(rows.map((row) => row.customer))];
      return {
        ...first,
        rowKey: `combined-${first.sku}-${first.locationString}`,
        orderId: orderIds.join(", "),
        customer: rows.length === 1 ? first.customer : `${rows.length} orders`,
        remainingQty: rows.reduce((sum, row) => sum + row.remainingQty, 0),
        orderedQty: rows.reduce((sum, row) => sum + row.orderedQty, 0),
        pickedQty: rows.reduce((sum, row) => sum + row.pickedQty, 0),
        sourceRows: rows,
        rawOrder: first.rawOrder,
        specification: customers.length > 1 ? `${first.specification}${first.specification ? " · " : ""}${customers.length} customers` : first.specification,
      };
    }));
  }, [actionRows]);

  // Summary counts
  const summary = useMemo(() => {
    const uniqueOrders = new Set(actionRows.map((r) => r.orderId));
    const linesCount = sortedRows.length;
    const unitsCount = sortedRows.reduce((sum, r) => sum + r.remainingQty, 0);

    return {
      ordersCount: uniqueOrders.size,
      linesCount,
      unitsCount,
    };
  }, [sortedRows, actionRows]);

  // Quantity tap & inline edit handlers
  const handleStartEdit = (rowKey: string, currentOrdered: number) => {
    setEditingRows((prev) => new Set(prev).add(rowKey));
    if (!shortPicks[rowKey]) {
      setShortPicks((prev) => ({
        ...prev,
        [rowKey]: { pickedQty: currentOrdered, reason: "" },
      }));
    }
  };

  const handleQtyChange = (rowKey: string, maxQty: number, valStr: string) => {
    const val = Number(valStr);
    if (!Number.isSafeInteger(val) || val < 0 || val > maxQty) return;

    setShortPicks((prev) => ({
      ...prev,
      [rowKey]: {
        pickedQty: val,
        reason: prev[rowKey]?.reason || "",
      },
    }));
  };

  const handleReasonChange = (rowKey: string, reason: string) => {
    setShortPicks((prev) => ({
      ...prev,
      [rowKey]: {
        pickedQty: prev[rowKey]?.pickedQty ?? 0,
        reason,
      },
    }));
  };

  const handleResetShortPick = (rowKey: string) => {
    setShortPicks((prev) => {
      const next = { ...prev };
      delete next[rowKey];
      return next;
    });
    setEditingRows((prev) => {
      const next = new Set(prev);
      next.delete(rowKey);
      return next;
    });
  };

  // 3. DOWNLOADABLE PDF & PRINT DOCUMENT
  // Generates formal A4 PDF with jspdf + jspdf-autotable dynamically imported on click
  const buildPickListPdfDoc = async () => {
    const { jsPDF } = await import("jspdf");
    const { default: autoTable } = await import("jspdf-autotable");

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

      const warehouseName = warehouseMap.get(selectedWarehouse) || selectedWarehouse;
      const prodScopeName = selectedProduct === "ALL"
        ? "All products"
        : availableProducts.find((p) => p.sku === selectedProduct)?.name || selectedProduct;

      const generatedStr = new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(new Date());

      // Clean 4-section A4 layout (20mm margins => 170mm printable width)
      const navy: [number, number, number] = [23, 65, 107];
      const greyBlue: [number, number, number] = [125, 139, 154];
      const borderGrey: [number, number, number] = [214, 226, 238];
      const zebraBg: [number, number, number] = [245, 248, 251];

      // 1. Header (top, left-aligned)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      doc.setTextColor(...navy);
      doc.text("Dataspan WMS", 20, 22);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...greyBlue);
      doc.text(`Warehouse: ${warehouseName}`, 20, 28);
      doc.text(`Product Scope: ${prodScopeName}`, 20, 33);
      doc.text(`Generated: ${generatedStr}`, 20, 38);
      doc.text("Phone: (000) 000-0000 | www.dataspan-wms.local", 20, 43);

      // 2. Title: PRODUCT PICK LIST (below header, shown once)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(18);
      doc.setTextColor(...navy);
      doc.text("PRODUCT PICK LIST", 20, 54);

      // Product Pick List Table
      let totalRequiredQty = 0;
      let totalPickedQty = 0;
      const tableBody = sortedRows.map((row) => {
        const edit = shortPicks[row.rowKey];
        const pickedQty = edit ? edit.pickedQty : row.remainingQty;
        totalRequiredQty += row.remainingQty;
        totalPickedQty += pickedQty;
        const itemCode = String(row.barcode || row.sku || "");
        const desc = row.specification ? `${row.productName} (${row.specification})` : row.productName;
        const orderCust = `${row.customer || ""}\n${row.orderId || ""}`.trim();
        const loc = `${row.locationZone || "NA"}${row.locationCoords ? ` · ${row.locationCoords}` : ""}`;

        return [
          itemCode,
          String(row.sku || itemCode),
          String(desc || ""),
          orderCust,
          loc,
          { content: String(row.remainingQty), styles: { halign: "center" as const, fontStyle: "bold" as const } },
          { content: String(pickedQty), styles: { halign: "center" as const, fontStyle: "bold" as const } },
        ];
      });

      autoTable(doc, {
        startY: 59,
        margin: { left: 20, right: 20, top: 20, bottom: 20 },
        head: [["ITEM #", "PRODUCT / SKU", "DESCRIPTION", "ORDER / CUSTOMER", "STORAGE LOCATION", "REQUIRED QTY", "PICKED QTY"]],
        body: tableBody,
        theme: "grid",
        headStyles: {
          fillColor: navy,
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 6.8,
          halign: "left",
          valign: "middle",
          lineColor: borderGrey,
          lineWidth: 0.2,
          cellPadding: 2.2,
        },
        bodyStyles: {
          fillColor: [255, 255, 255],
          textColor: [23, 65, 107],
          fontSize: 8,
          lineWidth: 0.2,
          lineColor: borderGrey,
          cellPadding: 2.2,
          valign: "middle",
        },
        columnStyles: {
          0: { cellWidth: 20 },
          1: { cellWidth: 22 },
          2: { cellWidth: 36 },
          3: { cellWidth: 28 },
          4: { cellWidth: 28 },
          5: { cellWidth: 19, halign: "center" },
          6: { cellWidth: 17, halign: "center" },
        },
        alternateRowStyles: {
          fillColor: zebraBg,
        },
        showHead: "everyPage",
        rowPageBreak: "avoid",
        willDrawCell: (data) => {
          if (data.section === "body" && [1, 2, 3].includes(data.column.index)) {
            const raw = data.cell.raw;
            if (typeof raw === "object" && raw !== null && "title" in raw) {
              data.cell.text = [];
            }
          }
        },
        didDrawCell: (data) => {
          if (data.section === "body") {
            // Draw custom bold + regular lines for Product (1), Order / Customer (2), Location (3)
            if ([1, 2, 3].includes(data.column.index)) {
              const raw = data.cell.raw as { title?: string; subtitle?: string } | undefined;
              if (typeof raw === "object" && raw !== null && typeof raw.title === "string") {
                const x = data.cell.x + 1.5;
                let y = data.cell.y + 4.2;
                doc.setFont("helvetica", "bold");
                doc.setFontSize(8.5);
                doc.setTextColor(0, 0, 0);

                const boldLines = doc.splitTextToSize(raw.title, data.cell.width - 3);
                doc.text(boldLines, x, y);
                y += boldLines.length * 3.6;

                if (raw.subtitle) {
                  doc.setFont("helvetica", "normal");
                  // For Location (col 3), line 2 is at 9 pt with no wrapping
                  if (data.column.index === 3) {
                    doc.setFontSize(9);
                    doc.setTextColor(0, 0, 0);
                    doc.text(raw.subtitle, x, y);
                  } else {
                    doc.setFontSize(7.5);
                    doc.setTextColor(0, 0, 0);
                    const subLines = doc.splitTextToSize(raw.subtitle, data.cell.width - 3);
                    doc.text(subLines, x, y);
                  }
                }
              }
            }

            // Draw empty tick box for column 5 (Picked)
            if (data.column.index === 5) {
              const boxSize = 4.2;
              const x = data.cell.x + (data.cell.width - boxSize) / 2;
              const y = data.cell.y + (data.cell.height - boxSize) / 2;
              doc.setDrawColor(0, 0, 0);
              doc.setLineWidth(0.3);
              doc.rect(x, y, boxSize, boxSize);
            }
          }
        },
      });

      // TOTAL row with top border
      let lastY = (doc as any).lastAutoTable.finalY + 2;
      if (lastY > 260) {
        doc.addPage();
        lastY = 20;
      }

      doc.setDrawColor(...navy);
      doc.setLineWidth(0.4);
      doc.line(20, lastY, 190, lastY);

      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(...navy);
      doc.text("TOTAL:", 150, lastY + 5, { align: "right" });
      doc.text(String(totalRequiredQty), 163.5, lastY + 5, { align: "center" });
      doc.text(String(totalPickedQty), 181.5, lastY + 5, { align: "center" });

      // Footer on every page: contact info + Thank You + Page X of Y
      const totalPages = doc.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(60, 60, 60);
        doc.text("If you have any questions or concerns, please contact Warehouse Operations", 105, 275, { align: "center" });
        doc.setFont("helvetica", "bolditalic");
        doc.setFontSize(9);
        doc.setTextColor(...navy);
        doc.text("Thank You For Your Business!", 105, 280.5, { align: "center" });
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(0, 0, 0);
        doc.text(`Page ${p} of ${totalPages}`, 198, 287, { align: "right" });
      }

      return doc;
  };

  const handleDownloadPdf = async () => {
    if (!sortedRows.length || isGeneratingPdf) return;
    try {
      setIsGeneratingPdf(true);
      const doc = await buildPickListPdfDoc();
      // File name: pick-list_<WAREHOUSE>_<YYYY-MM-DD>_<product-scope>.pdf
      const cleanWarehouse = (selectedWarehouse || "ALL").replace(/[^a-zA-Z0-9_-]/g, "");
      const cleanDay = (selectedDay || "NODAY").replace(/[^a-zA-Z0-9_-]/g, "");
      const cleanProduct = selectedProduct === "ALL"
        ? "all-products"
        : (selectedProduct || "product").replace(/[^a-zA-Z0-9_-]/g, "");
      const fileName = `pick-list_${cleanWarehouse}_${cleanDay}_${cleanProduct}.pdf`;
      doc.save(fileName);
    } catch (err) {
      console.error("PDF generation failed:", err);
      alert("Failed to generate PDF. Please try again.");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  // Mark All Picked Handler
  const handleMarkAllPicked = async () => {
    if (!actionRows.length || isRunning) return;

    // 1. Pre-validation across all lines
    for (const row of actionRows) {
      const edit = shortPicks[row.rowKey];
      const picked = edit ? edit.pickedQty : row.orderedQty;

      if (!Number.isSafeInteger(picked) || picked < 0 || picked > row.orderedQty) {
        alert(`Invalid picked quantity for order ${row.orderId} (${row.productName}). Must be a whole number between 0 and ${row.orderedQty}.`);
        return;
      }

      if (picked < row.orderedQty && (!edit?.reason || !edit.reason.trim())) {
        alert(`A reason is required for short picking order ${row.orderId} (${row.productName}).`);
        return;
      }
    }

    // 2. Ask confirmation
    const confirmMessage = `Mark ${summary.ordersCount} orders as picked?`;
    if (!window.confirm(confirmMessage)) return;

    // 3. Sequential order-by-order, line-by-line execution
    setIsRunning(true);
    setExecutionSummary("");

    const orderGroups = new Map<string, PickRowItem[]>();
    for (const row of actionRows) {
      const list = orderGroups.get(row.orderId) || [];
      list.push(row);
      orderGroups.set(row.orderId, list);
    }

    let successCount = 0;
    let shortCount = 0;
    let failCount = 0;
    const newFailures: Record<string, string> = {};

    const totalOrders = orderGroups.size;
    let processedOrders = 0;

    for (const [orderId, rows] of orderGroups.entries()) {
      processedOrders++;
      setProgressText(`${processedOrders} / ${totalOrders}`);

      let orderFailed = false;
      let orderShort = false;

      // Check barcodes before starting calls for this order
      for (const row of rows) {
        if (!row.barcode) {
          orderFailed = true;
          newFailures[orderId] = `Product ${row.sku} (${row.productName}) has no barcode registered`;
          break;
        }
      }

      if (orderFailed) {
        failCount++;
        continue;
      }

      // Process each line for this order sequentially
      for (const row of rows) {
        const edit = shortPicks[row.rowKey];
        const picked = edit ? edit.pickedQty : row.orderedQty;
        const isShort = picked < row.orderedQty;
        if (isShort) orderShort = true;

        try {
          let errorMsg = "";
          const ok = await action(
            {
              type: "pick",
              order: row.orderId,
              productBarcode: row.barcode,
              qty: picked,
              reason: isShort ? edit.reason.trim() : undefined,
            },
            false,
            (msg) => {
              errorMsg = msg;
            }
          );

          if (!ok) {
            orderFailed = true;
            newFailures[orderId] = errorMsg || "Pick command failed";
            break;
          }
        } catch (e) {
          orderFailed = true;
          newFailures[orderId] = e instanceof Error ? e.message : "Pick command threw error";
          break;
        }
      }

      if (orderFailed) {
        failCount++;
      } else if (orderShort) {
        shortCount++;
      } else {
        successCount++;
      }
    }

    // Apply the final state ONCE at the end
    await refresh();

    setIsRunning(false);
    setProgressText("");
    setFailedOrders(newFailures);

    const summaryText = `${successCount} picked, ${shortCount} short, ${failCount} failed`;
    setExecutionSummary(summaryText);

    if (failCount === 0) {
      setShortPicks({});
      setEditingRows(new Set());
    }
  };

  const listDateDisplay = useMemo(() => formatPickListDate(selectedDay), [selectedDay]);
  const handlePrintPickList = async () => {
    if (!sortedRows.length || isRunning || isGeneratingPdf) return;
    try {
      setIsGeneratingPdf(true);
      const doc = await buildPickListPdfDoc();
      doc.autoPrint();
      const blobUrl = doc.output("bloburl");
      window.open(blobUrl, "_blank");
    } catch (err) {
      console.error("Print generation failed:", err);
      alert("Failed to prepare print document. Please try again.");
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className={`${styles.pickingContainer} picking-print-area`}>
      <div className={styles.workflowRail} aria-label="Picking workflow">
        {["Build pick list", "Collect from shelves", "Confirm picked", "Pack and dispatch"].map((step, index) => (
          <div className={`${styles.workflowStep} ${index === 0 ? styles.workflowActive : ""}`} key={step}>
            <span>{index + 1}</span><strong>{step}</strong>
          </div>
        ))}
      </div>
      {/* Top Controls Card: Warehouse, Day, Product */}
      <div className={styles.controlsCard}>
        <div className={styles.controlsIntro}>
          <div><span className={styles.eyebrow}>PICKING CONTROL</span><h2>Build a collection list</h2><p>Choose a warehouse and order day. Repeated items are consolidated by shelf so your team makes fewer trips.</p></div>
          {selectedWarehouse && selectedDay && <span className={styles.scopePill}>{warehouseMap.get(selectedWarehouse) || selectedWarehouse} · {listDateDisplay}</span>}
        </div>
        <div className={styles.dropdownsRow}>
          {/* Warehouse Dropdown */}
          <div className={styles.dropdownGroup}>
            <label htmlFor="picking-warehouse-select" className={styles.dropdownLabel}>
              Warehouse
            </label>
            <select
              id="picking-warehouse-select"
              name="warehouse"
              className={styles.dropdownSelect}
              value={selectedWarehouse}
              onChange={(e) => {
                setSelectedWarehouse(e.target.value);
                setFailedOrders({});
                setExecutionSummary("");
              }}
            >
              <option value="">Select a warehouse</option>
              {s.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.id})
                </option>
              ))}
            </select>
          </div>

          {/* Day Dropdown (Visible only when warehouse is chosen) */}
          {selectedWarehouse && (
            <div className={styles.dropdownGroup}>
              <label htmlFor="picking-day-select" className={styles.dropdownLabel}>
                Day
              </label>
              <select
                id="picking-day-select"
                name="day"
                className={styles.dropdownSelect}
                value={selectedDay}
                onChange={(e) => {
                  setSelectedDay(e.target.value);
                  setFailedOrders({});
                  setExecutionSummary("");
                }}
                disabled={availableDays.length === 0}
              >
                {availableDays.length > 0 ? (
                  availableDays.map((d) => (
                    <option key={d.date} value={d.date}>
                      {d.label}
                    </option>
                  ))
                ) : (
                  <option value="">No open days</option>
                )}
              </select>
            </div>
          )}

          {/* Product Dropdown (Visible only when warehouse is chosen) */}
          {selectedWarehouse && (
            <div className={styles.dropdownGroup}>
              <label htmlFor="picking-product-select" className={styles.dropdownLabel}>
                Product
              </label>
              <select
                id="picking-product-select"
                name="product"
                className={styles.dropdownSelect}
                value={selectedProduct}
                onChange={(e) => setSelectedProduct(e.target.value)}
                disabled={!selectedDay}
              >
                <option value="ALL">All products</option>
                {availableProducts.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Summary Line */}
        {selectedWarehouse && selectedDay && (
          <div className={styles.summaryGrid}>
            <div><span>Open orders</span><strong>{summary.ordersCount}</strong><small>included in this list</small></div>
            <div><span>Collection lines</span><strong>{summary.linesCount}</strong><small>consolidated by shelf</small></div>
            <div><span>Units to collect</span><strong>{summary.unitsCount.toLocaleString()}</strong><small>remaining to pick</small></div>
          </div>
        )}
      </div>

      {/* Main Body */}
      {!selectedWarehouse ? (
        <div className={styles.emptyStateCard}>
          Select a warehouse to start.
        </div>
      ) : sortedRows.length === 0 ? (
        <div className={styles.emptyStateCard}>
          No open orders for this warehouse and day.
        </div>
      ) : (
        <>
          {/* Header Block: Product Pick List & Date */}
          <div className={styles.listHeadingBlock}>
            <h2 className={styles.listMainHeading}>Product Pick List</h2>
            <p className={styles.listDateLine}>{listDateDisplay}</p>
          </div>

          {/* Pick List Table */}
          <div className={styles.tableContainer}>
            <div className={styles.tableWrap}>
              <table className={styles.pickTable}>
                <thead>
                  <tr>
                    <th style={{ width: "18%" }}>Item #</th>
                    <th style={{ width: "32%" }}>Product</th>
                    <th style={{ width: "24%" }}>Order / Customer</th>
                    <th style={{ width: "16%" }}>Location</th>
                    <th style={{ width: "10%", textAlign: "center" }}>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => {
                    const edit = shortPicks[row.rowKey];
                    const isEditing = editingRows.has(row.rowKey);
                    const isCombined = (row.sourceRows?.length || 1) > 1;
                    const currentPicked = edit ? edit.pickedQty : row.orderedQty;
                    const isShort = !isCombined && currentPicked < row.orderedQty;
                    const failure = !isCombined ? failedOrders[row.orderId] : undefined;
                    const itemCode = row.barcode || row.sku;

                    return (
                      <tr
                        key={row.rowKey}
                        className={`${isShort ? styles.shortRow : ""} ${failure ? styles.failedRow : ""}`}
                      >
                        {/* Item # */}
                        <td>
                          <span className={styles.itemNumber}>{itemCode}</span>
                        </td>

                        {/* Product (name 14px bold, Specification 12px regular below) */}
                        <td>
                          <div className={styles.cellStack}>
                            <span className={styles.productTitle}>{row.productName}</span>
                            {row.specification && (
                              <span className={styles.specLine}>
                                Specification: {row.specification}
                              </span>
                            )}
                            {failure && (
                              <span className={styles.failedAlert} role="alert">
                                ⚠ Failure: {failure}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Order / Customer (customer 14px bold, order ID 12px regular below) */}
                        <td>
                          <div className={styles.cellStack}>
                            <span className={styles.customerTitle}>{row.customer}</span>
                            <span className={styles.orderRef}>{row.orderId}</span>
                          </div>
                        </td>

                        {/* Location (zone bold, coordinates 12px regular below) */}
                        <td>
                          <div className={styles.cellStack}>
                            <span className={styles.locationZone}>{row.locationZone}</span>
                            {row.locationCoords && (
                              <span className={styles.locationCoords}>{row.locationCoords}</span>
                            )}
                          </div>
                        </td>

                        {/* Qty (large, bold - tappable for inline short pick) */}
                        <td style={{ textAlign: "center" }}>
                          {isCombined ? (
                            <span className={styles.qtyTappable} title="Combined quantity for repeated items">{row.remainingQty}</span>
                          ) : !isEditing && !edit ? (
                            <button
                              type="button"
                              className={styles.qtyTappable}
                              onClick={() => handleStartEdit(row.rowKey, row.orderedQty)}
                              title="Tap to record a short pick"
                            >
                              {row.remainingQty}
                            </button>
                          ) : (
                            <div className={styles.inlineEditBox}>
                              <input
                                id={`qty-${row.rowKey}`}
                                name={`qty-${row.rowKey}`}
                                type="number"
                                min="0"
                                max={row.orderedQty}
                                step="1"
                                className={styles.qtyInput}
                                value={currentPicked}
                                onChange={(e) => handleQtyChange(row.rowKey, row.orderedQty, e.target.value)}
                                autoFocus={isEditing}
                              />
                              {isShort && (
                                <input
                                  id={`reason-${row.rowKey}`}
                                  name={`reason-${row.rowKey}`}
                                  type="text"
                                  placeholder="Reason (required)"
                                  className={styles.reasonInput}
                                  value={edit?.reason || ""}
                                  onChange={(e) => handleReasonChange(row.rowKey, e.target.value)}
                                />
                              )}
                              <button
                                type="button"
                                className={styles.btnResetQty}
                                onClick={() => handleResetShortPick(row.rowKey)}
                              >
                                Reset
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bottom Bar: Status on Left, Exactly Two Buttons on Right: [Download PDF] and [Mark all picked] */}
          <div className={styles.bottomBar}>
            <div>
              {executionSummary && (
                <span className={styles.statusMessage}>
                  {executionSummary}
                </span>
              )}
            </div>

            <div className={styles.bottomButtons}>
              <button
                type="button"
                id="btn-picking-download-pdf"
                name="downloadPdf"
                className={styles.btnPdf}
                onClick={handleDownloadPdf}
                disabled={isGeneratingPdf || isRunning || sortedRows.length === 0}
              >
                {isGeneratingPdf ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Generating PDF...</span>
                  </>
                ) : (
                  <>
                    <Download size={16} />
                    <span>Download PDF</span>
                  </>
                )}
              </button>

              <button
                type="button"
                id="btn-picking-print"
                name="printPickList"
                className={styles.btnPrint}
                onClick={handlePrintPickList}
                disabled={isRunning || sortedRows.length === 0}
              >
                <Printer size={16} />
                <span>Print pick list</span>
              </button>

              <button
                type="button"
                id="btn-picking-mark-all"
                name="markAllPicked"
                className={styles.btnPickAll}
                onClick={handleMarkAllPicked}
                disabled={isRunning || sortedRows.length === 0}
              >
                {isRunning ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Picking {progressText}...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle size={16} />
                    <span>Mark all picked</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
