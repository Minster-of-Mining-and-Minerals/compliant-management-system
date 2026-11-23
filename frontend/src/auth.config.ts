import CredentialsProvider from "next-auth/providers/credentials";
import { CredentialsSignin, type NextAuthConfig } from "next-auth";

// Specific sign-in failures the login page can explain to the user.
// The code ends up in the URL, so it must never reveal whether the email exists.
class RateLimitedError extends CredentialsSignin {
  code = "rate_limited";
}
class InactiveAccountError extends CredentialsSignin {
  code = "inactive";
}

/**
 * The visitor's real IP as seen by nginx. Login is proxied through this Next.js
 * server, so without it the backend would see every login coming from the
 * frontend container and its attempt limits would lump all staff together.
 * X-Real-IP is set by nginx from the connection; the last X-Forwarded-For entry
 * is the one nginx appended (earlier entries can be forged by the client).
 */
const getClientIp = (request?: Request): string | null => {
  const realIp = request?.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  const forwarded = request?.headers.get("x-forwarded-for");
  const last = forwarded?.split(",").pop()?.trim();
  return last || null;
};

export default {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, request) {
        if (!credentials) return null;

        const { email, password } = credentials;

        try {
          const backendUrl = `${process.env.BACKEND_INTERNAL_URL}/api/auth/login`;

          // console.log("Auth attempt to:", backendUrl);

          const clientIp = getClientIp(request);
          const res = await fetch(backendUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(clientIp ? { "X-Forwarded-For": clientIp } : {}),
            },
            body: JSON.stringify({ email, password }),
          });

          if (res.status === 429) throw new RateLimitedError();
          if (res.status === 403) throw new InactiveAccountError();
          if (!res.ok) return null;

          const data = await res.json();
          // console.log("Auth response data:", data);

          if (!data?.success) {
            // console.log("Auth response not successful");
            return null;
          }

          const user = data.data.user;
          const roles = data.data?.roles ?? [];
          const token = data.token || data.data?.token;

          if (!token) {
            // console.log("No token in response");
            return null;
          }

          return {
            accessToken: token,
            id: user.user_id,
            email: user.email,
            name: user.full_name,
            phone_number: user.phone_number,
            profile_image: user.profile_image,
            is_first_logged_in: user.is_first_logged_in,
            sector: user.sector,
            department: user.department,
            role: roles?.[0]?.name ?? null,
            roles: roles ?? [],
          };
        } catch (err) {
          // Let the specific sign-in errors reach the login page
          if (err instanceof CredentialsSignin) throw err;
          console.error("Authorize error:", err);
          return null;
        }
      },
    }),
  ],

  // 🔥 ADD BASE PATH FOR DOCKER
  basePath: "/api/auth",
} satisfies NextAuthConfig;
