import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";
import type { AccountRole } from "@/lib/account";

const accountRoles: AccountRole[] = ["PASSENGER", "DRIVER", "COMMUNITY_ADMIN", "SUPER_ADMIN"];
const pageSize = 20;

export async function GET(request: Request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  }

  let userClient;
  let admin;
  try {
    userClient = createSupabaseRequestClient(accessToken);
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Organization overview is not configured." },
      { status: 503 },
    );
  }

  const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }

  const { data: actor, error: actorError } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (actorError || !actor?.is_active || actor.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "An active Organization profile is required." }, { status: 403 });
  }

  const searchParams = new URL(request.url).searchParams;
  const requestedRole = searchParams.get("role");
  if (requestedRole && !accountRoles.includes(requestedRole as AccountRole)) {
    return NextResponse.json({ error: "Choose a valid account role filter." }, { status: 400 });
  }
  const parsedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1;
  const search = (searchParams.get("q") ?? "")
    .trim()
    .slice(0, 80)
    .replace(/[,%*()"\\']/g, " ")
    .trim();

  const countProfiles = (role?: AccountRole, active?: boolean) => {
    let query = admin.from("profiles").select("id", { count: "exact", head: true });
    if (role) query = query.eq("role", role);
    if (active !== undefined) query = query.eq("is_active", active);
    return query;
  };

  const roleStatsPromise = Promise.all(accountRoles.map(async (role) => {
    const [total, active] = await Promise.all([
      countProfiles(role),
      countProfiles(role, true),
    ]);
    return { role, total: total.count ?? 0, active: active.count ?? 0, errors: [total.error, active.error] };
  }));

  let membersQuery = admin
    .from("profiles")
    .select("id, society_id, role, full_name, email, phone, is_active, created_at", { count: "exact" })
    .order("created_at", { ascending: false });
  if (requestedRole) membersQuery = membersQuery.eq("role", requestedRole);
  if (search) membersQuery = membersQuery.or(
    `full_name.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`,
  );

  const [
    totalAccountsResult,
    activeAccountsResult,
    totalCommunitiesResult,
    activeCommunitiesResult,
    roleStats,
    membersResult,
  ] = await Promise.all([
    countProfiles(),
    countProfiles(undefined, true),
    admin.from("societies").select("id", { count: "exact", head: true }),
    admin.from("societies").select("id", { count: "exact", head: true }).eq("is_active", true),
    roleStatsPromise,
    membersQuery.range((page - 1) * pageSize, page * pageSize - 1),
  ]);

  const failedQuery = [
    totalAccountsResult.error,
    activeAccountsResult.error,
    totalCommunitiesResult.error,
    activeCommunitiesResult.error,
    ...roleStats.flatMap((item) => item.errors),
    membersResult.error,
  ].find(Boolean);
  if (failedQuery) {
    console.error("Could not load Organization network overview.", failedQuery);
    return NextResponse.json({ error: "Network account information could not be loaded." }, { status: 503 });
  }

  const societyIds = [...new Set((membersResult.data ?? []).map((member) => member.society_id))];
  const { data: societies, error: societiesError } = societyIds.length
    ? await admin.from("societies").select("id, name").in("id", societyIds)
    : { data: [], error: null };
  if (societiesError) {
    console.error("Could not load communities for the Organization directory.", societiesError);
    return NextResponse.json({ error: "Community names could not be loaded." }, { status: 503 });
  }
  const societyNames = new Map((societies ?? []).map((society) => [society.id, society.name]));

  return NextResponse.json({
    summary: {
      totalAccounts: totalAccountsResult.count ?? 0,
      activeAccounts: activeAccountsResult.count ?? 0,
      inactiveAccounts: (totalAccountsResult.count ?? 0) - (activeAccountsResult.count ?? 0),
      communities: {
        total: totalCommunitiesResult.count ?? 0,
        active: activeCommunitiesResult.count ?? 0,
      },
      roles: Object.fromEntries(roleStats.map(({ role, total, active }) => [role, { total, active }])),
    },
    members: (membersResult.data ?? []).map((member) => ({
      ...member,
      society_name: societyNames.get(member.society_id) ?? "Unknown community",
    })),
    directory: {
      total: membersResult.count ?? 0,
      page,
      pageSize,
    },
  });
}
