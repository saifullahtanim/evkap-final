import { NextResponse } from "next/server";
import { isValidPublicSuperAdminCode } from "@/lib/super-admin-code";

type VerificationRequest = {
  code?: string;
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Enter the 6-digit Super Admin setup code." }, { status: 400 });
  }

  const payload = body as VerificationRequest;
  if (typeof payload.code !== "string" || !isValidPublicSuperAdminCode(payload.code)) {
    return NextResponse.json({ error: "The Super Admin setup code is invalid." }, { status: 403 });
  }

  return NextResponse.json({ verified: true });
}
