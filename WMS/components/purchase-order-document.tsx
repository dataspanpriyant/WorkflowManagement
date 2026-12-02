"use client";

import { Printer, X } from "lucide-react";
import type { Order, State } from "@/lib/wms";

type PurchaseOrder = State["purchaseOrders"][number];
type Props = {
  purchaseOrder?: PurchaseOrder;
  salesOrder?: Order;
  products: State["products"];
  suppliers: State["suppliers"];
  warehouses: State["warehouses"];
  stores: State["stores"];
  onClose: () => void;
};
type ExtendedPurchaseLine = NonNullable<PurchaseOrder["lines"]>[number] & {
  unitPrice?: number;
  discountAmount?: number;
};
type ExtendedPurchaseOrder = PurchaseOrder & {
  expectedDate?: string;
  deliveryDate?: string;
  paymentTerms?: string;
  terms?: string;
  currency?: string;
  discountPercent?: number;
  discountAmount?: number;
  shippingCost?: number;
  grandTotal?: number;
  subtotal?: number;
};
type ExtendedSalesOrder = Order & {
  customerAddress?: string;
  invoiceAddress?: string;
  billingAddress?: string;
  expectedDate?: string;
  paymentTerms?: string;
  terms?: string;
  currency?: string;
  taxAmount?: number;
  discountPercent?: number;
  discountAmount?: number;
  shippingCost?: number;
  grandTotal?: number;
  subtotal?: number;
};

const companyAddress = "123 Example Business Park, Building A, Sample City, State – 000001.";
const supplierAddress = "45 Industrial Street, Block C, Example Town, State – 000002.";
const customerAddress = "45 Industrial Street, Block C, Example Town, State – 000002.";
const deliveryAddress = "Warehouse Unit 08, Sector 12, Sample District, State – 000003.";

function value(value: unknown) {
  return value === null || value === undefined || value === "" ? "" : String(value);
}
function date(value: string | undefined) {
  if (!value) return "";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? value : parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}
