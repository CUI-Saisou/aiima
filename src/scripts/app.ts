const authed = document.body.dataset.auth === "1";
const toLogin = () => { location.href = `/login?next=${encodeURIComponent(location.pathname + location.search)}`; };

async function post(url: string, body: unknown): Promise<any> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  if (r.status === 401) { toLogin(); throw new Error("login"); }
  return r.json();
}

document.addEventListener("click", async (e) => {
  const t = e.target as HTMLElement;
  const star = t.closest<HTMLButtonElement>("[data-star]");
  if (star) {
    e.preventDefault();
    if (!authed) return toLogin();
    star.disabled = true;
    try {
      const { on } = await post("/api/star", { id: star.dataset.star });
      star.classList.toggle("on", on);
      star.setAttribute("aria-pressed", String(on));
      star.querySelector("svg")?.setAttribute("fill", on ? "currentColor" : "none");
      const label = star.querySelector("span");
      if (label) label.textContent = on ? "保存済み" : "保存";
    } finally { star.disabled = false; }
    return;
  }
  const fol = t.closest<HTMLButtonElement>("[data-follow]");
  if (fol) {
    e.preventDefault();
    if (!authed) return toLogin();
    fol.disabled = true;
    try {
      const { on } = await post("/api/follow", { topic: fol.dataset.follow });
      fol.classList.toggle("on", on);
      fol.setAttribute("aria-pressed", String(on));
      fol.textContent = on ? "フォロー中" : "＋ フォロー";
    } finally { fol.disabled = false; }
    return;
  }
  const rep = t.closest<HTMLButtonElement>("[data-report]");
  if (rep) {
    rep.disabled = true;
    try {
      const j = await post("/api/report", { service: rep.dataset.report });
      rep.textContent = j.ok ? "報告しました" : "報告済み";
      const msg = document.getElementById(`msg-${rep.dataset.report}`);
      if (msg) msg.textContent = j.message;
    } catch { rep.disabled = false; }
    return;
  }
  const rd = t.closest<HTMLAnchorElement>("[data-read]");
  if (rd && authed) {
    fetch("/api/read", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: rd.dataset.read }) }).catch(() => {});
  }
});
