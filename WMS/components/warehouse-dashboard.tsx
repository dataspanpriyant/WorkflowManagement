"use client";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import {
  Activity,
  ArrowRight,
  Bell,
  Boxes,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  ClipboardCheck,
  CreditCard,
  Download,
  Eye,
  FileText,
  Link2,
  Pencil,
  LayoutDashboard,
  LogOut,
  MapPin,
  Minus,
  Plus,
  Package,
  Search,
  Settings2,
  ShoppingCart,
  Store,
  Unlink,
  Truck,
  Users,
  Wallet,
  Warehouse,
  X,
  ShieldCheck,
  RefreshCw,
  Route,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  available,
  can,
  lotWarehouse,
  recordWarehouse,
  today,
  naturalSort,
  productAvailability,
  warehouseStorageTotals,
  warehouseTotals,
  type State,
  type Role,
  type Command,
  type Order,
} from "@/lib/wms";
import { clearReceivingDraft, commitReceivingDraft, draftStorageKey, pendingBatchDuplicateErrors, playReceivingTone, readReceivingDraft, scannerKey, validateReceivingLine, writeReceivingDraft, type ScannerBuffer } from "@/lib/receiving-scan";
import { DEFAULT_GLOBAL_SHELF_LIFE_DAYS, resolveReceivingDates } from "@/lib/receiving-dates";
import WarehouseSpaceMap from "./warehouse-space-map";
import ConsolidatedPicking from "./consolidated-picking";
import DecisionSimulator from "./decision-simulator";
import PurchaseOrderDocument from "./purchase-order-document";

type PublicState = Omit<State, "users"> & {
  users: Omit<State["users"][number], "password">[];
};
type Session = { id: string; name: string; role: Role };
export type Field = {
  key: string;
  label: string;
  options?: { value: string; label: string }[];
  kind?: string;
  value?: string;
  optional?: boolean;
  hint?: string;
};
type OrderLineDraft = { product: string; qty: string };
type PurchaseOrderLineDraft = { product: string; qty: string };
type ReconciliationLine = { product: string; barcode: string; batch: string; manufacturingDate: string; expiry: string; received: number; damaged: number; accepted: number; warehouse: string; datesDefault?: boolean; editedManufacturingDate?: boolean; editedExpiry?: boolean; batchEdited?: boolean; error?: string; batchNote?: string };
const EXPIRY_MONTHS = [
  { value: "01", label: "Jan" },
  { value: "02", label: "Feb" },
  { value: "03", label: "Mar" },
  { value: "04", label: "Apr" },
  { value: "05", label: "May" },
  { value: "06", label: "Jun" },
  { value: "07", label: "Jul" },
  { value: "08", label: "Aug" },
  { value: "09", label: "Sep" },
  { value: "10", label: "Oct" },
  { value: "11", label: "Nov" },
  { value: "12", label: "Dec" },
];
function ExpiryDateSelect({
  value,
  defaultValue,
  onChange,
  name,
  ariaLabel,
  required,
}: {
  value?: string;
  defaultValue?: string;
  onChange?: (next: string) => void;
  name?: string;
  ariaLabel?: string;
  required?: boolean;
}) {
  const initial = value ?? defaultValue ?? "";
  const parseParts = (raw: string) => {
    const m = raw.match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
    return m ? { y: m[1], m: m[2], d: m[3] } : { y: "", m: "", d: "" };
  };
  const [internal, setInternal] = useState(() => parseParts(initial));
  const parts = value !== undefined ? parseParts(value) : internal;
  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 16 }, (_, i) => String(currentYear + i));
  if (!years.includes("2099")) years.push("2099");
  if (parts.y && !years.includes(parts.y)) years.unshift(parts.y);
  const maxDay = parts.y && parts.m ? new Date(Number(parts.y), Number(parts.m), 0).getDate() : 31;
  const days = Array.from({ length: maxDay }, (_, i) => String(i + 1).padStart(2, "0"));
  const sep = initial.includes("/") ? "/" : "-";
  const emit = (next: { y: string; m: string; d: string }) => {
    const clampedD = next.d && Number(next.d) > (next.y && next.m ? new Date(Number(next.y), Number(next.m), 0).getDate() : 31)
      ? String(new Date(Number(next.y), Number(next.m), 0).getDate()).padStart(2, "0")
      : next.d;
    const finalParts = { ...next, d: clampedD };
    if (value === undefined) setInternal(finalParts);
    const formatted = finalParts.y && finalParts.m && finalParts.d ? `${finalParts.y}${sep}${finalParts.m}${sep}${finalParts.d}` : "";
    onChange?.(formatted);
  };
  const combined = parts.y && parts.m && parts.d ? `${parts.y}${sep}${parts.m}${sep}${parts.d}` : "";
  return (
    <div className="expiry-select-row" aria-label={ariaLabel}>
      {name && <input type="hidden" name={name} value={combined} required={required} />}
      <div className="expiry-select-col">
        <span className="expiry-select-label">Year</span>
        <select aria-label={`${ariaLabel || "Expiry"} year`} value={parts.y} required={required} onChange={(e) => emit({ ...parts, y: e.target.value })}>
          <option value="">Year</option>
          {years.map((y) => (
            <option key={y} value={y}>{y === "2099" ? "No expiry (2099)" : y}</option>
          ))}
        </select>
      </div>
      <div className="expiry-select-col">
        <span className="expiry-select-label">Month</span>
        <select aria-label={`${ariaLabel || "Expiry"} month`} value={parts.m} required={required} onChange={(e) => emit({ ...parts, m: e.target.value })}>
          <option value="">Month</option>
          {EXPIRY_MONTHS.map((m) => (
            <option key={m.value} value={m.value}>{m.label}</option>
          ))}
        </select>
      </div>
      <div className="expiry-select-col">
        <span className="expiry-select-label">Day</span>
        <select aria-label={`${ariaLabel || "Expiry"} day`} value={parts.d} required={required} onChange={(e) => emit({ ...parts, d: e.target.value })}>
          <option value="">Day</option>
          {days.map((d) => (
            <option key={d} value={d}>{Number(d)}</option>
          ))}
        </select>
      </div>
    </div>
  );
}
const navigation = [
  { label: "Dashboard", icon: LayoutDashboard },
  { label: "Decision Simulator", icon: Activity },
  { label: "Receiving", icon: ClipboardCheck },
  { label: "Warehouse", icon: Warehouse },
  { label: "Inventory", icon: Boxes },
  { label: "POS", icon: ShoppingCart },
  { label: "Order", icon: ClipboardList },
  { label: "Picking & Packing", icon: Package },
  { label: "Dispatch", icon: Truck },
  { label: "Return", icon: RefreshCw },
  { label: "Store Transfer", icon: Truck },
  { label: "RouteSync", icon: Route },
  { label: "Team", icon: Users },
  { label: "Vendor Management", icon: Users },
  { label: "ESL Management", icon: Settings2 },
];
const navigationPage = (label: string) => label;
const navigationLabel = (page: string) => {
  const labels: Record<string, string> = {
    Receiving: "Inbound",
    Warehouse: "Shelf management",
    Inventory: "Product inventory",
    "ESL Management": "ESL management",
    "Picking & Packing": "Picking and packing",
    "Store Transfer": "Store transfer",
    "Vendor Management": "Vendor management",
  };
  return labels[page] || page;
};
const sidebarNavigationLabel = (page: string) => {
  const labels: Record<string, string> = {
    Warehouse: "Shelf Management",
    "ESL Management": "ESL Management",
    "Vendor Management": "Vendor Management",
  };
  return labels[page] || navigationLabel(page);
};
const isSidebarGlowItem = (page: string) => ["ESL Management", "Warehouse", "POS", "RouteSync", "Receiving"].includes(page);
function Badge({ children }: { children: ReactNode }) {
  return <span className={"status " + dashboardStatusTone(tableText(children))}>{children}</span>;
}
function dashboardStatusTone(value: string) {
  return /cancel|failed|rejected|critical|expired|quarantine|discrepancy|exception|damaged/i.test(value)
    ? "critical"
    : /reserved|picking|short|pending|hold|low|draft|requested|quality|awaiting|putaway|restock|partially/i.test(value)
      ? "low-stock"
      : "healthy";
}
function activityLabel(action: string) {
  const labels: Record<string, string> = {
    dispatch: "Dispatch",
    pack: "Pack",
    pick: "Pick",
    receiptStarted: "Receipt Started",
    dataProfileApplied: "Data Profile Applied",
  };
  return labels[action] || action.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());
}
function tableText(value: ReactNode): string {
  if (value === null || value === undefined || typeof value === "boolean") return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(tableText).join(" ");
  if (typeof value === "object" && "props" in value) return tableText((value as { props?: { children?: ReactNode } }).props?.children);
  return "";
}