function money(value: unknown, currency = "INR") {
  if (typeof value !== "number" || !Number.isFinite(value)) return "";
  return new Intl.NumberFormat("en-IN", { style: "currency", currency, maximumFractionDigits: 2 }).format(value);
}
function dynamicNumber(record: object, key: string) {
  const value = (record as Record<string, unknown>)[key];
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

export default function PurchaseOrderDocument({ purchaseOrder, salesOrder, products, suppliers, warehouses, stores, onClose }: Props) {
  const isSalesOrder = Boolean(salesOrder);
  const po = purchaseOrder as ExtendedPurchaseOrder | undefined;
  const so = salesOrder as ExtendedSalesOrder | undefined;
  const order = isSalesOrder ? so! : po!;
  const orderId = order.id;
  const supplier = !isSalesOrder && po ? suppliers.find((item) => item.id === po.supplier) : undefined;
  const warehouse = warehouses.find((item) => item.id === order.warehouse);
  const purchaseLines: ExtendedPurchaseLine[] = po?.lines?.length
    ? po.lines
    : po ? [{ product: po.product, qty: po.qty, receivedQty: po.receivedQty || 0 }] : [];
  const salesLines = so?.lines || [];
  const lineItems = isSalesOrder
    ? salesLines.map((line) => ({ product: line.product, qty: line.qty, unitPrice: products.find((product) => product.id === line.product)?.price }))
    : purchaseLines.map((line) => ({ product: line.product, qty: line.qty, unitPrice: line.unitPrice }));
  const currency = order.currency || "INR";
  const lineSubtotal = lineItems.length && lineItems.every((line) => typeof line.unitPrice === "number" && Number.isFinite(line.unitPrice))
    ? lineItems.reduce((sum, line) => sum + line.qty * (line.unitPrice || 0), 0)
    : undefined;
  const subtotal = dynamicNumber(order, "subtotal") ?? lineSubtotal;
  const tax = isSalesOrder ? dynamicNumber(order, "taxAmount") : dynamicNumber(order, "invoiceTax");
  const lineDiscount = purchaseLines.length && purchaseLines.every((line) => typeof line.discountAmount === "number" && Number.isFinite(line.discountAmount))
    ? purchaseLines.reduce((sum, line) => sum + (line.discountAmount || 0), 0)
    : undefined;
  const discountAmount = dynamicNumber(order, "discountAmount") ?? (!isSalesOrder ? lineDiscount : undefined);
  const discountDisplay = discountAmount !== undefined ? money(discountAmount, currency) : typeof order.discountPercent === "number" ? `${value(order.discountPercent)}%` : "";
  const shipping = dynamicNumber(order, "shippingCost");
  const grandTotal = dynamicNumber(order, "grandTotal") ?? (!isSalesOrder ? dynamicNumber(order, "invoiceAmount") : undefined);
  const terms = order.terms || order.paymentTerms || "";
  const salesCustomer = so?.orderType === "Personal Shop Order" ? stores.find((store) => store.id === so.customer)?.name || so.customer : so?.customer || "";
  const invoiceAddress = so?.customerAddress || so?.invoiceAddress || so?.billingAddress || customerAddress;
  const dynamicDispatchAddress = [so?.shippingAddress, so?.shippingCity, so?.shippingPostalCode].filter(Boolean).join(", ");
  const dispatchAddress = dynamicDispatchAddress || deliveryAddress;
  const orderDate = date(order.createdAt);
  const expectedDate = po?.expectedDate || po?.deliveryDate || so?.expectedDate;

  return <div className="modal-backdrop po-document-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="po-document-dialog" role="dialog" aria-modal="true" aria-labelledby="po-document-title">
      <div className="po-document-toolbar"><strong>{isSalesOrder ? "Sales order" : "Purchase order"} preview · {orderId}</strong><div><button type="button" className="secondary-button" onClick={() => window.print()}><Printer size={15} /> Print / Save PDF</button><button type="button" className="icon-button" aria-label={`Close ${isSalesOrder ? "sales" : "purchase"} order`} onClick={onClose}><X size={17} /></button></div></div>
      <article className="purchase-order-paper po-document-print-area">
        <header className="po-header">
          <div className="po-company"><strong>DataSpan WMS</strong><p>{companyAddress}</p><small>Fictional preview address</small></div>
          <h1 id="po-document-title">{isSalesOrder ? "SALES ORDER" : "PURCHASE ORDER"}</h1>
        </header>

        {isSalesOrder ? <section className="po-addresses" aria-label="Sales order addresses">
          <div><h2>Customer Details</h2><strong>{salesCustomer}</strong><h3>Invoice To</h3><p>{invoiceAddress}</p>{!so?.customerAddress && !so?.invoiceAddress && !so?.billingAddress && <small>Fictional preview address</small>}</div>
          <div><h2>Dispatch To</h2><strong>{salesCustomer}</strong><p>{dispatchAddress}</p>{so?.delivery && <span>Delivery: {so.delivery}</span>}{expectedDate && <span>Expected: {date(expectedDate)}</span>}{so?.shippingMethod && <span>Method: {so.shippingMethod}</span>}{so?.shippingPhone && <span>{so.shippingPhone}</span>}{so?.courier && <span>Carrier: {so.courier}</span>}{so?.tracking && <span>Tracking: {so.tracking}</span>}{so?.vehicleNumber && <span>Vehicle: {so.vehicleNumber}</span>}{!dynamicDispatchAddress && <small>Fictional preview address</small>}</div>
        </section> : <section className="po-addresses" aria-label="Purchase order addresses">
          <div><h2>Supplier</h2><strong>{supplier?.name || ""}</strong><span>{supplier?.id || ""}</span><p>{supplierAddress}</p><small>Fictional preview address</small></div>
          <div><h2>Deliver to</h2><strong>{warehouse?.name || ""}</strong><span>{order.warehouse || ""}</span><p>{deliveryAddress}</p><small>Fictional preview address</small></div>
        </section>}

        <section className="po-meta" aria-label={`${isSalesOrder ? "Sales" : "Purchase"} order information`}>
          <div><span>{isSalesOrder ? "Sales order no." : "P.O. No."}</span><strong>{orderId}</strong>{po?.invoiceReference && <small>Invoice ref: {po.invoiceReference}</small>}</div>
          <div><span>Order date</span><strong>{orderDate}</strong></div>
          <div><span>{isSalesOrder ? "Order type" : "Delivery date"}</span><strong>{isSalesOrder ? value(so?.orderType) : date(expectedDate)}</strong></div>
          <div><span>{isSalesOrder ? "Warehouse" : "Payment terms"}</span><strong>{isSalesOrder ? value(warehouse?.name || order.warehouse) : value(terms)}</strong></div>
          <div><span>Status</span><strong>{value(order.status)}</strong></div>
        </section>

        <table className="po-items"><thead><tr><th>No.</th><th>Qty</th><th>Description</th><th>Unit price</th><th>Total</th></tr></thead>
          <tbody>{lineItems.map((line, index) => {
            const product = products.find((item) => item.id === line.product);
            const lineAmount = typeof line.unitPrice === "number" && Number.isFinite(line.unitPrice) ? line.qty * line.unitPrice : undefined;
            return <tr key={`${line.product}-${index}`}><td>{index + 1}</td><td>{line.qty}</td><td><strong>{product?.name || ""}</strong>{product?.id && <small>{product.id}{product.unit ? ` · ${product.unit}` : ""}</small>}</td><td>{money(line.unitPrice, currency)}</td><td>{money(lineAmount, currency)}</td></tr>;
          })}</tbody>
        </table>

        <section className="po-totals" aria-label="Amount summary">
          <div><span>Subtotal</span><strong>{money(subtotal, currency)}</strong></div>
          <div><span>Tax</span><strong>{money(tax, currency)}</strong></div>
          <div><span>Discount</span><strong>{discountDisplay}</strong></div>
          <div><span>Shipping</span><strong>{money(shipping, currency)}</strong></div>
          <div className="po-grand-total"><span>Grand total</span><strong>{money(grandTotal, currency)}</strong></div>
        </section>

        <section className="po-terms"><h2>Terms and conditions</h2><p>{value(terms)}</p></section>
        <footer className="po-signature"><div><strong>Authorized by</strong><span></span><small>Name / designation</small></div><div><strong>Signature</strong><span></span><small>Date</small></div></footer>
      </article>
    </section>
  </div>;
}
