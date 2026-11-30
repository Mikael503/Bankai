export function DemoBanner({ demo }: { demo: boolean }) {
  if (!demo) return null;
  return (
    <div className="bg-focus px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-ink">
      Démo : données fictives — ouverture de WhatsApp désactivée
    </div>
  );
}
