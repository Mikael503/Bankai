import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { consumeRateLimit, currentWindow, rateLimitKey } from "@/lib/v2/rate-limit";

describe("limitation de débit V2", () => {
  it("hache l'adresse IP et ne la stocke pas en clair", () => {
    const key = rateLimitKey("192.0.2.10", "/api/webhooks/whatsapp", 1764153600);
    expect(key).toBe(
      createHash("sha256").update("192.0.2.10|/api/webhooks/whatsapp|1764153600").digest("hex"),
    );
    expect(key).not.toContain("192.0.2.10");
  });

  it("utilise une fenêtre fixe alignée", () => {
    expect(currentWindow(1764153600_000 + 12_000, 60)).toBe(1764153600);
  });

  it("refuse les requêtes au-delà du maximum de la fenêtre", async () => {
    const counts = new Map<string, number>();
    const repository = {
      consumeRateLimit: async (key: string) => {
        const count = (counts.get(key) ?? 0) + 1;
        counts.set(key, count);
        return count <= 2;
      },
    };
    const config = { rateLimitWindowSeconds: 60, rateLimitMaxRequests: 2 };
    expect(await consumeRateLimit(repository, "192.0.2.10", "/api/webhooks/whatsapp", config)).toBe(true);
    expect(await consumeRateLimit(repository, "192.0.2.10", "/api/webhooks/whatsapp", config)).toBe(true);
    expect(await consumeRateLimit(repository, "192.0.2.10", "/api/webhooks/whatsapp", config)).toBe(false);
  });
});
