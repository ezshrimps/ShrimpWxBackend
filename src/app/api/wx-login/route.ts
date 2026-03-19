import { NextRequest, NextResponse } from "next/server";
import { getOrCreateUser } from "@/lib/wx-credits";
import { getSupabase } from "@/lib/supabase";

const DAILY_BONUS = 10;

async function claimDailyBonus(openId: string): Promise<{ claimed: boolean; newCredits: number }> {
  const db = getSupabase();
  const today = new Date().toISOString().slice(0, 10); // "YYYY-MM-DD"

  const { data } = await db
    .from("wx_users")
    .select("credits, last_login_date")
    .eq("open_id", openId)
    .single();

  if (!data) return { claimed: false, newCredits: 0 };

  const lastLogin = data.last_login_date as string | null;
  if (lastLogin === today) {
    return { claimed: false, newCredits: data.credits as number };
  }

  const newCredits = (data.credits as number) + DAILY_BONUS;
  await db
    .from("wx_users")
    .update({ credits: newCredits, last_login_date: today })
    .eq("open_id", openId);

  return { claimed: true, newCredits };
}

export async function POST(request: NextRequest) {
  try {
    const { code } = await request.json() as { code?: string };

    if (!code || typeof code !== "string") {
      return NextResponse.json({ error: "Missing code" }, { status: 400 });
    }

    const appId = process.env.WX_APP_ID;
    const appSecret = process.env.WX_APP_SECRET;

    if (!appId || !appSecret) {
      return NextResponse.json({ error: "Server misconfigured" }, { status: 500 });
    }

    const wxUrl = `https://api.weixin.qq.com/sns/jscode2session?appid=${appId}&secret=${appSecret}&js_code=${code}&grant_type=authorization_code`;
    const wxRes = await fetch(wxUrl);
    const wxData = await wxRes.json() as { openid?: string; errcode?: number; errmsg?: string };

    if (!wxData.openid) {
      console.error("[wx-login] code2session failed:", wxData);
      return NextResponse.json(
        { error: `微信登录失败: ${wxData.errmsg ?? "unknown error"}` },
        { status: 400 }
      );
    }

    const openId = wxData.openid;

    // Get or create user
    const credits = await getOrCreateUser(openId);

    // Claim daily bonus (no-op if already claimed today)
    const { claimed, newCredits } = await claimDailyBonus(openId);

    return NextResponse.json({
      openId,
      credits: newCredits || credits,
      dailyBonus: claimed ? DAILY_BONUS : 0,
    });
  } catch (error) {
    console.error("[wx-login] error:", error);
    return NextResponse.json({ error: "登录失败，请重试" }, { status: 500 });
  }
}
