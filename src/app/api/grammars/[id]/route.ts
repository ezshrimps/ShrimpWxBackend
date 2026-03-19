import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

function getOpenId(req: NextRequest): string | null {
  return req.headers.get("x-wx-openid") || req.headers.get("X-Wx-OpenId") || null;
}

// DELETE /api/grammars/:id
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const openId = getOpenId(req);
  if (!openId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const db = getSupabase();
  const { error } = await db
    .from("wx_grammars")
    .delete()
    .eq("open_id", openId)
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
