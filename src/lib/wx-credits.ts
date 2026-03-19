import { getSupabase } from "./supabase";

const SIGNUP_CREDITS = parseInt(process.env.SIGNUP_CREDITS ?? "50", 10);

/** Get or create a wx user, return their current credit balance. */
export async function getOrCreateUser(openId: string): Promise<number> {
  const db = getSupabase();

  const { data, error } = await db
    .from("wx_users")
    .select("credits")
    .eq("open_id", openId)
    .single();

  if (!error && data) {
    return data.credits as number;
  }

  const { data: inserted, error: insertError } = await db
    .from("wx_users")
    .insert({ open_id: openId, credits: SIGNUP_CREDITS, songs_parsed: 0 })
    .select("credits")
    .single();

  if (insertError || !inserted) {
    throw new Error("Failed to create user: " + insertError?.message);
  }

  return inserted.credits as number;
}

/** Get current credit balance. Returns 0 if user not found. */
export async function getCredits(openId: string): Promise<number> {
  const db = getSupabase();
  const { data } = await db
    .from("wx_users")
    .select("credits")
    .eq("open_id", openId)
    .single();
  return (data?.credits as number) ?? 0;
}

/** Get how many songs this user has parsed so far. */
export async function getSongsParsed(openId: string): Promise<number> {
  const db = getSupabase();
  const { data } = await db
    .from("wx_users")
    .select("songs_parsed")
    .eq("open_id", openId)
    .single();
  return (data?.songs_parsed as number) ?? 0;
}

/**
 * Consume N credits atomically.
 * Returns the new balance.
 * Throws "INSUFFICIENT_CREDITS" if balance < n.
 */
export async function consumeCredits(openId: string, n: number): Promise<number> {
  const db = getSupabase();

  const { data: row, error } = await db
    .from("wx_users")
    .select("credits")
    .eq("open_id", openId)
    .single();

  if (error || !row) throw new Error("User not found");

  const current = row.credits as number;
  if (current < n) throw new Error("INSUFFICIENT_CREDITS");

  const newBalance = current - n;

  const { error: updateError } = await db
    .from("wx_users")
    .update({ credits: newBalance })
    .eq("open_id", openId);

  if (updateError) throw new Error("Failed to update credits: " + updateError.message);

  return newBalance;
}

/** Increment songs_parsed counter, returns new count. */
export async function incrementSongsParsed(openId: string): Promise<number> {
  const db = getSupabase();
  const { data: row } = await db
    .from("wx_users")
    .select("songs_parsed")
    .eq("open_id", openId)
    .single();
  const next = ((row?.songs_parsed as number) ?? 0) + 1;
  await db.from("wx_users").update({ songs_parsed: next }).eq("open_id", openId);
  return next;
}
