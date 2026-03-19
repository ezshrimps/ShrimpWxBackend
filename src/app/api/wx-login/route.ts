import { NextRequest, NextResponse } from "next/server";
import { getOrCreateUser } from "@/lib/wx-credits";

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

    // Ensure user record exists
    await getOrCreateUser(openId);

    return NextResponse.json({ openId });
  } catch (error) {
    console.error("[wx-login] error:", error);
    return NextResponse.json({ error: "登录失败，请重试" }, { status: 500 });
  }
}
