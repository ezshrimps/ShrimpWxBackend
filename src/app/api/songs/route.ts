import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

function getOpenId(req: NextRequest): string | null {
  return req.headers.get("x-wx-openid") || req.headers.get("X-Wx-OpenId") || null;
}

// GET /api/songs — fetch all songs for user
export async function GET(req: NextRequest) {
  const openId = getOpenId(req);
  if (!openId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getSupabase();
  const { data, error } = await db
    .from("wx_songs")
    .select("id, title, content, parsed_result, timestamps, pinned, saved_at")
    .eq("open_id", openId)
    .order("saved_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const songs = (data || []).map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    parsedResult: row.parsed_result,
    timestamps: row.timestamps,
    pinned: row.pinned,
    savedAt: row.saved_at,
  }));

  return NextResponse.json({ songs });
}

// POST /api/songs — upsert a song
export async function POST(req: NextRequest) {
  const openId = getOpenId(req);
  if (!openId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { song } = await req.json() as {
    song?: {
      id: string; title: string; content: string;
      parsedResult: object | null; timestamps: object | null;
      pinned: boolean; savedAt: number;
    }
  };
  if (!song?.id) return NextResponse.json({ error: "Missing song" }, { status: 400 });

  const db = getSupabase();
  const { error } = await db.from("wx_songs").upsert({
    id: song.id,
    open_id: openId,
    title: song.title,
    content: song.content,
    parsed_result: song.parsedResult ?? null,
    timestamps: song.timestamps ?? null,
    pinned: song.pinned,
    saved_at: song.savedAt,
    updated_at: new Date().toISOString(),
  }, { onConflict: "open_id,id" });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
