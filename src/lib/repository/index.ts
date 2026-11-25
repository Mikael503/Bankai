import { createLocalRepository } from "./local";
import { createSupabaseRepository } from "./supabase";
import type { AppRepository } from "@/lib/types";

let cached: AppRepository | null = null;

export function isDemoMode(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_MODE === "1" || !process.env.NEXT_PUBLIC_SUPABASE_URL;
}

export function getRepository(): AppRepository {
  if (!cached) cached = isDemoMode() ? createLocalRepository() : createSupabaseRepository();
  return cached;
}
