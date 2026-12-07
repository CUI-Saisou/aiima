import { env } from "cloudflare:workers";

type Mail = { to: string; subject: string; text: string };

/** Sends mail through Resend. Without an API key (local dev) the mail is printed to the console. */
export async function sendMail({ to, subject, text }: Mail) {
  const key = env.RESEND_API_KEY;
  if (!key) {
    console.log(`\n[mail:dev] to=${to}\nsubject=${subject}\n${text}\n`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }),
  });
  if (!res.ok) console.error("[mail] send failed", res.status, await res.text());
}

const footer = "\n\n――\nAIいま（このメールに心当たりがない場合は、そのまま破棄してください）";

export const mails = {
  verify: (url: string) => ({
    subject: "【AIいま】メールアドレスの確認をお願いします",
    text: `AIいまへのご登録ありがとうございます。\n\n下のリンクを開いて、メールアドレスの確認を完了してください（24時間有効）。\n\n${url}${footer}`,
  }),
  reset: (url: string) => ({
    subject: "【AIいま】パスワード再設定のご案内",
    text: `パスワード再設定のリクエストを受け付けました。\n\n下のリンクから新しいパスワードを設定してください（1時間有効）。\n\n${url}${footer}`,
  }),
  changeEmail: (url: string, newEmail: string) => ({
    subject: "【AIいま】メールアドレス変更の確認",
    text: `メールアドレスを ${newEmail} に変更するリクエストを受け付けました。\n\n下のリンクを開くと変更が完了します。\n\n${url}${footer}`,
  }),
};
