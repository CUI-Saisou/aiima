import { betterAuth } from "better-auth";
import { captcha } from "better-auth/plugins";
import { env } from "cloudflare:workers";
import { sendMail, mails } from "./email";
import { serverSecret } from "./config";

/** LINE accounts may not share an email. We give them a non-routable placeholder so the account still works. */
export const PLACEHOLDER_DOMAIN = "line-user.aiima.invalid";
/** Email sign-up needs a mail sender (and a domain). Until one is set, only LINE / Google are offered. */
export const emailEnabled = () => !!env.RESEND_API_KEY;

export const isPlaceholderEmail = (e?: string | null) => !!e && e.endsWith("@" + PLACEHOLDER_DOMAIN);

function build(secret: string) {
  const social: Record<string, any> = {};
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    social.google = { clientId: env.GOOGLE_CLIENT_ID, clientSecret: env.GOOGLE_CLIENT_SECRET, prompt: "select_account" };
  }
  if (env.LINE_CLIENT_ID && env.LINE_CLIENT_SECRET) {
    social.line = {
      clientId: env.LINE_CLIENT_ID,
      clientSecret: env.LINE_CLIENT_SECRET,
      // Email needs a separate LINE permission review; without it we only ask for the profile.
      disableDefaultScope: true,
      scope: ["openid", "profile"],
      mapProfileToUser: (p: any) => ({
        name: p.name || "LINEユーザー",
        email: p.email || `line_${p.sub}@${PLACEHOLDER_DOMAIN}`,
        emailVerified: false,
      }),
    };
  }

  return betterAuth({
    appName: "AIいま",
    baseURL: env.BETTER_AUTH_URL,
    secret,
    trustedOrigins: [env.BETTER_AUTH_URL],
    database: env.DB,
    emailAndPassword: {
      enabled: emailEnabled(),
      requireEmailVerification: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const m = mails.reset(url);
        await sendMail({ to: user.email, ...m });
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      expiresIn: 60 * 60 * 24,
      sendVerificationEmail: async ({ user, url }) => {
        const m = mails.verify(url);
        await sendMail({ to: user.email, ...m });
      },
    },
    socialProviders: social,
    account: {
      accountLinking: { enabled: true, trustedProviders: ["google", "email-password"] },
    },
    user: {
      changeEmail: {
        enabled: true,
        sendChangeEmailVerification: async ({ newEmail, url }: { newEmail: string; url: string }) => {
          const m = mails.changeEmail(url, newEmail);
          await sendMail({ to: newEmail, ...m });
        },
      },
      deleteUser: { enabled: true },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 100,
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/sign-up/email": { window: 60 * 10, max: 5 },
        "/request-password-reset": { window: 60 * 10, max: 3 },
        "/send-verification-email": { window: 60 * 10, max: 3 },
        "/change-password": { window: 60, max: 5 },
      },
    },
    advanced: {
      useSecureCookies: env.BETTER_AUTH_URL?.startsWith("https://"),
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    // Turnstile protects sign-up, email sign-in and password reset. Required in production (see README).
    plugins: env.TURNSTILE_SECRET_KEY
      ? [captcha({ provider: "cloudflare-turnstile", secretKey: env.TURNSTILE_SECRET_KEY })]
      : [],
  });
}

let instance: Promise<ReturnType<typeof build>> | null = null;
export function getAuth() {
  instance ??= serverSecret("BETTER_AUTH_SECRET").then(build).catch((e) => {
    instance = null;
    throw e;
  });
  return instance;
}
export const enabledProviders = () => ({
  google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
  line: !!(env.LINE_CLIENT_ID && env.LINE_CLIENT_SECRET),
  email: emailEnabled(),
});
