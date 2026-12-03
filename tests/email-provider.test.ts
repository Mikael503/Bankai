import { afterEach, describe, expect, it, vi } from "vitest";
import { createEmailProvider } from "@/lib/v2/email-provider";

const message = {
  to: "direction@ecole.bj",
  subject: "Bienvenue",
  html: "<p>Bonjour</p>",
  text: "Bonjour",
  type: "welcome" as const,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("EmailProvider", () => {
  it("utilise le mock sans clé Brevo", () => {
    expect(createEmailProvider({}).key).toBe("mock");
    expect(createEmailProvider({ BREVO_API_KEY: "xkeysib-test" }).key).toBe("mock");
    expect(createEmailProvider({ EMAIL_FROM: "contact@ecole.bj" }).key).toBe("mock");
  });

  it("envoie via l'API Brevo quand la clé et l'expéditeur sont présents", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({ messageId: "<abc@brevo>" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = createEmailProvider({
      BREVO_API_KEY: "xkeysib-test",
      EMAIL_FROM: "Suivi des frais <contact@ecole.bj>",
    });
    expect(provider.key).toBe("brevo");

    const result = await provider.send(message);
    expect(result).toEqual({ ok: true, messageId: "<abc@brevo>" });

    expect(fetchMock).toHaveBeenCalledOnce();
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["api-key"]).toBe("xkeysib-test");
    const body = JSON.parse(init.body as string);
    expect(body.sender).toEqual({ name: "Suivi des frais", email: "contact@ecole.bj" });
    expect(body.to).toEqual([{ email: "direction@ecole.bj" }]);
    expect(body.subject).toBe("Bienvenue");
    expect(body.htmlContent).toBe("<p>Bonjour</p>");
    expect(body.textContent).toBe("Bonjour");
  });

  it("accepte une adresse d'expéditeur seule", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 201,
      json: async () => ({}),
    });
    vi.stubGlobal("fetch", fetchMock);

    const provider = createEmailProvider({
      BREVO_API_KEY: "xkeysib-test",
      EMAIL_FROM: "contact@ecole.bj",
    });
    await provider.send(message);
    const body = JSON.parse((fetchMock.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.sender).toEqual({ email: "contact@ecole.bj" });
  });

  it("retourne une erreur si Brevo répond en échec", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 401 }));
    const provider = createEmailProvider({
      BREVO_API_KEY: "xkeysib-test",
      EMAIL_FROM: "contact@ecole.bj",
    });
    const result = await provider.send(message);
    expect(result).toEqual({ ok: false, error: "Brevo a répondu 401." });
  });
});
