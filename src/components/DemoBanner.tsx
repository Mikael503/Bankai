export function DemoBanner({ demo }: { demo: boolean }) {
  if (!demo) return null;
  return (
    <div className="bg-amber-300 px-3 py-2 text-center text-xs font-bold uppercase tracking-wide text-amber-950">
      Démo : données fictives — ouverture de WhatsApp désactivée
    </div>
  );
}
