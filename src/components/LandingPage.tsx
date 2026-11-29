import Link from "next/link";
import { Bricolage_Grotesque, Figtree } from "next/font/google";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["700", "800"],
  variable: "--font-bricolage",
  display: "swap",
});

const figtree = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-figtree",
  display: "swap",
});

const css = `
main:has([data-landing]){max-width:none;padding:0}
body:has([data-landing]){background:#0c1511}
.landing-v2{--bg:#f4f7f4;--surface:#fff;--ink:#10241b;--muted:#51645a;--line:#dce6df;--brand:#0e5a3a;--soft:#e2f0e8;--hero:#0b3f2a;--hero2:#0e5a3a;--accent:#f2b632;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);background:var(--bg);color:var(--ink);font-family:var(--font-figtree),system-ui,sans-serif;font-size:17px;line-height:1.6;font-weight:400}
.landing-v2[data-theme="dark"]{--bg:#0c1511;--surface:#13211a;--ink:#eaf3ed;--muted:#9db3a6;--line:#24372d;--brand:#3fbf86;--soft:#173226;--hero:#0a2a1d;--hero2:#0e4a32}
@media (prefers-color-scheme:dark){.landing-v2:not([data-theme="light"]){--bg:#0c1511;--surface:#13211a;--ink:#eaf3ed;--muted:#9db3a6;--line:#24372d;--brand:#3fbf86;--soft:#173226;--hero:#0a2a1d;--hero2:#0e4a32}}
.landing-v2 *,.landing-v2 *::before,.landing-v2 *::after{box-sizing:border-box}
.landing-v2 h1,.landing-v2 h2{font-family:var(--font-bricolage),var(--font-figtree),sans-serif;margin:0;letter-spacing:-.02em;line-height:1.1}
.landing-v2 .wrap{max-width:1000px;margin:0 auto;padding:28px 22px 56px}
.landing-v2 .hero{background:linear-gradient(135deg,var(--hero) 0%,var(--hero2) 100%);color:#f3faf5;border-radius:28px;padding:clamp(28px,6vw,64px);position:relative;overflow:hidden}
.landing-v2 .hero::after{content:"";position:absolute;right:-90px;top:-90px;width:320px;height:320px;border-radius:50%;border:1px solid rgba(255,255,255,.14);box-shadow:0 0 0 46px rgba(255,255,255,.04),0 0 0 92px rgba(255,255,255,.03)}
.landing-v2 .eyebrow{display:inline-flex;align-items:center;gap:10px;font-weight:600;font-size:15px;color:#cfe8da}
.landing-v2 .eyebrow::before{content:"";width:28px;height:3px;border-radius:3px;background:var(--accent)}
.landing-v2 .hero h1{font-size:clamp(36px,6vw,64px);font-weight:800;margin:18px 0 16px;position:relative}
.landing-v2 .hero p{font-size:clamp(17px,2vw,20px);color:#cfe3d7;max-width:34em;margin:0 0 30px;position:relative}
.landing-v2 .cta{display:flex;gap:12px;flex-wrap:wrap;position:relative;z-index:1}
.landing-v2 .btn{display:inline-block;min-height:0;padding:14px 26px;border-radius:14px;font-family:var(--font-figtree),sans-serif;font-weight:600;font-size:16px;text-decoration:none;transition:transform .15s}
.landing-v2 .btn:hover{transform:translateY(-2px)}
.landing-v2 .btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.landing-v2 .btn.main{background:#fff;color:#0b3f2a}
.landing-v2 .btn.ghost{border:1px solid rgba(255,255,255,.45);color:#fff}
.landing-v2 .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:18px;margin-top:22px}
.landing-v2 .card{background:var(--surface);border:1px solid var(--line);border-radius:22px;padding:26px;display:flex;flex-direction:column;gap:14px;box-shadow:none}
.landing-v2 .ico{width:46px;height:46px;border-radius:14px;background:var(--soft);color:var(--brand);display:grid;place-items:center}
.landing-v2 .ico svg{width:24px;height:24px}
.landing-v2 .card h2{font-size:22px;font-weight:700}
.landing-v2 .card p{margin:0;color:var(--muted);font-size:16px}
.landing-v2 .account{margin-top:18px;display:flex;align-items:center;gap:18px;background:var(--soft);border-radius:22px;padding:24px 26px}
.landing-v2 .account .ico{background:var(--surface);flex:none}
.landing-v2 .account h2{font-size:20px;font-weight:700;margin-bottom:4px}
.landing-v2 .account p{margin:0;color:var(--muted);font-size:16px}
@media (max-width:820px){.landing-v2 .grid{grid-template-columns:1fr}}
@media (prefers-reduced-motion:no-preference){.landing-v2 .hero{animation:landing-in .7s ease both}}
@keyframes landing-in{from{opacity:0;transform:translateY(14px)}}
`;

export function LandingPage() {
  return (
    <div data-landing="true" data-theme="dark" className={`landing-v2 ${bricolage.variable} ${figtree.variable}`}>
      <style>{css}</style>
      <div className="wrap">
        <section className="hero">
          <span className="eyebrow">Écoles privées du Bénin</span>
          <h1>Suivi des frais de scolarité</h1>
          <p>Gérez les frais de votre école : élèves, paiements, retards et relances WhatsApp, au même endroit.</p>
          <div className="cta">
            <Link className="btn main" href="/connexion">Se connecter</Link>
            <Link className="btn ghost" href="/simulateur">Calculer mon prix</Link>
          </div>
        </section>

        <div className="grid">
          <article className="card">
            <span className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 19V9M10 19V5M16 19v-7M22 19H2" />
              </svg>
            </span>
            <h2>Suivi des paiements</h2>
            <p>Échéances, soldes et encaissements en FCFA entiers, par classe et par élève.</p>
          </article>
          <article className="card">
            <span className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a8.5 8.5 0 0 1-12.4 7.5L3 21l1.6-5.3A8.5 8.5 0 1 1 21 12Z" />
              </svg>
            </span>
            <h2>Relances WhatsApp</h2>
            <p>Rappels automatiques aux parents, avec consentement, plafonds et suivi des livraisons.</p>
          </article>
          <article className="card">
            <span className="ico">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="3" />
                <path d="M3 10h18M8 3v4M16 3v4" />
              </svg>
            </span>
            <h2>Abonnement annuel</h2>
            <p>Un forfait par année scolaire, calculé selon l’effectif. 30 jours d’essai pour démarrer.</p>
          </article>
        </div>

        <aside className="account">
          <span className="ico">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
          </span>
          <div>
            <h2>Pas encore de compte ?</h2>
            <p>Demandez au directeur de votre école ou à l’administrateur de la plateforme de créer votre accès.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
