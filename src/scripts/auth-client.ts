import { createAuthClient } from "better-auth/client";

export const authClient = createAuthClient({ baseURL: location.origin });

/** Turnstile token from the widget on the page, if any. */
export function captchaHeaders(form: HTMLFormElement): Record<string, string> {
  const t = (form.querySelector('[name="cf-turnstile-response"]') as HTMLInputElement | null)?.value;
  return t ? { "x-captcha-response": t } : {};
}
export function resetCaptcha() {
  (window as any).turnstile?.reset?.();
}

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "メールアドレスまたはパスワードが正しくありません。",
  USER_ALREADY_EXISTS: "このメールアドレスはすでに登録されています。ログインしてください。",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "このメールアドレスはすでに登録されています。ログインしてください。",
  EMAIL_NOT_VERIFIED: "メールアドレスの確認がまだです。届いたメールのリンクを開いてください（確認メールを再送しました）。",
  PASSWORD_TOO_SHORT: "パスワードは10文字以上にしてください。",
  INVALID_PASSWORD: "現在のパスワードが正しくありません。",
  INVALID_TOKEN: "リンクの有効期限が切れています。もう一度やり直してください。",
  MISSING_RESPONSE: "「ロボットではありません」の確認を完了してください。",
  VERIFICATION_FAILED: "「ロボットではありません」の確認に失敗しました。もう一度お試しください。",
};
export function errorText(err: any) {
  if (!err) return "";
  if (err.status === 429) return "短時間に何度も試行されたため、しばらく待ってからお試しください。";
  return MESSAGES[err.code] || err.message || "うまくいきませんでした。時間をおいてもう一度お試しください。";
}
export function show(el: HTMLElement | null, text: string, kind: "err" | "info" = "err") {
  if (!el) return;
  el.textContent = text;
  el.className = `alert ${kind}`;
  el.hidden = !text;
}
/** Only allow same-site relative redirects. */
export function safeNext(fallback = "/me") {
  const n = new URLSearchParams(location.search).get("next") || "";
  return n.startsWith("/") && !n.startsWith("//") ? n : fallback;
}
