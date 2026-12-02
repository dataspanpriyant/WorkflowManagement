"use client";

import { useEffect, useState } from "react";
import { ArrowRight, LockKeyhole, Mail } from "lucide-react";
import WarehouseDashboard from "./warehouse-dashboard";

export default function DashboardEntry() {
  const [initialPage, setInitialPage] = useState("Dashboard");
  const [entered, setEntered] = useState<boolean | null>(null);
  const [email, setEmail] = useState("demo@dataspanwms.local");
  const [password, setPassword] = useState("wms-demo");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedPage = params.get("page");
    if (requestedPage) {
      setInitialPage(requestedPage);
      setEntered(true);
    } else {
      setEntered(!params.has("register"));
    }
  }, []);

  if (entered === null) {
    return <main className="dashboard-entry-page" aria-busy="true" aria-label="Loading Dataspan WMS" />;
  }

  if (entered) return <WarehouseDashboard initialPage={initialPage} />;

  return <main className="dashboard-entry-page"><div className="dashboard-entry-card"><div className="dashboard-entry-brand"><strong>Dataspan <span>WMS</span></strong><small>by Dataspan Technologies</small></div><div className="landing-eyebrow"><span /> Secure workspace access</div><h1>Open your warehouse workspace.</h1><p>Use the demo credentials below to explore Dataspan WMS. They are pre-filled so you can get straight to the dashboard.</p><form onSubmit={(event) => { event.preventDefault(); setEntered(true); }}><label><span><Mail size={15} /> Work email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></label><label><span><LockKeyhole size={15} /> Password</span><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label><button className="landing-primary-button" type="submit">Open dashboard <ArrowRight size={16} /></button></form><small className="dashboard-entry-note">Demo access · Changes are recorded inside this local workspace.</small></div></main>;
}
