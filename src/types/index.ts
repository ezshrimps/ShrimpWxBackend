export interface Segment {
  text: string;
  hiragana: string | null;
  romaji: string;
}

export interface ParsedResult {
  originalText: string;
  kana: string;
  segments: Segment[];
  fullRomaji: string;
  chineseTranslation: string;
  grammarBreakdown: GrammarUnit[];
}

export interface GrammarUnit {
  text: string;
  hiragana: string;
  romaji: string;
  partOfSpeech: string;
  baseForm?: string;
  explanation: string;
}

export interface LineTimestamp {
  lineIndex: number;
  startTime: number;
  endTime: number;
}
