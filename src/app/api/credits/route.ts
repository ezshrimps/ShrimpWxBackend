import { NextRequest, NextResponse } from "next/server";
import { getOpenId } from "@/lib/auth";
import { getCredits } from "@/lib/wx-credits";

export async function GET(request: NextRequest) {
  const openId = getOpenId(request);
  if (!openId) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const credits = await getCredits(openId);
  return NextResponse.json({ credits });
}
