import { Router } from "express";
import { AppError, ConflictError, ValidationError } from "../errors.js";
import { hashPassword, verifyPassword } from "./password.js";
import { signToken, verifyToken } from "./token.js";

export class UnauthorizedError extends AppError {
  constructor(message = "Authentication required") { super(401, message); }
}

// Dummy hash so "unknown email" costs the same time as "wrong password" (no user enumeration by timing).
const DUMMY_HASH = await hashPassword("dummy-password-for-timing");

function parseCredentials(body) {
  const { email, password } = body ?? {};
  const errors = [];
  // typeof checks also stop {"$ne": null}-style objects (Chapter 9)
  if (typeof email !== "string" || !/^[^@\s]+@[^@\s]+$/.test(email) || email.length > 254) errors.push({ field: "email", message: "valid email required" });
  if (typeof password !== "string" || password.length < 12 || password.length > 128) errors.push({ field: "password", message: "12-128 characters" });
  if (errors.length) throw new ValidationError(errors);
  return { email: email.trim(), password };
}

// Authentication: who are you? register/login issue a short-lived Bearer token.
export function createAuthRouter({ users, config }) {
  const issue = (u) => ({
    accessToken: signToken({ sub: String(u.id), role: u.role }, { secret: config.jwtSecret, ttlSec: config.tokenTtlSec }),
    tokenType: "Bearer",
    expiresIn: config.tokenTtlSec,
  });
  return Router()
    .post("/register", async (req, res) => {
      const { email, password } = parseCredentials(req.body);
      const user = await users.create({ email, passwordHash: await hashPassword(password) }); // role is never taken from the body
      if (!user) throw new ConflictError("Email already registered");
      res.status(201).json(issue(user));
    })
    .post("/login", async (req, res) => {
      const { email, password } = parseCredentials(req.body);
      const user = await users.findByEmail(email);
      const ok = await verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
      if (!user || !ok) throw new UnauthorizedError("Invalid email or password"); // same message for both cases
      res.json(issue(user));
    });
}

// Middleware: verifies "Authorization: Bearer <jwt>" and sets req.user = { id, role }.
export function requireAuth(config) {
  return (req, res, next) => {
    const [scheme, token] = (req.get("authorization") ?? "").split(" ");
    const claims = scheme === "Bearer" ? verifyToken(token, { secret: config.jwtSecret }) : null;
    if (!claims) {
      res.set("WWW-Authenticate", "Bearer");
      throw new UnauthorizedError(); // Express 5 also forwards sync throws to errorHandler
    }
    req.user = { id: Number(claims.sub), role: claims.role };
    next();
  };
}
