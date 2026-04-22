import type { NextAuthOptions } from "next-auth";
import GitHubProvider from "next-auth/providers/github";

const hasGitHubCredentials =
  Boolean(process.env.GITHUB_ID) && Boolean(process.env.GITHUB_SECRET);

export const authOptions: NextAuthOptions = {
  providers: hasGitHubCredentials
    ? [
        GitHubProvider({
          clientId: process.env.GITHUB_ID ?? "",
          clientSecret: process.env.GITHUB_SECRET ?? "",
          authorization: {
            params: {
              scope: "read:user user:email repo",
            },
          },
        }),
      ]
    : [],
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/",
  },
  callbacks: {
    async jwt({ token, account, profile }) {
      if (account?.access_token) {
        token.githubAccessToken = account.access_token;
      }

      if (profile && typeof (profile as { login?: unknown }).login === "string") {
        token.githubLogin = (profile as { login: string }).login;
      }

      return token;
    },
    async session({ session, token }) {
      session.githubAccessToken =
        typeof token.githubAccessToken === "string" ? token.githubAccessToken : null;

      if (session.user) {
        session.user.githubLogin =
          typeof token.githubLogin === "string" ? token.githubLogin : null;
      }

      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
