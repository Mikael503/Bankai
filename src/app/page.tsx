import { DashboardContent } from "@/components/DashboardContent";
import { LandingPage } from "@/components/LandingPage";
import { getRepository } from "@/lib/repository";

export default async function HomePage() {
  const session = await getRepository().getSession();
  if (!session) return <LandingPage />;
  return <DashboardContent />;
}
