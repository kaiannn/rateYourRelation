/**
 * 本地、启发式聊天分析：不调用外网，不用于诊断。
 * 情绪词表极小，仅作「趋势线索」而非客观测量。
 */

export interface SpeakerStats {
  name: string;
  messages: number;
  chars: number;
  avgChars: number;
}

export interface SentimentHint {
  name: string;
  /** 每千词近似命中次数，非科学量表 */
  positiveHitsPer1k: number;
  negativeHitsPer1k: number;
}

export interface ChatAnalysisResult {
  parsedLines: number;
  speakers: SpeakerStats[];
  sentimentHints: SentimentHint[];
  disclaimer: string;
}

const POS_ZH = [
  "谢谢",
  "爱你",
  "想你",
  "好的",
  "哈哈",
  "开心",
  "棒",
  "舒服",
  "抱抱",
  "晚安",
  "早安",
  "辛苦",
];
const NEG_ZH = [
  "烦",
  "累",
  "分手",
  "冷战",
  "算了",
  "随便",
  "不想",
  "讨厌",
  "失望",
  "生气",
  "滚",
];
const POS_EN = [
  "thanks",
  "love",
  "miss",
  "great",
  "good",
  "happy",
  "sorry",
  "hug",
  "kiss",
];
const NEG_EN = [
  "hate",
  "angry",
  "tired",
  "break",
  "upset",
  "whatever",
  "annoyed",
  "sad",
];

function countHits(text: string, words: string[]): number {
  const t = text.toLowerCase();
  let n = 0;
  for (const w of words) {
    if (!w) continue;
    const needle = w.toLowerCase();
    let i = 0;
    while (i < t.length) {
      const j = t.indexOf(needle, i);
      if (j < 0) break;
      n++;
      i = j + needle.length;
    }
  }
  return n;
}

export interface ParsedMessage {
  speaker: string;
  body: string;
}

/** 支持：Name: msg、Name：msg、微信风格 [时间] Name: msg */
export function parseChatLines(raw: string): ParsedMessage[] {
  const lines = raw.split(/\r?\n/);
  const out: ParsedMessage[] = [];
  const lineRe =
    /^(?:\[\d{4}[-/]\d{1,2}[-/]\d{1,2}[^\]]*\]\s*)?(?:\d{4}-\d{1,2}-\d{1,2}\s+\d{1,2}:\d{2}(?::\d{2})?\s*)?([^\s:：]{1,20})\s*[:：]\s*(.*)$/;
  for (const line of lines) {
    const t = line.trim();
    if (!t) continue;
    const m = t.match(lineRe);
    if (m) {
      const speaker = m[1].trim();
      const body = (m[2] ?? "").trim();
      if (speaker && body) out.push({ speaker, body });
    }
  }
  return out;
}

export function analyzeChat(raw: string): ChatAnalysisResult {
  const msgs = parseChatLines(raw);
  const disclaimer =
    "以下为本地关键词粗估，受口语、反讽、缩写影响极大，仅作自我对话线索，不能替代专业评估。";

  if (msgs.length === 0) {
    return {
      parsedLines: 0,
      speakers: [],
      sentimentHints: [],
      disclaimer,
    };
  }

  const bySpeaker = new Map<string, { n: number; chars: number; text: string }>();
  for (const m of msgs) {
    const cur = bySpeaker.get(m.speaker) ?? { n: 0, chars: 0, text: "" };
    cur.n++;
    cur.chars += m.body.length;
    cur.text += m.body + "\n";
    bySpeaker.set(m.speaker, cur);
  }

  const speakers: SpeakerStats[] = [...bySpeaker.entries()].map(([name, v]) => ({
    name,
    messages: v.n,
    chars: v.chars,
    avgChars: v.n ? Math.round(v.chars / v.n) : 0,
  }));

  const sentimentHints: SentimentHint[] = [...bySpeaker.entries()].map(
    ([name, v]) => {
      const wordsApprox = Math.max(1, v.text.replace(/\s/g, "").length);
      const per1k = (hits: number) => Math.round((hits / wordsApprox) * 1000);
      return {
        name,
        positiveHitsPer1k: per1k(
          countHits(v.text, POS_ZH) + countHits(v.text, POS_EN),
        ),
        negativeHitsPer1k: per1k(
          countHits(v.text, NEG_ZH) + countHits(v.text, NEG_EN),
        ),
      };
    },
  );

  return {
    parsedLines: msgs.length,
    speakers,
    sentimentHints,
    disclaimer,
  };
}
