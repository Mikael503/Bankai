import { redirect } from "next/navigation";

/**
 * Le forfait par élève n'est plus proposé : la licence unique remplace le
 * simulateur. L'ancienne adresse reste valide et renvoie vers l'accueil.
 */
export default function SimulateurPage() {
  redirect("/");
}
