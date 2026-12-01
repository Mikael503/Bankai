import { DashboardContent } from "@/components/DashboardContent";
import { LandingPage } from "@/components/LandingPage";
import { UnlinkedAccount } from "@/components/UnlinkedAccount";
import { homeView } from "@/lib/domain/session";
import { getRepository } from "@/lib/repository";

export default async function HomePage() {
  const session = await getRepository().getSession();
  const view = homeView(session);
  if (view === "landing" || !session) return <LandingPage />;
  if (view === "unlinked_account") return <UnlinkedAccount email={session.email} />;
  return <DashboardContent />;
}
