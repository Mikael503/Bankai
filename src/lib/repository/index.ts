import { createSupabaseRepository } from "./supabase";
import type { AppRepository } from "@/lib/types";

let cached: AppRepository | null = null;

export function getRepository(): AppRepository {
  if (!cached) cached = createSupabaseRepository();
  return cached;
}
