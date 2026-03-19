import { NextRequest } from "next/server";

/** Extract openId from request header. Returns null if missing. */
export function getOpenId(req: NextRequest): string | null {
  return req.headers.get("x-wx-openid") ?? null;
}
