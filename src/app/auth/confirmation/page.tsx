import Link from "next/link";

export const metadata = {
  title: "Confirmation de l'adresse e-mail — SchoolHub",
};

function messageFor(params: Record<string, string | undefined>): {
  tone: "success" | "error";
  title: string;
  detail: string;
} {
  const code = (params.error_code ?? params.error ?? "").toLowerCase();
  const description = (params.error_description ?? "").toLowerCase();

  if (!code && !description) {
    return {
      tone: "success",
      title: "Adresse confirmée",
      detail:
        "Votre adresse e-mail est confirmée. L'essai de 30 jours a démarré. Vous pouvez maintenant vous connecter.",
    };
  }
  if (code.includes("expired") || description.includes("expired") || description.includes("expir")) {
    return {
      tone: "error",
      title: "Lien expiré",
      detail:
        "Ce lien de confirmation a expiré. Demandez un nouvel e-mail depuis la page de vérification.",
    };
  }
  if (description.includes("already") || description.includes("déjà")) {
    return {
      tone: "error",
      title: "Lien déjà utilisé",
      detail:
        "Cette adresse a déjà été confirmée. Connectez-vous directement ; sinon, demandez un nouvel e-mail.",
    };
  }
  return {
    tone: "error",
    title: "Confirmation impossible",
    detail:
      "Le lien n'a pas pu être validé. Demandez un nouvel e-mail de confirmation, puis réessayez.",
  };
}

export default async function ConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const params = await searchParams;
  const message = messageFor(params);

  return (
    <div className="mx-auto mt-6 max-w-md">
      <section className="rounded-3xl bg-brand-600 px-6 py-8 text-on-brand">
        <h1 className="font-display text-3xl font-semibold tracking-[-0.015em]">
          {message.title}
        </h1>
      </section>

      <section className="mt-4 rounded-3xl border border-line bg-card p-6">
        <p
          role={message.tone === "error" ? "alert" : "status"}
          className={
            message.tone === "error"
              ? "rounded-xl bg-late-bg p-3 text-sm text-late-fg"
              : "rounded-xl bg-brand-50 p-3 text-sm text-brand-700"
          }
        >
          {message.detail}
        </p>

        <div className="mt-5 flex flex-col gap-2">
          <Link className="btn-primary w-full text-center" href="/connexion">
            Se connecter
          </Link>
          <Link
            className="btn-secondary w-full text-center"
            href="/inscription/verifiez-votre-email"
          >
            Demander un nouvel e-mail
          </Link>
        </div>
      </section>
    </div>
  );
}
