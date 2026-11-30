import { publicFontClassName } from "@/components/publicFonts";

const css = `
main:has([data-public]){max-width:none;padding:0}
body:has([data-public]){background:#0c1511}
.public-theme{--bg:#0c1511;--surface:#13211a;--ink:#eaf3ed;--muted:#9db3a6;--line:#24372d;--brand:#3fbf86;--soft:#173226;--hero:#0a2a1d;--hero2:#0e4a32;--accent:#f2b632;--input:#0f1b15;box-sizing:border-box;min-height:100vh;background:var(--bg);color:var(--ink);font-family:var(--font-figtree),system-ui,sans-serif;font-size:17px;line-height:1.6;font-weight:400}
.public-theme *,.public-theme *::before,.public-theme *::after{box-sizing:border-box}
.public-theme h1,.public-theme h2{font-family:var(--font-bricolage),var(--font-figtree),sans-serif;margin:0;letter-spacing:-.02em;line-height:1.1}
.public-theme .pub-wrap{max-width:1000px;margin:0 auto;padding:28px 22px 56px}
.public-theme .pub-hero{background:linear-gradient(135deg,var(--hero) 0%,var(--hero2) 100%);color:#f3faf5;border-radius:28px;padding:clamp(28px,6vw,64px);position:relative;overflow:hidden}
.public-theme .pub-hero::after{content:"";position:absolute;right:-90px;top:-90px;width:320px;height:320px;border-radius:50%;border:1px solid rgba(255,255,255,.14);box-shadow:0 0 0 46px rgba(255,255,255,.04),0 0 0 92px rgba(255,255,255,.03)}
.public-theme .pub-hero>*{position:relative;z-index:1}
.public-theme .pub-hero h1{font-size:clamp(36px,6vw,64px);font-weight:800;margin:18px 0 16px}
.public-theme .pub-hero--compact h1{font-size:clamp(32px,5vw,46px);margin:14px 0 12px}
.public-theme .pub-hero p{font-size:clamp(17px,2vw,20px);color:#cfe3d7;max-width:34em;margin:0 0 30px}
.public-theme .pub-hero p:last-child{margin-bottom:0}
.public-theme .pub-back{display:inline-block;margin-bottom:6px;font-size:15px;font-weight:600;color:#cfe8da;text-decoration:none}
.public-theme .pub-back:hover{color:#fff}
.public-theme .pub-card{background:var(--surface);border:1px solid var(--line);border-radius:22px;padding:26px;margin-top:22px}
.public-theme .pub-label{display:block;margin-bottom:8px;font-size:15px;font-weight:600;color:var(--ink)}
.public-theme .pub-input-wrap{position:relative}
.public-theme .pub-input{width:100%;min-height:52px;border-radius:14px;border:1px solid var(--line);background:var(--input);color:var(--ink);padding:0 16px;font:inherit;font-size:16px;outline:none;transition:border-color .15s,box-shadow .15s}
.public-theme .pub-input::placeholder{color:#6f857a}
.public-theme .pub-input:focus{border-color:var(--brand);box-shadow:0 0 0 3px rgba(63,191,134,.22)}
.public-theme .pub-eye{position:absolute;right:10px;top:50%;transform:translateY(-50%);display:grid;place-items:center;width:36px;height:36px;border:0;border-radius:10px;background:transparent;color:var(--muted);cursor:pointer}
.public-theme .pub-eye:hover{background:rgba(255,255,255,.06);color:var(--ink)}
.public-theme .pub-eye:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.public-theme .pub-btn{display:inline-flex;align-items:center;justify-content:center;min-height:52px;padding:14px 26px;border:0;border-radius:14px;font-family:var(--font-figtree),sans-serif;font-weight:600;font-size:16px;text-decoration:none;cursor:pointer;transition:transform .15s,opacity .15s}
.public-theme .pub-btn:hover{transform:translateY(-2px)}
.public-theme .pub-btn:disabled{opacity:.6;cursor:not-allowed;transform:none}
.public-theme .pub-btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.public-theme .pub-btn-primary{background:#fff;color:#0b3f2a}
.public-theme .pub-btn-ghost{border:1px solid rgba(255,255,255,.45);background:transparent;color:#fff}
.public-theme .pub-link{display:inline-block;border:0;background:none;padding:0;color:var(--brand);font-family:inherit;font-size:15px;font-weight:600;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.public-theme .pub-link:hover{color:#7fe0b4}
.public-theme .pub-link:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:4px}
.public-theme .pub-error{border:1px solid rgba(248,113,113,.4);background:rgba(248,113,113,.12);color:#fecaca;border-radius:14px;padding:12px 16px;font-size:15px}
.public-theme .pub-note{background:var(--soft);color:var(--muted);border-radius:14px;padding:12px 16px;font-size:14px}
.public-theme .pub-muted{color:var(--muted);font-size:14px}
.public-theme .pub-result{background:var(--soft);border:1px solid var(--line);border-radius:16px;padding:16px;font-size:15px;color:var(--ink)}
.public-theme .pub-result p{margin:0}
.public-theme .pub-result p+p{margin-top:4px}
.public-theme .pub-amount{font-size:20px;font-weight:700;color:var(--brand)}
@media (prefers-reduced-motion:no-preference){.public-theme .pub-hero{animation:pub-in .7s ease both}}
@keyframes pub-in{from{opacity:0;transform:translateY(14px)}}
`;

interface PublicThemeProps {
  children: React.ReactNode;
  maxWidth?: string;
}

export function PublicTheme({ children, maxWidth = "1000px" }: PublicThemeProps) {
  return (
    <div
      data-public="true"
      data-theme="dark"
      className={`public-theme ${publicFontClassName}`}
    >
      <style>{css}</style>
      <div className="pub-wrap" style={{ maxWidth }}>
        {children}
      </div>
    </div>
  );
}
