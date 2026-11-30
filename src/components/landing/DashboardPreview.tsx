const lateClasses = [
  { label: "3e A", width: "100%", amount: "700 000" },
  { label: "5e B", width: "57%", amount: "400 000" },
  { label: "6e A", width: "36%", amount: "250 000" },
];

const students = [
  { name: "Aïcha K.", className: "6e A", amount: "45 000 FCFA", status: "Partiel", tone: "bg-partial-bg text-partial-fg" },
  { name: "Marc D.", className: "5e B", amount: "90 000 FCFA", status: "En retard", tone: "bg-late-bg text-late-fg" },
  { name: "Fatou S.", className: "3e A", amount: "0 FCFA", status: "Soldé", tone: "bg-paid-bg text-paid-fg" },
  { name: "Hervé A.", className: "6e A", amount: "0 FCFA", status: "À jour", tone: "bg-current-bg text-current-fg" },
];

export function DashboardPreview() {
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-3">
      <div className="flex flex-col gap-[18px] rounded-3xl border border-line bg-card p-[22px] shadow-xl">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[15px] font-semibold">Tableau de bord</span>
          <span className="rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-ink-muted">Année 2026-2027</span>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <div className="min-w-0 flex-1 basis-[110px] rounded-2xl bg-surface p-3.5">
            <div className="text-xs font-medium text-ink-muted">Attendu</div>
            <div className="text-[19px] font-semibold tabular-nums">12 400 000</div>
            <div className="text-[11px] text-ink-muted">FCFA</div>
          </div>
          <div className="min-w-0 flex-1 basis-[110px] rounded-2xl bg-brand-100 p-3.5">
            <div className="text-xs font-medium text-ink-muted">Encaissé</div>
            <div className="text-[19px] font-semibold tabular-nums text-paid-fg">9 150 000</div>
            <div className="text-[11px] text-ink-muted">FCFA</div>
          </div>
          <div className="min-w-0 flex-1 basis-[110px] rounded-2xl bg-late-bg p-3.5">
            <div className="text-xs font-medium text-late-fg">En retard</div>
            <div className="text-[19px] font-semibold tabular-nums text-late-fg">1 350 000</div>
            <div className="text-[11px] text-late-fg">FCFA</div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <span className="text-[13px] font-semibold text-ink-muted">Retards par classe</span>
          {lateClasses.map((row) => (
            <div key={row.label} className="flex items-center gap-3">
              <span className="w-11 text-[13px] font-medium">{row.label}</span>
              <div className="h-2.5 flex-1 rounded-full bg-brand-50">
                <div className="h-2.5 rounded-full bg-late-fg" style={{ width: row.width }} />
              </div>
              <span className="w-[76px] text-right text-[13px] tabular-nums">{row.amount}</span>
            </div>
          ))}
        </div>

        <div className="flex flex-col">
          {students.map((student) => (
            <div key={student.name} className="flex items-center gap-3 border-t border-line py-3">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold">{student.name}</div>
                <div className="text-xs text-ink-muted">{student.className}</div>
              </div>
              <div className="text-right text-sm tabular-nums">{student.amount}</div>
              <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${student.tone}`}>
                {student.status}
              </span>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 rounded-2xl bg-paid-bg p-4">
          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-paid-fg">Rappel WhatsApp prêt à envoyer</span>
          <p className="m-0 text-sm leading-[1.55] text-ink">
            Bonjour M. Kpossou, rappel de l&apos;école Les Palmiers : la tranche de 45 000 FCFA pour Aïcha (6e A) est due le 5 décembre. Merci.
          </p>
          <span className="text-xs text-ink-muted">Consentement du parent enregistré</span>
        </div>
      </div>
      <figcaption className="text-[13px] text-ink-muted">
        Aperçu de l&apos;application avec des données fictives.
      </figcaption>
    </figure>
  );
}
