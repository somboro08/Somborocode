import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { trackInquiry, type InquiryTrackingResult } from "@/lib/inquiry-tracking-actions";
import { BrandMark } from "@/components/brand/logo";

export const Route = createFileRoute("/suivi-demande")({
  head: () => ({
    meta: [
      { title: "Suivre ma demande — Somboro-code" },
      { name: "description", content: "Consultez l'état de votre demande auprès de Somboro-code à l'aide de votre référence et de votre adresse e-mail." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: TrackRequestPage,
});

const STATUS: Record<InquiryTrackingResult["status"], { label: string; detail: string }> = {
  new: { label: "Demande reçue", detail: "Votre demande a bien été enregistrée et attend son examen par notre équipe." },
  in_review: { label: "En cours d'examen", detail: "Notre équipe étudie votre besoin. Nous reviendrons vers vous avec les prochaines étapes." },
  replied: { label: "Une réponse a été envoyée", detail: "Une réponse a été enregistrée pour votre demande. Vérifiez également votre boîte e-mail." },
  closed: { label: "Demande clôturée", detail: "Le traitement de cette demande est clôturé. Vous pouvez nous contacter si votre besoin évolue." },
};

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(date);
}

function TrackRequestPage() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [result, setResult] = useState<InquiryTrackingResult | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null); setResult(undefined);
    try {
      const data = await trackInquiry({ data: { reference, email } });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "La vérification est momentanément indisponible. Réessayez plus tard.");
    } finally { setBusy(false); }
  }

  const field = "h-12 w-full rounded-lg border border-paper/15 bg-ink px-3 text-sm text-paper outline-none focus:border-lime";

  return (
    <main className="grid min-h-dvh place-items-center bg-ink px-5 py-12 text-paper">
      <div className="w-full max-w-xl">
        <div className="flex items-center justify-between gap-4">
          <BrandMark />
          <Link to="/" className="text-sm text-mist hover:text-paper">Retour au site</Link>
        </div>
        <section className="mt-12 rounded-2xl border border-paper/10 bg-ink-soft p-6 sm:p-8">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-lime">Suivi de demande</p>
          <h1 className="mt-3 font-display text-3xl tracking-[-0.03em]">Où en est votre demande ?</h1>
          <p className="mt-3 text-sm leading-relaxed text-mist">Saisissez la référence reçue après l'envoi du formulaire ainsi que la même adresse e-mail. Ces deux informations sont nécessaires pour protéger vos données.</p>
          <form onSubmit={onSubmit} className="mt-7 grid gap-4">
            <label className="grid gap-2 text-sm text-mist">Référence
              <input className={field} value={reference} onChange={(e) => setReference(e.target.value.toUpperCase())} placeholder="SC-ABC234" required pattern="SC-[A-HJ-NP-Z2-9]{6}" maxLength={9} autoCapitalize="characters"/>
            </label>
            <label className="grid gap-2 text-sm text-mist">Adresse e-mail
              <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="vous@exemple.com" required maxLength={254}/>
            </label>
            <button disabled={busy} className="h-12 rounded-full bg-lime px-5 text-sm font-semibold text-ink disabled:opacity-50">{busy ? "Vérification…" : "Consulter ma demande"}</button>
          </form>

          {error ? <p role="alert" className="mt-5 rounded-lg border border-danger/30 p-3 text-sm text-danger">{error}</p> : null}
          {result === null ? <p role="status" className="mt-5 rounded-lg border border-paper/10 p-4 text-sm text-mist">Aucune demande ne correspond à ces informations. Vérifiez votre référence et votre adresse e-mail.</p> : null}
          {result ? (
            <div className="mt-6 rounded-xl border border-lime/30 p-5">
              <p className="font-mono text-xs text-lime">{result.reference}</p>
              <h2 className="mt-2 font-display text-xl">{STATUS[result.status].label}</h2>
              <p className="mt-2 text-sm leading-relaxed text-mist">{STATUS[result.status].detail}</p>
              <dl className="mt-5 grid gap-2 border-t border-paper/10 pt-4 text-xs text-mist">
                <div className="flex justify-between gap-3"><dt>Type</dt><dd>{result.kind === "project" ? "Demande de projet" : "Demande de rendez-vous"}</dd></div>
                <div className="flex justify-between gap-3"><dt>Reçue le</dt><dd>{formatDate(result.createdAt)}</dd></div>
                <div className="flex justify-between gap-3"><dt>Dernière mise à jour</dt><dd>{formatDate(result.updatedAt)}</dd></div>
              </dl>
            </div>
          ) : null}
        </section>
        <p className="mt-5 text-center text-xs text-mist">Besoin d'aide ? <Link to="/demarrer" className="text-lime underline-offset-4 hover:underline">Contactez Somboro-code</Link>.</p>
      </div>
    </main>
  );
}
