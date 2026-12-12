import Link from "next/link";
import { SignupForm } from "@/components/SignupForm";

export const metadata = {
  title: "Créer le compte de mon école",
  description:
    "Créez le compte de votre école privée, confirmez votre adresse e-mail et démarrez l'essai gratuit de 30 jours de SchoolHub.",
  alternates: { canonical: "/inscription" },
};

export default function SignupPage() {
  return (
    <div className="mx-auto mt-6 max-w-xl">
      <section className="rounded-3xl bg-brand-600 px-6 py-8 text-on-brand">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.015em]">
          Créer le compte de mon école
        </h1>
        <p className="mt-2 text-sm text-on-brand/90">
          30 jours d&apos;essai gratuit. Les relances WhatsApp sont activées après la souscription.
        </p>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-6">
        <SignupForm />
      </section>

      <p className="mt-4 text-center text-xs text-ink-muted">
        <Link className="underline" href="/">
          Retour à l&apos;accueil
        </Link>
      </p>
    </div>
  );
}
