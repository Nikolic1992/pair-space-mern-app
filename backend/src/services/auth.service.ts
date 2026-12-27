import { createClerkClient, verifyToken } from "@clerk/backend";
import type { Env } from "../config/env.js";
import { AppError, unauthorized } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export interface ClerkProfile {
  /** What others see. Falls back to something recognisable if there is no real name. */
  name: string;
  firstName: string;
  lastName: string;
  email: string;
  imageUrl: string;
}

export type PersonName = Pick<ClerkProfile, "firstName" | "lastName">;

/** Everything this server needs from Clerk. */
export interface AuthGateway {
  /** Resolves to the Clerk user id, or throws a 401. */
  verify(token: string | undefined): Promise<string>;
  fetchProfile(clerkId: string): Promise<ClerkProfile>;
  updateName(clerkId: string, name: PersonName): Promise<void>;
}

export function createClerkGateway(
  env: Pick<Env, "CLERK_SECRET_KEY" | "CLERK_JWT_KEY" | "CLIENT_URL">,
): AuthGateway {
  const clerk = createClerkClient({ secretKey: env.CLERK_SECRET_KEY });

  return {
    async verify(token) {
      if (!token) throw unauthorized();
      try {
        const claims = await verifyToken(token, {
          secretKey: env.CLERK_SECRET_KEY,
          jwtKey: env.CLERK_JWT_KEY,
          // Rejects tokens that were minted for some other site.
          authorizedParties: env.CLIENT_URL,
        });
        return claims.sub;
      } catch (error) {
        const reason = (error as { reason?: string }).reason ?? "unknown";
        if (reason.startsWith("jwk-")) {
          logger.error({ reason }, "Could not load Clerk signing keys. Check CLERK_SECRET_KEY");
          throw new AppError(503, "auth_unavailable", "Sign-in can't be verified right now.");
        }
        logger.debug({ reason }, "Rejected session token");
        throw unauthorized("Your session has expired. Sign in again.");
      }
    },

    async fetchProfile(clerkId) {
      const user = await clerk.users.getUser(clerkId);
      const primary = user.primaryEmailAddress;
      return {
        name: user.fullName || user.username || primary?.emailAddress.split("@")[0] || "Developer",
        firstName: user.firstName ?? "",
        lastName: user.lastName ?? "",
        // Invitations are matched by email, so an unverified one must not count.
        email: primary?.verification?.status === "verified" ? primary.emailAddress : "",
        imageUrl: user.imageUrl,
      };
    },

    async updateName(clerkId, { firstName, lastName }) {
      await clerk.users.updateUser(clerkId, { firstName, lastName });
    },
  };
}
