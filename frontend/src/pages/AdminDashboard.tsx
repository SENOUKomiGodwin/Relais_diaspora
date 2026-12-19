import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ShieldUser } from "lucide-react";
import { api } from "../api/client";
import type { Alert, BackofficeProvider, Dispute } from "../lib/backoffice";
import {
  AlertsTab,
  DisputesTab,
  ProvidersTab,
  type Paged,
} from "../components/backoffice-sections";

type Tab = "Comptes" | "Alertes" | "Litiges";

const tabs: Tab[] = ["Comptes", "Alertes", "Litiges"];

export default function AdminDashboard() {
  const [tab, setTab] = useState<Tab>("Comptes");
  const [counts, setCounts] = useState<{ providers?: number; alerts?: number; disputes?: number }>({});

  const refreshCounts = useCallback(async () => {
    const [p, a, d] = await Promise.allSettled([
      api.get("/backoffice/providers", { query: { validation_status: "en_attente" } }),
      api.get("/backoffice/alerts", { query: { status: "ouverte" } }),
      api.get("/backoffice/disputes", { query: { status: "ouvert" } }),
    ]);
    setCounts({
      providers:
        p.status === "fulfilled"
          ? (p.value.data as Paged<BackofficeProvider>).meta?.total
          : undefined,
      alerts:
        a.status === "fulfilled" ? (a.value.data as Paged<Alert>).meta?.total : undefined,
      disputes:
        d.status === "fulfilled" ? (d.value.data as Paged<Dispute>).data?.length : undefined,
    });
  }, []);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);

  const countFor = (t: Tab) =>
    t === "Comptes" ? counts.providers : t === "Alertes" ? counts.alerts : counts.disputes;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[430px] flex-col bg-white px-6 pb-8 pt-6 md:max-w-3xl md:px-8 md:pb-12 lg:max-w-5xl lg:px-10">
      <header className="flex items-start justify-between pb-6">
        <div className="flex items-center gap-3">
          <Link to="/accueil" aria-label="Retour" className="text-[#0F172A]">
            <ArrowLeft size={18} />
          </Link>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[#1E40AF] font-instrument">
              Modération &amp; contrôle
            </p>
            <h1 className="mt-1 font-jakarta text-2xl font-semibold text-[#0F172A]">Espace responsable</h1>
          </div>
        </div>
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#EFF6FF] text-[#1E40AF]">
          <ShieldUser size={20} aria-hidden="true" />
        </span>
      </header>

      <div
        role="tablist"
        aria-label="Sections"
        className="grid grid-cols-3 gap-1 rounded-xl border border-[#E2E8F0] p-1"
      >
        {tabs.map((t) => {
          const active = tab === t;
          const count = countFor(t);
          return (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(t)}
              className={`min-h-[40px] rounded-lg px-1 text-xs font-medium font-instrument transition-colors ${
                active ? "bg-[#9A4B2B] text-white" : "bg-white text-[#0F172A]"
              }`}
            >
              {t}
              {count !== undefined ? ` (${count})` : ""}
            </button>
          );
        })}
      </div>

      <div className="mt-5">
        {tab === "Comptes" && <ProvidersTab onChanged={refreshCounts} />}
        {tab === "Alertes" && <AlertsTab onChanged={refreshCounts} />}
        {tab === "Litiges" && <DisputesTab onChanged={refreshCounts} />}
      </div>
    </main>
  );
}
