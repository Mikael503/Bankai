import { LogoutButton } from "@/components/LogoutButton";

interface UnlinkedAccountProps {
  email: string;
}

export function UnlinkedAccount({ email }: UnlinkedAccountProps) {
  return (
    <div className="mx-auto mt-6 max-w-md space-y-4">
      <section className="rounded-3xl bg-brand-600 px-6 py-8 text-on-brand">
        <h1 className="font-display text-2xl font-semibold tracking-[-0.015em]">
          Compte non rattaché à une école
        </h1>
        <p className="mt-2 text-sm text-on-brand/90">
          La connexion a réussi, mais ce compte n&apos;est associé à aucune école.
        </p>
      </section>

      <section className="rounded-3xl border border-line bg-card p-6">
        <p className="text-sm">
          Connecté en tant que <strong>{email}</strong>.
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          Demandez à l&apos;administrateur de la plateforme de rattacher votre profil à une école,
          puis rechargez cette page. Vous pouvez aussi vous déconnecter et utiliser un autre compte.
        </p>
        <div className="mt-4">
          <LogoutButton />
        </div>
      </section>
    </div>
  );
}
