import { redirect } from "next/navigation";
import { getRepository } from "@/lib/repository";
import type { AdminSnapshot, SchoolSnapshot, Session } from "@/lib/types";

export async function getSessionOrRedirect(): Promise<Session> {
  const session = await getRepository().getSession();
  if (!session) redirect("/connexion");
  return session;
}

export async function getSchoolData(): Promise<{ session: Session; snapshot: SchoolSnapshot }> {
  const session = await getSessionOrRedirect();
  if (!session.schoolId) redirect(session.role === "platform_admin" ? "/admin" : "/");
  const snapshot = await getRepository().getSnapshot(session.schoolId);
  return { session, snapshot };
}

export async function getAdminData(): Promise<{ session: Session; snapshot: AdminSnapshot }> {
  const session = await getSessionOrRedirect();
  if (session.role !== "platform_admin") redirect("/");
  const snapshot = await getRepository().getAdminSnapshot();
  return { session, snapshot };
}
