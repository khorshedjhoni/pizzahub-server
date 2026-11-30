import { createRemoteJWKSet, jwtVerify } from "jose";
import { fromNodeHeaders } from "better-auth/node";
import { ObjectId } from "mongodb";
import env from "../config/env.js";
import { getDb } from "../config/db.js";
import { auth } from "../lib/auth.js"; // update to your Better Auth instance path
import ApiError from "../utils/ApiError.js";

const authBaseUrl = env.BETTER_AUTH_URL?.replace(/\/$/, "");
const JWKS = authBaseUrl
  ? createRemoteJWKSet(new URL(`${authBaseUrl}/api/auth/jwks`))
  : null;

async function findAndAttachUser(db, { rawId, email }) {
  const userId = typeof rawId === "string" ? rawId : String(rawId || "");
  const isHexObjectId = /^[a-fA-F0-9]{24}$/.test(userId);

  const conditions = [];
  if (isHexObjectId) {
    conditions.push({ _id: new ObjectId(userId) });
  }
  if (userId) {
    conditions.push({ _id: userId }, { id: userId });
  }
  if (email) {
    conditions.push({ email });
  }

  if (conditions.length === 0) {
    throw new ApiError(401, "Unauthorized: Invalid user identifier");
  }

  const dbUser = await db.collection("user").findOne({ $or: conditions });
  if (!dbUser) {
    throw new ApiError(401, "Unauthorized: User not found");
  }

  if (dbUser.isBlocked) {
    throw new ApiError(403, "Forbidden: Your account has been blocked by admin");
  }

  return {
    id: dbUser._id.toString(),
    email: dbUser.email,
    name: dbUser.name,
    role: dbUser.role || "customer",
    subscriptionPlan: dbUser.subscriptionPlan || "free",
    businessName: dbUser.businessName || "",
    isBlocked: Boolean(dbUser.isBlocked),
  };
}

export const verifyToken = async (req, res, next) => {
  try {
    const db = getDb();
    const authHeader = req.headers.authorization;
    const bearerToken = authHeader?.startsWith("Bearer ")
      ? authHeader.split(" ")[1]?.trim()
      : null;

    // 1. Try Bearer JWT first if provided
    if (
      bearerToken &&
      bearerToken !== "undefined" &&
      bearerToken !== "null" &&
      JWKS
    ) {
      const { payload } = await jwtVerify(bearerToken, JWKS, {
        issuer: authBaseUrl,
        audience: authBaseUrl,
      });

      req.user = await findAndAttachUser(db, {
        rawId: payload.sub || payload.id,
        email: payload.email,
      });
      return next();
    }

    // 2. Fallback to Better Auth session cookie / headers
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
    });

    if (!session?.user) {
      throw new ApiError(401, "Unauthorized: Missing or invalid session");
    }

    req.user = await findAndAttachUser(db, {
      rawId: session.user.id,
      email: session.user.email,
    });

    return next();
  } catch (err) {
    console.error("verifyToken failed:", err?.code || err?.name, err?.message);
    if (err instanceof ApiError) return next(err);
    next(new ApiError(401, "Unauthorized: Invalid or expired token"));
  }
};

export const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, "Forbidden: Insufficient permissions"));
    }
    next();
  };
};