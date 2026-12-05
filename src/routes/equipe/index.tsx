import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listInquiries, type InquiryListItem } from "@/lib/inquiry-actions";
import { INQUIRY_STATUS_LABELS } from "@/lib/inquiry-schema";
import { INTENDED_DOMAIN, needTypeLabel } from "@/lib/site";

export const Route = createFileRoute("/equipe/")({
  component: EquipeIndex,
});

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function EquipeIndex() {
  const [rows, setRows] = useState<InquiryListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    let cancelled = false;
    listInquiries()
      .then((data) => {
        if (!cancelled) setRows(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Impossible de charger les demandes.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredRows = rows?.filter((row) => {
    const needle = search.trim().toLocaleLowerCase("fr");
    const matchesSearch = !needle || [row.name, row.email, row.reference]
      .some((value) => value.toLocaleLowerCase("fr").includes(needle));
    return matchesSearch && (statusFilter === "all" || row.status === statusFilter);
  });

  return (
    <main className="page-wrap-wide py-10">
      <div className="grid gap-8 lg:grid-cols-[1.4fr_0.8fr]">
        <section>
          <h1 className="font-display text-3xl tracking-[-0.03em]">Demandes reçues</h1>
          <div className="mt-4">
            <Link to="/equipe/projets" className="inline-flex h-10 items-center rounded-full border border-lime/40 px-4 text-sm text-lime hover:bg-lime/10">
              Gérer les clients et projets →
            </Link>
          </div>
          <p className="mt-2 max-w-xl text-sm text-mist">
            Cet espace est réservé aux membres explicitement autorisés de l’équipe.
            La connexion seule ne donne pas accès aux demandes commerciales.
          </p>
          {error ? (
            <p role="alert" className="mt-6 rounded-md border border-danger/30 bg-danger/10 px-4 py-3 text-sm">
              {error}
            </p>
          ) : null}
          {rows === null && !error ? (
            <p className="mt-8 text-mist">Chargement…</p>
          ) : null}
          {rows && rows.length > 0 ? (
            <div className="mt-6 grid gap-3 sm:grid-cols-[1fr_13rem]">
              <label className="grid gap-1 text-xs text-mist">
                Rechercher une demande
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Nom, e-mail ou référence…"
                  className="h-11 rounded-lg border border-paper/15 bg-ink px-3 text-sm text-paper outline-none focus:border-lime"
                />
              </label>
              <label className="grid gap-1 text-xs text-mist">
                Filtrer par statut
                <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-11 rounded-lg border border-paper/15 bg-ink px-3 text-sm text-paper outline-none focus:border-lime">
                  <option value="all">Tous les statuts</option>
                  {Object.entries(INQUIRY_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
            </div>
          ) : null}
          {rows && rows.length === 0 ? (
            <p className="mt-8 rounded-lg border border-paper/10 p-6 text-mist">
              Aucune demande pour le moment.
            </p>
          ) : null}
          {filteredRows && filteredRows.length === 0 && (rows?.length ?? 0) > 0 ? (
            <p className="mt-6 rounded-lg border border-paper/10 p-5 text-sm text-mist">Aucun résultat pour ces filtres.</p>
          ) : null}
          {filteredRows && filteredRows.length > 0 ? (
            <ul className="mt-6 divide-y divide-paper/10 rounded-lg border border-paper/10">
              {filteredRows.map((row) => (
                <li key={row.id}>
                  <Link
                    to="/equipe/$id"
                    params={{ id: row.id }}
                    className="grid gap-1 px-4 py-4 hover:bg-paper/4 sm:grid-cols-[7rem_1fr_auto] sm:items-center sm:gap-4"
                  >
                    <span className="font-mono text-xs text-lime">{row.reference}</span>
                    <span>
                      <span className="block font-medium">{row.name}</span>
                      <span className="block text-sm text-mist">
                        {row.kind === "appointment" ? "Rendez-vous" : "Projet"}
                        {" · "}
                        {row.kind === "appointment"
                          ? row.appointmentMotif
                          : needTypeLabel(row.needType)}
                      </span>
                    </span>
                    <span className="text-sm text-mist">
                      {INQUIRY_STATUS_LABELS[row.status]} · {formatDate(row.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
        <aside className="rounded-xl border border-paper/10 p-6">
          <h2 className="font-display text-xl">Avant publication publique</h2>
          <ul className="mt-4 space-y-3 text-sm leading-relaxed text-mist">
            <li>Confirmer le contrôle du domaine {INTENDED_DOMAIN} (orthographe distincte de la marque).</li>
            <li>Compléter mentions légales, contact et politique de confidentialité.</li>
            <li>Ajouter chaque membre autorisé dans la liste interne staff_members.</li>
            <li>Configurer, si besoin, l’envoi d’e-mails et un calendrier réel.</li>
            <li>Ne pas indexer /equipe, /login ni les données des demandes.</li>
          </ul>
        </aside>
      </div>
    </main>
  );
}
