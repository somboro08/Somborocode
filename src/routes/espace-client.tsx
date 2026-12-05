import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { listMyProjects, type ClientProject } from "@/lib/client-project-actions";
import { authEnabled, GROK_PROVIDERS, signIn } from "@/lib/auth/client";
import { authClient } from "@/lib/auth/client";
import { BrandMark } from "@/components/brand/logo";
import { ProjectConversation } from "@/components/project-conversation";
import { ProjectDocuments } from "@/components/project-documents";
import { ClientQuotes } from "@/components/client-quotes";
import { ClientInvoices } from "@/components/client-invoices";
import { NotificationCenter } from "@/components/notification-center";

export const Route = createFileRoute("/espace-client")({
  head: () => ({
    meta: [
      { title: "Mon espace client — Somboro-code" },
      { name: "description", content: "Suivez les projets confiés à Somboro-code et consultez leurs dernières actualités." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: ClientPortal,
});

const STATUS: Record<ClientProject["status"], string> = {
  planning: "Préparation",
  in_progress: "En cours",
  waiting_client: "Votre retour est attendu",
  review: "En vérification",
  completed: "Terminé",
  cancelled: "Interrompu",
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium" }).format(date);
}

function ClientPortal() {
  const { data: session, isPending } = authClient.useSession();
  const [projects, setProjects] = useState<ClientProject[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const userId = session?.user?.id;

  useEffect(() => {
    if (!userId) return;
    let active = true;
    listMyProjects()
      .then((items) => { if (active) setProjects(items); })
      .catch((err: unknown) => {
        if (active) setError(err instanceof Error ? err.message : "Impossible de charger vos projets.");
      });
    return () => { active = false; };
  }, [userId]);

  return (
    <main className="min-h-dvh bg-ink px-5 py-10 text-paper">
      <div className="mx-auto w-full max-w-4xl">
        <div className="flex items-center justify-between gap-4">
          <BrandMark />
          <div className="flex items-center gap-3">
            {session?.user ? <NotificationCenter /> : null}
            <Link to="/" className="text-sm text-mist hover:text-paper">Retour au site</Link>
          </div>
        </div>
        <header className="mt-12 max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-lime">Espace client</p>
          <h1 className="mt-3 font-display text-4xl tracking-[-0.04em]">Vos projets, en toute clarté.</h1>
          <p className="mt-4 text-sm leading-relaxed text-mist">
            Retrouvez les projets qui vous sont associés et leurs dernières actualités.
            Les informations affichées sont celles communiquées par notre équipe.
          </p>
        </header>

        {isPending ? <p className="mt-10 text-mist">Vérification de votre session…</p> : null}
        {!isPending && !session?.user ? (
          <section className="mt-10 rounded-xl border border-paper/10 bg-ink-soft p-6">
            <h2 className="font-display text-xl">Connectez-vous à votre compte</h2>
            <p className="mt-2 text-sm text-mist">Utilisez le compte que Somboro-code a associé à votre dossier client.</p>
            <div className="mt-5 grid gap-2">
              {authEnabled ? GROK_PROVIDERS.map((provider) => (
                <button key={provider.providerId} type="button"
                  onClick={() => signIn(provider.providerId, { callbackURL: "/espace-client" })}
                  className="h-11 rounded-full border border-paper/15 px-4 text-sm hover:border-lime/50">
                  Continuer avec {provider.label}
                </button>
              )) : <p className="text-sm text-mist">La connexion client n'est pas encore activée.</p>}
            </div>
          </section>
        ) : null}

        {session?.user && projects === null && !error ? <p className="mt-10 text-mist">Chargement de vos projets…</p> : null}
        {error ? <p role="alert" className="mt-8 rounded-lg border border-danger/30 p-4 text-sm text-danger">{error}</p> : null}
        {projects?.length === 0 ? (
          <section className="mt-10 rounded-xl border border-paper/10 p-6">
            <h2 className="font-display text-xl">Aucun projet associé pour le moment</h2>
            <p className="mt-2 text-sm text-mist">Si vous venez de travailler avec notre équipe, contactez-nous afin que nous vérifiions l'association de votre compte.</p>
            <Link to="/demarrer" className="mt-5 inline-flex text-sm text-lime underline-offset-4 hover:underline">Parler d'un projet</Link>
          </section>
        ) : null}
        {session?.user ? <ClientQuotes /> : null}
        {session?.user ? <ClientInvoices /> : null}
        {projects?.length ? (
          <section className="mt-10 grid gap-5">
            {projects.map((project) => (
              <article key={project.id} className="rounded-xl border border-paper/10 bg-ink-soft p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-xs text-lime">{project.reference}</span>
                  <span className="rounded-full border border-paper/15 px-3 py-1 text-xs">{STATUS[project.status]}</span>
                </div>
                <h2 className="mt-4 font-display text-2xl">{project.title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-mist">{project.summary}</p>
                {project.targetDate ? <p className="mt-4 text-xs text-mist">Échéance indicative : {formatDate(project.targetDate)}</p> : null}
                <div className="mt-6 border-t border-paper/10 pt-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-medium">Étapes du projet</h3>
                    <span className="text-xs text-mist">{project.tasks.filter((task) => task.status === "done").length}/{project.tasks.length} terminée(s)</span>
                  </div>
                  {project.tasks.length ? (
                    <ul className="mt-3 grid gap-2">
                      {project.tasks.map((task) => (
                        <li key={task.id} className="flex items-start gap-3 rounded-lg bg-paper/5 p-3">
                          <span aria-hidden="true" className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border text-[10px] ${task.status === "done" ? "border-lime bg-lime text-ink" : "border-paper/25 text-mist"}`}>{task.status === "done" ? "✓" : task.status === "blocked" ? "!" : "·"}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm">{task.title}</p>
                            {task.description ? <p className="mt-1 text-xs leading-relaxed text-mist">{task.description}</p> : null}
                            <p className="mt-1 text-xs text-mist">{task.status === "done" ? "Terminée" : task.status === "in_progress" ? "En cours" : task.status === "blocked" ? "En attente" : "À venir"}{task.dueDate ? ` · Échéance : ${formatDate(task.dueDate)}` : ""}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-sm text-mist">Les étapes de votre projet seront affichées ici dès qu'elles seront définies.</p>}
                </div>
                <div className="mt-6 border-t border-paper/10 pt-5">
                  <h3 className="text-sm font-medium">Dernières actualités</h3>
                  {project.updates.length ? (
                    <ul className="mt-3 grid gap-3">
                      {project.updates.map((update) => (
                        <li key={update.id} className="rounded-lg bg-paper/5 p-4">
                          <p className="text-sm font-medium">{update.title}</p>
                          <p className="mt-1 whitespace-pre-wrap text-sm text-mist">{update.body}</p>
                          <p className="mt-2 text-xs text-mist">{formatDate(update.createdAt)}</p>
                        </li>
                      ))}
                    </ul>
                  ) : <p className="mt-2 text-sm text-mist">Aucune actualité publiée pour le moment.</p>}
                </div>
                <ProjectConversation projectId={project.id} mode="client" />
                <ProjectDocuments projectId={project.id} mode="client" />
              </article>
            ))}
          </section>
        ) : null}
      </div>
    </main>
  );
}
