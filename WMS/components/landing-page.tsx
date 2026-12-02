"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bell,
  Boxes,
  FileText,
  LayoutDashboard,
  RefreshCw,
  Route,
  Settings2,
  ShoppingCart,
  Users,
  Warehouse,
} from "lucide-react";

const coreServices = [
  { icon: LayoutDashboard, title: "Warehouse operations", text: "See live stock and move it from receiving to dispatch.", features: ["Live inventory and warehouse overview", "Receiving, putaway, and stock movements", "Pick lists, packing, and dispatch readiness"], href: "/dashboard", cta: "Open warehouse operations" },
  { icon: ShoppingCart, title: "POS", text: "Sell from live warehouse stock with connected checkout.", features: ["Live inventory availability at checkout", "Barcode-ready product search", "Cash, card, UPI, and split payments"], href: "https://pos-app.dataspantechnologies.com/pos", external: true, cta: "Open POS" },
  { icon: Settings2, title: "Electronic shelf labels", text: "Keep price, promotion and quantity aligned on every shelf.", features: ["Attach labels to inventory positions", "Sync price, promotion, and quantity", "Monitor online status and battery health"], href: "/dashboard?page=ESL%20Management", cta: "Open shelf labels" },
  { icon: Warehouse, title: "Shelf management", text: "Know what is stored, where it sits and what needs attention.", features: ["Map warehouse, zone, aisle, and shelf locations", "See stock by position and storage type", "Identify capacity and placement issues"], href: "/dashboard?page=Warehouse", cta: "Open shelf management" },
  { icon: Users, title: "Vendor management", text: "Manage suppliers, purchasing and replenishment in one view.", features: ["Maintain supplier and contact details", "Track lead times and purchasing context", "Create the next replenishment order"], href: "/dashboard?page=Vendor%20Management", cta: "Open vendor management" },
  { icon: Route, title: "RouteSync", text: "Carry packed orders through delivery to proof of delivery.", features: ["Hand off packed orders to delivery", "Keep route and dispatch status visible", "Continue through proof-of-delivery workflows"], href: "https://routesync.dataspantechnologies.com/", external: true, cta: "Open RouteSync" },
  { icon: Bell, title: "Stock notifications", text: "Catch expiring, dead and low stock before it costs you.", features: ["Expiry and ageing stock alerts", "Dead-stock and non-moving signals", "Low-stock exceptions for quick review"], href: "/dashboard?page=Dashboard", cta: "Open stock notifications" },
  { icon: RefreshCw, title: "Restock analyser", text: "Turn stock signals into the next replenishment action.", features: ["Review minimum and maximum levels", "Compare demand with vendor lead times", "Prioritise the next purchase action"], href: "/dashboard?page=Vendor%20Management", cta: "Open restock analyser" },
];

