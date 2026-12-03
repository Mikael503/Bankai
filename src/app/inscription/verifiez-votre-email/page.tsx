import Link from "next/link";
import { ResendConfirmation } from "@/components/ResendConfirmation";

export const metadata = {
  title: "Vérifiez votre boîte e-mail — SchoolHub",
};

export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const params = await searchParams;
  const email = params.email ?? "";

  return (
    <div className="mx-auto mt-6 max-w-md">
      <section className="rounded-3xl bg-brand-600 px-6 py-8 text-on-brand">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.015em]">
          Vérifiez votre boîte e-mail
        </h1>
        <p className="mt-2 text-sm text-on-brand/90">
          Un e-mail de confirmation vient d&apos;être envoyé{email ? ` à ${email}` : ""}.
        </p>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-6">
        <p className="text-sm text-ink">
          Cliquez sur le lien de l&apos;e-mail pour confirmer votre adresse. L&apos;essai de
          30 jours démarre à la confirmation. Tant que l&apos;adresse n&apos;est pas confirmée,
          la connexion à l&apos;application est impossible.
        </p>
        <p className="mt-3 text-sm text-ink-muted">
          Pensez à vérifier le dossier « courrier indésirable ».
        </p>

        {email ? <ResendConfirmation email={email} /> : null}

        <p className="mt-5 text-center text-sm text-ink-muted">
          <Link className="font-semibold text-brand-600 underline" href="/connexion">
            Aller à la connexion
          </Link>
        </p>
      </section>
    </div>
  );
}
