import type { Session } from "@/lib/types";

export type HomeView = "landing" | "unlinked_account" | "dashboard";

/**
 * Décide ce que la page d'accueil affiche.
 *
 * Un compte connecté mais sans école (profil incomplet) n'a pas de tableau de
 * bord : il reçoit une explication au lieu d'être renvoyé en boucle entre `/`
 * et `/admin`.
 */
export function homeView(session: Session | null): HomeView {
  if (!session) return "landing";
  if (!session.schoolId && session.role !== "platform_admin") return "unlinked_account";
  return "dashboard";
}
