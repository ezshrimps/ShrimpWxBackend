import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/supabase";

function getOpenId(req: NextRequest): string | null {
  return req.headers.get("x-wx-openid") || req.headers.get("X-Wx-OpenId") || null;
}

// GET /api/grammars — fetch all grammars for user
export async function GET(req: NextRequest) {
  const openId = getOpenId(req);
  if (!openId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getSupabase();
  const { data, error } = await db
    .from("wx_grammars")
    .select("id, unit, source_line, saved_at")
    .eq("open_id", openId)
    .order("saved_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const grammars = (data || []).map((row) => ({
    id: row.id,
    unit: row.unit,
    sourceLine: row.source_line,
    savedAt: row.saved_at,
  }));

  return NextResponse.json({ grammars });
}

// POST /api/grammars — upsert one or many grammars
// Body: { grammar: {...} } for single, or { grammars: [...] } for batch
export async function POST(req: NextRequest) {
  const openId = getOpenId(req);
  if (!openId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  type GrammarInput = { id: string; unit: object; sourceLine: string; savedAt: number };
  const body = await req.json() as { grammar?: GrammarInput; grammars?: GrammarInput[] };

  const items: GrammarInput[] = body.grammars ?? (body.grammar ? [body.grammar] : []);
  if (items.length === 0) return NextResponse.json({ error: "Missing grammar(s)" }, { status: 400 });

  const db = getSupabase();
  const rows = items.map((g) => ({
    id: g.id,
    open_id: openId,
    unit: g.unit,
    source_line: g.sourceLine,
    saved_at: g.savedAt,
  }));

  const { error } = await db.from("wx_grammars").upsert(rows, { onConflict: "open_id,id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
