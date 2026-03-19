import { NextRequest, NextResponse } from "next/server";
import { getOpenId } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  const openId = getOpenId(request);
  if (!openId) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  const body = await request.json();
  const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";

  if (!code) {
    return NextResponse.json({ error: "请输入激活码" }, { status: 400 });
  }

  const db = getSupabase();

  // Look up code
  const { data: codeRow, error: codeError } = await db
    .from("wx_activation_codes")
    .select("*")
    .eq("code", code)
    .single();

  if (codeError || !codeRow) {
    return NextResponse.json({ error: "激活码无效" }, { status: 404 });
  }

  if (codeRow.redeemed_by) {
    return NextResponse.json({ error: "该激活码已被使用" }, { status: 409 });
  }

  const creditsToAdd: number = codeRow.credits as number;

  // Mark code as redeemed
  await db
    .from("wx_activation_codes")
    .update({ redeemed_by: openId, redeemed_at: new Date().toISOString() })
    .eq("code", code);

  // Get current balance
  const { data: userRow } = await db
    .from("wx_users")
    .select("credits")
    .eq("open_id", openId)
    .single();

  const currentBalance: number = (userRow?.credits as number) ?? 0;
  const newBalance = currentBalance + creditsToAdd;

  // Update balance
  await db
    .from("wx_users")
    .update({ credits: newBalance })
    .eq("open_id", openId);

  return NextResponse.json({ credits: creditsToAdd, newBalance });
}
