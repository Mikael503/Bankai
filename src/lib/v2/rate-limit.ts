import { createHash } from "node:crypto";
import type { V2Config, V2Repository } from "./types";

/** Clé hachée : l'adresse IP n'est jamais conservée en clair. */
export function rateLimitKey(ip: string, route: string, windowStart: number): string {
  return createHash("sha256").update(`${ip}|${route}|${windowStart}`).digest("hex");
}

/** Fenêtre fixe alignée, exprimée en secondes. */
export function currentWindow(nowMs: number, windowSeconds: number): number {
  return Math.floor(nowMs / (windowSeconds * 1000)) * windowSeconds;
}

type RateLimitRepository = Pick<V2Repository, "consumeRateLimit">;
type RateLimitConfig = Pick<V2Config, "rateLimitWindowSeconds" | "rateLimitMaxRequests">;

/** Consomme un jeton dans la fenêtre courante ; faux lorsque la limite est atteinte. */
export async function consumeRateLimit(
  repository: RateLimitRepository,
  ip: string,
  route: string,
  config: RateLimitConfig,
): Promise<boolean> {
  const windowStart = currentWindow(Date.now(), config.rateLimitWindowSeconds);
  return repository.consumeRateLimit(
    rateLimitKey(ip, route, windowStart),
    windowStart,
    config.rateLimitMaxRequests,
  );
}

/** Adresse IP la plus fiable disponible derrière Vercel, sans journalisation. */
export function requestIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? headers.get("x-real-ip")?.trim()
    ?? "unknown";
}
