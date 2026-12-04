import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import {
  createClientProject,
  listClientAccounts,
  saveClientAccount,
} from "@/lib/team-project-actions";

type Client = {
  id: string;
  display_name: string;
  email: string;
  organization: string | null;
  linked: boolean;
  project_count: number;
};

export const Route = createFileRoute("/equipe/projets")({
  component: TeamProjectsPage,
});

function TeamProjectsPage() {
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [organization, setOrganization] = useState("");
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [targetDate, setTargetDate] = useState("");

  async function reload() {
    const result = await listClientAccounts();
    setClients(result);
    if (!clientId && result[0]) setClientId(result[0].id);
  }

  useEffect(() => {
    let active = true;
    listClientAccounts()
      .then((result) => {
        if (!active) return;
        setClients(result);
        if (result[0]) setClientId(result[0].id);
      })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Chargement impossible.");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function onSaveClient(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await saveClientAccount({
        data: { displayName, email, organization: organization || undefined },
      });
      await reload();
      setClientId(result.id);
      setDisplayName(""); setEmail(""); setOrganization("");
      setNotice(result.linked
        ? "Client enregistré et compte utilisateur associé."
        : "Client enregistré. Il sera associé lorsqu'un compte vérifié avec cette adresse existera.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Enregistrement du client impossible.");
    } finally { setBusy(false); }
  }

  async function onCreateProject(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setNotice(null);
    try {
      const result = await createClientProject({
        data: { clientId, title, summary, targetDate: targetDate || undefined },
      });
      await reload();
      setTitle(""); setSummary(""); setTargetDate("");
      setNotice(`Projet ${result.reference} créé.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Création du projet impossible.");
    } finally { setBusy(false); }
  }

  const field = "mt-1 h-11 w-full rounded-lg border border-paper/15 bg-ink px-3 text-sm text-paper outline-none focus:border-lime";
  const label = "grid gap-1 text-sm text-mist";

  return (
    <main className="page-wrap-wide py-10">
      <Link to="/equipe" className="text-sm text-lime hover:underline">← Retour aux demandes</Link>
      <header className="mt-6">
        <p className="font-mono text-xs uppercase tracking-[0.18em] text-lime">Espace équipe</p>
        <h1 className="mt-2 font-display text-3xl">Clients et projets</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-mist">
          Enregistrez un client, associez son compte vérifié puis créez un projet.
          Seuls les projets associés à son compte seront visibles dans son espace client.
        </p>
      </header>

      {error ? <p role="alert" className="mt-6 rounded-lg border border-danger/30 p-4 text-sm text-danger">{error}</p> : null}
      {notice ? <p role="status" className="mt-6 rounded-lg border border-lime/30 p-4 text-sm text-lime">{notice}</p> : null}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <form onSubmit={onSaveClient} className="grid content-start gap-4 rounded-xl border border-paper/10 bg-ink-soft p-5">
          <div>
            <h2 className="font-display text-xl">Enregistrer un client</h2>
            <p className="mt-1 text-xs text-mist">L'adresse e-mail doit correspondre au compte utilisé par le client.</p>
          </div>
          <label className={label}>Nom complet<input className={field} value={displayName} onChange={(e) => setDisplayName(e.target.value)} required maxLength={160}/></label>
          <label className={label}>E-mail<input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={254}/></label>
          <label className={label}>Organisation (facultatif)<input className={field} value={organization} onChange={(e) => setOrganization(e.target.value)} maxLength={160}/></label>
          <button disabled={busy} className="h-11 rounded-full bg-lime px-5 text-sm font-semibold text-ink disabled:opacity-50">Enregistrer le client</button>
        </form>

        <form onSubmit={onCreateProject} className="grid content-start gap-4 rounded-xl border border-paper/10 bg-ink-soft p-5">
          <div>
            <h2 className="font-display text-xl">Créer un projet</h2>
            <p className="mt-1 text-xs text-mist">Le projet apparaît dans l'espace du client associé.</p>
          </div>
          <label className={label}>Client
            <select className={field} value={clientId} onChange={(e) => setClientId(e.target.value)} required disabled={loading || clients.length === 0}>
              <option value="">Sélectionner un client</option>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.display_name} — {client.email}</option>)}
            </select>
          </label>
          <label className={label}>Nom du projet<input className={field} value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={180}/></label>
          <label className={label}>Résumé du projet<textarea className="mt-1 min-h-28 w-full rounded-lg border border-paper/15 bg-ink px-3 py-3 text-sm text-paper outline-none focus:border-lime" value={summary} onChange={(e) => setSummary(e.target.value)} required minLength={10} maxLength={4000}/></label>
          <label className={label}>Échéance indicative<input className={field} type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)}/></label>
          <button disabled={busy || !clientId} className="h-11 rounded-full border border-lime/50 px-5 text-sm font-semibold text-lime disabled:opacity-50">Créer le projet</button>
        </form>
      </div>

      <section className="mt-10">
        <h2 className="font-display text-xl">Clients enregistrés</h2>
        {loading ? <p className="mt-4 text-sm text-mist">Chargement…</p> : null}
        {!loading && clients.length === 0 ? <p className="mt-4 text-sm text-mist">Aucun client enregistré.</p> : null}
        {clients.length ? (
          <ul className="mt-4 divide-y divide-paper/10 rounded-xl border border-paper/10">
            {clients.map((client) => (
              <li key={client.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                <div>
                  <p className="font-medium">{client.display_name}</p>
                  <p className="mt-1 text-sm text-mist">{client.email}{client.organization ? ` · ${client.organization}` : ""}</p>
                </div>
                <div className="text-right text-xs text-mist">
                  <p>{client.project_count} projet(s)</p>
                  <p className={client.linked ? "text-lime" : "text-amber-300"}>{client.linked ? "Compte associé" : "Compte non associé"}</p>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </main>
  );
}
