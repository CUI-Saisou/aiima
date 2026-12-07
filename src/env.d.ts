/// <reference types="astro/client" />
/// <reference types="@astrojs/cloudflare/types" />

type SessionUser = { id: string; name: string; email: string; emailVerified: boolean; image?: string | null };

declare namespace App {
  interface Locals {
    user: SessionUser | null;
  }
}
