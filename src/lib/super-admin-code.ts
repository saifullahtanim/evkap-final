import { timingSafeEqual } from "node:crypto";

export const publicSuperAdminSetupCode = "451806";

export function isValidPublicSuperAdminCode(code: string): boolean {
  const supplied = Buffer.from(code.trim(), "utf8");
  const expected = Buffer.from(publicSuperAdminSetupCode, "utf8");
  return supplied.length === expected.length && timingSafeEqual(expected, supplied);
}