export default function LandingPage() {
  return (
    <main className="landing-page landing-core-page">
      <header className="landing-core-header landing-primary-header">
        <Link className="landing-core-brand" href="/" aria-label="Dataspan WMS home">
          <span><strong>Dataspan <span>WMS</span></strong><small>by Dataspan Technologies</small></span>
        </Link>
        <div className="landing-core-header-actions">
          <span className="landing-core-header-note">Connected warehouse operations</span>
        </div>
      </header>

      <section className="landing-document-hero landing-freight-light" aria-labelledby="landing-document-hero-title">
        <div className="landing-document-hero-copy">
          <span className="landing-core-kicker"><span /> Featured Dataspan support service</span>
          <h1 id="landing-document-hero-title">Freight documents,<br /><em>handled accurately.</em></h1>
          <p>Move BOL, POD, ocean bill, invoice, and packing-list data from document to system with fewer manual checks and faster exception review.</p>
          <div className="landing-document-hero-actions">
            <a className="landing-core-primary" href="http://chiaro-workflow.dataspantechnologies.com/" target="_blank" rel="noreferrer">Explore Chiaro <ArrowRight size={17} /></a>
          </div>
          <div className="landing-document-proof-row">
            <span><FileText size={15} /><b>BOL &amp; POD capture</b></span>
            <span><Settings2 size={15} /><b>Validation &amp; matching</b></span>
            <span><Bell size={15} /><b>Exceptions flagged</b></span>
          </div>
        </div>
        <div className="landing-document-hero-image"><img src="/freight-document-dashboard.webp" alt="Freight document processing operations dashboard" /></div>
      </section>

      <section className="landing-banner landing-manual-blue-banner" aria-label="Dataspan WMS overview">
        <div className="landing-core-hero">
        <div className="landing-core-hero-copy">
          <h1>Zero manual data entry.<br /><em>Smarter warehouses.</em></h1>
          <p>One connected workspace for receiving, shelves, POS, electronic shelf labels, vendors, and delivery, all driven by live stock signals.</p>
          <div className="landing-core-hero-actions">
            <a className="landing-hero-cta landing-hero-cta-primary" href="/dashboard">See how it works <ArrowRight size={16} /></a>
          </div>
        </div>
        <div className="landing-dashboard-screenshot-frame">
          <img className="landing-dashboard-screenshot" src="/wms-dashboard-screenshot.png" alt="Dataspan WMS warehouse dashboard" />
        </div>
        </div>

        <section className="landing-hero-proof" id="hero-proof" aria-labelledby="hero-proof-title">
          <div className="landing-hero-proof-heading">
            <h2 id="hero-proof-title">Move from signal to action.</h2>
          </div>
          <div className="landing-hero-proof-grid">
            <article><strong>01</strong><h3>Scan once</h3><p>Receive and put away stock with one scan. No retyping, no spreadsheets.</p></article>
            <article><strong>02</strong><h3>Align shelves</h3><p>Shelf locations and electronic labels update on their own, so price and quantity always match.</p></article>
            <article><strong>03</strong><h3>Sell with confidence</h3><p>POS sales draw from live warehouse stock, so you never sell what you don't have.</p></article>
          </div>
        </section>
      </section>

      <section className="landing-core-services" aria-labelledby="core-services-title">
        <div className="landing-core-section-heading">
          <div><h2 id="core-services-title">Everything from the dock to the doorstep.</h2></div>
        </div>
        <div className="landing-core-grid">
          {coreServices.map(({ icon: Icon, title, text, features, href, external }) => {
            const card = <>
              <span className="landing-core-service-heading">
                <span className="landing-core-service-icon" aria-hidden="true"><Icon size={24} strokeWidth={1.8} /></span>
                <strong>{title}</strong>
                <ArrowRight className="landing-core-service-heading-arrow" size={16} aria-hidden="true" />
              </span>
              <span className="landing-core-service-copy">
                <small>{text}</small>
                <ul>{features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
              </span>
            </>;
            return external ? <a className="landing-core-service-card" href={href} target="_blank" rel="noreferrer" key={title}>{card}</a> : <Link className="landing-core-service-card" href={href} key={title}>{card}</Link>;
          })}
        </div>
      </section>

      <section className="landing-insights" aria-labelledby="landing-insights-title">
        <div className="landing-insights-heading">
          <span className="landing-core-kicker">WHY IT MATTERS</span>
          <h2 id="landing-insights-title">Three signals. One clearer operation.</h2>
        </div>
        <div className="landing-insights-grid">
          <article className="landing-insight-card">
            <span className="landing-insight-icon"><Boxes size={21} /></span>
            <div><strong>See live stock</strong><p>POS, inventory, shelf locations, and labels stay connected to the same stock position.</p></div>
          </article>
          <article className="landing-insight-card">
            <span className="landing-insight-icon"><Bell size={21} /></span>
            <div><strong>Catch exceptions early</strong><p>Expiry, dead stock, non-moving stock, and low-stock signals reach the right team sooner.</p></div>
          </article>
          <article className="landing-insight-card">
            <span className="landing-insight-icon"><RefreshCw size={21} /></span>
            <div><strong>Turn signals into action</strong><p>Vendor context, restock analysis, pick lists, and delivery handoffs make the next step clear.</p></div>
          </article>
        </div>
      </section>

      <section className="landing-core-flow" id="connected-workflow" aria-label="Connected workflow">
        <div><span className="landing-core-kicker">ONE CONNECTED FLOW</span><h2>From shelf to sale to delivery.</h2></div>
        <div className="landing-core-flow-steps">
          <span><b>01</b> Receive & verify</span><i>→</i><span><b>02</b> Label & align</span><i>→</i><span><b>03</b> Pick & pack</span><i>→</i><span><b>04</b> Sell & dispatch</span>
        </div>
      </section>

      <footer className="landing-contact-footer">
        <div className="landing-contact-grid">
          <div className="landing-contact-brand">
            <div className="landing-contact-logo-row">
              <span className="landing-contact-stockroom">Dataspan <span>WMS</span></span>
              <span className="landing-contact-times">×</span>
              <img src="/dataspan-logo.png" alt="Dataspan Technologies" />
            </div>
            <p>We work with businesses to simplify digital operations, strengthen eCommerce performance, and build smarter systems that support steady, measurable growth.</p>
            <div className="landing-contact-lines"><span><strong>Phone:</strong> +91 8149390967</span><span><strong>Email:</strong> info@dataspantechnologies.com</span></div>
          </div>
          <div className="landing-contact-column"><h3>Menu</h3><a href="#core-services-title">Services</a><a href="#connected-workflow">Workflow</a><a href="#landing-contact">Contact us</a></div>
          <div className="landing-contact-column"><h3>Nashik</h3><p>Shreeji Pride, Second Floor, Opp. Euphoria Fitness Club, Manohar Nagar, Govind Nagar, Nashik, Maharashtra 422001</p></div>
          <div className="landing-contact-column"><h3>Malegaon</h3><p>SNO.98 Gilankar Nagar college stop near SP Classes, Malegaon 423203</p></div>
        </div>
        <div className="landing-contact-bottom" id="landing-contact"><span>© Copyright <strong>Dataspan Technologies</strong></span><span>All Rights Reserved</span></div>
      </footer>
    </main>
  );
}
