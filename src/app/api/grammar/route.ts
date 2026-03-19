import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ObjectSchema = any;
import { NextRequest, NextResponse } from "next/server";
import { GrammarUnit } from "@/types";
import { getOpenId } from "@/lib/auth";
import { getCredits, consumeCredits } from "@/lib/wx-credits";

const GRAMMAR_COST = 3;

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY ?? "");

const RESPONSE_SCHEMA: ObjectSchema = {
  type: SchemaType.OBJECT,
  properties: {
    translation: { type: SchemaType.STRING },
    units: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          text:         { type: SchemaType.STRING },
          hiragana:     { type: SchemaType.STRING },
          romaji:       { type: SchemaType.STRING },
          partOfSpeech: { type: SchemaType.STRING },
          baseForm:     { type: SchemaType.STRING },
          explanation:  { type: SchemaType.STRING },
        },
        required: ["text", "hiragana", "romaji", "partOfSpeech", "explanation"],
      },
    },
  },
  required: ["translation", "units"],
};

export async function POST(request: NextRequest) {
  const openId = getOpenId(request);

  if (!openId) {
    return NextResponse.json({ error: "请先登录" }, { status: 401 });
  }

  try {
    const { line, lineIndex, totalLines } = await request.json() as {
      line: string;
      lineIndex?: number;
      totalLines?: number;
    };

    if (!line || typeof line !== "string") {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }

    // ── 30% free rule ──────────────────────────────────────────────────────
    const freeThreshold = totalLines ? Math.ceil(totalLines * 0.3) : 0;
    const isFree = typeof lineIndex === "number" && lineIndex < freeThreshold;

    // ── Credit check (non-free lines only) ────────────────────────────────
    if (!isFree) {
      const balance = await getCredits(openId);
      if (balance < GRAMMAR_COST) {
        return NextResponse.json(
          { error: "积分不足，请充值后继续使用 ✦" },
          { status: 429, headers: { "X-Credits-Remaining": String(balance) } }
        );
      }
    }

    // ── Gemini grammar analysis ────────────────────────────────────────────
    const model = genAI.getGenerativeModel({
      model: "gemini-2.5-flash-lite",
      systemInstruction: `You are a Japanese language expert. IMPORTANT: All output text must be in Simplified Chinese (简体中文) only — never use English, Spanish, or any other language.

For the given Japanese song lyric line:
1. Provide a natural Simplified Chinese translation in the "translation" field. The translation MUST be in Chinese characters (汉字).
2. Break it into grammatical/morphological units in "units". For conjugated verbs, explain the conjugation. For verbs, adjectives, and auxiliary verbs, provide the dictionary form (原型) in "baseForm"; leave "baseForm" empty for particles, pronouns, and other non-inflectable words.
All "explanation" and "translation" values must be written in Simplified Chinese (简体中文). Use 「」for quoting word meanings.
partOfSpeech must be one of: 名词/动词/助词/形容词/副词/助动词/接续词/感叹词`,
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: RESPONSE_SCHEMA,
        maxOutputTokens: 2000,
        temperature: 0.1,
      },
    });

    const result = await model.generateContent(line);
    const text = result.response.text();
    const parsed = JSON.parse(text) as { units: GrammarUnit[]; translation: string };
    const units = Array.isArray(parsed.units) ? parsed.units : [];

    if (units.length === 0) {
      return NextResponse.json(
        { error: "解析返回空，不扣积分，请重试", retryFree: true },
        { status: 503 }
      );
    }

    // ── Consume credit (non-free lines only) ──────────────────────────────
    let creditsLeft: number;

    if (isFree) {
      creditsLeft = await getCredits(openId);
    } else {
      try {
        creditsLeft = await consumeCredits(openId, GRAMMAR_COST);
      } catch {
        return NextResponse.json({ error: "积分扣除失败，请重试" }, { status: 500 });
      }
    }

    return NextResponse.json(
      { units, translation: parsed.translation ?? "" },
      { headers: { "X-Credits-Remaining": String(creditsLeft) } }
    );
  } catch (error) {
    console.error("Grammar error:", error);
    return NextResponse.json({ error: "语法解析失败" }, { status: 500 });
  }
}
