import { timingSafeEqual } from "node:crypto";

export function isOrganizationPasskeyConfigured() {
  return /^\d{6}$/.test(process.env.ORGANIZATION_SETUP_CODE?.trim() ?? "");
}

export function verifyOrganizationPasskey(suppliedPasskey: string, expectedPasskey = process.env.ORGANIZATION_SETUP_CODE ?? "") {
  const supplied = Buffer.from(suppliedPasskey.trim(), "utf8");
  const expected = Buffer.from(expectedPasskey.trim(), "utf8");
  return /^\d{6}$/.test(suppliedPasskey.trim())
    && /^\d{6}$/.test(expectedPasskey.trim())
    && supplied.length === expected.length
    && timingSafeEqual(expected, supplied);
}
