import Replicate from "replicate";
import { NextRequest, NextResponse } from "next/server";
import { LineTimestamp } from "@/types";

const replicate = new Replicate({ auth: process.env.REPLICATE_API_TOKEN });

export const maxDuration = 300;

interface WordStamp { word: string; start: number; end: number; score?: number; }
interface Segment   { start: number; end: number; text: string; words?: WordStamp[]; }
interface WhisperXOutput { segments: Segment[]; detected_language: string; }

function norm(text: string): string {
  return text
    .replace(/[\u30A1-\u30F6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
    .replace(/[\s\u3000\u3001\u3002\uff0c\uff01\uff1f\u300c\u300d\u30fb\u00b7\u2019\uff08\uff09]/g, "");
}

function alignByCount(
  words: WordStamp[],
  kanaLines: string[],
  originalLines: string[],
): LineTimestamp[] {
  const nonEmpty = originalLines
    .map((text, lineIndex) => ({ text, lineIndex }))
    .filter(({ text }) => text.replace(/\s/g, "").length > 0);

  if (nonEmpty.length === 0 || words.length === 0) return [];

  const timestamps: LineTimestamp[] = [];
  let wi = 0;

  for (const { lineIndex } of nonEmpty) {
    const query = norm(kanaLines[lineIndex] ?? originalLines[lineIndex] ?? "");
    const count = Math.max(query.length, 1);

    const startWi = Math.min(wi, words.length - 1);
    const endWi   = Math.min(wi + count - 1, words.length - 1);

    timestamps.push({
      lineIndex,
      startTime: words[startWi].start,
      endTime:   words[endWi].end,
    });

    wi += count;
  }

  return timestamps;
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const audioFile = formData.get("audio") as File | null;
    const lyricsRaw = formData.get("lyrics") as string | null;
    const kanaRaw   = formData.get("kana")   as string | null;

    if (!audioFile || !lyricsRaw) {
      return NextResponse.json({ error: "Missing audio or lyrics" }, { status: 400 });
    }

    const lines: string[] = JSON.parse(lyricsRaw);
    const kana:  string[] = kanaRaw ? JSON.parse(kanaRaw) : [];

    if (!Array.isArray(lines) || lines.length === 0) {
      return NextResponse.json({ error: "Invalid lyrics format" }, { status: 400 });
    }

    const audioBlob = new Blob([await audioFile.arrayBuffer()], {
      type: audioFile.type || "audio/mpeg",
    });

    console.log(`[align] whisperx starting — ${lines.length} lines`);

    const output = (await replicate.run(
      "victor-upmeet/whisperx:84d2ad2d6194fe98a17d2b60bef1c7f910c46b2f6fd38996ca457afd9c8abfcb",
      {
        input: {
          audio_file: audioBlob,
          language: "ja",
          align_output: true,
          batch_size: 16,
          initial_prompt: kana.filter((_, i) => lines[i]?.trim()).map((k) => norm(k)).join("　"),
        },
      },
    )) as WhisperXOutput;

    if (!output?.segments?.length) {
      return NextResponse.json({ error: "whisperx: no segments returned" }, { status: 500 });
    }

    const allWords: WordStamp[] = output.segments
      .flatMap((s) => s.words ?? [])
      .filter((w) => typeof w.start === "number" && typeof w.end === "number");

    if (allWords.length < 2) {
      return NextResponse.json({ error: "whisperx: no word-level timestamps returned" }, { status: 500 });
    }

    const timestamps = alignByCount(allWords, kana, lines);
    return NextResponse.json({ timestamps });

  } catch (error) {
    console.error("[align] error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Alignment failed" },
      { status: 500 }
    );
  }
}
