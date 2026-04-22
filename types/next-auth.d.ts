import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    githubAccessToken: string | null;
    user: DefaultSession["user"] & {
      githubLogin?: string | null;
    };
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    githubAccessToken?: string;
    githubLogin?: string;
  }
}