function Table({ headers, rows, searchPlaceholder = "Search table…", hideSearch = false, className = "" }: { headers: string[]; rows: ReactNode[][]; searchPlaceholder?: string; hideSearch?: boolean; className?: string }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const normalizedSearch = search.trim().toLowerCase();
  const visibleRows = normalizedSearch
    ? rows.filter((row) => row.map(tableText).join(" ").toLowerCase().includes(normalizedSearch))
    : rows;
  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStart = (currentPage - 1) * pageSize;
  const pagedRows = visibleRows.slice(pageStart, pageStart + pageSize);
  const pageEnd = Math.min(pageStart + pagedRows.length, visibleRows.length);
  return (
    <div className={`table-shell ${className}`.trim()}>
      {!hideSearch && <div className="table-search-bar"><Search size={15} aria-hidden="true" /><input aria-label={searchPlaceholder} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder={searchPlaceholder} /><span>{normalizedSearch ? `${visibleRows.length} matches` : `${rows.length} records`}</span></div>}
      <div className="table-wrap"><table>
        <thead>
          <tr>
            {headers.map((x, i) => (
              <th key={i}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {pagedRows.length ? (
            pagedRows.map((row, i) => (
              <tr key={i}>
                {row.map((x, j) => (
                  <td key={j}>{x}</td>
                ))}
              </tr>
            ))
          ) : (
            <tr>
              <td colSpan={headers.length} className="empty-state">
                {normalizedSearch ? "No matching records." : "No records yet. Use the actions above to start."}
              </td>
            </tr>
          )}
        </tbody>
      </table></div>
      <div className="table-pagination" aria-label="Table pagination">
        <span className="table-pagination-summary">{visibleRows.length ? `${pageStart + 1}–${pageEnd} of ${visibleRows.length}` : "0 records"}</span>
        <label className="table-page-size">Rows
          <select aria-label="Rows per page" value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
            {[10, 20, 50].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <button type="button" className="table-page-button" disabled={currentPage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Previous</button>
        <span className="table-page-number">Page {currentPage} of {totalPages}</span>
        <button type="button" className="table-page-button" disabled={currentPage === totalPages} onClick={() => setPage((value) => Math.min(totalPages, value + 1))}>Next</button>
      </div>
    </div>
  );
}
function Panel({
  title,
  description,
  actions,
  className,
  banner,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  className?: string;
  banner?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className={`panel wms-panel ${className || ""} ${title === "Receiving list" ? "receiving-list-panel" : ""}`}>
      <div className="panel-heading">
        <div>
          <h2>{title}</h2>
          {description && <p>{description}</p>}
        </div>
        <div className="inline-actions">{actions}</div>
      </div>
      {banner}
      {children}
    </section>
  );
}
function download(name: string, rows: unknown) {
  const json = typeof rows === "string" ? rows : JSON.stringify(rows, null, 2);
  const url = URL.createObjectURL(
    new Blob([json], {
      type: name.endsWith(".csv") ? "text/csv" : name.endsWith(".xls") ? "application/vnd.ms-excel" : "application/json",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function excelReport(sections: { title: string; rows: Record<string, unknown>[] }[]) {
  const escape = (value: unknown) => String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
  const format = (value: unknown) => typeof value === "object" && value !== null ? JSON.stringify(value) : String(value ?? "");
  return `<!doctype html><html><head><meta charset="utf-8"><style>body{font-family:Arial,sans-serif;color:#243b2b}h2{color:#285c45;margin:22px 0 8px}table{border-collapse:collapse;margin-bottom:22px;min-width:620px}th,td{border:1px solid #cfded3;padding:7px 9px;text-align:left;vertical-align:top}th{background:#eaf4ed;color:#285c45;font-weight:700}</style></head><body>${sections.map(({ title, rows }) => {
    const keys = rows.length ? Object.keys(rows[0]) : ["Status"];
    return `<h2>${escape(title)}</h2><table><thead><tr>${keys.map((key) => `<th>${escape(key)}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${keys.map((key) => `<td>${escape(format(row[key]))}</td>`).join("")}</tr>`).join("") : `<tr><td>No records</td></tr>`}</tbody></table>`;
  }).join("")}</body></html>`;
}
function csv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "No records";
  const keys = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    let s = typeof v === "object" ? JSON.stringify(v) : String(v ?? "");
    if (/^[=+@-]/.test(s)) s = "'" + s;
    return '"' + s.replaceAll('"', '""') + '"';
  };
  return [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((row) => row.map(cell).join(","))
    .join("\r\n");
}
function parseCsvRecords(text: string): Record<string, string>[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];
  const parseLine = (line: string) => {
    const cells: string[] = [];
    let cell = "", quoted = false;
    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      if (char === '"' && line[index + 1] === '"') { cell += '"'; index += 1; }
      else if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) { cells.push(cell.trim()); cell = ""; }
      else cell += char;
    }
    cells.push(cell.trim());
    return cells;
  };
  const headers = parseLine(lines[0]).map((header) => header.toLowerCase().replaceAll(/[^a-z0-9]+/g, "_"));
  return lines.slice(1).map((line) => {
    const cells = parseLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, cells[index] || ""]));
  });
}
export default function WarehouseDashboard({ initialPage = "Dashboard" }: { initialPage?: string }) {
  const [active, setActive] = useState(initialPage),
    [sidebarCollapsed, setSidebarCollapsed] = useState(false),
    [state, setState] = useState<PublicState | null>(null),
    [user, setUser] = useState<Session | null>(null),
    [query, setQuery] = useState(""),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [warehouseScope, setWarehouseScope] = useState(() => {
      if (typeof window === "undefined") return "ALL";
      return window.localStorage.getItem("wms-workspace-scope") || "ALL";
    }),
    [scopePickerOpen, setScopePickerOpen] = useState(false),
    [inventoryStatus, setInventoryStatus] = useState("All stock"),
    [inventoryProduct, setInventoryProduct] = useState("ALL"),
    [inventoryLocation, setInventoryLocation] = useState("ALL"),
    [inventoryExpandedLot, setInventoryExpandedLot] = useState<string | null>(null),
    [eslPreviewDevice, setEslPreviewDevice] = useState<NonNullable<PublicState["eslDevices"]>[number] | null>(null),
    [posSearch, setPosSearch] = useState(""),
    [posTerminalId, setPosTerminalId] = useState(""),
    [posPaymentMethod, setPosPaymentMethod] = useState("Cash"),
    [posCart, setPosCart] = useState<Record<string, number>>({});
  const [modal, setModal] = useState<{
      title: string;
      type: string;
      fields: Field[];
      extra?: Record<string, unknown>;
    } | null>(null),
    [documentOrder, setDocumentOrder] = useState<Order | null>(null),
    [purchaseOrderDocument, setPurchaseOrderDocument] = useState<State["purchaseOrders"][number] | null>(null),
    [salesOrderDocument, setSalesOrderDocument] = useState<Order | null>(null),
    [orderLines, setOrderLines] = useState<OrderLineDraft[]>([{ product: "", qty: "1" }]),
    [orderView, setOrderView] = useState<"sales" | "purchase">("sales"),
    [purchaseOrderLines, setPurchaseOrderLines] = useState<PurchaseOrderLineDraft[]>([{ product: "", qty: "1" }]),
    [transferLines, setTransferLines] = useState<OrderLineDraft[]>([{ product: "", qty: "1" }]),
    [transferReceiveLines, setTransferReceiveLines] = useState<OrderLineDraft[]>([{ product: "", qty: "0" }]),
    [orderWarehouse, setOrderWarehouse] = useState(() => warehouseScope === "ALL" ? "" : warehouseScope),
    [reconcileBarcode, setReconcileBarcode] = useState(""),
    [reconcileProductId, setReconcileProductId] = useState(""),
    [reconcileBatch, setReconcileBatch] = useState(""),
    [reconcileReceived, setReconcileReceived] = useState(""),
    [reconcileDamaged, setReconcileDamaged] = useState("0"),
    [reconcileManufacturingDate, setReconcileManufacturingDate] = useState(""),
    [reconcileExpiry, setReconcileExpiry] = useState(""),
    [reconcilePending, setReconcilePending] = useState<ReconciliationLine[]>([]),
    [editingBatchIndex, setEditingBatchIndex] = useState<number | null>(null),
    [reconcileSupplier, setReconcileSupplier] = useState(""),
    [reconcilePurchaseOrder, setReconcilePurchaseOrder] = useState(""),
    [reconcilePoChecked, setReconcilePoChecked] = useState<string[]>([]),
    [reconcileReference, setReconcileReference] = useState(""),
    [reconcileNote, setReconcileNote] = useState(""),
    [reconcileWarehouse, setReconcileWarehouse] = useState(() => warehouseScope === "ALL" ? "" : warehouseScope),
    [reconcileError, setReconcileError] = useState(""),
    [reconcileDateEdited, setReconcileDateEdited] = useState(false),
    [manualProductId, setManualProductId] = useState(""),
    [manualProductSearch, setManualProductSearch] = useState(""),
    [manualBatch, setManualBatch] = useState(""),
    [manualManufacturingDate, setManualManufacturingDate] = useState(""),
    [manualExpiry, setManualExpiry] = useState(""),
    [manualReceived, setManualReceived] = useState(""),
    [manualDamaged, setManualDamaged] = useState("0"),
    [manualError, setManualError] = useState(""),
    [pendingPlacementLotId, setPendingPlacementLotId] = useState<string | null>(null),
    [notificationView, setNotificationView] = useState<"closed" | "popover" | "full">("closed"),
    [notificationFilter, setNotificationFilter] = useState("All"),
    [navGroupsOpen, setNavGroupsOpen] = useState<Record<string, boolean>>({ Operations: true, Fulfilment: true, Workspace: true });
  const scannerBuffer = useRef<ScannerBuffer>({ text: "", lastAt: null, fast: true });
  const commitCurrentRef = useRef<() => void>(() => undefined);
  const lookupBarcodeRef = useRef<(barcode: string) => void>(() => undefined);
  const editableScanSnapshot = useRef<string | null>(null);
  const notificationRef = useRef<HTMLElement | null>(null);
  const productImportRef = useRef<HTMLInputElement | null>(null);
  const stockImportRef = useRef<HTMLInputElement | null>(null);
  const [receivingMode, setReceivingMode] = useState<"scan" | "manual">("scan"),
    [soundMuted, setSoundMuted] = useState(false),
    [receivingStarted, setReceivingStarted] = useState(false),
    [draftNotice, setDraftNotice] = useState("");
  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/wms");
      if (res.ok) {
        const data = await res.json();
        setState(data.state);
        setUser(data.user);
      } else if (res.status === 401) {
        setState(null);
        setUser(null);
      } else throw Error("Could not load warehouse");
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (notificationView !== "popover") return;
    const closeOnOutsidePointer = (event: PointerEvent) => {
      const target = event.target;
      if (target instanceof Node && !notificationRef.current?.contains(target)) setNotificationView("closed");
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [notificationView]);
  useEffect(() => {
    if (!state) return;
    const valid = warehouseScope === "ALL" || state.warehouses.some((warehouse) => warehouse.id === warehouseScope);
    if (!valid) setWarehouseScope("ALL");
  }, [state, warehouseScope]);
  useEffect(() => {
    if (!state?.posTerminals?.length) return;
    if (!state.posTerminals.some((terminal) => terminal.id === posTerminalId)) setPosTerminalId(state.posTerminals[0].id);
  }, [state, posTerminalId]);
  useEffect(() => {
    if (!state || warehouseScope === "ALL" || !state.warehouses.some((warehouse) => warehouse.id === warehouseScope)) return;
    setOrderWarehouse(warehouseScope);
    setReconcileWarehouse(warehouseScope);
  }, [state, warehouseScope]);
  useEffect(() => {
    if (typeof window !== "undefined") window.localStorage.setItem("wms-workspace-scope", warehouseScope);
  }, [warehouseScope]);

  useEffect(() => {
    if (!scopePickerOpen) return;
    const closeScopePicker = (event: MouseEvent) => {
      if (event.target instanceof Element && !event.target.closest(".topbar-scope-picker")) setScopePickerOpen(false);
    };
    document.addEventListener("mousedown", closeScopePicker);
    return () => document.removeEventListener("mousedown", closeScopePicker);
  }, [scopePickerOpen]);
  useEffect(() => {
    if (!modal && !documentOrder && !purchaseOrderDocument && !salesOrderDocument) return;
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.querySelector('[role="dialog"]');
    const focusable = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,textarea,[tabindex="0"]',
        ) || [],
      );
    focusable()[0]?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setModal(null);
        setDocumentOrder(null);
        setPurchaseOrderDocument(null);
        setSalesOrderDocument(null);
      }
      if (e.key === "Tab") {
        const items = focusable(),
          first = items[0],
          last = items.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", handler);
    return () => {
      document.removeEventListener("keydown", handler);
      previous?.focus();
    };
  }, [modal, documentOrder, purchaseOrderDocument, salesOrderDocument]);
  useEffect(() => {
    if (active !== "Receiving" || modal) return;
    const handler = (event: KeyboardEvent) => {
      const editable = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || (event.target instanceof HTMLElement && event.target.isContentEditable);
      if (editable && event.target instanceof HTMLInputElement && event.key.length === 1 && editableScanSnapshot.current === null) editableScanSnapshot.current = event.target.value;
      const result = scannerKey(scannerBuffer.current, event.key, performance.now());
      scannerBuffer.current = result.buffer;
      if (!result.handled) return;
      if (result.barcode) {
        event.preventDefault();
        if (editable && editableScanSnapshot.current !== null && event.target instanceof HTMLInputElement) {
          if (event.target.dataset.receivingField === "quantity") setReconcileReceived(editableScanSnapshot.current);
          if (event.target.dataset.receivingField === "batch") setReconcileBatch(editableScanSnapshot.current);
        }
        editableScanSnapshot.current = null;
        commitCurrentRef.current();
        setReceivingMode("scan");
        setReconcileBarcode(result.barcode);
        lookupBarcodeRef.current(result.barcode);
      } else if (!editable) {
        event.preventDefault();
      }
      if (event.key === "Enter" && !result.barcode) editableScanSnapshot.current = null;
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [active, modal]);
  useEffect(() => {
    if (!state || active !== "Receiving") return;
    if (reconcileWarehouse) return;
    let remembered = "";
    try { remembered = window.localStorage.getItem("stockroom.lastReceivingWarehouse") || ""; } catch { /* blocked storage */ }
    const next = state.warehouses.some((w) => w.id === warehouseScope)
      ? warehouseScope
      : state.warehouses.some((w) => w.id === remembered)
        ? remembered
        : state.warehouses.length === 1 ? state.warehouses[0].id : "";
    if (next) setReconcileWarehouse(next);
  }, [state, active, reconcileWarehouse, warehouseScope]);
  const isValidReceivingLine = (value: unknown): value is ReconciliationLine => {
    if (!value || typeof value !== "object") return false;
    const line = value as Partial<ReconciliationLine>;
    return typeof line.product === "string" && typeof line.barcode === "string" && typeof line.batch === "string" && typeof line.manufacturingDate === "string" && typeof line.expiry === "string" && Number.isSafeInteger(line.received) && Number.isSafeInteger(line.damaged) && Number.isSafeInteger(line.accepted) && typeof line.warehouse === "string";
  };
  useEffect(() => {
    if (!state || active !== "Receiving" || !reconcileWarehouse) return;
    try { window.localStorage.setItem("stockroom.lastReceivingWarehouse", reconcileWarehouse); } catch { /* blocked storage */ }
    const restored = readReceivingDraft<ReconciliationLine>(window.localStorage, reconcileWarehouse, isValidReceivingLine);
    if (reconcilePending.length === 0 && restored.lines.length) {
      setReconcilePending(restored.lines.map((line) => ({ ...line, datesDefault: false, editedManufacturingDate: true, editedExpiry: true })));
      setDraftNotice(restored.dropped ? `Restored draft; dropped ${restored.dropped} invalid line${restored.dropped === 1 ? "" : "s"}.` : "Restore unsaved list?");
    }
  }, [state, active, reconcileWarehouse]);
  useEffect(() => {
    if (active === "Receiving" && reconcileWarehouse && reconcilePending.length) writeReceivingDraft(window.localStorage, reconcileWarehouse, reconcilePending);
  }, [active, reconcileWarehouse, reconcilePending]);
  async function action(c: Command, finish = true, onFailure?: (message: string) => void, onSuccess?: (result: { detail?: string }) => void) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/wms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(c),
      });
      const result = await res.json();
      if (!res.ok) throw Error(result.error);
      if (c.type === "logout") {
        setState(null);
        setUser(null);
        window.location.assign("/dashboard?register=1");
      } else {
        setState(result.state);
        setUser(result.user);
      }
      if (finish) setModal(null);
      onSuccess?.(result);
      if (c.type === "receiveReconciliation") playReceivingTone("success", soundMuted);
      if ((c.type === "putaway" || c.type === "putawayRow") &&
        !result.state.lots.some((lot: State["lots"][number]) => lot.id === c.lot && lot.location === "RECEIVING" && lot.qty > 0))
        setPendingPlacementLotId(null);
      setMessage(
        c.type === "logout" ? "Signed out" : "Saved successfully",
      );
      setTimeout(() => setMessage(""), 3500);
      return true;
    } catch (e) {
      if (c.type === "receiveReconciliation") playReceivingTone("error", soundMuted);
      const message = e instanceof Error ? e.message : "Request failed";
      setError(message);
      onFailure?.(message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  function open(
    title: string,
    type: string,
    fields: Field[],
    extra?: Record<string, unknown>,
  ) {
    setError("");
    setModal({ title, type, fields, extra });
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!modal) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    let payload: unknown;
    try {
      if (data.payload) payload = JSON.parse(String(data.payload));
    } catch {
      setError("Payload is not valid JSON");
      return;
    }
    if (modal.extra?.purchaseOrder === "create") {
      const lines = purchaseOrderLines.filter((line) => line.product && line.qty);
      if (!lines.length) { setError("Add at least one purchase-order item"); return; }
      if (new Set(lines.map((line) => line.product)).size !== lines.length) { setError("Each purchase-order item may appear only once"); return; }
      if (lines.some((line) => !Number.isSafeInteger(Number(line.qty)) || Number(line.qty) < 1)) { setError("Purchase-order quantities must be positive whole numbers"); return; }
      action({ type: "purchaseOrder", action: "create", ...data, lines: JSON.stringify(lines.map((line) => ({ product: line.product, qty: Number(line.qty) }))) });
      return;
    }
    if (modal.extra?.multiProduct === "order") {
      if (!orderWarehouse) { setError("Choose a warehouse first"); return; }
      const lines = orderLines.filter((line) => line.product && line.qty);
      if (!lines.length) { setError("Add at least one order product"); return; }
      const availability = productAvailability(s, orderWarehouse);
      if (lines.some((line) => !Number.isSafeInteger(Number(line.qty)) || Number(line.qty) < 1 || !availability.get(line.product) || Number(line.qty) > availability.get(line.product)!.available)) {
        setError("Each order quantity must be a whole number within the selected warehouse availability"); return;
      }
      action({ type: "order", ...data, lines: JSON.stringify(lines.map((line) => ({ product: line.product, qty: Number(line.qty) }))) });
      return;
    }
    if (modal.extra?.multiProduct === "transfer") {
      const lines = transferLines.filter((line) => line.product && line.qty);
      if (!lines.length) { setError("Add at least one transfer product"); return; }
      action({ type: "transfer", ...data, lines: JSON.stringify(lines.map((line) => ({ product: line.product, qty: Number(line.qty) }))) });
      return;
    }
    if (modal.extra?.multiProduct === "transferWarehouse") {
      const lines = transferLines.filter((line) => line.product && line.qty);
      if (!lines.length) { setError("Add at least one transfer product"); return; }
      action({ type: "transfer", ...data, lines: JSON.stringify(lines.map((line) => ({ product: line.product, qty: Number(line.qty) }))) });
      return;
    }
    if (modal.extra?.multiProduct === "transferReceive") {
      const lines = transferReceiveLines.filter((line) => line.product && line.qty !== "");
      action({ type: "transfer", ...data, received: JSON.stringify(lines.map((line) => ({ product: line.product, qty: Number(line.qty) }))) });
      return;
    }
    action({
      type: modal.type,
      ...data,
      ...modal.extra,
      ...(payload ? { payload } : {}),
    });
  }
  if (loading)
    return (
      <div className="login-page">
        <div className="panel login-card">Loading Dataspan WMS…</div>
      </div>
    );
  if (!state || !user)
    return (
      <div className="login-page">
        <div className="panel login-card">
          <h1>Unable to load Dataspan WMS</h1>
          <p className="error" role="alert">{error || "The warehouse data could not be loaded."}</p>
          <button className="primary-button" type="button" onClick={refresh}>Retry</button>
        </div>
      </div>
    );
  const s = state;
  const storageTotals = warehouseStorageTotals(s, warehouseScope);
  const scannedProductionProduct = s.products.find((p) => p.barcode === reconcileBarcode);
  const scannedSampleProduct = s.sampleProducts.find((p) => p.barcode === reconcileBarcode);
  const scannedProduct = scannedProductionProduct || scannedSampleProduct;
  const scannedBatches = scannedProductionProduct
    ? [...s.receipts.filter((r) => r.product === scannedProductionProduct.id && recordWarehouse(s, r) === reconcileWarehouse).map((r) => ({ batch: r.batch, manufacturingDate: r.manufacturingDate || "", expiry: r.expiry, warehouse: recordWarehouse(s, r) })), ...s.lots.filter((l) => l.product === scannedProductionProduct.id && lotWarehouse(s, l) === reconcileWarehouse).map((l) => ({ batch: l.batch, manufacturingDate: "", expiry: l.expiry, warehouse: lotWarehouse(s, l) }))].filter((row, index, rows) => rows.findIndex((other) => other.batch === row.batch && other.expiry === row.expiry) === index)
    : scannedSampleProduct?.batch ? [{ batch: scannedSampleProduct.batch, manufacturingDate: scannedSampleProduct.manufacturingDate || "", expiry: scannedSampleProduct.expiry || "", warehouse: scannedSampleProduct.warehouse || reconcileWarehouse }] : [];
  const selectedBatch = scannedBatches.find((row) => row.batch === reconcileBatch);
  const usableScannedBatches = scannedBatches.filter((row) => row.expiry && row.expiry >= today());
  const globalShelfLifeDays = s.settings?.receivingDefaultShelfLifeDays ?? DEFAULT_GLOBAL_SHELF_LIFE_DAYS;
  const manualProduct = s.products.find((item) => item.id === manualProductId);
  const manualBatches = manualProduct ? [...s.receipts.filter((r) => r.product === manualProduct.id && recordWarehouse(s, r) === reconcileWarehouse).map((r) => ({ batch: r.batch, expiry: r.expiry, manufacturingDate: r.manufacturingDate || "" })), ...s.lots.filter((l) => l.product === manualProduct.id && lotWarehouse(s, l) === reconcileWarehouse).map((l) => ({ batch: l.batch, expiry: l.expiry, manufacturingDate: "" }))].filter((row, index, rows) => rows.findIndex((other) => other.batch === row.batch) === index) : [];
  const usableManualBatches = manualBatches.filter((row) => row.expiry >= today());
  const manualSelectedBatch = manualBatches.find((row) => row.batch === manualBatch);
  const batchStockNote = (product: string, batch: string, warehouse: string, incoming: number) => {
    const stock = s.lots.filter((lot) => lot.product === product && lot.batch === batch && lotWarehouse(s, lot) === warehouse && lot.expiry >= today())
      .reduce((sum, lot) => sum + lot.qty, 0);
    if (!stock) return "";
    const name = s.warehouses.find((item) => item.id === warehouse)?.name || warehouse;
    return `Batch exists in ${name}: ${stock} in stock. This adds ${incoming}.`;
  };
  const defaultDateCount = reconcilePending.filter((line) => line.datesDefault && !line.editedManufacturingDate && !line.editedExpiry).length;
  const requiresExpiry = (productId: string) => s.products.find((product) => product.id === productId)?.expiryTracking !== false;
  const validatePendingLine = (line: ReconciliationLine) => validateReceivingLine(
    line,
    today(),
    s.products.find((product) => product.id === line.product)?.name || line.product,
    requiresExpiry(line.product),
  );
  const lookupBarcode = (barcode: string) => {
    const production = s.products.find((p) => p.barcode === barcode);
    const sample = s.sampleProducts.find((p) => p.barcode === barcode);
    const match = production || sample;
    setReconcileBarcode(barcode);
    setReconcileError("");
    if (!match) { setReconcileProductId(""); setReconcileBatch(""); setReconcileManufacturingDate(""); setReconcileExpiry(""); setReconcileReceived(""); return; }
    setReconcileProductId(match.id);
    setReconcileReceived("1");
    const batches = production ? [...s.receipts.filter((r) => r.product === production.id && recordWarehouse(s, r) === reconcileWarehouse).map((r) => ({ batch: r.batch, manufacturingDate: r.manufacturingDate || "", expiry: r.expiry, warehouse: recordWarehouse(s, r) })), ...s.lots.filter((l) => l.product === production.id && lotWarehouse(s, l) === reconcileWarehouse).map((l) => ({ batch: l.batch, manufacturingDate: "", expiry: l.expiry, warehouse: lotWarehouse(s, l) }))].filter((row, index, rows) => rows.findIndex((other) => other.batch === row.batch && other.expiry === row.expiry) === index) : [];
    const usable = batches.filter((row) => row.expiry && row.expiry >= today());
    const batch = production && usable.length === 1 ? usable[0] : sample?.batch ? { batch: sample.batch, manufacturingDate: sample.manufacturingDate || "", expiry: sample.expiry || "", warehouse: sample.warehouse || reconcileWarehouse } : undefined;
    setReconcileBatch("");
    const resolved = production && production.expiryTracking === false ? { manufacturingDate: "", expiry: "" } : production ? resolveReceivingDates(production, globalShelfLifeDays) : { manufacturingDate: "", expiry: "" };
    setReconcileManufacturingDate(resolved.manufacturingDate);
    setReconcileExpiry(resolved.expiry);
    setReconcileDateEdited(false);
    if (batch?.warehouse) setReconcileWarehouse(batch.warehouse);
  };
  lookupBarcodeRef.current = lookupBarcode;
  const addReconciliationLine = () => {
    setReconcileError("");
    if (!reconcileWarehouse) { setReconcileError("Choose a receiving warehouse before adding items."); playReceivingTone("error", soundMuted); return; }
    if (!scannedProduct) { setReconcileError("Unknown barcode. Register the product before adding it."); playReceivingTone("error", soundMuted); return; }
    if (!scannedProductionProduct) { setReconcileError("This barcode is from the Sample Dataset. Register it in Product Master before confirming production inventory."); playReceivingTone("error", soundMuted); return; }
    const received = Number(reconcileReceived), damaged = Number(reconcileDamaged || 0);
    if (requiresExpiry(scannedProductionProduct.id) && !reconcileExpiry) { setReconcileError(`Enter the expiry date for ${scannedProductionProduct.name}.`); playReceivingTone("error", soundMuted); return; }
    if (!Number.isSafeInteger(received) || received < 1) { setReconcileError("Received quantity must be a positive whole number."); playReceivingTone("error", soundMuted); return; }
    if (!Number.isSafeInteger(damaged) || damaged < 0 || damaged > received) { setReconcileError("Damaged quantity must be non-negative and cannot exceed received quantity."); playReceivingTone("error", soundMuted); return; }
    try {
      const receivingWarehouse = reconcileWarehouse;
      const next = commitReceivingDraft(reconcilePending, { product: scannedProductionProduct.id, barcode: scannedProductionProduct.barcode, batch: reconcileBatch, manufacturingDate: reconcileManufacturingDate, expiry: reconcileExpiry, received, damaged, warehouse: receivingWarehouse, datesDefault: Boolean(reconcileManufacturingDate && reconcileExpiry) } as ReconciliationLine);
      setReconcilePending(next as ReconciliationLine[]);
    } catch (e) { setReconcileError(e instanceof Error ? e.message : "Could not add scan"); playReceivingTone("error", soundMuted); return; }
    playReceivingTone("success", soundMuted);
    setReconcileReceived(""); setReconcileDamaged("0"); setReconcileBatch("");
    setReconcileDateEdited(false);
  };
  commitCurrentRef.current = addReconciliationLine;
  const addManualLine = () => {
    setManualError("");
    if (!reconcileWarehouse) { setManualError("Choose a receiving warehouse before adding items."); playReceivingTone("error", soundMuted); return; }
    const product = s.products.find((item) => item.id === manualProductId);
    const received = Number(manualReceived), damaged = Number(manualDamaged || 0);
    if (!product) { setManualError("Select an existing product."); playReceivingTone("error", soundMuted); return; }
    if (requiresExpiry(product.id) && !manualExpiry) { setManualError(`Enter the expiry date for ${product.name}.`); playReceivingTone("error", soundMuted); return; }
    const finalExpiry = manualExpiry;
    if (!Number.isSafeInteger(received) || received < 1) { setManualError("Received quantity must be a positive whole number."); playReceivingTone("error", soundMuted); return; }
    if (!Number.isSafeInteger(damaged) || damaged < 0 || damaged > received) { setManualError("Damaged quantity must be non-negative and cannot exceed received quantity."); playReceivingTone("error", soundMuted); return; }
    const receivingWarehouse = reconcileWarehouse;
    setReconcilePending([...reconcilePending, { product: product.id, barcode: product.barcode, batch: manualBatch, manufacturingDate: manualManufacturingDate, expiry: finalExpiry, received, damaged, accepted: received - damaged, warehouse: receivingWarehouse, datesDefault: Boolean(manualManufacturingDate && finalExpiry) }]);
    playReceivingTone("success", soundMuted);
    setManualProductId(""); setManualProductSearch(""); setManualBatch(""); setManualManufacturingDate(""); setManualExpiry(""); setManualReceived(""); setManualDamaged("0");
  };
  const options = (rows: { id: string; name?: string }[]) =>
    naturalSort(rows, (x) => x.name || x.id).map((x) => ({
      value: x.id,
      label: `${x.id}${x.name ? " · " + x.name : ""}`,
    }));
  const selectManualProduct = (id: string) => {
    const product = s.products.find((item) => item.id === id);
    const rows = product ? [...s.receipts.filter((r) => r.product === product.id && recordWarehouse(s, r) === reconcileWarehouse).map((r) => ({ batch: r.batch, expiry: r.expiry, manufacturingDate: r.manufacturingDate || "" })), ...s.lots.filter((l) => l.product === product.id && lotWarehouse(s, l) === reconcileWarehouse).map((l) => ({ batch: l.batch, expiry: l.expiry, manufacturingDate: "" }))].filter((row, index, all) => all.findIndex((other) => other.batch === row.batch) === index).filter((row) => row.expiry >= today()) : [];
    const only = rows.length === 1 ? rows[0] : undefined;
    setManualProductId(id);
    setManualProductSearch(id);
    setManualBatch("");
    const resolved = product && product.expiryTracking === false ? { manufacturingDate: "", expiry: "" } : product ? resolveReceivingDates(product, globalShelfLifeDays) : { manufacturingDate: "", expiry: "" };
    setManualManufacturingDate(resolved.manufacturingDate);
    setManualExpiry(resolved.expiry);
    setManualError("");
  };
  const productField: Field = {
      key: "product",
      label: "Product",
      options: naturalSort(s.products, (p) => p.name).map((p) => ({ value: p.id, label: `${p.name} · ${p.id}` })),
    },
    qtyField: Field = { key: "qty", label: "Quantity", kind: "number" },
    reasonField: Field = { key: "reason", label: "Reason" },
    orderOptions = (statuses: string[]) =>
      s.orders
        .filter((o) => statuses.includes(o.status))
        .sort((a,b) => a.id.localeCompare(b.id, undefined, {numeric:true}))
        .map((o) => ({
          value: o.id,
          label: `${o.id} · ${o.customer} · ${o.status}`,
        }));
  const lotOptions = s.lots
    .filter((l) => l.qty > 0)
    .map((l) => ({
      value: l.id,
      label: `${l.id} · ${l.product} · ${l.location} · ${l.qty} units`,
    }));
  const destField: Field = {
    key: "destination",
    label: "Destination location / location barcode",
    options: options(s.locations),
  };
  const button = (label: string, type: string, fn: () => void) =>
    can(user.role, type) ? (
      <button className="secondary-button" onClick={fn}>
        {label}
      </button>
    ) : null;
  const editProduct = (p: PublicState["products"][number]) =>
    open(
      "Edit product",
      "updateMaster",
      [
        { key: "name", label: "Product name", value: p.name },
        { key: "category", label: "Category", value: p.category },
        { key: "barcode", label: "Barcode", value: p.barcode },
        {
          key: "minimum",
          label: "Low-stock threshold",
          kind: "number",
          value: String(p.minimum),
        },
        {
          key: "price",
          label: "Price (INR)",
          kind: "decimal",
          value: String(p.price),
        },
        {
          key: "promotion",
          label: "Promotion",
          optional: true,
          value: p.promotion,
        },
        { key: "imageUrl", label: "Product image URL", optional: true, value: p.imageUrl || "", hint: "Optional image shown in POS and product inventory." },
        { key: "defaultManufacturingDate", label: "Default production date", kind: "date", optional: true, value: p.defaultManufacturingDate || "" },
        { key: "defaultExpiry", label: "Default expiry", kind: "date", optional: true, value: p.defaultExpiry || "", hint: p.defaultExpiry && p.defaultExpiry < today() ? "This expiry has already passed" : undefined },
        { key: "defaultShelfLifeDays", label: "Default shelf life (days)", kind: "number", optional: true, value: p.defaultShelfLifeDays && p.defaultShelfLifeDays > 0 ? String(p.defaultShelfLifeDays) : "", hint: p.defaultShelfLifeDays === 0 ? "Set a value above 0 to set the expiry when receiving." : "Used to set the expiry when receiving." },
      ],
      { entity: "Product", id: p.id },
    );
  const updateProductPriceForm = (p: PublicState["products"][number]) =>
    open("Update inventory price", "updateProductPrice", [
      { ...productField, label: "Product to update", value: p.id },
      { key: "price", label: "New price (INR)", kind: "decimal", value: String(p.price) },
      { key: "promotion", label: "Promotion", optional: true, value: p.promotion, hint: "Leave blank to remove the current promotion." },
    ]);
  const updateLotTraceabilityForm = (lot: PublicState["lots"][number]) => {
    const product = s.products.find((item) => item.id === lot.product);
    open("Edit batch and expiry", "updateLotTraceability", [
      { key: "lot", label: "Stock lot", options: [{ value: lot.id, label: `${product?.name || lot.product} · ${lot.id}` }], value: lot.id },
      { key: "batch", label: "Batch number", value: lot.batch, hint: "Use the batch number printed on the product or supplier document." },
      { key: "expiry", label: "Expiry date", kind: "date", value: lot.expiry, hint: "Correcting this date immediately updates FEFO availability and expiry status." },
    ]);
  };
  const newProductForm = (initialBarcode = "") => open("Register new product", "master", [
    { key: "entity", label: "Entity", value: "Product" },
    { key: "id", label: "Unique product ID" },
    { key: "name", label: "Product name" },
    { key: "barcode", label: "Barcode", value: initialBarcode },
    { key: "category", label: "Category" },
    { key: "brand", label: "Brand", optional: true },
    { key: "unit", label: "Unit of measurement", value: "unit" },
    { key: "productType", label: "Product type", options: ["Perishable", "Non-perishable", "Serialized"].map((x) => ({ value: x, label: x })) },
    { key: "expiryTracking", label: "Expiry tracking", options: [{ value: "true", label: "Required" }, { value: "false", label: "Not required" }] },
    { key: "serialTracking", label: "Serial tracking", options: [{ value: "true", label: "Required" }, { value: "false", label: "Not required" }] },
    { key: "minimum", label: "Low-stock threshold", kind: "number", value: "0" },
    { key: "price", label: "Price (INR)", kind: "decimal", value: "0" },
    { key: "promotion", label: "Promotion", optional: true },
    { key: "imageUrl", label: "Product image URL", optional: true, hint: "Optional image shown in POS and product inventory." },
    { key: "defaultManufacturingDate", label: "Default production date", kind: "date", optional: true },
    { key: "defaultExpiry", label: "Default expiry", kind: "date", optional: true, hint: "This expiry has already passed" },
    { key: "defaultShelfLifeDays", label: "Default shelf life (days)", kind: "number", optional: true, hint: "When set, this takes priority over fixed dates." },
  ]);
  const receivingProductForm = (barcode: string) => open("Add item to product catalogue", "master", [
    { key: "entity", label: "Entity", value: "Product" },
    { key: "id", label: "SKU / item code" },
    { key: "name", label: "Item name" },
    { key: "barcode", label: "Barcode", value: barcode },
    { key: "category", label: "Category" },
    { key: "minimum", label: "Low-stock threshold", kind: "number", value: "0" },
    { key: "price", label: "Unit price (INR)", kind: "decimal", value: "0" },
    { key: "promotion", label: "Promotion", optional: true },
    { key: "productType", label: "Item type", options: ["Perishable", "Non-perishable", "Serialized"].map((value) => ({ value, label: value })) },
    { key: "expiryTracking", label: "Track expiry", options: [{ value: "true", label: "Yes, expiry date required" }, { value: "false", label: "No expiry tracking" }] },
  ]);
  const inventoryForm = (kind: string) =>
    open(
      `${kind} — request approval`,
      "request",
      [
        { key: "lot", label: "Stock lot", options: lotOptions },
        {
          ...qtyField,
          label:
            kind === "Cycle count"
              ? "Counted physical quantity"
              : kind === "Adjustment"
                ? "Quantity to remove"
                : qtyField.label,
        },
        ...(["Transfer", "Replenishment"].includes(kind) ? [destField] : []),
        reasonField,
      ],
      { kind },
    );
  const changeOrderWarehouse = (warehouse: string) => {
    if (orderLines.some((line) => line.product) && warehouse !== orderWarehouse &&
      !window.confirm("Changing warehouse will clear the order lines. Continue?")) return;
    if (warehouse !== orderWarehouse) setOrderLines([{ product: "", qty: "1" }]);
    setOrderWarehouse(warehouse);
  };
  const reserveForm = () =>
    (setOrderLines([{ product: "", qty: "1" }]), setOrderWarehouse(warehouseScope === "ALL" ? "" : warehouseScope), open("Create order and reserve stock", "order", [
      { key: "warehouse", label: "Warehouse", options: options(s.warehouses) },
      { key: "orderType", label: "Order type", options: ["Customer Order", "Personal Shop Order"].map((x) => ({ value: x, label: x })) },
      { key: "customer", label: "Customer (Customer Order only)", optional: true },
      { key: "shop", label: "Company shop (Personal Shop Order only)", options: options(s.stores), optional: true },
      { key: "shippingAddress", label: "Delivery address", optional: true },
      { key: "shippingCity", label: "City", optional: true },
      { key: "shippingPostalCode", label: "Postal code", optional: true },
      { key: "shippingPhone", label: "Customer phone", optional: true },
      { key: "shippingMethod", label: "Shipping method", optional: true },
    ], { multiProduct: "order" }));
  const purchaseOrderForm = () => (setPurchaseOrderLines([{ product: "", qty: "1" }]), open("Create purchase order", "purchaseOrder", [
    { key: "id", label: "Purchase order number", value: "PO-" + today().replaceAll("-", "") + "-" + String(s.purchaseOrders.length + 1).padStart(3, "0") },
    { key: "supplier", label: "Vendor", options: options(s.suppliers) },
    { key: "warehouse", label: "Receiving warehouse", options: options(s.warehouses) },
    { key: "invoiceReference", label: "Prepared invoice / vendor reference", optional: true },
    { key: "invoiceAmount", label: "Invoice amount (INR)", kind: "decimal", optional: true },
    { key: "invoiceTax", label: "Invoice tax (INR)", kind: "decimal", optional: true },
  ], { purchaseOrder: "create", multiProduct: "purchaseOrder" }));
  const createOrderChooser = () => open("Create order", "orderChooser", []);
  const openReceivingForPurchaseOrder = (purchaseOrder: State["purchaseOrders"][number]) => {
    setActive("Receiving");
    setReconcilePurchaseOrder(purchaseOrder.id);
    setReconcilePoChecked([]);
    setReconcileSupplier(purchaseOrder.supplier);
    setReconcileWarehouse(purchaseOrder.warehouse || s.warehouses[0]?.id || "");
    setReconcileReference(purchaseOrder.invoiceReference || "");
    setReceivingStarted(false);
    setReconcilePending([]);
    setReconcileBarcode("");
    setMessage(`Receiving opened for ${purchaseOrder.id}`);
  };
  const totals = warehouseTotals(s, warehouseScope),
    total = totals.physical,
    reserved = totals.reserved,
    free = totals.available,
    packed = totals.readyToShip,
    receivedBucket = totals.receiving,
    expiredBucket = totals.expired,
    quarantineBucket = s.returns.filter((r) => r.disposition === "Quarantine").reduce((n, r) => n + r.qty, 0),
    inTransitBucket = s.transfers.filter((t) => ["In Transit", "Dispatched"].includes(t.status)).reduce((n, t) => n + t.lines.reduce((sum, line) => sum + line.qty, 0), 0);
  const overviewTotals = warehouseTotals(s, "ALL");
  const overviewReceipts = s.receipts.length;
  const inScopeLot = (lot: (typeof s.lots)[number]) => warehouseScope === "ALL" || lotWarehouse(s, lot) === warehouseScope;
  const scopedReceipts = s.receipts.filter((receipt) => warehouseScope === "ALL" || receipt.warehouse === warehouseScope);
  const awaitingPutaway = s.lots.filter((lot) => inScopeLot(lot) && lot.location === "RECEIVING" && lot.qty > 0);
  const scopedOrders = s.orders.filter((order) => warehouseScope === "ALL" || order.allocations.some((allocation) => {
    const lot = s.lots.find((item) => item.id === allocation.lot);
    return lot ? inScopeLot(lot) : false;
  }));
  const scopeLabel = warehouseScope === "ALL"
    ? "All warehouses"
    : s.warehouses.find((warehouse) => warehouse.id === warehouseScope)?.name || warehouseScope;
  const notificationItems = [
    ...s.products.flatMap((product) => {
      const stock = s.lots.filter((lot) => lot.product === product.id && inScopeLot(lot)).reduce((n, lot) => n + available(lot), 0);
      if (stock >= product.minimum) return [];
      const outOfStock = stock <= 0;
      return [{
        id: `stock-${product.id}`,
        severity: outOfStock ? "critical" : "warning",
        category: "Inventory",
        title: outOfStock ? "Out of stock" : "Low stock",
        detail: `${product.name} (${product.id}) has ${Math.max(0, stock)} units available against a minimum of ${product.minimum}.`,
        context: scopeLabel,
        target: "Inventory",
        summary: `${outOfStock ? "Out of stock" : "Low available stock"}: ${product.name}`,
      }];
    }),
    ...s.lots.filter((lot) => inScopeLot(lot) && lot.qty > 0 && lot.expiry <= new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10)).map((lot) => {
      const expired = lot.expiry < today();
      const product = s.products.find((item) => item.id === lot.product);
      return {
        id: `expiry-${lot.id}`,
        severity: expired ? "critical" : "warning",
        category: "Expiry",
        title: expired ? "Expired inventory" : "Expiry approaching",
        detail: `${product?.name || lot.product} · batch ${lot.batch} · ${lot.qty} units`,
        context: `Expires ${lot.expiry} · ${lotWarehouse(s, lot)}`,
        target: "Inventory",
        summary: `${expired ? "Expired" : "Expiring soon"}: ${lot.id} (${lot.batch})`,
      };
    }),
    ...s.receipts.filter((receipt) => (warehouseScope === "ALL" || receipt.warehouse === warehouseScope) && (receipt.received < receipt.expected || receipt.damaged || receipt.status === "Quality hold")).map((receipt) => ({
      id: `receipt-${receipt.id}`,
      severity: "warning",
      category: "Receiving",
      title: "Receiving exception",
      detail: `${receipt.id} · ${receipt.received}/${receipt.expected} units accepted${receipt.damaged ? ` · ${receipt.damaged} damaged` : ""}`,
      context: `${recordWarehouse(s, receipt)} · Requires review before putaway`,
      target: "Receiving",
      summary: `Receiving exception: ${receipt.id}`,
    })),
    ...s.orders.filter((order) => scopedOrders.includes(order) && ((order.status === "Picked" && order.picked < order.qty) || order.status === "Short picked" || order.delivery === "Delivery exception")).map((order) => ({
      id: `order-${order.id}`,
      severity: "warning",
      category: "Fulfilment",
      title: "Order needs attention",
      detail: `${order.id} · ${order.customer} · ${order.status}`,
      context: `${order.picked}/${order.qty} picked · ${order.warehouse || scopeLabel}`,
      target: "Order",
      summary: `Order exception: ${order.id}`,
    })),
    ...s.syncs.filter((sync) => sync.status === "Failed").map((sync) => ({
      id: `sync-${sync.system}-${sync.key}`,
      severity: "critical",
      category: "System",
      title: "Integration failed",
      detail: `${sync.system} · ${sync.key}`,
      context: "Review connection status and retry the sync",
      target: "Dashboard",
      summary: `Integration failed: ${sync.system} / ${sync.key}`,
    })),
  ];
  const alerts = notificationItems.map((item) => item.summary);
  const notificationGroups = [
    {
      id: "stock-critical",
      tone: "red",
      label: "Out of stock",
      count: notificationItems.filter((item) => item.title === "Out of stock" || item.title === "Expired inventory").length,
      detail: "Products or lots unavailable for allocation",
    },
    {
      id: "expiry-watch",
      tone: "amber",
      label: "Expiry watch",
      count: notificationItems.filter((item) => item.category === "Expiry" && item.title !== "Expired inventory").length,
      detail: "Lots approaching their expiry window",
    },
    {
      id: "stock-watch",
      tone: "amber",
      label: "Low stock",
      count: notificationItems.filter((item) => item.title === "Low stock").length,
      detail: "Products below their minimum level",
    },
    {
      id: "operations",
      tone: notificationItems.some((item) => !["Inventory", "Expiry"].includes(item.category)) ? "amber" : "green",
      label: "Other operations",
      count: notificationItems.filter((item) => !["Inventory", "Expiry"].includes(item.category)).length,
      detail: notificationItems.some((item) => !["Inventory", "Expiry"].includes(item.category)) ? "Receiving, fulfilment, or system review needed" : "Receiving and fulfilment checks are clear",
    },
  ];
  const notificationItemGroup = (item: (typeof notificationItems)[number]) =>
    item.title === "Out of stock" || item.title === "Expired inventory"
      ? "Out of stock"
      : item.title === "Low stock"
        ? "Low stock"
        : item.category === "Expiry"
          ? "Expiry watch"
          : "Other operations";
  const visibleNotificationItems = notificationFilter === "All"
    ? notificationItems
    : notificationItems.filter((item) => notificationItemGroup(item) === notificationFilter);
  const filtered = <T,>(rows: T[]) =>
    rows.filter((x) =>
      JSON.stringify(x).toLowerCase().includes(query.toLowerCase()),
    );
  const inventoryProducts = s.products
    .filter((product) => s.lots.some((lot) => lot.product === product.id && inScopeLot(lot)))
    .sort((a, b) => a.name.localeCompare(b.name));
  const inventoryLocations = Array.from(new Set(
    s.lots.filter(inScopeLot).map((lot) => lot.location),
  )).sort((a, b) => a.localeCompare(b));
  const inventorySearch = query.trim().toLowerCase();
  const inventoryStatusFor = (lot: (typeof s.lots)[number]) =>
    lot.expiry < today()
      ? "Expired"
      : lot.location === "RECEIVING"
        ? "Awaiting put away"
        : lot.reserved > 0
          ? "Reserved"
          : "Stored";
  const inventoryVendorFor = (lot: (typeof s.lots)[number]) => {
    const receipt = s.receipts.find((item) => item.id === lot.receiptId)
      || s.receipts.find((item) => item.product === lot.product && item.batch === lot.batch);
    const supplier = receipt?.supplier ? s.suppliers.find((item) => item.id === receipt.supplier) : undefined;
    return { id: receipt?.supplier || "Unspecified", name: supplier?.name || receipt?.supplier || "Unspecified" };
  };
  const inventoryFilteredLots = s.lots
    .filter((lot) => lot.qty > 0 && inScopeLot(lot))
    .filter((lot) => inventoryProduct === "ALL" || lot.product === inventoryProduct)
    .filter((lot) => inventoryLocation === "ALL" || lot.location === inventoryLocation)
    .filter((lot) => inventoryStatus === "All stock" || inventoryStatusFor(lot) === inventoryStatus)
    .filter((lot) => {
      if (!inventorySearch) return true;
      const product = s.products.find((item) => item.id === lot.product);
      const warehouse = lotWarehouse(s, lot);
      const vendor = inventoryVendorFor(lot);
      return [lot.id, lot.product, lot.batch, lot.expiry, lot.location, product?.name, warehouse, vendor.id, vendor.name]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(inventorySearch);
    });
  const expandedInventoryLot = inventoryFilteredLots.find((lot) => lot.id === inventoryExpandedLot);
  const lotTable = (
    <>
      <Table
        hideSearch
        headers={[
          "Product / SKU",
          "Price",
          "Vendor",
          "Lot / batch",
          "Warehouse / location",
          "Stock position",
          "Expiry",
          "Status",
          "Details",
        ]}
        rows={inventoryFilteredLots.map((l) => {
        const product = s.products.find((item) => item.id === l.product);
        const warehouse = lotWarehouse(s, l);
        const vendor = inventoryVendorFor(l);
        const status = inventoryStatusFor(l);
        return [
        <>
          <strong>{product?.name || l.product}</strong>
          <br />
          <span className="inventory-secondary-text">{l.product}</span>
        </>,
        <div className="inventory-price-cell">
          <strong>₹{(product?.price || 0).toLocaleString("en-IN")}</strong>
          <span>{product?.promotion || "No promotion"}</span>
        </div>,
        <>
          <strong>{vendor.name}</strong>
          <br />
          <span className="inventory-secondary-text">{vendor.id}</span>
        </>,
        <>
          <strong>{l.id}</strong>
          <br />
          <span className="inventory-secondary-text">{l.batch}</span>
        </>,
        <>
          <strong>{warehouse}</strong>
          <br />
          <span className="inventory-secondary-text">{l.location}</span>
        </>,
        <div className="inventory-stock-position">
          <strong>{l.qty.toLocaleString()} units</strong>
          <span>{available(l).toLocaleString()} available · {l.reserved.toLocaleString()} reserved</span>
        </div>,
        <span className={status === "Expired" ? "inventory-expiry expired" : "inventory-expiry"}>{l.expiry}</span>,
        <div className="inline-actions">
          <span className={`status ${dashboardStatusTone(status)}`}>{status}</span>
          {l.expiry < today() && l.qty > 0 && can(user.role, "quarantine") &&
            <button className="row-link" onClick={() => {
              if (window.confirm(`Move lot ${l.id} (${l.qty} units) to quarantine?`))
                void action({ type: "quarantineLot", lot: l.id });
            }}>Move to quarantine</button>}
        </div>,
        <div className="inventory-detail-cell inventory-row-actions">
          {can(user.role, "master") && <button className="secondary-button inventory-row-action" type="button" title="Edit batch & expiry" aria-label="Edit batch & expiry" onClick={() => updateLotTraceabilityForm(l)}><Pencil size={16} /></button>}
          {product && can(user.role, "master") && <button className="secondary-button inventory-row-action" type="button" title="Edit price" aria-label="Edit price" onClick={() => updateProductPriceForm(product)}><Pencil size={16} /></button>}
          <button className="inventory-detail-button inventory-row-action" type="button" title="View" aria-label="View" onClick={() => setInventoryExpandedLot(l.id)} aria-haspopup="dialog">
            <Eye size={16} />
          </button>
        </div>,
      ];
        })}
      />
      {expandedInventoryLot && (() => {
        const product = s.products.find((item) => item.id === expandedInventoryLot.product);
        const warehouse = lotWarehouse(s, expandedInventoryLot);
        const vendor = inventoryVendorFor(expandedInventoryLot);
        const status = inventoryStatusFor(expandedInventoryLot);
        const detailRows = [
          ["Product", product?.name || expandedInventoryLot.product, `${product?.category || "Uncategorised"} · ${product?.unit || "unit"}`],
          ["Price", `₹${(product?.price || 0).toLocaleString("en-IN")}`, product?.promotion || "No promotion"],
          ["Vendor", vendor.name, vendor.id],
          ["SKU", expandedInventoryLot.product, "Product identifier"],
          ["Lot / batch", expandedInventoryLot.id, expandedInventoryLot.batch],
          ["Traceability", expandedInventoryLot.batch, expandedInventoryLot.receiptId ? `Receipt ${expandedInventoryLot.receiptId}` : "No receipt reference"],
          ["Warehouse path", warehouse, expandedInventoryLot.location],
          ["Stock position", `${expandedInventoryLot.qty.toLocaleString()} units`, `${available(expandedInventoryLot).toLocaleString()} available · ${expandedInventoryLot.reserved.toLocaleString()} reserved`],
          ["Expiry", expandedInventoryLot.expiry, status],
          ["Next action", status === "Expired" ? "Quarantine" : status === "Awaiting put away" ? "Put away" : "FEFO eligible", status === "Expired" ? "Excluded from availability" : `Expiry ${expandedInventoryLot.expiry}`],
        ];
        return (
          <div className="inventory-detail-backdrop" onClick={() => setInventoryExpandedLot(null)}>
            <section className="inventory-detail-modal" role="dialog" aria-modal="true" aria-labelledby="inventory-detail-title" onClick={(event) => event.stopPropagation()}>
              <div className="inventory-detail-modal-heading">
                <div>
                  <span>Inventory lot details</span>
                  <h3 id="inventory-detail-title">{product?.name || expandedInventoryLot.product}</h3>
                  <p>{expandedInventoryLot.id} · {expandedInventoryLot.batch}</p>
                </div>
                <button className="inventory-detail-close" aria-label="Close lot details" onClick={() => setInventoryExpandedLot(null)}><X size={17} /></button>
              </div>
              <div className="inventory-detail-table-wrap">
                <table className="inventory-detail-table">
                  <tbody>{detailRows.map(([label, value, note]) => <tr key={label}><th scope="row">{label}</th><td><strong>{value}</strong><small>{note}</small></td></tr>)}</tbody>
                </table>
              </div>
            </section>
          </div>
        );
      })()}
    </>
  );
  const orderTable = (statuses?: string[], dashboardStatus = false) => (
    <Table
      headers={[
        "Order / Customer",
        "Warehouse",
        "Product",
        "Ordered / Picked",
        "Status",
        "Picker",
        "Actions",
      ]}
      rows={filtered(
        s.orders.filter((o) => !statuses || statuses.includes(o.status)),
      ).map((o) => [
        <>
          <strong>{o.id}</strong>
          <br />
          {o.customer}
        </>,
        o.warehouse ? s.warehouses.find((warehouse) => warehouse.id === o.warehouse)?.name || o.warehouse : "Legacy",
        o.product,
        `${o.qty} / ${o.picked}`,
        <span className={dashboardStatus ? `status ${dashboardStatusTone(o.status)}` : "status healthy"}>{o.status}</span>,
        o.assignee || "Unassigned",
        <div className="inline-actions order-row-actions">
          <button
            className="order-row-action"
            type="button"
            title="Sales Order"
            aria-label="Sales Order"
            onClick={() => setSalesOrderDocument(o)}
          >
            <FileText size={16} />
          </button>
          {["Reserved", "Picked", "Packing", "Packed"].includes(o.status) && can(user.role, "cancel") ? (
            <button
              className="order-row-action"
              type="button"
              title="Cancel"
              aria-label="Cancel"
              onClick={() =>
                open("Cancel and release reservation", "cancel", [reasonField], {
                  order: o.id,
                })
              }
            >
              <X size={16} />
            </button>
          ) : (
            <span className="order-row-action-spacer" aria-hidden="true" />
          )}
        </div>,
      ])}
    />
  );
  const purchaseOrderTable = (
    <Table
      headers={["Purchase order / vendor", "Warehouse", "Inventory item", "Ordered / received", "Status", "Actions"]}
      rows={filtered(s.purchaseOrders).map((purchaseOrder) => {
        const poLines = purchaseOrder.lines?.length ? purchaseOrder.lines : [{ product: purchaseOrder.product, qty: purchaseOrder.qty, receivedQty: purchaseOrder.receivedQty || 0 }];
        const supplier = s.suppliers.find((item) => item.id === purchaseOrder.supplier);
        const received = purchaseOrder.receivedQty || 0;
        return [
          <><strong>{purchaseOrder.id}</strong><br /><span>{supplier?.name || purchaseOrder.supplier}</span>{purchaseOrder.invoiceReference && <small className="table-subtext">Invoice {purchaseOrder.invoiceReference}</small>}</>,
          purchaseOrder.warehouse ? s.warehouses.find((item) => item.id === purchaseOrder.warehouse)?.name || purchaseOrder.warehouse : "Choose at receiving",
          <>{poLines.map((line) => { const product = s.products.find((item) => item.id === line.product); return <div key={line.product}><strong>{product?.name || line.product}</strong><br /><span>{line.product} · {product?.unit || "unit"} · {line.qty} ordered</span></div>; })}</>,
          `${received} / ${purchaseOrder.qty}`,
          <Badge>{purchaseOrder.status || "Draft"}</Badge>,
          <div className="inline-actions order-row-actions">
            <button
              className="order-row-action"
              type="button"
              title="Document"
              aria-label="Document"
              onClick={() => setPurchaseOrderDocument(purchaseOrder)}
            >
              <FileText size={16} />
            </button>
            {purchaseOrder.status === "Draft" && can(user.role, "purchaseOrder") ? (
              <button
                className="order-row-action"
                type="button"
                title="Send to receiving"
                aria-label="Send to receiving"
                onClick={() => action({ type: "purchaseOrder", action: "send", id: purchaseOrder.id })}
              >
                <ArrowRight size={16} />
              </button>
            ) : ["Sent", "Partially received"].includes(purchaseOrder.status || "") ? (
              <button
                className="order-row-action"
                type="button"
                title="Open receiving"
                aria-label="Open receiving"
                onClick={() => openReceivingForPurchaseOrder(purchaseOrder)}
              >
                <Download size={16} />
              </button>
            ) : purchaseOrder.status === "Received" && can(user.role, "purchaseOrder") ? (
              <button
                className="order-row-action"
                type="button"
                title="Close"
                aria-label="Close"
                onClick={() => action({ type: "purchaseOrder", action: "close", id: purchaseOrder.id })}
              >
                <X size={16} />
              </button>
            ) : (
              <span className="order-row-action-spacer" aria-hidden="true" />
            )}
          </div>,
        ];
      })}
    />
  );
  const report = () =>
    download(`dataspan-wms-${today()}.json`, {
      generatedAt: new Date().toISOString(),
      summary: {
        physical: total,
        reserved,
        available: free,
        readyToShip: packed,
      },
      inventory: s.lots,
      orders: s.orders,
      receipts: s.receipts,
      returns: s.returns,
      approvals: s.approvals,
      events: s.events,
    });
  const excel = () => download(`dataspan-wms-${today()}.xls`, excelReport([
    { title: "Summary", rows: [{ generatedAt: new Date().toISOString(), physical: total, reserved, available: free, readyToShip: packed }] },
    { title: "Inventory", rows: s.lots as unknown as Record<string, unknown>[] },
    { title: "Orders", rows: s.orders as unknown as Record<string, unknown>[] },
    { title: "Receipts", rows: s.receipts as unknown as Record<string, unknown>[] },
    { title: "Returns", rows: s.returns as unknown as Record<string, unknown>[] },
    { title: "Approvals", rows: s.approvals as unknown as Record<string, unknown>[] },
    { title: "Events", rows: s.events as unknown as Record<string, unknown>[] },
  ]));
  const manualInventoryReceiptForm = () => open("Add stock manually", "receive", [
    { ...productField, label: "Product" },
    { key: "supplier", label: "Supplier", options: [{ value: "Unspecified", label: "Unspecified supplier" }, ...options(s.suppliers)] },
    { key: "warehouse", label: "Warehouse", options: options(s.warehouses), value: warehouseScope === "ALL" ? s.warehouses[0]?.id : warehouseScope },
    { key: "expected", label: "Expected quantity", kind: "number" },
    { key: "received", label: "Received quantity", kind: "number" },
    { key: "damaged", label: "Damaged quantity", kind: "number", value: "0", optional: true },
    { key: "quality", label: "Quality result", options: [{ value: "Passed", label: "Passed" }, { value: "Failed", label: "Failed" }] },
    { key: "status", label: "Receipt status", options: [{ value: "Accepted", label: "Accepted" }, { value: "Pending Inspection", label: "Pending inspection" }, { value: "Rejected", label: "Rejected" }] },
    { key: "batch", label: "Batch / lot number", optional: true },
    { key: "manufacturingDate", label: "Manufacturing date", kind: "date", optional: true },
    { key: "expiry", label: "Expiry date", kind: "date", optional: true, hint: "Required for products with expiry tracking." },
    { key: "note", label: "Exception or receiving note", kind: "textarea", optional: true },
  ]);
  const downloadProductTemplate = () => download("product-import-template.csv", csv([{
    id: "PRD-NEW-001", name: "Example product", barcode: "89019999", category: "Category", brand: "Brand", unit: "piece", productType: "Non-perishable", expiryTracking: "false", serialTracking: "false", minimum: 0, price: 0, promotion: "", defaultManufacturingDate: "", defaultExpiry: "", defaultShelfLifeDays: "",
  }]));
  const downloadStockTemplate = () => download("stock-receipt-import-template.csv", csv([{
    product: "PRD-005", supplier: "Unspecified", warehouse: warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope, expected: 10, received: 10, damaged: 0, quality: "Passed", status: "Accepted", batch: "BATCH-001", manufacturingDate: today(), expiry: "2027-12-31", note: "",
  }]));
  const importProducts = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const records = parseCsvRecords(await file.text());
    if (!records.length) { setError("The product CSV has no data rows."); return; }
    const truthy = (value: string) => ["true", "yes", "1", "required"].includes(value.trim().toLowerCase());
    for (const [index, row] of records.entries()) {
      const requiredFields = ["id", "name", "barcode", "category"];
      const missing = requiredFields.find((field) => !row[field]);
      if (missing) { setError(`Product import row ${index + 2}: ${missing} is required.`); return; }
      const saved = await action({
        type: "master", entity: "Product", id: row.id, name: row.name, barcode: row.barcode, category: row.category,
        brand: row.brand, unit: row.unit || "unit", productType: row.producttype || row.product_type || "Non-perishable",
        expiryTracking: truthy(row.expirytracking || row.expiry_tracking), serialTracking: truthy(row.serialtracking || row.serial_tracking),
        minimum: row.minimum || "0", price: row.price || "0", promotion: row.promotion,
        defaultManufacturingDate: row.defaultmanufacturingdate || row.default_manufacturing_date,
        defaultExpiry: row.defaultexpiry || row.default_expiry, defaultShelfLifeDays: row.defaultshelflifedays || row.default_shelf_life_days,
      }, false);
      if (!saved) return;
    }
    setMessage(`${records.length} product${records.length === 1 ? "" : "s"} imported successfully`);
  };
  const importStock = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    const records = parseCsvRecords(await file.text());
    if (!records.length) { setError("The stock CSV has no data rows."); return; }
    for (const [index, row] of records.entries()) {
      const requiredFields = ["product", "warehouse", "expected", "received", "quality", "expiry"];
      const missing = requiredFields.find((field) => !row[field]);
      if (missing) { setError(`Stock import row ${index + 2}: ${missing} is required.`); return; }
      const saved = await action({
        type: "receive", product: row.product, supplier: row.supplier || "Unspecified", warehouse: row.warehouse,
        expected: row.expected, received: row.received, damaged: row.damaged || "0", rejected: row.rejected || "0",
        quality: row.quality, status: row.status || "Accepted", batch: row.batch, manufacturingDate: row.manufacturingdate || row.manufacturing_date,
        expiry: row.expiry, note: row.note,
      }, false);
      if (!saved) return;
    }
    setMessage(`${records.length} stock receipt${records.length === 1 ? "" : "s"} imported successfully`);
  };
  const selectReceivingStaff = async (id: string) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/wms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "selectUser", id }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || "Could not select receiving staff");
      setState(data.state);
      setUser(data.user);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not select receiving staff");
    } finally {
      setBusy(false);
    }
  };
  const confirmReceiving = async () => {
    if (!reconcileWarehouse) {
      setReconcileError("Choose a receiving warehouse before adding stock.");
      return;
    }
    const invalid = reconcilePending.map(validatePendingLine);
    const duplicateErrors = pendingBatchDuplicateErrors(reconcilePending);
    if (invalid.some(Boolean) || duplicateErrors.some(Boolean)) {
      setReconcilePending(reconcilePending.map((line, index) => ({
        ...line,
        error: invalid[index] || duplicateErrors[index] || "",
      })));
      playReceivingTone("error", soundMuted);
      return;
    }
    if (!reconcilePending.length) return;
    const count = reconcilePending.length;
    const units = reconcilePending.reduce((sum, line) => sum + line.received, 0);
    let assignedDetail = "";
    const reference = reconcileReference.trim();
    const note = [reference ? `Invoice / shipment ${reference}` : "", reconcileNote.trim()].filter(Boolean).join(" · ") || "Barcode reconciliation";
    const ok = await action({
      type: "receiveReconciliation",
      supplier: reconcileSupplier || "Unspecified",
      warehouse: reconcileWarehouse,
      purchaseOrder: reconcilePurchaseOrder || undefined,
      reference,
      note,
      lines: JSON.stringify(reconcilePending),
    }, false, (message) => {
      const match = message.match(/Receiving line (\d+)/);
      if (!match) return;
      const index = Number(match[1]) - 1;
      setReconcilePending(reconcilePending.map((line, rowIndex) => ({
        ...line,
        error: rowIndex === index ? message : line.error || "",
      })));
    }, (result) => { assignedDetail = result.detail || ""; });
    if (ok) {
      clearReceivingDraft(window.localStorage, reconcileWarehouse);
      setReconcilePending([]);
      setReconcileBarcode("");
      setReconcileReference("");
      setReconcileNote("");
      setReconcileSupplier("");
      setReconcilePurchaseOrder("");
      setReconcilePoChecked([]);
      setReceivingStarted(false);
      setMessage(assignedDetail || `Received ${count} items, ${units} units`);
    }
  };
  let content: ReactNode;
  if (active === "Dashboard") {
    const dashboardPickOrders = s.orders.filter((order) => ["Reserved", "Picking", "Short picked"].includes(order.status) && (warehouseScope === "ALL" || order.warehouse === warehouseScope));
    const dashboardPickItems = dashboardPickOrders.flatMap((order) => order.lines.map((line) => {
      const allocation = order.allocations.find((item) => item.product === line.product);
      const lot = allocation ? s.lots.find((item) => item.id === allocation.lot) : undefined;
      const product = s.products.find((item) => item.id === line.product);
      const location = lot ? s.locations.find((item) => item.id === lot.location) : undefined;
      return { order, line, product, location, pickQty: Math.max(0, line.qty - line.picked) };
    }).filter((item) => item.pickQty > 0)).slice(0, 6);
    const dashboardPickUnits = dashboardPickItems.reduce((sum, item) => sum + item.pickQty, 0);
    content = (
      <div className="operations-dashboard">
        <section className="operations-dashboard-grid">
          <Panel title="Today's priorities" description="Items that need attention now" actions={<button className="row-link" onClick={() => setNotificationView("full")}>View all <ChevronRight size={13} /></button>}>
            <div className="operations-priority-list">
              <button onClick={() => setActive("Warehouse")}><span className="operations-priority-icon amber"><Warehouse size={16} /></span><span><strong>Putaway queue</strong><small>Stock waiting to be placed on a shelf</small></span><b>{awaitingPutaway.reduce((sum, lot) => sum + lot.qty, 0)}</b></button>
              <button onClick={() => setActive("Receiving")}><span className="operations-priority-icon blue"><Download size={16} /></span><span><strong>Receiving exceptions</strong><small>Short, damaged, or quality-held receipts</small></span><b>{scopedReceipts.filter((receipt) => receipt.received < receipt.expected || receipt.status === "Quality hold" || receipt.damaged > 0).length}</b></button>
              <button onClick={() => setActive("Order")}><span className="operations-priority-icon green"><ClipboardList size={16} /></span><span><strong>Orders in progress</strong><small>Reserved, picking, or packing</small></span><b>{totals.openOrders}</b></button>
              <button onClick={() => setActive("Dispatch")}><span className="operations-priority-icon violet"><Truck size={16} /></span><span><strong>Ready for dispatch</strong><small>Packed orders awaiting carrier handoff</small></span><b>{s.orders.filter((order) => order.status === "Packed" && (warehouseScope === "ALL" || order.warehouse === warehouseScope)).length}</b></button>
            </div>
          </Panel>
          <Panel title="Stock position" description={`Availability across ${scopeLabel.toLowerCase()}`}>
            <div className="operations-stock-summary">
              <div><span>Available to allocate</span><strong>{free.toLocaleString()}</strong><small>{reserved.toLocaleString()} reserved units</small></div>
              <div className="operations-stock-bar"><span style={{ width: `${total ? Math.min(100, (free / total) * 100) : 0}%` }} /></div>
              <div className="operations-stock-foot"><span>Physical stock <b>{total.toLocaleString()}</b></span><span>Ready to ship <b>{packed.toLocaleString()}</b></span></div>
            </div>
          </Panel>
        </section>

        <section className="operations-dashboard-grid dashboard-execution-grid">
          <Panel title="Today's pick list" description={`${dashboardPickUnits} units waiting across ${dashboardPickOrders.length} active orders`} actions={<button className="row-link" onClick={() => setActive("Picking & Packing")}>Open picking <ChevronRight size={13} /></button>}>
            {dashboardPickItems.length ? <div className="dashboard-pick-list">{dashboardPickItems.map((item) => <button type="button" key={`${item.order.id}-${item.line.product}`} onClick={() => setActive("Picking & Packing")}><span className="dashboard-pick-product"><span className="dashboard-pick-mark"><Package size={14} /></span><span><strong>{item.product?.name || item.line.product}</strong><small>{item.order.id} · {item.location?.name || item.location?.id || "Shelf pending"}</small></span></span><span className="dashboard-pick-qty"><b>{item.pickQty}</b><small>to pick</small></span><span className={`status ${dashboardStatusTone(item.order.status)}`}>{item.order.status}</span></button>)}</div> : <div className="dashboard-pick-empty"><Package size={21} /><strong>Pick list is clear</strong><span>New reserved orders will appear here automatically.</span></div>}
          </Panel>
          <Panel title="Restock signal" description="Turn low stock into the next vendor action" actions={<button className="row-link" onClick={() => setActive("Vendor Management")}>Review vendors <ChevronRight size={13} /></button>}>
            <div className="dashboard-restock-card"><span className="dashboard-restock-icon"><RefreshCw size={18} /></span><div><strong>{s.products.filter((product) => productAvailability(s, warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope).get(product.id)?.available !== undefined && (productAvailability(s, warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope).get(product.id)?.available || 0) < product.minimum).length} products need attention</strong><p>Review minimum levels, vendor lead times, and create the next purchase order before the shelf runs empty.</p></div></div>
          </Panel>
        </section>

        <section className="operations-dashboard-grid">
          <Panel title="Warehouse utilization" description="Capacity and available space by warehouse" actions={<button className="row-link" onClick={() => setActive("Warehouse")}>Open shelves <ChevronRight size={13} /></button>}>
            <div className="operations-warehouse-list">{s.warehouses.map((warehouse) => {
              const storage = warehouseStorageTotals(s, warehouse.id);
              const percentage = storage.capacity ? Math.round((storage.occupied / storage.capacity) * 100) : 0;
              return <button key={warehouse.id} onClick={() => { setWarehouseScope(warehouse.id); setActive("Warehouse"); }}><span><strong>{warehouse.name}</strong><small>{storage.available.toLocaleString()} units free</small></span><span className="operations-warehouse-meter"><i><b style={{ width: `${Math.min(100, percentage)}%` }} /></i><small>{percentage}% used</small></span></button>;
            })}</div>
          </Panel>
          <Panel title="Recent activity" description="Latest recorded warehouse actions" actions={<span className="panel-note">Last 4 events</span>}>
            {s.events.slice(0, 4).length ? <div className="operations-activity-list">{s.events.slice(0, 4).map((event) => <div key={event.id}><span className="operations-activity-icon"><ShieldCheck size={14} /></span><span><strong>{activityLabel(event.action)}</strong><small>{event.detail}</small></span><time>{new Date(event.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</time></div>)}</div> : <p className="panel-note">No activity recorded yet.</p>}
          </Panel>
        </section>
      </div>
    );
  }
  else if (active === "Receiving")
    content = (
      <div className="receiving-page">
        <section className="receiving-summary-strip" aria-label="Receiving summary">
          <div><span>Open receipts</span><strong>{scopedReceipts.length}</strong><small>Recorded in the selected scope</small></div>
          <div><span>Awaiting putaway</span><strong>{awaitingPutaway.reduce((sum, lot) => sum + lot.qty, 0)}</strong><small>Units still at receiving</small></div>
          <div><span>Exceptions</span><strong>{scopedReceipts.filter((receipt) => receipt.received < receipt.expected || receipt.status === "Quality hold" || receipt.damaged > 0).length}</strong><small>Review before closing receipt</small></div>
        </section>
        {!receivingStarted && !reconcilePending.length && !reconcileBarcode && (
          <>
            <section className="receiving-start-card">
              <div className="receiving-start-heading">
                <div><span className="receiving-overline">NEW RECEIPT</span><h3>Shipment details</h3><p>Choose where the stock is arriving and identify the delivery.</p></div>
                <div className="receiving-start-side"><span className="receiving-receipt-icon"><ClipboardCheck size={20} /></span><div className="receiving-flow-steps" aria-label="Receiving steps"><span className="active"><b>1</b><small>Setup</small></span><i /><span><b>2</b><small>Add items</small></span><i /><span><b>3</b><small>Confirm</small></span></div></div>
              </div>
              <div className="receiving-session-fields">
                <label className="receiving-field"><span>Receiving warehouse <b>*</b></span><select aria-label="Receiving warehouse" value={reconcileWarehouse} onChange={(event) => setReconcileWarehouse(event.target.value)}><option value="">Select warehouse</option>{s.warehouses.map((warehouse) => <option key={warehouse.id} value={warehouse.id}>{warehouse.name}</option>)}</select><small>Stock is first recorded in this warehouse’s receiving area.</small></label>
                <label className="receiving-field"><span>Supplier <em>(optional)</em></span><select aria-label="Receiving supplier" value={reconcileSupplier} onChange={(event) => setReconcileSupplier(event.target.value)}><option value="">Select supplier</option>{s.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name} · {supplier.id}</option>)}</select><small>Choose a supplier when the delivery can be matched to a vendor.</small></label>
                <label className="receiving-field"><span>Match purchase order <em>(optional)</em></span><select aria-label="Match purchase order" value={reconcilePurchaseOrder} onChange={(event) => { const id = event.target.value; const purchaseOrder = s.purchaseOrders.find((item) => item.id === id); setReconcilePurchaseOrder(id); setReconcilePoChecked([]); if (purchaseOrder) { setReconcileSupplier(purchaseOrder.supplier); if (purchaseOrder.warehouse) setReconcileWarehouse(purchaseOrder.warehouse); if (purchaseOrder.invoiceReference) setReconcileReference(purchaseOrder.invoiceReference); } }}><option value="">No purchase order match</option>{s.purchaseOrders.filter((purchaseOrder) => ["Sent", "Partially received"].includes(purchaseOrder.status || "")).map((purchaseOrder) => { const poLines = purchaseOrder.lines?.length ? purchaseOrder.lines : [{ product: purchaseOrder.product, qty: purchaseOrder.qty, receivedQty: purchaseOrder.receivedQty || 0 }]; const remaining = poLines.reduce((sum, line) => sum + line.qty - (line.receivedQty || 0), 0); return <option key={purchaseOrder.id} value={purchaseOrder.id}>{purchaseOrder.id} · {poLines.length} item{poLines.length === 1 ? "" : "s"} · {remaining} remaining</option>; })}</select><small>Matched lines are checked against the vendor, SKU, warehouse, and remaining quantity.</small></label>
                <label className="receiving-field"><span>Invoice / delivery note <em>(optional)</em></span><input aria-label="Invoice or delivery note reference" value={reconcileReference} onChange={(event) => setReconcileReference(event.target.value)} placeholder="Example: INV-2026-0148" maxLength={100} /><small>Used to trace this receipt in the stock ledger.</small></label>
              </div>
              <div className="receiving-assignee">
                <span className="receiving-assignee-icon"><Users size={17} /></span>
                <span><small>RECEIVING STAFF</small><strong>{user.name}</strong><em>{user.role} · actions are recorded under this staff member</em></span>
                <label className="receiving-field receiving-staff-control"><span>Assigned receiving staff</span><select aria-label="Receiving staff" value={user.id} disabled={busy} onChange={(event) => void selectReceivingStaff(event.target.value)}>{s.users.filter((staff) => staff.active).map((staff) => <option key={staff.id} value={staff.id}>{staff.name} · {staff.role}</option>)}</select></label>
              </div>
              <div className="receiving-business-rules" role="note">
                <strong>Receiving controls</strong>
                <span>Warehouse is required. Supplier and document reference can be added later, but every item must pass quantity, batch, and expiry checks before stock is posted.</span>
              </div>
              <div className="receiving-start-footer">
                <p>Start a controlled receiving session to scan or add products manually. Stock remains unavailable for allocation until putaway.</p>
                <button type="button" className="primary-button receiving-start-button" disabled={!reconcileWarehouse} aria-label="Start receiving shipment" onClick={() => { setReceivingStarted(true); setReceivingMode("scan"); setReconcileError(""); }}><ClipboardCheck size={16} /> Start receiving <ArrowRight size={15} /></button>
              </div>
            </section>

            <Panel title="Recent receipts" description="Latest shipments received into the selected warehouse">
              {(() => {
                const recentReceipts = s.receipts.filter((receipt) => !reconcileWarehouse || recordWarehouse(s, receipt) === reconcileWarehouse).slice(0, 4);
                return recentReceipts.length ? <div className="receiving-history">{recentReceipts.map((receipt) => <div className="receiving-history-row" key={receipt.id}><span className="receiving-history-icon"><ClipboardList size={15} /></span><span><strong>{receipt.grn || receipt.id}</strong><small>{s.products.find((product) => product.id === receipt.product)?.name || receipt.product} · {receipt.received} received</small></span><Badge>{receipt.status}</Badge></div>)}</div> : <p className="receiving-history-empty">No receipts recorded here yet. Start a shipment to create the first receipt.</p>;
              })()}
            </Panel>
          </>
        )}

        {(receivingStarted || reconcilePending.length > 0 || Boolean(reconcileBarcode)) && (
          <>
            <section className="receiving-session-bar">
              <div className="receiving-session-main"><span className="receiving-receipt-icon"><ClipboardList size={19} /></span><div><span className="receiving-overline">RECEIVING SESSION</span><strong>{reconcilePurchaseOrder || reconcileReference.trim() || "Unreferenced shipment"}</strong><small>{s.warehouses.find((warehouse) => warehouse.id === reconcileWarehouse)?.name || "Choose a warehouse"}{reconcileSupplier ? ` · ${s.suppliers.find((supplier) => supplier.id === reconcileSupplier)?.name || reconcileSupplier}` : " · Supplier not selected"}{reconcilePurchaseOrder ? " · matched purchase order" : ""}</small></div></div>
              <div className="receiving-session-meta"><div className="receiving-flow-steps compact" aria-label="Receiving steps"><span className="done"><b>1</b><small>Setup</small></span><i /><span className="active"><b>2</b><small>Add items</small></span><i /><span><b>3</b><small>Confirm</small></span></div><span><Users size={14} /> {user.name} · {user.role}</span><button type="button" className="secondary-button" disabled={Boolean(reconcilePending.length)} onClick={() => { setReceivingStarted(false); setReconcileBarcode(""); }}>Edit shipment details</button></div>
            </section>

            {draftNotice && <p className="receiving-default-banner">{draftNotice}</p>}
            {defaultDateCount > 0 && <p className="receiving-default-banner">{defaultDateCount} item{defaultDateCount === 1 ? " uses" : "s use"} suggested dates. Review them before confirming.</p>}
            <div className="receiving-workspace-grid">
              <Panel title="Add items to shipment" description="Scan a barcode or find a product. Repeated scans become separate receipt lines that you can review before posting." className="receiving-capture-panel">
                <div className="receiving-mode-switch" role="tablist" aria-label="Add items method"><button type="button" className={receivingMode === "scan" ? "active" : ""} onClick={() => setReceivingMode("scan")} role="tab" aria-selected={receivingMode === "scan"}><Search size={15} /> Scan barcode</button><button type="button" className={receivingMode === "manual" ? "active" : ""} onClick={() => setReceivingMode("manual")} role="tab" aria-selected={receivingMode === "manual"}><Package size={15} /> Find product</button><button type="button" className="receiving-mute" aria-label={soundMuted ? "Enable scan sounds" : "Mute scan sounds"} title={soundMuted ? "Enable scan sounds" : "Mute scan sounds"} onClick={() => setSoundMuted(!soundMuted)}>{soundMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button></div>
                {receivingMode === "scan" ? (
                  <div className="receiving-scan-workspace">
                    <label className="receiving-scan-target"><span className="receiving-scan-symbol"><Search size={19} /></span><span><strong>Scan product barcode</strong><small>Point the scanner at a barcode. The item appears below.</small></span><input aria-label="Barcode scan status" autoFocus readOnly value={reconcileBarcode || "Ready for scan"} /></label>
                    {reconcileBarcode && !scannedProduct && <div className="receiving-unknown-item"><span className="receiving-unknown-mark"><X size={17} /></span><div><strong>Barcode not in product catalogue</strong><p>Barcode <b>{reconcileBarcode}</b> was captured. Register the item name and SKU before adding it to inventory.</p>{can(user.role, "master") ? <button type="button" className="secondary-button" onClick={() => receivingProductForm(reconcileBarcode)}>Add product details</button> : <small>Product setup needs a supervisor or admin. Ask them to register this barcode, then scan it again.</small>}</div></div>}
                    {scannedProduct && <div className="receiving-product-entry">
                      <div className="receiving-product-summary"><span className="receiving-product-icon"><Package size={18} /></span><span><strong>{scannedProduct.name}</strong><small>SKU {scannedProduct.id} · Barcode {scannedProduct.barcode} · {scannedProduct.category}</small></span><Badge>{scannedProductionProduct ? "Catalogue item" : "Sample item"}</Badge></div>
                      {scannedSampleProduct && !scannedProductionProduct ? <div className="receiving-unknown-item"><span className="receiving-unknown-mark"><X size={17} /></span><div><strong>Sample item needs product registration</strong><p>Register it in the product catalogue before receiving production stock.</p>{can(user.role, "master") && <button type="button" className="secondary-button" onClick={() => newProductForm(scannedSampleProduct.barcode)}>Add product details</button>}</div></div> : <>
                        <div className="receiving-item-fields">
                          <label className="receiving-field"><span>Quantity received <b>*</b></span><input data-receiving-field="quantity" aria-label="Quantity received" type="number" min="1" step="1" value={reconcileReceived} onChange={(event) => setReconcileReceived(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addReconciliationLine(); } }} /></label>
                          <label className="receiving-field"><span>Batch / lot number</span><input data-receiving-field="batch" aria-label="Batch or lot number" value={reconcileBatch} onChange={(event) => setReconcileBatch(event.target.value)} placeholder="Optional" maxLength={100} /></label>
                          <label className="receiving-field"><span>Expiry date {requiresExpiry(scannedProduct.id) && <b>*</b>}</span><ExpiryDateSelect ariaLabel="Expiry date" value={reconcileExpiry} required={requiresExpiry(scannedProduct.id)} onChange={(next) => { setReconcileExpiry(next); setReconcileDateEdited(true); }} />{!requiresExpiry(scannedProduct.id) && <small>Optional for this item</small>}</label>
                          <label className="receiving-field"><span>Production date</span><input aria-label="Production date" type="date" max={today()} value={reconcileManufacturingDate} onChange={(event) => { setReconcileManufacturingDate(event.target.value); setReconcileDateEdited(true); }} /><small>Optional</small></label>
                          <label className="receiving-field"><span>Damaged quantity</span><input aria-label="Damaged quantity" type="number" min="0" step="1" value={reconcileDamaged} onChange={(event) => setReconcileDamaged(event.target.value)} /><small>Damaged stock is excluded from usable inventory.</small></label>
                        </div>
                        <div className="receiving-add-row"><p>After adding, scan the next item. You can review or change all quantities before confirmation.</p><button type="button" className="primary-button" onClick={addReconciliationLine}><Package size={15} /> Add item</button></div>
                      </>}
                    </div>}
                    {reconcileError && <p className="error receiving-inline-error" role="alert">{reconcileError}</p>}
                  </div>
                ) : (
                  <div className="receiving-manual-workspace">
                    <label className="receiving-field"><span>Find catalogue item</span><input aria-label="Search product catalogue" value={manualProductSearch} onChange={(event) => setManualProductSearch(event.target.value)} placeholder="Search by name, SKU, or barcode" /></label>
                    <label className="receiving-field"><span>Product <b>*</b></span><select autoFocus value={manualProductId} onChange={(event) => selectManualProduct(event.target.value)}><option value="">Select a product</option>{naturalSort(s.products.filter((product) => `${product.name} ${product.id} ${product.barcode}`.toLowerCase().includes(manualProductSearch.toLowerCase())), (product) => product.name).map((product) => <option key={product.id} value={product.id}>{product.name} · {product.id}</option>)}</select></label>
                    {manualProduct && <div className="receiving-manual-fields">
                      <label className="receiving-field"><span>Quantity received <b>*</b></span><input aria-label="Manual quantity received" type="number" min="1" step="1" value={manualReceived} onChange={(event) => setManualReceived(event.target.value)} /></label>
                      <label className="receiving-field"><span>Batch / lot number</span><input aria-label="Manual batch or lot number" value={manualBatch} onChange={(event) => setManualBatch(event.target.value)} placeholder="Optional" maxLength={100} /></label>
                      <label className="receiving-field"><span>Expiry date {requiresExpiry(manualProduct.id) && <b>*</b>}</span><ExpiryDateSelect ariaLabel="Manual expiry date" value={manualExpiry} required={requiresExpiry(manualProduct.id)} onChange={(next) => setManualExpiry(next)} />{!requiresExpiry(manualProduct.id) && <small>Optional for this item</small>}</label>
                      <label className="receiving-field"><span>Production date</span><input aria-label="Manual production date" type="date" max={today()} value={manualManufacturingDate} onChange={(event) => setManualManufacturingDate(event.target.value)} /><small>Optional</small></label>
                      <label className="receiving-field"><span>Damaged quantity</span><input aria-label="Manual damaged quantity" type="number" min="0" step="1" value={manualDamaged} onChange={(event) => setManualDamaged(event.target.value)} /></label>
                    </div>}
                    {manualError && <p className="error receiving-inline-error" role="alert">{manualError}</p>}
                    <button type="button" className="primary-button receiving-manual-add" disabled={!manualProduct} onClick={addManualLine}><Package size={15} /> Add item</button>
                  </div>
                )}
                <label className="receiving-note-field"><span>Shipment note / exception reason</span><textarea value={reconcileNote} onChange={(event) => setReconcileNote(event.target.value)} rows={2} placeholder="Add a note for damaged, short, or unusual deliveries" /></label>
              </Panel>

              <Panel title="Shipment items" description={`${reconcilePending.length} line${reconcilePending.length === 1 ? "" : "s"} · ${reconcilePending.reduce((sum, line) => sum + line.received, 0).toLocaleString()} units`} className="receiving-pending-panel" actions={reconcilePending.length > 0 ? <button type="button" className="row-link danger-text" onClick={() => { if (window.confirm("Remove all unconfirmed shipment items?")) { clearReceivingDraft(window.localStorage, reconcileWarehouse); setReconcilePending([]); setReconcileBarcode(""); } }}>Clear list</button> : null}>
                {reconcilePurchaseOrder && (() => {
                  const purchaseOrder = s.purchaseOrders.find((item) => item.id === reconcilePurchaseOrder);
                  const poLines = purchaseOrder?.lines?.length ? purchaseOrder.lines : purchaseOrder ? [{ product: purchaseOrder.product, qty: purchaseOrder.qty, receivedQty: purchaseOrder.receivedQty || 0 }] : [];
                  return <div className="purchase-checklist" aria-label={`${reconcilePurchaseOrder} item checklist`}>
                    {poLines.map((line) => {
                      const lineProduct = s.products.find((item) => item.id === line.product);
                      const lineRemaining = line.qty - (line.receivedQty || 0);
                      return <label className="purchase-checklist-item" key={line.product}>
                        <input type="checkbox" aria-label={`Check ${lineProduct?.name || line.product} ${lineRemaining} units`} checked={reconcilePoChecked.includes(line.product)} onChange={(event) => setReconcilePoChecked(event.target.checked ? [...reconcilePoChecked, line.product] : reconcilePoChecked.filter((item) => item !== line.product))} />
                        <span><strong>{lineProduct?.name || line.product}</strong><small>{lineRemaining.toLocaleString()} units remaining on the purchase order</small></span>
                      </label>;
                    })}
                  </div>;
                })()}
                {reconcilePending.length ? <div className="receiving-pending-list">{reconcilePending.map((line, index) => {
                  const product = s.products.find((item) => item.id === line.product);
                  const update = (changes: Partial<ReconciliationLine>) => {
                    const next = reconcilePending.map((item, rowIndex) => {
                      if (rowIndex !== index) return item;
                      const updated = { ...item, ...changes, accepted: Math.max(0, (changes.received ?? item.received) - (changes.damaged ?? item.damaged)) };
                      return { ...updated, error: validatePendingLine(updated) };
                    });
                    setReconcilePending(next);
                  };
                  return <article className="receiving-pending-item" key={`${line.barcode}-${index}`}>
                    <div className="receiving-pending-heading"><span className="receiving-product-icon"><Package size={16} /></span><span><strong>{product?.name || line.product}</strong><small>{line.product} · {line.barcode}</small></span><button type="button" className="receiving-remove-line" aria-label={`Remove ${product?.name || line.product}`} onClick={() => setReconcilePending(reconcilePending.filter((_, rowIndex) => rowIndex !== index))}><X size={15} /></button></div>
                    <div className="receiving-pending-fields">
                      <label className="receiving-field"><span>Quantity</span><input aria-label={`Quantity for ${product?.name || line.product}`} type="number" min="1" step="1" value={line.received} onChange={(event) => update({ received: Number(event.target.value) })} /></label>
                      <label className="receiving-field"><span>Damaged</span><input aria-label={`Damaged quantity for ${product?.name || line.product}`} type="number" min="0" step="1" value={line.damaged} onChange={(event) => update({ damaged: Number(event.target.value) })} /></label>
                      <label className="receiving-field"><span>Batch / lot</span><input aria-label={`Batch for ${product?.name || line.product}`} maxLength={100} value={line.batch} onChange={(event) => update({ batch: event.target.value })} placeholder="Auto" /></label>
                      <label className="receiving-field"><span>Expiry {requiresExpiry(line.product) && <b>*</b>}</span><input aria-label={`Expiry for ${product?.name || line.product}`} type="date" min={today()} value={line.expiry} onChange={(event) => update({ expiry: event.target.value, editedExpiry: true, datesDefault: false })} /></label>
                      <label className="receiving-field"><span>Production date</span><input aria-label={`Production date for ${product?.name || line.product}`} type="date" max={today()} value={line.manufacturingDate} onChange={(event) => update({ manufacturingDate: event.target.value, editedManufacturingDate: true, datesDefault: false })} /></label>
                    </div>
                    <div className="receiving-pending-footer"><span>{line.accepted} accepted · {line.damaged} damaged</span>{line.error && <small role="alert">{line.error}</small>}</div>
                  </article>;
                })}</div> : <div className="receiving-empty-state"><span className="receiving-empty-icon"><Package size={22} /></span><strong>No items scanned yet</strong><p>Scan an item from the invoice or use Find product to add it manually.</p></div>}
                <div className="receiving-confirm-footer"><div><span>Items to receive</span><strong>{reconcilePending.length} lines · {reconcilePending.reduce((sum, line) => sum + line.accepted, 0).toLocaleString()} accepted units</strong></div><button type="button" className="primary-button" disabled={busy || !reconcilePending.length || Boolean(reconcilePurchaseOrder && reconcilePoChecked.length !== (s.purchaseOrders.find((item) => item.id === reconcilePurchaseOrder)?.lines?.length || 1)) || !can(user.role, "receiveScan")} onClick={() => void confirmReceiving()}><ShieldCheck size={16} /> Confirm receipt & update stock</button></div>
              </Panel>
            </div>
          </>
        )}
      </div>
    );
  else if (active === "Warehouse")
    content = <WarehouseSpaceMap state={s} role={user.role} pendingId={pendingPlacementLotId}
      setPendingId={setPendingPlacementLotId} open={open} action={action}
      warehouseScope={warehouseScope} onWarehouseScopeChange={setWarehouseScope} />;
  else if (active === "Inventory")
    content = (
      <>
        <section className="inventory-operations-card" aria-label="Inventory operations">
          <div className="inventory-operations-copy"><span className="inventory-overline">INVENTORY OPERATIONS</span><h2>Manage stock and product data</h2><p>Use the controlled receiving flow for manual stock entry or import validated CSV templates. Existing approval, expiry, FEFO, warehouse, and duplicate-batch rules still apply.</p></div>
          <div className="inventory-operations-actions">
            <button className="primary-button" onClick={manualInventoryReceiptForm} disabled={!can(user.role, "receive")}>Add stock manually</button>
            <button className="secondary-button" onClick={() => open("Update inventory price", "updateProductPrice", [{ ...productField, label: "Product to update" }, { key: "price", label: "New price (INR)", kind: "decimal" }, { key: "promotion", label: "Promotion", optional: true, hint: "Leave blank to remove the current promotion." }])} disabled={!can(user.role, "master")}>Update price</button>
            <button className="secondary-button" onClick={() => newProductForm()} disabled={!can(user.role, "master")}>New product</button>
            <button className="secondary-button" onClick={() => productImportRef.current?.click()} disabled={!can(user.role, "master")}>Import products CSV</button>
            <button className="secondary-button" onClick={() => stockImportRef.current?.click()} disabled={!can(user.role, "receive")}>Import stock CSV</button>
            <button className="row-link inventory-template-link" onClick={downloadProductTemplate}>Product template</button>
            <button className="row-link inventory-template-link" onClick={downloadStockTemplate}>Stock template</button>
            <input ref={productImportRef} className="inventory-import-input" type="file" accept=".csv,text/csv" aria-label="Import products CSV" onChange={importProducts} />
            <input ref={stockImportRef} className="inventory-import-input" type="file" accept=".csv,text/csv" aria-label="Import stock CSV" onChange={importStock} />
          </div>
        </section>
        <section className="inventory-control-bar" aria-label="Inventory filters">
          <div className="inventory-control-heading">
            <div><span className="inventory-overline">INVENTORY CONTROL</span><h2>Find the exact stock position</h2></div>
            <span className="inventory-result-count">{inventoryFilteredLots.length} of {s.lots.filter((lot) => lot.qty > 0 && inScopeLot(lot)).length} lots</span>
          </div>
          <div className="inventory-filter-grid">
            <label className="inventory-filter search-filter"><Search size={15} /><input aria-label="Filter inventory items" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="SKU, product, lot, batch or location" /></label>
            <label className="inventory-filter"><span>Stock status</span><select aria-label="Filter stock status" value={inventoryStatus} onChange={(event) => setInventoryStatus(event.target.value)}><option>All stock</option><option>Stored</option><option>Reserved</option><option>Awaiting put away</option><option>Expired</option></select></label>
            <label className="inventory-filter"><span>Product</span><select aria-label="Filter inventory product" value={inventoryProduct} onChange={(event) => setInventoryProduct(event.target.value)}><option value="ALL">All products</option>{inventoryProducts.map((product) => <option key={product.id} value={product.id}>{product.name} · {product.id}</option>)}</select></label>
            <label className="inventory-filter"><span>Location</span><select aria-label="Filter inventory location" value={inventoryLocation} onChange={(event) => setInventoryLocation(event.target.value)}><option value="ALL">All locations</option>{inventoryLocations.map((location) => <option key={location} value={location}>{location}</option>)}</select></label>
            {(query || inventoryStatus !== "All stock" || inventoryProduct !== "ALL" || inventoryLocation !== "ALL") && <button className="secondary-button inventory-clear-button" onClick={() => { setQuery(""); setInventoryStatus("All stock"); setInventoryProduct("ALL"); setInventoryLocation("ALL"); }}>Clear filters</button>}
          </div>
        </section>
        <Panel title="Inventory buckets" description="Physical stock is separated into receiving, available, reserved, in-transit, and quarantine balances.">
          <div className="bucket-grid">
            {[["Receiving", receivedBucket], ["Available", free], ["Reserved", reserved], ["Expired", expiredBucket], ["In transit", inTransitBucket], ["Quarantine", quarantineBucket]].map(([label, value]) => <div className="bucket-card" key={String(label)}><span>{label}</span><strong>{value}</strong><small>units</small></div>)}
          </div>
        </Panel>
        <Panel
          title="Stock ledger"
          description="FEFO allocation · click View on any lot to inspect traceability, allocation, and next action"
          actions={
            <>
              {["Adjustment", "Cycle count", "Transfer", "Replenishment"].map(
                (k) => (
                  <span key={k}>
                    {button(k, "request", () => inventoryForm(k))}
                  </span>
                ),
              )}
            </>
          }
        >
          {lotTable}
        </Panel>
        <Panel
          title="Approval queue"
          description="Requests require a different supervisor or admin. Capacity and reservations are rechecked at approval."
        >
          <Table
            headers={[
              "Request",
              "Operation",
              "Lot",
              "Quantity",
              "Destination",
              "Requested by",
              "Status",
              "Review",
            ]}
            rows={s.approvals.map((a) => [
              a.id,
              a.kind,
              a.lot,
              a.qty,
              a.destination || "—",
              a.requestedBy,
              <Badge>{a.status}</Badge>,
              a.status === "Pending"
                ? button("Review", "approve", () =>
                    open(
                      "Review inventory request",
                      "approve",
                      [
                        {
                          key: "decision",
                          label: "Decision",
                          options: [
                            { value: "Approve", label: "Approve" },
                            { value: "Reject", label: "Reject" },
                          ],
                        },
                        reasonField,
                      ],
                      { request: a.id },
                    ),
                  )
                : null,
            ])}
          />
        </Panel>
      </>
    );
  else if (active === "POS") {
    const posTerminals = s.posTerminals || [];
    const selectedPosTerminal = posTerminals.find((terminal) => terminal.id === posTerminalId) || posTerminals[0];
    const posWarehouse = selectedPosTerminal?.warehouse || (warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope);
    const posAvailability = productAvailability(s, posWarehouse);
    const posProducts = s.products
      .filter((product) => (posAvailability.get(product.id)?.available || 0) > 0)
      .filter((product) => !posSearch.trim() || `${product.name} ${product.id} ${product.barcode} ${product.category}`.toLowerCase().includes(posSearch.trim().toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name));
    const posCartLines = Object.entries(posCart)
      .map(([productId, qty]) => ({ product: s.products.find((item) => item.id === productId), qty }))
      .filter((line): line is { product: NonNullable<typeof line.product>; qty: number } => Boolean(line.product && line.qty > 0));
    const posSubtotal = posCartLines.reduce((sum, line) => sum + line.product.price * line.qty, 0);
    const posTax = Math.round(posSubtotal * 0.18 * 100) / 100;
    const posTotal = posSubtotal + posTax;
    const posProductMark = (name: string, category: string) => {
      if (/headphone/i.test(name)) return "🎧";
      if (/pour-over|coffee/i.test(name)) return "☕";
      if (/backpack/i.test(name)) return "🎒";
      if (/blanket|bedsheet/i.test(name)) return "🛏️";
      if (/spice|masala/i.test(name)) return "🧂";
      if (/bottle/i.test(name)) return "🧴";
      if (/yoga/i.test(name)) return "🧘";
      if (/planter/i.test(name)) return "🪴";
      if (/raincoat/i.test(name)) return "🧥";
      return /electronics/i.test(category) ? "◉" : /home|living/i.test(category) ? "⌂" : "◆";
    };
    const attachPosTerminal = () => open("Attach POS terminal", "posTerminal", [
      { key: "id", label: "POS terminal ID" },
      { key: "name", label: "Terminal name" },
      { key: "serial", label: "Hardware serial" },
      { key: "warehouse", label: "Inventory warehouse", options: options(s.warehouses) },
      { key: "store", label: "Store / outlet", options: options(s.stores) },
    ], { action: "upsert" });
    const addPosProduct = (productId: string) => setPosCart((current) => {
      const currentQty = current[productId] || 0;
      const availableQty = posAvailability.get(productId)?.available || 0;
      return { ...current, [productId]: Math.min(availableQty, currentQty + 1) };
    });
    const updatePosQuantity = (productId: string, qty: number) => setPosCart((current) => {
      if (qty <= 0) { const next = { ...current }; delete next[productId]; return next; }
      return { ...current, [productId]: Math.min(posAvailability.get(productId)?.available || 0, qty) };
    });
    const completePosSale = () => {
      if (!selectedPosTerminal) { setError("Attach a POS terminal before starting a sale."); return; }
      if (!posCartLines.length) { setError("Add at least one product to the cart."); return; }
      void action({ type: "posSale", terminal: selectedPosTerminal.id, warehouse: posWarehouse, paymentMethod: posPaymentMethod, customer: "Walk-in customer", lines: JSON.stringify(posCartLines.map((line) => ({ product: line.product.id, qty: line.qty }))) }, true, undefined, () => setPosCart({}));
    };
    content = (
      <div className="pos-workspace">
        <section className="pos-terminal-bar" aria-label="POS terminal setup">
          <div className="pos-terminal-identity"><span className="pos-terminal-icon"><Store size={18} /></span><div><span>Attached POS terminal</span><strong>{selectedPosTerminal?.name || "No POS terminal attached"}</strong><small>{selectedPosTerminal?.serial || "Attach a terminal to start selling"}</small></div></div>
          <div className="pos-terminal-controls">
            {posTerminals.length > 1 && <select aria-label="POS terminal" value={selectedPosTerminal?.id || ""} onChange={(event) => { setPosTerminalId(event.target.value); setPosCart({}); }}><option value="">Select terminal</option>{posTerminals.map((terminal) => <option key={terminal.id} value={terminal.id}>{terminal.name}</option>)}</select>}
            <span className={`pos-connection-status ${selectedPosTerminal?.status === "Online" ? "online" : "offline"}`}><i />{selectedPosTerminal?.status || "Not attached"}</span>
            {can(user.role, "posTerminal") && <button type="button" className="secondary-button" onClick={attachPosTerminal}><Plus size={14} /> Attach POS</button>}
          </div>
        </section>
        <div className="pos-layout">
          <section className="pos-catalog" aria-label="POS product catalogue">
            <div className="pos-catalog-heading"><div><span className="inventory-overline">CONNECTED INVENTORY</span><h2>Make a sale from live stock</h2><p>{selectedPosTerminal?.store ? s.stores.find((store) => store.id === selectedPosTerminal.store)?.name || selectedPosTerminal.store : "Choose a store"} · {s.warehouses.find((warehouse) => warehouse.id === posWarehouse)?.name || posWarehouse}</p></div><label className="pos-search"><Search size={16} /><input aria-label="Search POS products" placeholder="Search products, SKU or barcode…" value={posSearch} onChange={(event) => setPosSearch(event.target.value)} /></label></div>
            <div className="pos-product-grid">
              {posProducts.map((product) => {
                const availableQty = posAvailability.get(product.id)?.available || 0;
                const cartQty = posCart[product.id] || 0;
                return <button type="button" className="pos-product-card" key={product.id} onClick={() => addPosProduct(product.id)} disabled={!selectedPosTerminal || availableQty <= cartQty}>
                  <span className="pos-product-image">{product.imageUrl ? <img src={product.imageUrl} alt="" /> : <span>{posProductMark(product.name, product.category)}</span>}</span>
                  <span className="pos-product-card-copy"><strong>{product.name}</strong><small>{product.id} · {product.barcode}</small><b>₹{product.price.toLocaleString("en-IN")}</b></span>
                  <span className={`pos-stock-badge ${availableQty < product.minimum ? "low" : ""}`}>{availableQty}</span>
                </button>;
              })}
              {!posProducts.length && <div className="pos-empty-state"><Package size={24} /><strong>No sellable inventory found</strong><span>Receive and put away stock, or change the attached warehouse.</span></div>}
            </div>
          </section>
          <aside className="pos-cart" aria-label="POS cart">
            <div className="pos-cart-heading"><div><span>Current sale</span><h2>Order #{posCartLines.length ? "Draft" : "Empty"}</h2></div><ShoppingCart size={20} /></div>
            <div className="pos-cart-lines">{posCartLines.map((line) => <div className="pos-cart-line" key={line.product.id}><div><strong>{line.product.name}</strong><small>₹{line.product.price.toLocaleString("en-IN")} each</small></div><div className="pos-quantity-control"><button type="button" aria-label={`Decrease ${line.product.name}`} onClick={() => updatePosQuantity(line.product.id, line.qty - 1)}><Minus size={13} /></button><b>{line.qty}</b><button type="button" aria-label={`Increase ${line.product.name}`} disabled={line.qty >= (posAvailability.get(line.product.id)?.available || 0)} onClick={() => updatePosQuantity(line.product.id, line.qty + 1)}><Plus size={13} /></button></div><strong>₹{(line.product.price * line.qty).toLocaleString("en-IN")}</strong></div>)}{!posCartLines.length && <div className="pos-cart-empty"><ShoppingCart size={26} /><span>Cart is empty</span><small>Select a product to begin.</small></div>}</div>
            <div className="pos-cart-summary"><label>Discount <input aria-label="POS discount" type="number" min="0" defaultValue="0" /></label><label>Tax <select aria-label="POS tax"><option>GST 18%</option><option>GST 12%</option><option>GST 5%</option></select></label><div><span>Subtotal</span><strong>₹{posSubtotal.toLocaleString("en-IN")}</strong></div><div><span>GST 18%</span><strong>₹{posTax.toLocaleString("en-IN")}</strong></div><div className="pos-total"><span>Total</span><strong>₹{posTotal.toLocaleString("en-IN")}</strong></div></div>
            <div className="pos-payment"><span>Payment method</span><div><button type="button" className={posPaymentMethod === "Cash" ? "active" : ""} onClick={() => setPosPaymentMethod("Cash")}><Wallet size={15} /> Cash</button><button type="button" className={posPaymentMethod === "Card" ? "active" : ""} onClick={() => setPosPaymentMethod("Card")}><CreditCard size={15} /> Card</button><button type="button" className={posPaymentMethod === "UPI" ? "active" : ""} onClick={() => setPosPaymentMethod("UPI")}><span className="pos-payment-text">UPI</span></button></div></div>
            <button type="button" className="primary-button pos-complete-button" disabled={!selectedPosTerminal || !posCartLines.length || busy} onClick={completePosSale}><CreditCard size={16} /> Complete sale · ₹{posTotal.toLocaleString("en-IN")}</button>
          </aside>
        </div>
      </div>
    );
  }
  else if (active === "Order")
    content = (
      <>
        <section className="order-type-switcher" aria-label="Order type">
          <button type="button" className={orderView === "sales" ? "active" : ""} onClick={() => setOrderView("sales")}><ClipboardList size={17} /><span><strong>Sales orders</strong><small>Sell stored stock to a customer or store</small></span><b>{s.orders.length}</b></button>
          <button type="button" className={orderView === "purchase" ? "active" : ""} onClick={() => setOrderView("purchase")}><Download size={17} /><span><strong>Purchase orders</strong><small>Buy inventory from a vendor and match it at receiving</small></span><b>{s.purchaseOrders.filter((purchaseOrder) => !["Closed", "Received"].includes(purchaseOrder.status || "")).length}</b></button>
        </section>
        {orderView === "sales" ? <Panel
          title="Sales order management"
          description="Create a customer order from stored stock. Stock is reserved immediately and then flows to picking, packing, dispatch, and returns."
          actions={button("Create sales order", "order", reserveForm)}
        >{orderTable()}</Panel> : <Panel
          title="Purchase order management"
          description="Create a vendor order for inventory replenishment. Send it to Receiving, match the invoice, tick the scanned items, and put the accepted stock away on a shelf."
          actions={button("Create purchase order", "purchaseOrder", purchaseOrderForm)}
        >
          <div className="order-flow-note"><strong>Connected flow</strong><span>Purchase order → Receiving match → Inventory at RECEIVING → Shelf management put-away → Available stock</span></div>
          {purchaseOrderTable}
        </Panel>}
      </>
    );
  else if (active === "Picking & Packing")
    content = (
      <>
        <ConsolidatedPicking
          state={s}
          user={user}
          warehouseScope={warehouseScope}
          action={action}
          refresh={refresh}
        />
        <section className="packing-handoff-card" aria-label="Packing handoff">
          <div className="packing-handoff-copy"><span className="operations-overline">PACKING HANDOFF</span><h2>Turn picked orders into dispatch-ready packages</h2><p>Use the printed pick list to collect items, then verify each picked order here before recording packaging and shipping details.</p></div>
          <div className="packing-handoff-stats"><div><span>Picked</span><strong>{s.orders.filter((order) => order.status === "Picked").length}</strong><small>ready for verification</small></div><div><span>In packing</span><strong>{s.orders.filter((order) => order.status === "Packing").length}</strong><small>partially verified</small></div><div><span>Packed</span><strong>{s.orders.filter((order) => order.status === "Packed").length}</strong><small>ready to dispatch</small></div></div>
        </section>
        <Panel
          title="Packing station"
          description="Select a picked order, scan each product, then record package dimensions and weight before dispatch."
          actions={button("Pack order", "pack", () =>
            open("Verify and pack", "pack", [
              {
                key: "order",
                label: "Picked order",
                options: orderOptions(["Picking", "Picked", "Packing"]),
              },
              { key: "productBarcode", label: "Product barcode" },
              { ...qtyField, label: "Verified packed quantity" },
              { key: "material", label: "Packaging material" },
              { key: "dimensions", label: "Dimensions (L × W × H in cm)" },
              { key: "weight", label: "Weight in kg", kind: "decimal" },
            ]),
          )}
        >
          {orderTable(["Picked", "Packing", "Packed"])}
        </Panel>
      </>
    );
  else if (active === "Dispatch") {
    const packedOrders = Array.from(new Map(filtered(s.orders.filter((o) => o.status === "Packed")).map((o) => [o.id, o])).values());
    const dispatchedOrders = filtered(s.orders.filter((o) => o.status === "Dispatched"));
    const inTransit = dispatchedOrders.filter((o) => o.delivery !== "Delivered").length;
    const exceptions = dispatchedOrders.filter((o) => o.delivery === "Delivery exception").length;
    const dispatchForm = (order?: Order) => open("Dispatch packed order", "dispatch", [
      { key: "order", label: "Packed order", options: order ? [{ value: order.id, label: `${order.id} · ${order.customer} · ${order.picked} units packed` }] : packedOrders.map((o) => ({ value: o.id, label: `${o.id} · ${o.customer} · ${o.picked} units packed` })) },
      { ...qtyField, label: "Packed quantity", value: order ? String(order.picked) : undefined, hint: "Must match the quantity confirmed during packing." },
      { key: "courier", label: "Courier / transport" },
      { key: "tracking", label: "Tracking / shipment reference" },
      { key: "vehicleNumber", label: "Vehicle number", optional: true },
      { key: "receiverStore", label: "Receiver store / destination", optional: true },
      { key: "manifestReference", label: "Manifest / shipment reference", optional: true },
      { key: "dispatchNote", label: "Dispatch note", optional: true },
    ]);
    content = <>
      <section className="dispatch-summary-grid">
        <div className="dispatch-summary-card ready"><span>Ready to dispatch</span><strong>{packedOrders.length}</strong><small>{packedOrders.reduce((sum, o) => sum + o.picked, 0)} packed units</small></div>
        <div className="dispatch-summary-card transit"><span>In transit</span><strong>{inTransit}</strong><small>Carrier handoffs active</small></div>
        <div className="dispatch-summary-card exception"><span>Delivery exceptions</span><strong>{exceptions}</strong><small>Needs follow-up</small></div>
        <div className="dispatch-summary-card delivered"><span>Delivered</span><strong>{dispatchedOrders.filter((o) => o.delivery === "Delivered").length}</strong><small>Completed shipments</small></div>
      </section>
      <Panel title="Ready to dispatch" description="Only orders marked Packed appear here. Confirm the package and hand it to the carrier to deduct stock and start shipment tracking." actions={can(user.role, "dispatch") ? <button className="primary-button" onClick={() => dispatchForm()}><Truck size={15} /> Dispatch packed order</button> : null} className="dispatch-queue-panel">
        <Table headers={["Order / customer", "Warehouse", "Packed units", "Destination", "Packed by", "Action"]} searchPlaceholder="Search packed orders…" rows={packedOrders.map((o) => [
          <><strong>{o.id}</strong><br /><span>{o.customer}</span></>,
          o.warehouse ? s.warehouses.find((warehouse) => warehouse.id === o.warehouse)?.name || o.warehouse : "Legacy",
          <strong>{o.picked} units</strong>,
          o.receiverStore || "Customer delivery",
          o.packedBy || "Packing team",
          <button className="row-link" onClick={() => dispatchForm(o)}>Dispatch</button>,
        ])} />
        {!packedOrders.length && <div className="dispatch-empty-state"><strong>No packed orders are ready yet.</strong><span>Complete Packing for a picked order first. It will appear here once every line is packed and verified.</span><button className="row-link" onClick={() => setActive("Picking & Packing")}>Open Picking &amp; Packing</button></div>}
      </Panel>
      <Panel title="Shipment tracking" description="Monitor carrier handoffs and update delivery outcomes without changing the original sales order." actions={button("Update delivery", "delivery", () => open("Update shipping status", "delivery", [{ key: "order", label: "Dispatched order", options: orderOptions(["Dispatched"]) }, { key: "delivery", label: "Delivery status", options: ["In transit", "Delivered", "Delivery exception"].map((x) => ({ value: x, label: x })) }, { key: "proofOfDelivery", label: "Proof of delivery reference", optional: true }]))}>
        <Table headers={["Order / customer", "Carrier", "Tracking", "Destination", "Delivery", "Dispatched"]} searchPlaceholder="Search shipments…" rows={dispatchedOrders.map((o) => [
          <><strong>{o.id}</strong><br /><span>{o.customer}</span></>, o.courier, o.tracking, o.receiverStore || "Customer delivery",
          <span className={`status ${o.delivery === "Delivery exception" ? "critical" : o.delivery === "Delivered" ? "healthy" : "low-stock"}`}>{o.delivery}</span>,
          o.dispatchedAt ? new Date(o.dispatchedAt).toLocaleDateString("en-IN") : "—",
        ])} />
      </Panel>
    </>;
  }
  else if (active === "Return") {
    const returnRestock = s.returns.filter((item) => item.disposition === "Restock").length;
    const returnQuarantine = s.returns.filter((item) => item.disposition === "Quarantine").length;
    content = (
      <>
        <div className="workflow-summary-bar"><span><strong>{s.returns.length}</strong> returns logged</span><span><strong>{returnRestock}</strong> awaiting putaway</span><span><strong>{returnQuarantine}</strong> quarantined</span><span>Every return is tied to a dispatched order</span></div>
        <Panel
          title="Returns intake"
          description="Inspect shipped goods, record the reason, and choose whether accepted stock returns to Receiving or goes to quarantine."
          actions={button("Register return", "return", () =>
            open("Inspect customer return", "return", [
              { key: "order", label: "Dispatched order", options: orderOptions(["Dispatched"]) },
              productField,
              qtyField,
              { key: "disposition", label: "Inspection decision", options: [
                { value: "Restock", label: "Passed — send to Receiving for putaway" },
                { value: "Quarantine", label: "Failed — isolate from available stock" },
              ] },
              { key: "batch", label: "Returned batch (required for restock)" },
              { key: "expiry", label: "Expiry (required for restock)", kind: "date" },
              { key: "returnReference", label: "Return / RMA reference", optional: true },
              { key: "refundReference", label: "Refund / replacement reference", optional: true },
              { key: "inspectionNote", label: "Inspection notes", kind: "textarea", optional: true },
              reasonField,
            ]),
          )}
        >
          <Table
            headers={["Return", "Order", "Product", "Quantity", "Disposition", "Reason"]}
            searchPlaceholder="Search returns…"
            rows={filtered(s.returns).map((r) => [
              r.id,
              r.order,
              s.products.find((product) => product.id === r.product)?.name || r.product || "—",
              r.qty,
              <Badge>{r.disposition === "Restock" ? "Restock / putaway" : "Quarantine"}</Badge>,
              r.reason,
            ])}
          />
        </Panel>
      </>
    );
  }
  else if (active === "ESL Management") {
    const eslDevices = s.eslDevices || [];
    const inventoryRows: { product: string; location: string; warehouse: string; qty: number }[] = [];
    for (const lot of s.lots.filter((item) => item.qty > 0)) {
      const key = `${lot.product}|${lot.location}`;
      const row = inventoryRows.find((item) => `${item.product}|${item.location}` === key);
      if (row) row.qty += lot.qty;
      else inventoryRows.push({ product: lot.product, location: lot.location, warehouse: lotWarehouse(s, lot) || "", qty: lot.qty });
    }
    const inventoryDeviceFor = (row: (typeof inventoryRows)[number]) => eslDevices.find((device) => device.location === row.location && device.product === row.product) || eslDevices.find((device) => device.location === row.location);
    const assignedInventoryRows = inventoryRows.filter((row) => Boolean(inventoryDeviceFor(row)));
    const alignedCount = assignedInventoryRows.filter((row) => inventoryDeviceFor(row)?.product === row.product).length;
    const unlinkedDevices = eslDevices.filter((device) => !device.location && !device.product);
    const eslFields = (device?: NonNullable<PublicState["eslDevices"]>[number], preset?: { warehouse?: string; location?: string; product?: string }) => [
      { key: "id", label: "ESL device ID", value: device?.id || "" },
      { key: "name", label: "Display name", value: device?.name || "" },
      { key: "serial", label: "Hardware serial", value: device?.serial || "" },
      { key: "warehouse", label: "Warehouse", options: options(s.warehouses), value: device?.warehouse || preset?.warehouse || (warehouseScope === "ALL" ? s.warehouses[0]?.id || "" : warehouseScope) },
      { key: "location", label: "Shelf / location", options: [{ value: "", label: "Unassigned" }, ...options(s.locations)], value: device?.location || preset?.location || "", optional: true },
      { key: "product", label: "Displayed product", options: [{ value: "", label: "Unassigned" }, ...options(s.products)], value: device?.product || preset?.product || "", optional: true },
      { key: "battery", label: "Battery percentage", kind: "number", value: String(device?.battery ?? 100) },
    ];
    content = (
      <>
        <div className="workflow-summary-bar"><span><strong>{inventoryRows.length}</strong> inventory positions</span><span><strong>{alignedCount}</strong> aligned to ESL</span><span><strong>{inventoryRows.length - alignedCount}</strong> without ESL</span><span><strong>{eslDevices.length}</strong> registered devices</span></div>
        <Panel className="esl-management-panel" title="Electronic shelf labels" description="Every inventory position is listed here. Attach an ESL to each location and the product, price, promotion, quantity, and status stay aligned." actions={can(user.role, "master") ? <div className="inline-actions"><button className="secondary-button" onClick={() => action({ type: "eslDevice", action: "seedAll" })}>Add ESLs for all positions</button><button className="primary-button" onClick={() => open("Register ESL device", "eslDevice", eslFields(), { action: "upsert" })}>Add ESL device</button></div> : null}>
          <Table
            className="esl-management-table"
            headers={["Product inventory", "Location", "Inventory", "ESL status", "ESL details", "Actions"]}
            searchPlaceholder="Search product, location or ESL…"
            rows={inventoryRows.map((row) => {
              const product = s.products.find((item) => item.id === row.product);
              const location = s.locations.find((item) => item.id === row.location);
              const device = inventoryDeviceFor(row);
              const aligned = Boolean(device && device.product === row.product);
              return [
                <span className="esl-product-cell"><strong>{product?.name || row.product}</strong><small className="muted">{row.product} · {product?.barcode || "No barcode"}</small></span>,
                <span className="esl-location-cell"><strong>{location?.name || row.location}</strong><small className="muted">{row.warehouse}</small></span>,
                <span className="esl-inventory-match aligned"><strong>{row.qty.toLocaleString()} units</strong><small>₹{(product?.price || 0).toLocaleString("en-IN")} · {product?.promotion || "No promotion"}</small></span>,
                device ? <span className={`esl-inventory-match ${aligned ? "aligned" : ""}`}><Badge>{aligned ? device.status : "Needs alignment"}</Badge><small>{aligned ? "Matched to this shelf" : `Showing ${device.product || "no product"}`}</small></span> : <Badge>Not assigned</Badge>,
                device ? <span className="esl-device-cell"><strong>{device.name}</strong><small className="muted">{device.id} · {device.serial} · {device.battery}% battery</small></span> : <span className="muted">No ESL attached to this inventory position</span>,
                <div className="inline-actions esl-row-actions">{device && <button className="icon-button esl-preview-button" type="button" aria-label={`Preview ${device.name}`} title="Preview ESL" onClick={() => setEslPreviewDevice(device)}><Eye size={15} /></button>}{can(user.role, "master") && (device ? <><button className="icon-button" type="button" aria-label={`Edit ${device.name}`} title="Edit ESL" onClick={() => open("Edit ESL device", "eslDevice", eslFields(device), { action: "upsert" })}><Pencil size={14} /></button><button className="icon-button" type="button" aria-label={`Sync ${device.name}`} title="Sync ESL" onClick={() => action({ type: "eslDevice", action: "sync", id: device.id })}><RefreshCw size={14} /></button>{!aligned && <button className="icon-button" type="button" aria-label={`Align ${device.name}`} title="Align ESL" onClick={() => action({ type: "eslDevice", action: "align", id: device.id })}><Link2 size={14} /></button>}<button className="icon-button danger-button" type="button" aria-label={`Unlink ${device.name}`} title="Unlink ESL" onClick={() => action({ type: "eslDevice", action: "unlink", id: device.id })}><Unlink size={14} /></button></> : <button className="icon-button" type="button" aria-label={`Assign ESL to ${product?.name || row.product}`} title="Assign ESL" onClick={() => open("Attach ESL to inventory", "eslDevice", eslFields(undefined, { warehouse: row.warehouse, location: row.location, product: row.product }), { action: "upsert" })}><Link2 size={14} /></button>)}</div>,
              ];
            })}
          />
        </Panel>
        {unlinkedDevices.length > 0 && <Panel className="esl-unlinked-panel" title="Unlinked ESL devices" description="These registered devices are blank and ready to assign to a product inventory position.">
          <Table className="esl-unlinked-table" headers={["Device", "Serial", "Status", "Battery", "Actions"]} rows={unlinkedDevices.map((device) => [
            <span><strong>{device.name}</strong><small className="muted">{device.id}</small></span>,
            device.serial,
            <Badge>{device.status}</Badge>,
            `${device.battery}%`,
            <div className="inline-actions esl-row-actions"><button className="icon-button esl-preview-button" type="button" aria-label={`Preview ${device.name}`} title="Preview ESL" onClick={() => setEslPreviewDevice(device)}><Eye size={15} /></button>{can(user.role, "master") && <button className="icon-button" type="button" aria-label={`Assign ${device.name}`} title="Assign ESL" onClick={() => open("Assign ESL device", "eslDevice", eslFields(device), { action: "upsert" })}><Link2 size={14} /></button>}</div>,
          ])} />
        </Panel>}
      </>
    );
  }
  else if (active === "Vendor Management")
    content = (
      <>
        <Panel
          title="Vendor management"
          description="Create and maintain the suppliers used by purchase orders and receiving."
          actions={button("Add vendor", "master", () =>
            open(
              "New vendor",
              "master",
              [
                { key: "id", label: "Vendor ID" },
                { key: "name", label: "Vendor name" },
              ],
              { entity: "Supplier" },
            )
          )}
        >
          <Table
            headers={["ID", "Vendor", "Edit"]}
            rows={s.suppliers.map((supplier) => [
              supplier.id,
              supplier.name,
              button("Edit", "updateMaster", () =>
                open(
                  "Edit vendor",
                  "updateMaster",
                  [{ key: "name", label: "Vendor name", value: supplier.name }],
                  { entity: "Supplier", id: supplier.id },
                ),
              ),
            ])}
          />
        </Panel>
      </>
    );
  else if (active === "Master Data")
    content = (
      <>
        <Panel
          title="Warehouse and location masters"
          description="Location IDs also act as scanner barcodes; capacity is measured in units."
          actions={
            <>
              {button("Add warehouse", "master", () =>
                open(
                  "New warehouse",
                  "master",
                  [
                    { key: "id", label: "Warehouse ID" },
                    { key: "name", label: "Warehouse name" },
                  ],
                  { entity: "Warehouse" },
                ),
              )}
              {button("Add location", "master", () =>
                open(
                  "New storage location",
                  "master",
                  [
                    { key: "id", label: "Location ID / barcode" },
                    { key: "name", label: "Location name" },
                    {
                      key: "warehouse",
                      label: "Warehouse",
                      options: options(s.warehouses),
                    },
                    { key: "zone", label: "Zone (alphabetic)", optional: true },
                    { key: "rack", label: "Rack", optional: true },
                    { key: "row", label: "Row", kind: "number", optional: true },
                    { key: "column", label: "Column", kind: "number", optional: true },
                    {
                      key: "capacity",
                      label: "Capacity in units",
                      kind: "number",
                    },
                    {
                      key: "kind",
                      label: "Location type",
                      options: ["Storage", "Pick face"].map((x) => ({
                        value: x,
                        label: x,
                      })),
                    },
                  ],
                  { entity: "Location" },
                ),
              )}
            </>
          }
        >
          <Table
            headers={[
              "Location / Barcode",
              "Warehouse",
              "Type",
              "Used / Capacity",
              "Utilization",
              "Actions",
            ]}
            rows={s.locations.map((l) => {
              const used = s.lots
                .filter((x) => x.location === l.id)
                .reduce((n, x) => n + x.qty, 0);
              return [
                l.id,
                s.warehouses.find((w) => w.id === l.warehouse)?.name ||
                  l.warehouse,
                l.kind,
                `${used} / ${l.capacity}`,
                `${Math.round((used / l.capacity) * 100)}%`,
                <div className="inline-actions"><button className="secondary-button" onClick={() => open(
                    "Edit location capacity",
                    "updateMaster",
                    [
                      {
                        key: "capacity",
                        label: "Capacity in units",
                        kind: "number",
                        value: String(l.capacity),
                      },
                    ],
                    { entity: "Location", id: l.id },
                  )}>Capacity</button><button className="secondary-button danger-button" disabled={used > 0} title={used > 0 ? "Move stock before deleting" : "Delete empty location"} onClick={() => { if (window.confirm(`Delete location ${l.id}?`)) action({ type: "deleteMaster", entity: "Location", id: l.id }); }}>Delete</button></div>,
              ];
            })}
          />
        </Panel>
        <Panel title="Receiving settings" description="Used to set the expiry when a product has no shelf life of its own" actions={can(user.role, "master") ? <button className="secondary-button" onClick={() => open("Global receiving settings", "receivingSettings", [{ key: "days", label: "Global receiving shelf life (days)", kind: "number", value: String(s.settings?.receivingDefaultShelfLifeDays ?? DEFAULT_GLOBAL_SHELF_LIFE_DAYS), hint: "Whole number above 0; maximum 3650 days." }])}>Edit setting</button> : null}>
          <p className="panel-note">Current value: {s.settings?.receivingDefaultShelfLifeDays ?? DEFAULT_GLOBAL_SHELF_LIFE_DAYS} days</p>
        </Panel>
        <Panel
          title="Product master"
          actions={<div className="inline-actions">{s.sampleProducts.length > 0 && <button className="secondary-button" onClick={() => { if (window.confirm(`Register all ${s.sampleProducts.length} Sample Dataset products in Product Master?`)) action({ type: "registerSampleProducts" }); }}>Register all sample products</button>}{button("Add product", "master", () =>
            open(
              "New product",
              "master",
              [
                { key: "id", label: "SKU" },
                { key: "name", label: "Product name" },
                { key: "category", label: "Category" },
                { key: "barcode", label: "Product barcode" },
                {
                  key: "minimum",
                  label: "Low-stock threshold",
                  kind: "number",
                },
                { key: "price", label: "Price (INR)", kind: "number" },
                { key: "promotion", label: "Promotion", optional: true },
                { key: "defaultManufacturingDate", label: "Default production date", kind: "date", optional: true },
                { key: "defaultExpiry", label: "Default expiry", kind: "date", optional: true },
                { key: "defaultShelfLifeDays", label: "Default shelf life (days)", kind: "number", optional: true, hint: "Takes priority over fixed production and expiry dates." },
              ],
              { entity: "Product" },
            ),
          )}</div>}
        >
          {s.sampleProducts.length > 0 && <p className="sample-product-warning">{s.sampleProducts.length} Sample Dataset product{s.sampleProducts.length === 1 ? "" : "s"} are not registered for production receiving.</p>}
          <Table
            headers={[
              "SKU",
              "Product",
              "Barcode",
              "Category",
              "Minimum",
              "Price / Promotion",
              "Edit",
            ]}
            rows={filtered(s.products).map((p) => [
              p.id,
              <span>{p.name} {p.defaultExpiry && p.defaultExpiry < today() && <Badge>Default expiry passed</Badge>}</span>,
              p.barcode,
              p.category,
              p.minimum,
              `₹${p.price} ${p.promotion}`,
              button("Edit", "updateMaster", () => editProduct(p)),
            ])}
          />
        </Panel>
        <Panel title="Warehouses">
          <Table
            headers={["ID", "Name", "Edit"]}
            rows={s.warehouses.map((w) => [
              w.id,
              w.name,
              button("Edit", "updateMaster", () =>
                open(
                  "Edit warehouse",
                  "updateMaster",
                  [{ key: "name", label: "Warehouse name", value: w.name }],
                  { entity: "Warehouse", id: w.id },
                ),
              ),
            ])}
          />
        </Panel>
        <Panel
          title="Supplier master"
          actions={button("Add supplier", "master", () =>
            open(
              "New supplier",
              "master",
              [
                { key: "id", label: "Supplier ID" },
                { key: "name", label: "Supplier name" },
              ],
              { entity: "Supplier" },
            ),
          )}
        >
          <Table
            headers={["ID", "Supplier", "Edit"]}
            rows={s.suppliers.map((x) => [
              x.id,
              x.name,
              button("Edit", "updateMaster", () =>
                open(
                  "Edit supplier",
                  "updateMaster",
                  [{ key: "name", label: "Supplier name", value: x.name }],
                  { entity: "Supplier", id: x.id },
                ),
              ),
            ])}
          />
        </Panel>
      </>
    );
  else if (active === "Team") {
    const activeUsers = s.users.filter((member) => member.active);
    content = (
      <>
      <div className="workflow-summary-bar"><span><strong>{activeUsers.length}</strong> active users</span><span><strong>{activeUsers.filter((member) => member.role === "Operator").length}</strong> operators</span><span><strong>{activeUsers.filter((member) => member.role === "Supervisor").length}</strong> supervisors</span><span><strong>{s.users.filter((member) => !member.active).length}</strong> disabled</span></div>
      <Panel
        title="Users and access roles"
        description="Manage who can operate the warehouse. Admins control access; supervisors approve work; operators execute assigned tasks; viewers can only read."
        actions={button("Add user", "user", () =>
          open("Create warehouse user", "user", [
            { key: "id", label: "User ID" },
            { key: "name", label: "Full name" },
            {
              key: "role",
              label: "Role",
              options: ["Admin", "Supervisor", "Operator", "Viewer"].map(
                (x) => ({ value: x, label: x }),
              ),
            },
          ]),
        )}
      >
        <Table
          headers={["User ID", "Name", "Role", "Status", "Manage"]}
          rows={s.users.map((u) => [
            u.id,
            u.name,
            <Badge>{u.role}</Badge>,
            u.active ? "Active" : "Disabled",
            button("Edit", "userUpdate", () =>
              open(
                "Manage user",
                "userUpdate",
                [
                  { key: "name", label: "Full name", value: u.name },
                  {
                    key: "role",
                    label: "Role",
                    value: u.role,
                    options: ["Admin", "Supervisor", "Operator", "Viewer"].map(
                      (x) => ({ value: x, label: x }),
                    ),
                  },
                  {
                    key: "active",
                    label: "Account status",
                    value: u.active ? "Active" : "Disabled",
                    options: ["Active", "Disabled"].map((x) => ({
                      value: x,
                      label: x,
                    })),
                  },
                ],
                { id: u.id },
              ),
            ),
          ])}
        />
      </Panel>
      </>
    );
  }
  else if (active === "Integrations")
    content = (
      <>
        <Panel
          title="Integration contracts"
          description="Manual file adapters. No live ERP, POS or ESL endpoint is connected."
        >
          <Table
            headers={[
              "System",
              "Ownership",
              "Direction / Schedule",
              "Status",
              "Actions",
            ]}
            rows={s.connectors.map((x) => [
              <strong>{x.system}</strong>,
              <span className="wrap-cell">{x.owner}</span>,
              <span className="wrap-cell">
                {x.direction}
                <br />
                {x.frequency}
              </span>,
              <Badge>
                {x.enabled ? "Manual exchange enabled" : "Disabled"}
              </Badge>,
              <div className="inline-actions">
                {button(x.enabled ? "Disable" : "Enable", "connector", () =>
                  action({
                    type: "connector",
                    system: x.system,
                    enabled: !x.enabled,
                  }),
                )}
                {x.system !== "ESL" &&
                  button("Import / retry", "import", () =>
                    open(
                      `Import ${x.system} event`,
                      "import",
                      [
                        {
                          key: "key",
                          label: "External event ID (same ID for retries)",
                        },
                        {
                          key: "payload",
                          label: "JSON payload",
                          kind: "textarea",
                          value:
                            x.system === "ERP"
                              ? JSON.stringify(
                                  {
                                    entity: "Purchase order",
                                    id: "PO-100",
                                    supplier: "SUP-01",
                                    product: "WH-2401-BLK",
                                    qty: 10,
                                  },
                                  null,
                                  2,
                                )
                              : JSON.stringify(
                                  {
                                    entity: "Store stock",
                                    store: "STORE-01",
                                    product: "WH-2401-BLK",
                                    qty: 20,
                                  },
                                  null,
                                  2,
                                ),
                        },
                      ],
                      { system: x.system },
                    ),
                  )}
                <button
                  disabled={!x.enabled}
                  className="secondary-button"
                  onClick={() =>
                    download(
                      `${x.system.toLowerCase()}-feed.json`,
                      x.system === "ESL"
                        ? s.products.map((p) => ({
                            sku: p.id,
                            price: p.price,
                            promotion: p.promotion,
                            shelfStock: s.lots
                              .filter(
                                (l) =>
                                  l.product === p.id &&
                                  s.locations.find((x) => x.id === l.location)
                                    ?.kind === "Pick face",
                              )
                              .reduce((n, l) => n + available(l), 0),
                          }))
                        : {
                            stock: s.lots,
                            movements: s.events,
                            storeStock: s.storeStock,
                          },
                    )
                  }
                >
                  Export feed
                </button>
              </div>,
            ])}
          />
          <p className="panel-note">
            ERP accepts Product, Supplier, Purchase order and Sales order
            events. POS accepts Sale, Customer return and Store stock. External
            event IDs prevent duplicate processing. Failed imports are logged
            and can be retried with the same ID after correction.
          </p>
        </Panel>
        <Panel
          title="Sync history"
          description="Failed imports leave inventory unchanged; successful events are idempotent."
        >
          <Table
            headers={[
              "System",
              "Event ID",
              "Result",
              "Attempts",
              "Details",
              "Time",
            ]}
            rows={s.syncs.map((x) => [
              x.system,
              x.key,
              <Badge>{x.status}</Badge>,
              x.attempts,
              <span className="wrap-cell">{x.detail}</span>,
              new Date(x.at).toLocaleString("en-IN"),
            ])}
          />
        </Panel>
        <Panel title="Store stock">
          <Table
            headers={["Store", "SKU", "Quantity"]}
            rows={s.storeStock.map((x) => [x.store, x.product, x.qty])}
          />
        </Panel>
      </>
    );
  else if (active === "Store Transfer")
    content = (
      <>
        <div className="workflow-summary-bar"><span><strong>{s.transfers.filter((transfer) => ["Draft", "Requested"].includes(transfer.status)).length}</strong> awaiting approval</span><span><strong>{s.transfers.filter((transfer) => ["Approved", "Picked", "Packed"].includes(transfer.status)).length}</strong> in fulfilment</span><span><strong>{s.transfers.filter((transfer) => transfer.status === "In Transit").length}</strong> in transit</span><span><strong>{s.transfers.filter((transfer) => transfer.status === "Received with Discrepancy").length}</strong> discrepancies</span></div>
        <Panel title="Transfer control" description="Move stock between shops or from a warehouse to a shop. Approval comes before dispatch; destination stock updates only after receipt confirmation." actions={<div className="inline-actions">{button("Create shop transfer", "transfer", () => { setTransferLines([{ product: "", qty: "1" }]); open("Create shop transfer", "transfer", [
          { key: "action", label: "Action", value: "create" },
          { key: "source", label: "Source shop", options: options(s.stores) },
          { key: "destination", label: "Destination shop", options: options(s.stores) },
        ], { multiProduct: "transfer" }); })}{button("Create warehouse → store", "transfer", () => { setTransferLines([{ product: "", qty: "1" }]); open("Create warehouse to store transfer", "transfer", [
          { key: "action", label: "Action", value: "createWarehouse" }, { key: "sourceWarehouse", label: "Source warehouse", options: options(s.warehouses) }, { key: "destination", label: "Destination store", options: options(s.stores) },
        ], { multiProduct: "transferWarehouse" }); })}</div>}>
          <Table headers={["Reference", "Source", "Destination", "Lines", "Status", "Next action"]} searchPlaceholder="Search transfers…" rows={s.transfers.map((transfer) => [transfer.id, transfer.sourceType === "Warehouse" ? `${transfer.source} (warehouse)` : transfer.source, transfer.destination, transfer.lines.map((line) => `${s.products.find((product) => product.id === line.product)?.name || line.product} × ${line.qty}`).join(" · "), <Badge>{transfer.status}</Badge>, <div className="inline-actions">{transfer.status === "Draft" && button("Approve", "transfer", () => action({ type: "transfer", action: "approve", transfer: transfer.id }))}{transfer.status === "Draft" && button("Cancel", "transfer", () => action({ type: "transfer", action: "cancel", transfer: transfer.id }))}{transfer.sourceType === "Warehouse" && transfer.status === "Approved" && button("Pick", "transfer", () => action({ type: "transfer", action: "pick", transfer: transfer.id }))}{transfer.sourceType === "Warehouse" && transfer.status === "Picked" && button("Pack", "transfer", () => action({ type: "transfer", action: "pack", transfer: transfer.id }))}{((transfer.sourceType === "Warehouse" && transfer.status === "Packed") || (transfer.sourceType !== "Warehouse" && transfer.status === "Approved")) && button("Dispatch", "transfer", () => action({ type: "transfer", action: "dispatch", transfer: transfer.id }))}{["In Transit", "Dispatched"].includes(transfer.status) && button("Confirm receipt", "transfer", () => { setTransferReceiveLines(transfer.lines.map((line) => ({ product: line.product, qty: String(line.qty) }))); open("Confirm transfer receipt", "transfer", [{ key: "action", label: "Action", value: "receive" }, { key: "transfer", label: "Transfer", value: transfer.id }, { key: "reason", label: "Discrepancy reason", optional: true }], { multiProduct: "transferReceive" }); })}</div>])}/>
        </Panel>
        <Panel title="Shop stock" description="In-transit stock is excluded until the destination confirms receipt."><Table headers={["Shop", "SKU", "Quantity"]} rows={s.storeStock.map((x) => [x.store, x.product, x.qty])}/></Panel>
      </>
    );
  else
    content = (
      <>
        <Panel
          title="Operational reports"
          description="Reports reflect current persisted records. Export for reconciliation."
          actions={
            <>
              <button className="secondary-button" onClick={report}>
                Export full report
              </button>
              <button className="secondary-button" onClick={excel}>
                Excel report
              </button>
              <button
                className="secondary-button"
                onClick={() => download("inventory.csv", csv(s.lots))}
              >
                Inventory CSV
              </button>
              <button
                className="secondary-button"
                onClick={() => download("movements.csv", csv(s.events))}
              >
                Movements CSV
              </button>
            </>
          }
        >
          <Table
            headers={["Metric", "Value"]}
            rows={[
              ["Physical stock", total],
              ["Reserved stock", reserved],
              ["Available stock", free],
              [
                "Shipped units",
                s.orders
                  .filter((o) => o.status === "Dispatched")
                  .reduce((n, o) => n + o.picked, 0),
              ],
              [
                "Completed dispatch rate",
                `${s.orders.length ? Math.round((s.orders.filter((o) => o.status === "Dispatched").length / s.orders.length) * 100) : 0}%`,
              ],
              [
                "Pending approvals",
                s.approvals.filter((a) => a.status === "Pending").length,
              ],
              ["Exceptions / alerts", alerts.length],
            ]}
          />
        </Panel>
        <Panel title="Exception alerts">
          {alerts.length ? (
            alerts.map((a, i) => (
              <p className="alert-row" key={i}>
                {a}
              </p>
            ))
          ) : (
            <p className="empty-state">No active exceptions.</p>
          )}
        </Panel>
        <Panel title="Audit and stock movement history">
          <Table
            headers={[
              "Time (IST)",
              "Actor",
              "Action",
              "Reference",
              "Movement / Detail",
            ]}
            rows={filtered(s.events).map((e) => [
              new Date(e.at).toLocaleString("en-IN", {
                timeZone: "Asia/Kolkata",
              }),
              e.actor,
              e.action,
              e.reference,
              <span className="wrap-cell">{e.detail}</span>,
            ])}
          />
        </Panel>
      </>
    );
  if (active === "Decision Simulator") content = null;
  return (
    <div className="app-shell">
      <aside className={`sidebar${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
        <button
          type="button"
          onClick={() => {
            const nextCollapsed = !sidebarCollapsed;
            if (nextCollapsed) setNavGroupsOpen({ Operations: true, Fulfilment: true, Workspace: true });
            setSidebarCollapsed(nextCollapsed);
          }}
          className="brand"
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!sidebarCollapsed}
        >
          <div className="brand-mark">
            <Boxes size={21} />
          </div>
          <span className="brand-copy">
            <strong>Dataspan <span className="brand-period">WMS</span></strong>
            <small>by Dataspan Technologies</small>
          </span>
        </button>
        <nav aria-label="Main navigation">
          {[
            // Temporarily hidden: "Decision Simulator"
            { label: "Operations", items: ["Dashboard", "Receiving", "Warehouse", "Inventory", "POS", "ESL Management"] },
            { label: "Fulfilment", items: ["Order", "Picking & Packing", "Dispatch", "Return", "Store Transfer", "RouteSync"] },
            { label: "Workspace", items: ["Team", "Vendor Management"] },
          ].map((group) => (
            <div className={`nav-group nav-group-${group.label.toLowerCase()} ${navGroupsOpen[group.label] ? "open" : "closed"}`} key={group.label}>
              <button type="button" className="nav-group-toggle" title={`${navGroupsOpen[group.label] ? "Collapse" : "Expand"} ${group.label}`} aria-label={`${navGroupsOpen[group.label] ? "Collapse" : "Expand"} ${group.label} navigation`} aria-expanded={navGroupsOpen[group.label]} onClick={() => setNavGroupsOpen((current) => ({ ...current, [group.label]: !current[group.label] }))}>
                <span className="nav-label">{group.label}</span>
                <ChevronRight size={14} />
              </button>
              {navGroupsOpen[group.label] && group.items.map((label) => {
                const item = navigation.find((entry) => entry.label === label);
                if (!item) return null;
                const Icon = item.icon;
                const itemClassName = isSidebarGlowItem(item.label) ? "nav-item nav-item-esl-alert" : "nav-item";
                const itemContent = <>
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  <span className={isSidebarGlowItem(item.label) ? "nav-esl-alert-text" : undefined}>{sidebarNavigationLabel(item.label)}</span>
                  {item.label === "Order" && <small>{s.orders.filter((o) => !["Dispatched", "Cancelled"].includes(o.status)).length}</small>}
                </>;
                if (item.label === "RouteSync") {
                  return <a
                    href="https://routesync.dataspantechnologies.com/"
                    target="_blank"
                    rel="noreferrer"
                    title="Open RouteSync"
                    data-tooltip="RouteSync"
                    aria-label="Open RouteSync"
                    key={item.label}
                    className={itemClassName}
                  >
                    {itemContent}
                  </a>;
                }
                return <button
                  title={sidebarNavigationLabel(item.label)}
                  data-tooltip={sidebarNavigationLabel(item.label)}
                  key={item.label}
                  onClick={() => {
                    setActive(navigationPage(item.label));
                    setQuery("");
                    setError("");
                  }}
                  className={itemClassName}
                >
                  {itemContent}
                </button>;
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile">
            <div className="profile-avatar">
              {user.name
                .split(" ")
                .map((n) => n[0])
                .join("")}
            </div>
            <div className="profile-copy">
              <strong>{user.name}</strong>
              <span>{user.role}</span>
            </div>
            <button className="profile-logout" type="button" aria-label="Log out" title="Log out" onClick={() => void action({ type: "logout" })}>
              <LogOut size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>
      <div className={`main-area${sidebarCollapsed ? " sidebar-collapsed" : ""}`}>
        <header className="topbar">
          <div className="crumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            <strong>{navigationLabel(active)}</strong>
          </div>
          <div className="top-actions">
            <div className={`topbar-scope-picker${scopePickerOpen ? " open" : ""}`} style={active === "Decision Simulator" ? { display: "none" } : undefined}>
              <span>Warehouse</span>
              <button type="button" className="scope-picker-trigger" aria-label="Starting warehouse or substore" aria-haspopup="listbox" aria-expanded={scopePickerOpen} onClick={() => setScopePickerOpen((open) => !open)}>
                <Warehouse size={14} aria-hidden="true" />
                <span>{scopeLabel}</span>
                <ChevronDown size={15} aria-hidden="true" />
              </button>
              {scopePickerOpen && <div className="scope-picker-menu" role="listbox" aria-label="Choose warehouse">
                {[{ id: "ALL", name: "All warehouses" }, ...s.warehouses.map((warehouse) => ({ id: warehouse.id, name: warehouse.name }))].map((option) => (
                  <button type="button" role="option" aria-selected={warehouseScope === option.id} className={warehouseScope === option.id ? "selected" : ""} key={option.id} onClick={() => { setWarehouseScope(option.id); setScopePickerOpen(false); }}>
                    <span>{option.name}</span>
                    {warehouseScope === option.id && <span className="scope-picker-check">✓</span>}
                  </button>
                ))}
              </div>}
            </div>
            <button
              className="icon-button"
              aria-label="View exception alerts"
              onClick={() => setNotificationView(notificationView === "popover" ? "closed" : "popover")}
            >
              <Bell size={17} />
              {alerts.length > 0 && <i />}
            </button>
            <button
              className="icon-button"
              aria-label="Refresh warehouse data"
              onClick={refresh}
            >
              <RefreshCw size={16} />
            </button>
            <div className="date-picker">
              <span className="live-dot" />
              {new Date().toLocaleDateString("en-IN", {
                timeZone: "Asia/Kolkata",
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </div>
          </div>
        </header>
        <main data-page={active} className={`dashboard${active === "Receiving" ? " receiving-dashboard" : active === "Dashboard" ? " dashboard-overview" : active === "Warehouse" ? " warehouse-dashboard" : ""}`}>
          <section className="page-heading" style={active === "Decision Simulator" ? { display: "none" } : undefined}>
            <div>
              <div className="eyebrow">
                <span className="live-dot" /> WAREHOUSE OPERATIONS
              </div>
              <h1>
                {notificationView === "full" ? "Notifications" : active === "Dashboard" ? "Warehouse overview" : active === "Warehouse" ? "Shelf management" : active === "Inventory" ? "Product inventory" : navigationLabel(active)}
              </h1>
              <p>
                {notificationView === "full"
                  ? "Review inventory, expiry, receiving, fulfilment, and system alerts for the selected scope."
                  : active === "Dashboard"
                  ? "Monitor stock, inbound activity, and fulfilment from one place."
                  : active === "Receiving"
                    ? "Capture inbound deliveries, verify quantities, and send stock to putaway."
                    : active === "Warehouse"
                      ? "Find shelf capacity, place incoming stock, and keep locations organised."
                      : active === "Dispatch"
                        ? "Release packed orders to the carrier and keep every shipment traceable."
                        : "Connected operations. Accurate inventory. Every movement recorded."}
              </p>
            </div>
            <div className="heading-actions">
              {notificationView === "full" && <button className="secondary-button" onClick={() => setNotificationView("closed")}><ArrowRight size={15} style={{ transform: "rotate(180deg)" }} /> Back to dashboard</button>}
              {notificationView !== "full" && <button className="secondary-button" onClick={report}>
                <Download size={15} />
                Export report
              </button>}
              {notificationView !== "full" && <button className="secondary-button" onClick={excel}>
                <Download size={15} />
                Excel export
              </button>}
              {notificationView !== "full" && active === "Dashboard" && <button className="primary-button" onClick={() => setActive("Receiving")}><ClipboardCheck size={15} /> Start receiving</button>}
              {notificationView !== "full" && !["Receiving", "Warehouse", "Dispatch", "Decision Simulator"].includes(active) && button("Create order", "order", createOrderChooser)}
            </div>
          </section>
          {error && !modal && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {active !== "Receiving" && notificationView !== "closed" && (
            <section ref={notificationRef} className={`notification-center ${notificationView === "popover" ? "notification-popover" : "notification-full-page"}`} role="dialog" aria-label="Warehouse notifications">
              <div className="notification-center-header">
                <div>
                  <span className="notification-overline"><Bell size={13} /> NOTIFICATIONS</span>
                  <h2>{alerts.length ? `${alerts.length} items need attention` : "Everything is in order"}</h2>
                  <p>Operational alerts for {scopeLabel.toLowerCase()}</p>
                </div>
                <button aria-label="Close notifications" className="notification-close" onClick={() => setNotificationView("closed")}><X size={17} /></button>
              </div>
              <div className="notification-summary notification-group-summary">
                {notificationGroups.map((group) => (
                  <button className={"notification-group-card " + group.tone} key={group.id} onClick={() => { setNotificationFilter(group.label); if (notificationView === "popover") setNotificationView("full"); }}>
                    <span className="notification-group-count">{group.count}</span>
                    <span><strong>{group.label}</strong><small>{group.detail}</small></span>
                  </button>
                ))}
              </div>
              {notificationView === "full" && <div className="notification-filter-bar" role="tablist" aria-label="Filter notifications">
                <span>Filter by category</span>
                <div>{["All", ...notificationGroups.map((group) => group.label)].map((filter) => <button key={filter} className={notificationFilter === filter ? "active" : ""} role="tab" aria-selected={notificationFilter === filter} onClick={() => setNotificationFilter(filter)}>{filter}</button>)}</div>
                <small>{visibleNotificationItems.length} shown</small>
              </div>}
              <div className="notification-list">
                {visibleNotificationItems.map((item) => (
                  <article className={`notification-item ${item.severity}`} key={item.id}>
                    <span className="notification-severity" aria-hidden="true"><span /></span>
                    <div className="notification-content">
                      <div className="notification-item-top"><span className="notification-category">{item.category}</span><strong>{item.title}</strong></div>
                      <p>{item.detail}</p>
                      <small>{item.context}</small>
                    </div>
                    <button className="notification-review" onClick={() => { setActive(item.target); setNotificationView("closed"); }}>Review <ArrowRight size={13} /></button>
                  </article>
                ))}
                {!visibleNotificationItems.length && <div className="notification-empty"><span><ShieldCheck size={19} /></span><strong>{notificationItems.length ? "No alerts in this category" : "No active notifications"}</strong><p>{notificationItems.length ? "Choose another category to review the remaining alerts." : "Inventory, receiving, fulfilment, and integrations are clear for this scope."}</p></div>}
              </div>
              {notificationView === "popover" && <div className="notification-popover-footer"><span>{alerts.length ? "Grouped summary across this scope" : "No open alerts in this scope"}</span><button onClick={() => setNotificationView("full")}>View all notifications <ArrowRight size={13} /></button></div>}
            </section>
          )}
          {notificationView !== "full" && active === "Dashboard" && <section className="metrics-grid dashboard-metrics">
            {(active === "Dashboard" ? [
              {
                title: "Available inventory",
                value: overviewTotals.available,
                caption: "Units ready to allocate",
                icon: Boxes,
              },
              {
                title: "Inbound receipts",
                value: overviewReceipts,
                caption: "Recorded receiving activity",
                icon: Download,
              },
              {
                title: "Orders in progress",
                value: overviewTotals.openOrders,
                caption: "Reserved, picking and packing",
                icon: ClipboardList,
              },
              {
                title: "Ready to dispatch",
                value: overviewTotals.readyToShip,
                caption: "Units packed and verified",
                icon: Truck,
              },
            ] : [
              {
                title: "Physical inventory",
                value: total,
                caption: "Across receiving and storage",
                icon: Boxes,
              },
              {
                title: "Available stock",
                value: free,
                caption: `${reserved} units reserved`,
                icon: Package,
              },
              {
                title: "Expired stock",
                value: expiredBucket,
                caption: "Excluded from availability",
                icon: ShieldCheck,
              },
              {
                title: "Open orders",
                value: totals.openOrders,
                caption: "Reserved, picking and packing",
                icon: ClipboardList,
              },
              {
                title: "Ready to ship",
                value: packed,
                caption: "Packed and verified",
                icon: Truck,
              },
            ]).map((m) => (
              <article className="metric-card" key={m.title}>
                <div className="metric-top">
                  <span>{m.title}</span>
                  <div className="metric-icon">
                    <m.icon size={17} />
                  </div>
                </div>
                <div className="metric-value">{m.value.toLocaleString()}</div>
                <div className="metric-foot">{m.caption}</div>
                {active !== "Dashboard" && <div className="metric-foot">Scope: {scopeLabel}</div>}
              </article>
            ))}
          </section>}
          <div className="module-content">{notificationView !== "full" && active !== "Decision Simulator" ? content : null}<div style={{ display: active === "Decision Simulator" && notificationView !== "full" ? "block" : "none" }}><DecisionSimulator data={s} warehouse={warehouseScope} warehouses={s.warehouses} onWarehouseChange={setWarehouseScope}/></div></div>
          <footer className="dashboard-footer">
            <span>
              <MapPin size={13} />
              Northstar Supply · {s.warehouses.length} warehouses
            </span>
          <span className="dashboard-footer-brand"><strong>Dataspan WMS</strong><i>×</i><em>Dataspan Technologies</em><span>{user.role} · IST</span></span>
          </footer>
        </main>
      </div>
      {message && (
        <div className="toast" role="status">
          <ShieldCheck size={16} />
          {message}
        </div>
      )}
      {eslPreviewDevice && (() => {
        const previewProduct = s.products.find((product) => product.id === eslPreviewDevice.product);
        const previewLocation = s.locations.find((location) => location.id === eslPreviewDevice.location);
        const previewWarehouse = s.warehouses.find((warehouse) => warehouse.id === eslPreviewDevice.warehouse);
        const previewPrice = previewProduct?.price ?? 0;
        return <div className="esl-preview-backdrop" onClick={() => setEslPreviewDevice(null)}>
          <section className="panel esl-preview-modal" role="dialog" aria-modal="true" aria-labelledby="esl-preview-title" onClick={(event) => event.stopPropagation()}>
            <div className="panel-heading"><div><h2 id="esl-preview-title">ESL sample preview</h2><p>{eslPreviewDevice.name} · {eslPreviewDevice.id}</p></div><button className="icon-button" aria-label="Close ESL preview" onClick={() => setEslPreviewDevice(null)}><X size={17} /></button></div>
            <div className="esl-preview-body">
              <div className="esl-device-stage">
                <div className="esl-device-shell">
                  <div className="esl-side-barcode" aria-hidden="true">|||||||||<small>{eslPreviewDevice.serial.slice(-6)}</small></div>
                  <div className="esl-screen">
                    <div className="esl-screen-title">Electronic Shelf Label</div>
                    <div className="esl-screen-content">
                      <div className="esl-qr-grid" aria-label="Sample QR code">{Array.from({ length: 81 }, (_, index) => <i key={index} className={(index % 9 < 2 && index < 18) || (index % 9 > 6 && index < 18) || (index % 9 < 2 && index > 62) || ((index * 17 + index * index) % 7 < 3) ? "dark" : ""} />)}</div>
                      <div className="esl-product-copy"><strong>{previewProduct?.name || "Unassigned product"}</strong><span>{previewProduct?.category || "Product category"}</span><span>{previewProduct?.id || "No SKU"} · {previewProduct?.barcode || "No barcode"}</span></div>
                      <div className="esl-price"><small>₹</small><strong>{Math.floor(previewPrice).toLocaleString("en-IN")}</strong><sup>{String(Math.round((previewPrice % 1) * 100)).padStart(2, "0")}</sup></div>
                    </div>
                  </div>
                  <span className="esl-battery-dot" title={`${eslPreviewDevice.battery}% battery`} />
                </div>
              </div>
              <div className="esl-preview-details"><div><span>Warehouse</span><strong>{previewWarehouse?.name || eslPreviewDevice.warehouse}</strong></div><div><span>Shelf / location</span><strong>{previewLocation?.name || eslPreviewDevice.location || "Unassigned"}</strong></div><div><span>Promotion</span><strong>{previewProduct?.promotion || "No active promotion"}</strong></div><div><span>Device status</span><strong>{eslPreviewDevice.status} · {eslPreviewDevice.battery}% battery</strong></div></div>
            </div>
          </section>
        </div>;
      })()}
      {modal && (
        <div className="modal-backdrop">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="form-title"
            className="panel form-dialog"
          >
            <div className="panel-heading">
              <h2 id="form-title">{modal.title}</h2>
              <button
                className="icon-button"
                aria-label="Close form"
                onClick={() => setModal(null)}
              >
                <X size={17} />
              </button>
            </div>
            {modal.type === "orderChooser" ? (
              <div className="order-chooser">
                <p>Select the type of order you want to create.</p>
                <div className="order-chooser-grid">
                  <button type="button" className="order-chooser-card" onClick={reserveForm}>
                    <ClipboardList size={20} />
                    <span><strong>Sales order</strong><small>Sell stored stock to a customer or store.</small></span>
                  </button>
                  <button type="button" className="order-chooser-card" disabled={!can(user.role, "purchaseOrder")} onClick={purchaseOrderForm}>
                    <Download size={20} />
                    <span><strong>Purchase order</strong><small>Buy inventory from a vendor and receive it into a warehouse.</small></span>
                  </button>
                </div>
              </div>
            ) : <form onSubmit={submit}>
              <div className="form-grid">
                {modal.fields.map((f) => (
                  <label key={f.key}>
                    {f.label}
                    {f.options ? (
                      <select
                        name={f.key}
                        required={!f.optional}
                        {...(modal.extra?.multiProduct === "order" && f.key === "warehouse"
                          ? { value: orderWarehouse, onChange: (event: ChangeEvent<HTMLSelectElement>) => changeOrderWarehouse(event.target.value) }
                          : { defaultValue: f.value || "" })}
                      >
                        <option value="" disabled={!f.optional}>
                          {f.optional ? "None" : "Select…"}
                        </option>
                        {f.options.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : f.kind === "textarea" ? (
                      <textarea
                        name={f.key}
                        defaultValue={f.value}
                        required={!f.optional}
                        rows={9}
                      />
                    ) : (
                      <input
                        name={f.key}
                        type={
                          f.kind === "decimal" ? "number" : f.kind || "text"
                        }
                        step={
                          f.kind === "decimal"
                            ? "0.001"
                            : f.kind === "number"
                              ? "1"
                              : undefined
                        }
                        min={
                          ["number", "decimal"].includes(f.kind || "")
                            ? "0"
                            : f.kind === "date"
                              ? today()
                              : undefined
                        }
                        defaultValue={f.value}
                        required={!f.optional}
                        autoFocus={f === modal.fields[0]}
                        maxLength={f.kind === "password" ? 128 : 300}
                      />
                    )}
                    {f.hint && <small>{f.hint}</small>}
                  </label>
                ))}
              </div>
              {modal.extra?.multiProduct === "order" && (
                <div className="line-editor">
                  <div className="line-editor-heading">
                    <div><h3>Selected order products</h3><p>Choose products from the catalogue and adjust requested quantities.</p></div>
                    <button type="button" className="secondary-button" onClick={() => setOrderLines([...orderLines, { product: "", qty: "1" }])}>Add product</button>
                  </div>
                  {orderLines.map((line, index) => {
                    const product = s.products.find((p) => p.id === line.product);
                    const orderAvailability = productAvailability(s, orderWarehouse);
                    const availableQty = product ? orderAvailability.get(product.id)?.available || 0 : 0;
                    return <div className="line-editor-row order-line-row" key={index}>
                      <select aria-label={`Order product ${index + 1}`} disabled={!orderWarehouse} value={line.product} onChange={(e) => setOrderLines(orderLines.map((x, i) => i === index ? { ...x, product: e.target.value } : x))}>
                        <option value="">Select product…</option>
                        {naturalSort(s.products.filter((p) => orderAvailability.has(p.id)), (p) => p.name).map((p) => {
                          const summary = orderAvailability.get(p.id)!;
                          return <option key={p.id} value={p.id}>{p.id} · {p.name} · {summary.available} available{summary.earliestExpiry ? ` · earliest expiry ${summary.earliestExpiry}` : ""}</option>;
                        })}
                      </select>
                      <input aria-label={`Order quantity ${index + 1}`} type="number" min="1" max={availableQty || undefined} step="1" value={line.qty} onChange={(e) => setOrderLines(orderLines.map((x, i) => i === index ? { ...x, qty: e.target.value } : x))} />
                      <span className="line-availability">Max {availableQty} available</span>
                      {product && (!Number.isSafeInteger(Number(line.qty)) || Number(line.qty) < 1 || Number(line.qty) > availableQty) && <span className="error">Enter a whole number from 1 to {availableQty}.</span>}
                      <button type="button" className="icon-button" aria-label={`Remove order product ${index + 1}`} disabled={orderLines.length === 1} onClick={() => setOrderLines(orderLines.filter((_, i) => i !== index))}><X size={15} /></button>
                    </div>;
                  })}
                </div>
              )}
              {modal.extra?.multiProduct === "purchaseOrder" && (
                <div className="line-editor">
                  <div className="line-editor-heading">
                    <div><h3>Purchase-order items</h3><p>Add each inventory item once. Receiving will reconcile every line against this list.</p></div>
                    <button type="button" className="secondary-button" onClick={() => setPurchaseOrderLines([...purchaseOrderLines, { product: "", qty: "1" }])}>Add item</button>
                  </div>
                  {purchaseOrderLines.map((line, index) => <div className="line-editor-row" key={index}>
                    <select aria-label={`Purchase-order item ${index + 1}`} value={line.product} onChange={(e) => setPurchaseOrderLines(purchaseOrderLines.map((x, i) => i === index ? { ...x, product: e.target.value } : x))}>
                      <option value="">Select inventory item…</option>
                      {naturalSort(s.products, (p) => p.name).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.id}</option>)}
                    </select>
                    <input aria-label={`Purchase-order quantity ${index + 1}`} type="number" min="1" step="1" value={line.qty} onChange={(e) => setPurchaseOrderLines(purchaseOrderLines.map((x, i) => i === index ? { ...x, qty: e.target.value } : x))} />
                    <button type="button" className="icon-button" aria-label={`Remove purchase-order item ${index + 1}`} disabled={purchaseOrderLines.length === 1} onClick={() => setPurchaseOrderLines(purchaseOrderLines.filter((_, i) => i !== index))}><X size={15} /></button>
                  </div>)}
                </div>
              )}
              {(modal.extra?.multiProduct === "transfer" || modal.extra?.multiProduct === "transferWarehouse") && (
                <div className="line-editor">
                  <div className="line-editor-heading">
                    <div><h3>Transfer products</h3><p>Select products and set the quantity to move.</p></div>
                    <button type="button" className="secondary-button" onClick={() => setTransferLines([...transferLines, { product: "", qty: "1" }])}>Add product</button>
                  </div>
                  {transferLines.map((line, index) => <div className="line-editor-row" key={index}>
                    <select aria-label={`Transfer product ${index + 1}`} value={line.product} onChange={(e) => setTransferLines(transferLines.map((x, i) => i === index ? { ...x, product: e.target.value } : x))}>
                      <option value="">Select product…</option>
                      {naturalSort(s.products, (p) => p.name).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.id}</option>)}
                    </select>
                    <input aria-label={`Transfer quantity ${index + 1}`} type="number" min="1" value={line.qty} onChange={(e) => setTransferLines(transferLines.map((x, i) => i === index ? { ...x, qty: e.target.value } : x))} />
                    <button type="button" className="icon-button" aria-label={`Remove transfer product ${index + 1}`} disabled={transferLines.length === 1} onClick={() => setTransferLines(transferLines.filter((_, i) => i !== index))}><X size={15} /></button>
                  </div>)}
                </div>
              )}
              {modal.extra?.multiProduct === "transferReceive" && (
                <div className="line-editor">
                  <div className="line-editor-heading"><div><h3>Received transfer quantities</h3><p>Adjust received quantity for each dispatched product. Use zero for a missing line.</p></div></div>
                  {transferReceiveLines.map((line, index) => <div className="line-editor-row" key={index}>
                    <select aria-label={`Received transfer product ${index + 1}`} value={line.product} disabled>
                      {s.products.filter((p) => p.id === line.product).map((p) => <option key={p.id} value={p.id}>{p.name} · {p.id}</option>)}
                    </select>
                    <input aria-label={`Received transfer quantity ${index + 1}`} type="number" min="0" value={line.qty} onChange={(e) => setTransferReceiveLines(transferReceiveLines.map((x, i) => i === index ? { ...x, qty: e.target.value } : x))} />
                  </div>)}
                </div>
              )}
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <div className="dialog-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setModal(null)}
                >
                  Cancel
                </button>
                <button disabled={busy} className="primary-button">
                  {busy ? "Saving…" : "Save and record"}
                </button>
              </div>
            </form>}
          </section>
        </div>
      )}
      {documentOrder && (
        <div className="modal-backdrop">
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Order documents"
            className="panel form-dialog document-dialog"
          >
            <div className="panel-heading">
              <h2>Order documents</h2>
              <div className="inline-actions">
                <button
                  className="secondary-button"
                  onClick={() => window.print()}
                >
                  Print documents
                </button>
                <button
                  className="icon-button"
                  aria-label="Close documents"
                  onClick={() => setDocumentOrder(null)}
                >
                  <X size={17} />
                </button>
              </div>
            </div>
            <div className="print-document">
              <div className="document-brand-row"><div className="brand">Dataspan WMS</div><span>WAREHOUSE OPERATIONS</span></div>
              <div className="document-title-row"><div><span className="document-kicker">FULFILMENT DOCUMENTS</span><h2>Picking list &amp; dispatch note</h2><p>Prepared for warehouse handling and carrier handoff</p></div><div className="document-status">{documentOrder.status}</div></div>
              <div className="document-meta-grid">
                <div><span>Order reference</span><strong>{documentOrder.id}</strong></div>
                <div><span>Customer</span><strong>{documentOrder.customer}</strong></div>
                <div><span>Warehouse</span><strong>{documentOrder.warehouse || "All warehouses"}</strong></div>
                <div><span>Picker</span><strong>{documentOrder.assignee || "Not assigned"}</strong></div>
              </div>
              <section className="document-section"><div className="document-section-heading"><div><span className="document-kicker">01 · PICKING LIST</span><h3>Items to collect</h3></div><strong>{documentOrder.picked} / {documentOrder.qty} units picked</strong></div>
                <div className="document-order-summary"><div><span>SKU</span><strong>{documentOrder.product}</strong></div><div><span>Barcode</span><strong>{s.products.find((p) => p.id === documentOrder.product)?.barcode || "—"}</strong></div><div><span>Ordered quantity</span><strong>{documentOrder.qty}</strong></div><div><span>Picked quantity</span><strong>{documentOrder.picked}</strong></div></div>
                <Table hideSearch headers={["Lot", "Batch", "Pick location", "Quantity"]} rows={documentOrder.allocations.map((a) => { const l = s.lots.find((l) => l.id === a.lot); return [a.lot, l?.batch || "—", l?.location || "—", a.qty]; })} />
              </section>
              <section className="document-section document-shipment-section"><div className="document-section-heading"><div><span className="document-kicker">02 · PACKAGE &amp; DISPATCH</span><h3>Shipment details</h3></div><strong>PKG-{documentOrder.id}</strong></div>
                <div className="document-detail-grid"><div><span>Packaging</span><strong>{documentOrder.material || "Not specified"}</strong><small>{documentOrder.dimensions || "Dimensions not recorded"} · {documentOrder.weight || 0} kg</small></div><div><span>Carrier</span><strong>{documentOrder.courier || "Not assigned"}</strong><small>Tracking: {documentOrder.tracking || "Pending handoff"}</small></div><div><span>Delivery target</span><strong>{documentOrder.delivery || "Not specified"}</strong><small>{documentOrder.shippingMethod || "Standard delivery"}</small></div><div><span>Manifest</span><strong>{documentOrder.manifestReference || "Not created"}</strong><small>POD: {documentOrder.proofOfDelivery || "Pending"}</small></div></div>
              </section>
              {(documentOrder.shippingAddress || documentOrder.shippingCity || documentOrder.shippingPostalCode || documentOrder.shippingPhone) && <div className="document-address"><span className="document-kicker">SHIP TO</span><strong>{[documentOrder.shippingAddress, documentOrder.shippingCity, documentOrder.shippingPostalCode].filter(Boolean).join(", ")}</strong>{documentOrder.shippingPhone && <small>{documentOrder.shippingPhone}</small>}</div>}
              <div className="document-footer"><span>Generated {new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST</span><span>Northstar Supply · Internal warehouse copy</span></div>
            </div>
          </section>
        </div>
      )}
      {purchaseOrderDocument && <PurchaseOrderDocument
        purchaseOrder={purchaseOrderDocument}
        products={s.products}
        suppliers={s.suppliers}
        warehouses={s.warehouses}
        stores={s.stores}
        onClose={() => setPurchaseOrderDocument(null)}
      />}
      {salesOrderDocument && <PurchaseOrderDocument
        salesOrder={salesOrderDocument}
        products={s.products}
        suppliers={s.suppliers}
        warehouses={s.warehouses}
        stores={s.stores}
        onClose={() => setSalesOrderDocument(null)}
      />}
    </div>
  );
}
