import { env } from "cloudflare:workers";

/**
 * E-mail the site owner (ADMIN_EMAILS) through Cloudflare Email Sending.
 * Free plan: recipients must be verified destination addresses. Never throws: a failed
 * notification must not break the form that triggered it.
 */
export async function notifyOwner(subject: string, text: string) {
  const mailer = (env as any).MAILER;
  const to = String((env as any).ADMIN_EMAILS || "").split(",").map((s) => s.trim()).filter(Boolean);
  if (!mailer || !to.length) return;
  try {
    await mailer.send({ to, from: { email: "notify@aiima.jp", name: "AIいま 通知" }, subject, text });
  } catch (e) {
    console.error("[notify]", (e as any)?.code || "", (e as Error).message);
  }
}
