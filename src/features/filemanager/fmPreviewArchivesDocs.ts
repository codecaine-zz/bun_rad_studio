/**
 * Archive, Office, RTF, EPUB, PDF, Kindle/MOBI, and package-directory rich preview extractors
 * split out from `fmPreview.ts`.
 */
import { promises as fsp } from "fs";
import * as nodePath from "path";
import { inflateRawSync, inflateSync } from "zlib";
import { readSpreadsheet } from "./fmConvSheet";
import { clip, type InfoGroup, type Source } from "./fmInfoCommon";
import { decodeEntities, xmlAttr, xmlText } from "./fmInfoMeta";
import { parsePdf, pdfGroups, pdfString } from "./fmInfoPdf";
import { zipDocument } from "./fmInfoZipDoc";
import { extensionOf } from "./fmPaths";
import { readCentralDirectory, readZipEntry, type CentralEntry } from "./fmZip";
import type {
  DocBlock,
  RichDocumentPreview,
  RichPdfPreview,
  RichPresentationPreview,
  RichPreview,
} from "./fmPreview";

export function flattenGroups(groups: InfoGroup[]): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  for (const g of groups) {
    for (const r of g.rows) {
      if (r.label && r.value) out.push([r.label, r.value]);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// RTF (Rich Text Format) Reader
// ---------------------------------------------------------------------------------------------------------------

/** Parses a Rich Text Format (`.rtf`) document into structured `DocBlock` paragraphs, plain text, and document info metadata. */
export function parseRtfDocument(raw: string): {
  blocks: DocBlock[];
  plainText: string;
  meta: Array<[string, string]>;
} {
  const skipDests = new Set([
    "fonttbl",
    "colortbl",
    "stylesheet",
    "info",
    "pict",
    "object",
    "datafield",
    "fldinst",
    "header",
    "footer",
    "headerl",
    "headerr",
    "footerl",
    "footerr",
    "Xmlns",
    "latentstyles",
    "rsidtbl",
    "generator",
    "themedata",
    "colorschememapping",
  ]);
  const meta: Array<[string, string]> = [];
  const infoMatch = /\{\\info\b([\s\S]{1,4000}?)\}/i.exec(raw);
  if (infoMatch) {
    const infoBody = infoMatch[1]!;
    for (const [tag, label] of [
      ["title", "Title"],
      ["author", "Author"],
      ["subject", "Subject"],
      ["company", "Company"],
      ["operator", "Last saved by"],
    ] as const) {
      const m = new RegExp(`\\{\\\\${tag}\\s+([^}]{1,200})\\}`, "i").exec(
        infoBody,
      );
      if (m?.[1]?.trim()) meta.push([label, m[1].trim()]);
    }
  }
  const stack: Array<{ skip: boolean; uc: number }> = [];
  let skip = false;
  let uc = 1;
  let out = "";
  let i = 0;
  const len = Math.min(raw.length, 512 * 1024);

  while (i < len) {
    const ch = raw[i]!;
    if (ch === "{") {
      stack.push({ skip, uc });
      i++;
      if (raw[i] === "\\" && raw[i + 1] === "*") {
        skip = true;
        i += 2;
      }
      continue;
    }
    if (ch === "}") {
      const prev = stack.pop();
      if (prev) {
        skip = prev.skip;
        uc = prev.uc;
      }
      i++;
      continue;
    }
    if (ch === "\\") {
      i++;
      if (i >= len) break;
      const next = raw[i]!;
      if (next === "\\" || next === "{" || next === "}") {
        if (!skip) out += next;
        i++;
        continue;
      }
      if (next === "~") {
        if (!skip) out += "\u00a0";
        i++;
        continue;
      }
      if (next === "-") {
        i++;
        continue;
      }
      if (next === "\n" || next === "\r") {
        if (!skip) out += "\n";
        i++;
        continue;
      }
      if (next === "'") {
        const hex = raw.slice(i + 1, i + 3);
        if (!skip && /^[0-9a-fA-F]{2}$/.test(hex)) {
          out += String.fromCharCode(parseInt(hex, 16));
        }
        i += 3;
        continue;
      }
      let word = "";
      while (i < len && /[a-zA-Z]/.test(raw[i]!)) word += raw[i++]!;
      let param = "";
      if (i < len && (raw[i] === "-" || /[0-9]/.test(raw[i]!))) {
        param += raw[i++]!;
        while (i < len && /[0-9]/.test(raw[i]!)) param += raw[i++]!;
      }
      if (i < len && raw[i] === " ") i++;
      const w = word.toLowerCase();
      if (skipDests.has(w)) {
        skip = true;
        continue;
      }
      if (w === "uc" && param) {
        uc = Math.max(0, Number(param));
        continue;
      }
      if (w === "u" && param) {
        let code = Number(param);
        if (code < 0) code += 65536;
        if (!skip && code > 0) out += String.fromCodePoint(code);
        for (let s = 0; s < uc && i < len; s++) {
          if (raw[i] === "\\") {
            if (raw[i + 1] === "'") i += 4;
            else {
              i++;
              while (i < len && /[a-zA-Z0-9-]/.test(raw[i]!)) i++;
              if (raw[i] === " ") i++;
            }
          } else if (raw[i] !== "{" && raw[i] !== "}") {
            i++;
          }
        }
        continue;
      }
      if (!skip) {
        if (
          w === "par" ||
          (w === "pard" && !out.endsWith("\n")) ||
          w === "sect" ||
          w === "page" ||
          w === "line" ||
          w === "row"
        ) {
          out += "\n";
        } else if (w === "tab" || w === "cell") {
          out += "\t";
        } else if (w === "bullet") {
          out += "• ";
        } else if (w === "endash") {
          out += "–";
        } else if (w === "emdash") {
          out += "—";
        } else if (w === "lquote") {
          out += "‘";
        } else if (w === "rquote") {
          out += "’";
        } else if (w === "ldblquote") {
          out += "“";
        } else if (w === "rdblquote") {
          out += "”";
        }
      }
      continue;
    }
    if (ch !== "\r" && ch !== "\n") {
      if (!skip) out += ch;
    }
    i++;
  }

  const lines = out
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const blocks: DocBlock[] = [];
  for (const line of lines.slice(0, 400)) {
    if (line.startsWith("• ") || /^[-*]\s+/.test(line)) {
      blocks.push({ type: "li", text: line.replace(/^(?:•|[-*])\s+/, "") });
    } else if (
      line.length < 80 &&
      /^[A-Z0-9][A-Za-z0-9\s,:—–-]{2,70}$/.test(line) &&
      !line.endsWith(".")
    ) {
      blocks.push({ type: blocks.length === 0 ? "h1" : "h2", text: line });
    } else {
      blocks.push({ type: "p", text: line });
    }
  }
  const plainText = lines.join("\n\n");
  return { blocks, plainText, meta };
}

// ---------------------------------------------------------------------------------------------------------------
// Word (.docx), OpenDocument Text (.odt), Presentations (.pptx, .odp), E-Books (.epub, .fb2)
// ---------------------------------------------------------------------------------------------------------------

function parseDocxBlocks(xml: string): {
  blocks: DocBlock[];
  plainText: string;
} {
  const blocks: DocBlock[] = [];
  const plainLines: string[] = [];
  const tokenRe = /<w:tbl\b[\s\S]*?<\/w:tbl>|<w:p\b[\s\S]*?<\/w:p>/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(xml)) !== null && blocks.length < 400) {
    const chunk = m[0]!;
    if (chunk.startsWith("<w:tbl")) {
      const rows: string[][] = [];
      for (const tr of chunk.matchAll(/<w:tr\b[\s\S]*?<\/w:tr>/g)) {
        const row: string[] = [];
        for (const tc of tr[0].matchAll(/<w:tc\b[\s\S]*?<\/w:tc>/g)) {
          const cellText = [
            ...tc[0].matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g),
          ]
            .map((t) => decodeEntities(t[1]!))
            .join("")
            .trim();
          row.push(cellText);
        }
        if (row.some(Boolean)) rows.push(row);
      }
      if (rows.length) {
        blocks.push({ type: "table", rows });
        plainLines.push(rows.map((r) => r.join("\t")).join("\n"));
      }
    } else {
      const style = /<w:pStyle\b[^>]*w:val="([^"]+)"/i.exec(chunk)?.[1] ?? "";
      const isList = /<w:numPr\b/.test(chunk) || /List/i.test(style);
      const runs: string[] = [];
      for (const tok of chunk.matchAll(
        /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\b[^>]*\/>|<w:br\b[^>]*\/>/g,
      )) {
        if (tok[0].startsWith("<w:tab")) runs.push("\t");
        else if (tok[0].startsWith("<w:br")) runs.push("\n");
        else runs.push(decodeEntities(tok[1] ?? ""));
      }
      const text = runs.join("").trim();
      if (!text) continue;
      plainLines.push(text);
      if (/^(?:Title|Heading1|1)$/i.test(style))
        blocks.push({ type: "h1", text });
      else if (/^(?:Subtitle|Heading2|2)$/i.test(style))
        blocks.push({ type: "h2", text });
      else if (/^Heading[3-6]$/i.test(style)) blocks.push({ type: "h3", text });
      else if (/Quote/i.test(style)) blocks.push({ type: "quote", text });
      else if (isList) blocks.push({ type: "li", text });
      else blocks.push({ type: "p", text });
    }
  }
  return { blocks, plainText: plainLines.join("\n\n") };
}

function parseOdtBlocks(xml: string): {
  blocks: DocBlock[];
  plainText: string;
} {
  const blocks: DocBlock[] = [];
  const plainLines: string[] = [];
  const stripTags = (s: string) =>
    decodeEntities(
      s
        .replace(/<text:tab\b[^>]*\/>/g, "\t")
        .replace(/<text:line-break\b[^>]*\/>/g, "\n")
        .replace(/<[^>]+>/g, ""),
    ).trim();

  const tokenRe =
    /<table:table\b[\s\S]*?<\/table:table>|<text:h\b[^>]*>[\s\S]*?<\/text:h>|<text:p\b[^>]*>[\s\S]*?<\/text:p>/g;
  let m: RegExpExecArray | null;
  while ((m = tokenRe.exec(xml)) !== null && blocks.length < 400) {
    const chunk = m[0]!;
    if (chunk.startsWith("<table:table")) {
      const rows: string[][] = [];
      for (const tr of chunk.matchAll(
        /<table:table-row\b[\s\S]*?<\/table:table-row>/g,
      )) {
        const row: string[] = [];
        for (const tc of tr[0].matchAll(
          /<table:table-cell\b[\s\S]*?<\/table:table-cell>/g,
        )) {
          row.push(stripTags(tc[0]));
        }
        if (row.some(Boolean)) rows.push(row);
      }
      if (rows.length) {
        blocks.push({ type: "table", rows });
        plainLines.push(rows.map((r) => r.join("\t")).join("\n"));
      }
    } else if (chunk.startsWith("<text:h")) {
      const lvl = Number(/text:outline-level="(\d+)"/.exec(chunk)?.[1] ?? "1");
      const text = stripTags(chunk);
      if (text) {
        blocks.push({ type: lvl <= 1 ? "h1" : lvl === 2 ? "h2" : "h3", text });
        plainLines.push(text);
      }
    } else {
      const text = stripTags(chunk);
      if (text) {
        blocks.push({ type: "p", text });
        plainLines.push(text);
      }
    }
  }
  return { blocks, plainText: plainLines.join("\n\n") };
}

/**
 * Strips broken Calibre and Pandoc conversion clutter from EPUB/Markdown/text content:
 *   - `{.calibre*}`, `{#id .class key="val"}` attribute blocks
 *   - `::: {.calibre*}` / `:::` Pandoc fenced divs
 *   - `[]{#...}` empty anchor spans and `[text]{.calibre*}` bracketed spans
 *   - `<svg>...</svg>` inline vector blocks and decorative cover/ornament image tags
 *   - Pandoc backslash-escaped quotes (`\'`, `\"`), punctuation (`\-`, `\.`), and stray backslashes
 */
export function cleanEpubAndPandocClutter(input: string): string {
  if (!input) return "";
  let s = input.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");

  // 1. Strip <svg>...</svg> blocks, self-closing <svg .../> tags, and Pandoc raw `{=html}` blocks/spans
  s = s.replace(/<svg\b[\s\S]*?<\/svg\s*>/gi, "");
  s = s.replace(/<svg\b[^>]*\/>/gi, "");
  s = s.replace(/^ {0,3}(`{3,}|~{3,})\{=html\}[\s\S]*?^ {0,3}\1[ \t]*$/gm, "");
  s = s.replace(/`[^`\n]*`\{=html\}/gi, "");

  // 2. Strip Pandoc fenced div lines (e.g. "::: {.calibre1}", "::: calibre2", "::::::")
  s = s.replace(
    /^[ \t]*:{3,}(?:[ \t]*\{[^}\n]*\}|[ \t]*[A-Za-z0-9_.!:-]+)?[ \t]*$/gm,
    "",
  );
  s = s.replace(/:{3,}[ \t]*\{[^}\n]*\}/g, "");

  // 3. Strip empty Pandoc anchor spans/links: []{#id .calibre1}, [](#anchor)
  s = s.replace(/\[\][ \t]*\{[^}\n]*\}/g, "");
  s = s.replace(/\[\]\(#[^)\n]*\)/g, "");

  // 4. Unwrap Pandoc bracketed spans with attributes: [text]{.calibre1 #part0000_split_004.html} -> text (up to 5 nested levels)
  const attrBlockPat =
    /\{(?:=html|[.#][A-Za-z0-9_.!:-]+|[A-Za-z0-9_:-]+\s*=\s*(?:"[^"\n]*"|'[^'\n]*'|[^\s}\n]+)|\bcalibre[A-Za-z0-9_-]*)(?:\s+(?:[.#][A-Za-z0-9_.!:-]+|[A-Za-z0-9_:-]+\s*=\s*(?:"[^"\n]*"|'[^'\n]*'|[^\s}\n]+)|\bcalibre[A-Za-z0-9_-]*))*\}/g;
  const spanRe = new RegExp(
    `\\[((?:[^\\[\\]]|\\[[^\\]\\n]*\\]\\([^)\\n]*\\)){1,4000})\\]${attrBlockPat.source}`,
    "g",
  );
  for (let pass = 0; pass < 5; pass++) {
    const next = s.replace(spanRe, "$1");
    if (next === s) break;
    s = next;
  }

  // Unwrap internal EPUB/Pandoc TOC anchor links: [Chapter 1](#part0000_split_003.html__Toc...) -> Chapter 1
  s = s.replace(/\[([^\]\n]+)\]\(#[^)\n]*\)(?:\{[^}\n]*\})?/g, "$1");

  // 5. Strip Markdown decorative/cover image tags from Calibre/Pandoc conversions
  s = s.replace(
    /!\[[^\]]*\]\([^)\n]*(?:calibre|cover|ornament|divider|spacer|fleuron|titlepage)[^)\n]*\)(?:\{[^}\n]*\})?/gi,
    "",
  );
  s = s.replace(/!\[\]\([^)\n]+\)(?:\{[^}\n]*\})?/g, "");

  // 6. Strip remaining Pandoc/Calibre/Kramdown attribute blocks: {.calibre1}, {#part0000_split_004.html_calibre_pb_10 .calibre15}
  s = s.replace(new RegExp(`[ \\t]*${attrBlockPat.source}`, "g"), "");

  // Strip stray standalone HTML closing/opening structural tags (`</p>`, `<p>`, `</div>`, `</span>`, `<br/>`) and nbsp-only lines
  s = s.replace(/^[ \t]*<\/?(?:p|div|span|br)\s*\/?>[ \t]*$/gim, "");
  s = s.replace(/^[ \t\u00A0]+$/gm, "");

  // 7. Unescape Pandoc backslash-escaped quotes, apostrophes, and punctuation (\', \", \-, \., \@, etc.) and stray backslashes
  //    while preserving Windows drive/UNC file paths (e.g. C:\Users\alice\notes.txt or \\server\share\file.md).
  const winPathTokens: string[] = [];
  s = s.replace(
    /(?:\b[A-Za-z]:\\(?:[^\s\\/:*?"<>|]+\\)*[^\s\\/:*?"<>|]+|\\\\[^\s\\/:*?"<>|]+\\[^\s\\/:*?"<>|]+(?:\\[^\s\\/:*?"<>|]+)*)/g,
    (m) => {
      const idx = winPathTokens.length;
      winPathTokens.push(m);
      return `\uE000WINPATH_${idx}\uE001`;
    },
  );
  s = s
    .replace(/\\'/g, "'")
    .replace(/\\"/g, '"')
    .replace(/\\([\\’‘“”—–…!?,;:.()[\]{}/+*_#~&$@^%=<>|`-])/g, "$1")
    // Pandoc trailing hard line-break backslashes at end of line
    .replace(/\\+[ \t]*$/gm, "")
    // Stray backslashes before letters, digits, quotes, or whitespace
    .replace(/\\+(?=[A-Za-z0-9'"“”‘’\s]|$)/g, "");
  if (winPathTokens.length > 0) {
    s = s.replace(
      /\uE000WINPATH_(\d+)\uE001/g,
      (_m, d) => winPathTokens[Number(d)] ?? "",
    );
  }

  s = s
    .replace(/[ \t\f\v\u00a0]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return s;
}

const GENUINE_COMMENTARY_TITLE_RE =
  /^(?:author['’‘]?s?\s+notes?|a\s+(?:note|word|plea|message|letter)\s+from(?:\s+the\s+author)?|notes?\s+from\s+the\s+author|from\s+the\s+author|final\s+thoughts\b|introduction|intro|foreword|preface|prologue|epilogue|epilog|afterword|postscript|coda|acknowledg(?:e)?ments?|dedication|historical\s+note|reader['’‘]?s?\s+notes?)\b/i;

const EXPLICIT_PROMO_TITLE_RE =
  /\b(?:sneak\s+pe[ea]k|sneak\s+preview|(?:special|bonus|exclusive)\s+(?:sneak\s+)?(?:preview|chapter|excerpt|scene|sample)|preview\s+of\b|excerpt\s+from\b|sample\s+chapter|teaser\s+chapter|also\s+(?:by|available)\b|other\s+(?:books|titles|works|novels|stories)\s+(?:by|from)\b|more\s+(?:books|titles|works|stories)?\s*(?:from|by)\b|from\s+the\s+same\s+author\b|books\s+by\b|about\s+the\s+publisher|newsletter\s+sign[\s-]?up)\b/i;

const EXPLICIT_PROMO_BODY_RE =
  /\b(?:sneak\s+pe[ea]k\s+(?:at|of|from)|keep\s+reading\s+for\s+a\s+(?:sneak\s+pe[ea]k|preview|sample|special\s+preview|first\s+look)|turn\s+the\s+page\s+for\s+a\s+(?:sneak\s+pe[ea]k|preview|sample|excerpt)|read\s+on\s+for\s+an?\s+(?:sneak\s+pe[ea]k|preview|excerpt|sample)|here(?:'s|’s|\s+is)\s+(?:the\s+introduction\s+and\s+)?(?:a|an|the)?\s*(?:sneak\s+pe[ea]k|preview|excerpt|sample(?:\s+chapter)?|first\s+chapter|opening\s+chapter|bonus\s+chapter)\s+(?:of|at|from)\b|excerpt\s+from\b|sample\s+chapter\s+from\b|end\s+of\s+sample\b)/i;

const SPELLED_CHAPTER_ONES: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
};

const SPELLED_CHAPTER_TENS: Record<string, number> = {
  twenty: 20,
  thirty: 30,
  forty: 40,
  fifty: 50,
  sixty: 60,
  seventy: 70,
  eighty: 80,
  ninety: 90,
  hundred: 100,
};

function parseSpelledWordNumber(raw: string): number | null {
  const tok = raw
    .toLowerCase()
    .replace(/[\u2012-\u2015\u2212]+/g, "-")
    .trim();
  if (/^\d+$/.test(tok)) return Number(tok);
  if (SPELLED_CHAPTER_ONES[tok] !== undefined)
    return SPELLED_CHAPTER_ONES[tok]!;
  if (SPELLED_CHAPTER_TENS[tok] !== undefined)
    return SPELLED_CHAPTER_TENS[tok]!;
  const parts = tok.split(/[-\s]+/).filter(Boolean);
  if (
    parts.length === 2 &&
    SPELLED_CHAPTER_TENS[parts[0]!] !== undefined &&
    SPELLED_CHAPTER_ONES[parts[1]!] !== undefined
  ) {
    return SPELLED_CHAPTER_TENS[parts[0]!]! + SPELLED_CHAPTER_ONES[parts[1]!]!;
  }
  return null;
}

function parseChapterNumberFromTitle(title: string): number | null {
  const clean = cleanEpubAndPandocClutter(title)
    .replace(/^#+\s*/, "")
    .replace(/[*_`~]/g, "")
    .trim();
  const m = /^(?:chapter|ch\.?)\s+(\d+|[a-z]+(?:[-\s][a-z]+)?)\b/i.exec(clean);
  if (m) {
    return parseSpelledWordNumber(m[1]!);
  }
  const numLead = /^(\d{1,3})(?:\s*[:.\-\u2012-\u2015\u2212]\s*|\s*$)/.exec(
    clean,
  );
  if (numLead) return Number(numLead[1]);
  return null;
}

function parseSeriesStemAndNumber(
  bookTitle?: string,
): { stem: string; num: number } | null {
  if (!bookTitle) return null;
  const cleaned = bookTitle
    .replace(/\.[a-z0-9]{2,6}$/i, "")
    .replace(/_/g, " ")
    .trim();
  // Do not treat multi-book ranges or omnibus/box-set titles (e.g. "Broken Pieces 1 - 3", "Books 1-4", "Box Set") as a single book number
  if (
    /\b(?:box\s*set|omnibus|collection|anthology|complete\s+series)\b/i.test(
      cleaned,
    ) ||
    /\b\d{1,2}\s*(?:[-–—]|to|through)\s*\d{1,2}\b/i.test(cleaned)
  ) {
    return null;
  }
  const norm = cleaned.replace(/[-–—]+/g, " ").trim();
  const m =
    /^([A-Za-z][A-Za-z0-9\s'’]{2,40}?)\s*(?:[:.]\s*)?(?:book\s+|part\s+|vol(?:ume)?\.?\s+|#)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(
      norm,
    );
  if (!m) return null;
  const num = parseSpelledWordNumber(m[2]!);
  if (num === null) return null;
  return {
    stem: m[1]!.trim().toLowerCase().replace(/\s+/g, " "),
    num,
  };
}

function isSequelTitleMismatch(
  candidateTitle: string,
  seriesInfo: { stem: string; num: number } | null,
): boolean {
  if (!seriesInfo) return false;
  const raw = cleanEpubAndPandocClutter(candidateTitle)
    .replace(/^#+\s*/, "")
    .replace(/[*_`~]/g, "")
    .trim();
  // Only treat short heading/title-like strings as sequel title headers (never multi-sentence prose inside Author's Notes)
  if (!raw || raw.length > 90 || /[.!?]\s+[A-Z]/.test(raw)) return false;

  const c = raw
    .toLowerCase()
    .replace(/[_:\-\u2012-\u2015]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const idx = c.indexOf(seriesInfo.stem);
  if (idx < 0) return false;
  const after = c.slice(idx + seriesInfo.stem.length).trim();
  const numMatch =
    /^(?:book\s+|part\s+|vol(?:ume)?\s+|#)?(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\b/i.exec(
      after,
    );
  if (numMatch) {
    const parsed = parseSpelledWordNumber(numMatch[1]!);
    if (parsed !== null && parsed !== seriesInfo.num) return true;
  }
  const beforeMatch =
    /\b(?:book|part|vol(?:ume)?)\s+(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)\s+of\s+(?:the\s+)?/.exec(
      c.slice(0, idx + 4),
    );
  if (beforeMatch) {
    const parsed = parseSpelledWordNumber(beforeMatch[1]!);
    if (parsed !== null && parsed !== seriesInfo.num) return true;
  }
  return false;
}

/**
 * Filters out duplicate chapters and back-matter promo/sneak-peek chapters (such as a sequel sneak-peek chapter
 * like `Deadlocked 6` appended to `Deadlocked 5`, or an unrelated novel sample like `Suffer Hard` appended to the end
 * of `Djinn`), while preserving all genuine Author's Notes, Introductions, Forewords, Prologues, and Epilogues.
 */
export function filterEpubBackMatterAndDuplicates(
  chapters: Array<{ title: string; blocks: DocBlock[] }>,
  bookTitle?: string,
): Array<{ title: string; blocks: DocBlock[] }> {
  if (chapters.length <= 1) return chapters;
  const seriesInfo = parseSeriesStemAndNumber(bookTitle);

  const isOmnibusOrBoxSetTitle =
    !!bookTitle &&
    /\b(?:box\s*set|omnibus|collection|anthology|trilogy|duology|quartet|complete\s+series|(?:books?|vols?|volumes?|parts?)\s+\d+\s*[-–—to]+\s*\d+)\b/i.test(
      bookTitle,
    );

  // Check if the book uses explicit Multi-Book / Multi-Part divisions ("Book Two", "Part 2", "Part Two", "Vol 2")
  const hasMultiPartDivisions =
    isOmnibusOrBoxSetTitle ||
    chapters.some((ch) => {
      const ct = cleanEpubAndPandocClutter(ch.title)
        .replace(/^#+\s*/, "")
        .replace(/[*_`~]/g, "")
        .trim();
      if (
        /^(?:part|book|volume|vol\.?|act)\s+(?:two|three|four|five|six|seven|eight|nine|ten|[2-9]\b|\d+\.\d+|ii|iii|iv|v|vi|vii|viii|ix|x)\b/i.test(
          ct,
        ) ||
        /\b(?:vol(?:ume)?\.?|book|part)\s+(?:[2-9]\b|\d+\.\d+|two|three|four|ii|iii|iv)\b/i.test(
          ct,
        )
      ) {
        return true;
      }
      const firstBlk = ch.blocks[0];
      if (firstBlk && "text" in firstBlk && firstBlk.text.length <= 80) {
        const bt = cleanEpubAndPandocClutter(firstBlk.text).trim();
        if (
          /^(?:part|book|volume|vol\.?)\s+(?:two|three|four|five|[2-9]\b|\d+\.\d+|ii|iii|iv)\b/i.test(
            bt,
          )
        ) {
          return true;
        }
      }
      return false;
    });

  // Count how many sequentially numbered main chapters exist in the book
  const numberedIndices: Array<{ idx: number; chNum: number }> = [];
  for (let i = 0; i < chapters.length; i++) {
    const chNum = parseChapterNumberFromTitle(chapters[i]!.title);
    if (chNum !== null) {
      numberedIndices.push({ idx: i, chNum });
    }
  }
  const hasNumberedChapters = numberedIndices.length >= 2;
  // Find where the main sequential chapter run ends (before any back-matter 1-chapter promo sample reset to Chapter 1)
  let lastSequentialChapterIdx = -1;
  let maxSeenChapterNum = 0;
  for (let nIdx = 0; nIdx < numberedIndices.length; nIdx++) {
    const item = numberedIndices[nIdx]!;
    if (item.chNum === 1 && maxSeenChapterNum >= 2 && !hasMultiPartDivisions) {
      // Only treat a restarted Chapter 1 as a back-matter promo sample if it is NOT followed by a multi-chapter story (Chapter 2 & Chapter 3)
      const hasSubsequentStoryRun =
        numberedIndices.slice(nIdx + 1).some((later) => later.chNum === 2) &&
        numberedIndices.slice(nIdx + 1).some((later) => later.chNum === 3);
      if (!hasSubsequentStoryRun) {
        break;
      }
    }
    maxSeenChapterNum = Math.max(maxSeenChapterNum, item.chNum);
    lastSequentialChapterIdx = item.idx;
  }

  const seenFingerprints = new Set<string>();
  const seenParaHashes = new Set<string>();
  const result: Array<{ title: string; blocks: DocBlock[] }> = [];
  let passedMainStoryConclusion = false;
  let droppingTrailingPromoSample = false;

  for (let i = 0; i < chapters.length; i++) {
    const ch = chapters[i]!;
    const rawTitle = cleanEpubAndPandocClutter(ch.title).trim();
    const isGenuineCommentary = GENUINE_COMMENTARY_TITLE_RE.test(rawTitle);
    const isInBackMatter =
      i >= Math.max(1, Math.floor(chapters.length * 0.55)) ||
      (hasNumberedChapters &&
        lastSequentialChapterIdx >= 0 &&
        i > lastSequentialChapterIdx);

    // Clean each block's text of Calibre/Pandoc clutter
    const cleanedBlocks: DocBlock[] = [];
    for (const b of ch.blocks) {
      if (b.type === "table") {
        cleanedBlocks.push({
          type: "table",
          rows: b.rows.map((r) =>
            r.map((cell) => cleanEpubAndPandocClutter(cell).trim()),
          ),
        });
      } else {
        const cleanedText = cleanEpubAndPandocClutter(b.text).trim();
        if (!cleanedText) continue;
        cleanedBlocks.push({ ...b, text: cleanedText });
      }
    }

    // Handle heading-only divider sections (e.g. `# PART ONE` or `# DEADLOCKED 6 Sneak Peak` in Markdown)
    if (!cleanedBlocks.length) {
      if (
        isInBackMatter &&
        !isGenuineCommentary &&
        (droppingTrailingPromoSample ||
          EXPLICIT_PROMO_TITLE_RE.test(rawTitle) ||
          isSequelTitleMismatch(rawTitle, seriesInfo) ||
          passedMainStoryConclusion)
      ) {
        droppingTrailingPromoSample = true;
        continue;
      }
      if (ch.blocks.length === 0 && rawTitle && !droppingTrailingPromoSample) {
        result.push({ title: rawTitle, blocks: [] });
      }
      continue;
    }

    // If this is a genuine Author's Note / Introduction / Epilogue / Afterword, ALWAYS preserve it
    // (while trimming any promo sneak-peek appended to the bottom of that section).
    if (isGenuineCommentary) {
      let cutAt = cleanedBlocks.length;
      for (let bIdx = 1; bIdx < cleanedBlocks.length; bIdx++) {
        const blk = cleanedBlocks[bIdx]!;
        if ("text" in blk) {
          const isShortHeadingLike =
            blk.text.length <= 90 && !/[.!?]\s+[A-Z]/.test(blk.text);
          if (
            (isShortHeadingLike &&
              (EXPLICIT_PROMO_TITLE_RE.test(blk.text) ||
                isSequelTitleMismatch(blk.text, seriesInfo))) ||
            EXPLICIT_PROMO_BODY_RE.test(blk.text)
          ) {
            cutAt = bIdx;
            droppingTrailingPromoSample = true;
            break;
          }
        }
      }
      const keptBlocks = cleanedBlocks.slice(0, cutAt);
      if (keptBlocks.length > 0) {
        result.push({ title: rawTitle, blocks: keptBlocks });
      }
      if (
        /^(?:epilog(?:ue)?|afterword|postscript|coda|final\s+thoughts\b|author['’‘]?s?\s+notes?|a\s+(?:note|word|plea|message|letter)\s+from|notes?\s+from\s+the\s+author|from\s+the\s+author|acknowledg)/i.test(
          rawTitle,
        ) &&
        isInBackMatter
      ) {
        passedMainStoryConclusion = true;
      }
      continue;
    }

    // Check for duplicate chapter content
    const proseParas = cleanedBlocks
      .filter((b): b is Exclude<DocBlock, { type: "table" }> => "text" in b)
      .map((b) =>
        b.text
          .toLowerCase()
          .replace(/[^a-z0-9\s]/g, "")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter((t) => t.length >= 50);
    const fullNorm = proseParas.join("\n");
    if (fullNorm.length >= 250) {
      const prefixKey = `${fullNorm.slice(0, 220)}|${Math.round(fullNorm.length / 400)}`;
      let matchingLongParas = 0;
      for (const p of proseParas) {
        if (seenParaHashes.has(p.slice(0, 120))) matchingLongParas++;
      }
      const overlapRatio =
        proseParas.length > 0 ? matchingLongParas / proseParas.length : 0;
      if (
        seenFingerprints.has(prefixKey) ||
        (proseParas.length >= 3 && overlapRatio >= 0.6)
      ) {
        // Duplicate chapter filler — skip!
        continue;
      }
      seenFingerprints.add(prefixKey);
      for (const p of proseParas) {
        seenParaHashes.add(p.slice(0, 120));
      }
    }

    // Check if we are in the back matter and this chapter is a promo / sneak-peek / sequel / unrelated book sample
    if (isInBackMatter) {
      const firstFewText = cleanedBlocks
        .slice(0, 4)
        .map((b) => ("text" in b ? b.text : ""))
        .join(" ");
      const firstBlockText =
        cleanedBlocks[0] && "text" in cleanedBlocks[0]
          ? cleanedBlocks[0].text
          : "";
      const chNum = parseChapterNumberFromTitle(rawTitle);
      const isRestartedChapterOne =
        chNum === 1 &&
        maxSeenChapterNum >= 2 &&
        !hasMultiPartDivisions &&
        lastSequentialChapterIdx >= 0 &&
        i > lastSequentialChapterIdx;

      if (
        droppingTrailingPromoSample ||
        EXPLICIT_PROMO_TITLE_RE.test(rawTitle) ||
        EXPLICIT_PROMO_BODY_RE.test(firstFewText) ||
        isSequelTitleMismatch(rawTitle, seriesInfo) ||
        isSequelTitleMismatch(firstBlockText, seriesInfo) ||
        isRestartedChapterOne ||
        passedMainStoryConclusion
      ) {
        droppingTrailingPromoSample = true;
        continue;
      }
    }

    // Also check if a final story chapter (or back-matter chapter) contains an embedded promo blurb after "THE END" (e.g. Djinn.md / WHORE.md)
    if (
      isInBackMatter ||
      i === lastSequentialChapterIdx ||
      i >= Math.floor(chapters.length * 0.33)
    ) {
      let trimChapterAt = cleanedBlocks.length;
      for (let bIdx = 0; bIdx < cleanedBlocks.length; bIdx++) {
        const blk = cleanedBlocks[bIdx]!;
        if (!("text" in blk)) continue;
        const txt = blk.text.trim();
        const isShortHeadingLike =
          txt.length <= 90 && !/[.!?]\s+[A-Z]/.test(txt);
        if (
          bIdx > 0 &&
          ((isShortHeadingLike &&
            (EXPLICIT_PROMO_TITLE_RE.test(txt) ||
              isSequelTitleMismatch(txt, seriesInfo))) ||
            EXPLICIT_PROMO_BODY_RE.test(txt))
        ) {
          trimChapterAt = bIdx;
          passedMainStoryConclusion = true;
          droppingTrailingPromoSample = true;
          break;
        }
        if (
          bIdx >= Math.floor(cleanedBlocks.length * 0.4) &&
          /^(?:[*_~#\s-]*(?:the\s+end|t\s+h\s+e\s+e\s+n\s+d|end\s+of\s+book\b)[*_~#.\s!-]*)$/i.test(
            txt,
          )
        ) {
          passedMainStoryConclusion = true;
          // If subsequent blocks in the same chapter are not genuine Author's Note commentary, trim right after THE END
          const nextBlk = cleanedBlocks[bIdx + 1];
          if (
            nextBlk &&
            "text" in nextBlk &&
            !GENUINE_COMMENTARY_TITLE_RE.test(nextBlk.text.trim())
          ) {
            trimChapterAt = bIdx + 1;
            droppingTrailingPromoSample = true;
            break;
          }
        }
      }
      if (trimChapterAt < cleanedBlocks.length) {
        const trimmedBlocks = cleanedBlocks.slice(0, trimChapterAt);
        if (trimmedBlocks.length > 0) {
          result.push({ title: rawTitle, blocks: trimmedBlocks });
        }
        continue;
      }
    }

    // Check if the end of this chapter explicitly marks "THE END" of the novel
    const lastBlock = cleanedBlocks[cleanedBlocks.length - 1];
    if (
      lastBlock &&
      "text" in lastBlock &&
      /(?:^|\s)(?:the\s+end|t\s+h\s+e\s+e\s+n\s+d|end\s+of\s+book\b)/i.test(
        lastBlock.text.slice(-80),
      ) &&
      i >= Math.floor(chapters.length * 0.5)
    ) {
      passedMainStoryConclusion = true;
    }

    result.push({ title: rawTitle, blocks: cleanedBlocks });
  }

  return result.length > 0 ? result : chapters;
}

/**
 * Cleans a Markdown or plain-text document of Calibre/Pandoc conversion clutter AND removes duplicate or
 * unrelated promo/sneak-peek chapters appended at the end of e-book conversions, while preserving all
 * genuine Author's Notes, Introductions, Forewords, Prologues, and Epilogues.
 */
export function stripBackMatterPromoAndDuplicateChapters(
  rawText: string,
  bookTitle?: string,
): string {
  const cleaned = cleanEpubAndPandocClutter(rawText);
  // Match Markdown headings (#..###) or plain-text chapter/commentary/promo headings
  const headingMatches = cleaned.match(
    /^(?:#{1,3}[ \t]+\S+|[*_~]{0,2}(?:chapter|part|book|volume|vol\.?|prologue|epilogue|author['’‘]?s?\s+notes?|a\s+(?:note|word|plea|message)\s+from|introduction|foreword|preface|afterword|sneak\s+pe[ea]k|sneak\s+preview|bonus\s+(?:chapter|preview)|sample\s+chapter|from\s+the\s+same\s+author|other\s+(?:titles|books)\s+(?:from|by))\b.*)/gim,
  );
  if (!headingMatches || headingMatches.length < 3) {
    // Even in short single-chapter novellas (< 3 headings), trim any trailing "FROM THE SAME AUTHOR" / promo catalog at the end
    const paras = cleaned.split(/\n{2,}/);
    if (paras.length >= 4) {
      const startScan = Math.floor(paras.length * 0.55);
      for (let i = startScan; i < paras.length; i++) {
        const p = paras[i]!.replace(/^#+\s*/, "")
          .replace(/[*_`~]/g, "")
          .trim();
        const isShortHeading = p.length <= 90 && !/[.!?]\s+[A-Z]/.test(p);
        if (
          (isShortHeading && EXPLICIT_PROMO_TITLE_RE.test(p)) ||
          EXPLICIT_PROMO_BODY_RE.test(p)
        ) {
          return paras
            .slice(0, i)
            .join("\n\n")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
        }
      }
    }
    return cleaned;
  }

  const lines = cleaned.split("\n");
  const sections: Array<{
    headingLine: string;
    title: string;
    bodyLines: string[];
  }> = [];
  const preambleLines: string[] = [];
  let current: {
    headingLine: string;
    title: string;
    bodyLines: string[];
  } | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    const isSceneBreak = /^(?:[-*_#~][ \t]*){3,}$|^#$|^\*$/.test(trimmed);
    const mdH = !isSceneBreak ? /^(#{1,3})[ \t]+(.+)$/.exec(trimmed) : null;
    const unbold = trimmed.replace(/^[*_~]+|[*_~]+$/g, "").trim();
    const plainH =
      !isSceneBreak &&
      !mdH &&
      unbold.length > 0 &&
      unbold.length <= 90 &&
      /^(?:(?:chapter|part|book|volume|vol\.?)\s+(?:\d+(?:\.\d+)?|[a-z]+(?:[-\s][a-z]+)?)|prologue|epilogue|author['’‘]?s?\s+notes?|a\s+(?:note|word|plea|message)\s+from(?:\s+the\s+author)?|notes?\s+from\s+the\s+author|from\s+the\s+author|final\s+thoughts\b|introduction|foreword|preface|afterword|sneak\s+pe[ea]k|sneak\s+preview|(?:special|bonus)\s+(?:sneak\s+)?(?:preview|chapter|excerpt)|sample\s+chapter|from\s+the\s+same\s+author|other\s+(?:titles|books|works)\s+(?:from|by)|also\s+by)\b/i.test(
        unbold,
      )
        ? unbold
        : null;

    // A top-level `# Title` on the very first non-empty line is the book title preamble, not a chapter break
    if (
      mdH &&
      mdH[1] === "#" &&
      sections.length === 0 &&
      !current &&
      preambleLines.every((l) => !l.trim())
    ) {
      preambleLines.push(line);
      continue;
    }

    if (mdH || plainH) {
      if (current) sections.push(current);
      const rawTitle = (mdH ? mdH[2]! : plainH!).replace(/[*_`~]/g, "").trim();
      current = {
        headingLine: line,
        title: rawTitle,
        bodyLines: [],
      };
    } else if (current) {
      current.bodyLines.push(line);
    } else {
      preambleLines.push(line);
    }
  }
  if (current) sections.push(current);
  if (sections.length < 3) return cleaned;

  const inferredTitle =
    bookTitle ||
    preambleLines
      .find((l) => /^#\s+/.test(l.trim()))
      ?.replace(/^#\s+/, "")
      .trim();

  const asChapters = sections.map((sec, secIdx) => {
    const paras = sec.bodyLines
      .join("\n")
      .split(/\n{2,}/)
      .map((p) => p.trim())
      .filter(Boolean);
    const blocks: DocBlock[] = paras.map((p) => ({
      type: "p" as const,
      text: p,
    }));
    return {
      title: sec.title,
      blocks,
      _secIdx: secIdx,
    };
  });

  // Tag each chapter's blocks array with its original section index so reconstruction never collides on duplicate titles
  const blockArrToSecIdx = new WeakMap<DocBlock[], number>();
  for (let i = 0; i < asChapters.length; i++) {
    blockArrToSecIdx.set(asChapters[i]!.blocks, i);
  }

  const filtered = filterEpubBackMatterAndDuplicates(asChapters, inferredTitle);
  if (filtered.length === asChapters.length) {
    const anyTrimmed = filtered.some(
      (f, idx) => f.blocks.length !== asChapters[idx]!.blocks.length,
    );
    if (!anyTrimmed) return cleaned;
  }

  // Match each kept chapter in `filtered` back to its original section index in monotonic order
  const keptBySecIdx = new Map<number, { blocks: DocBlock[] }>();
  let searchFrom = 0;
  for (const f of filtered) {
    for (let idx = searchFrom; idx < sections.length; idx++) {
      if (sections[idx]!.title === f.title) {
        const origFirstBlk = asChapters[idx]!.blocks[0];
        const origFirst =
          origFirstBlk && "text" in origFirstBlk
            ? origFirstBlk.text.slice(0, 80)
            : "";
        const keptFirst =
          f.blocks[0] && "text" in f.blocks[0]
            ? f.blocks[0].text.slice(0, 80)
            : "";
        if (origFirst === keptFirst) {
          keptBySecIdx.set(idx, f);
          searchFrom = idx + 1;
          break;
        }
      }
    }
  }

  const outParts: string[] = [];
  const preambleText = preambleLines.join("\n").trim();
  if (preambleText) outParts.push(preambleText);

  for (let idx = 0; idx < sections.length; idx++) {
    const sec = sections[idx]!;
    const origCh = asChapters[idx]!;
    const kept = keptBySecIdx.get(idx);
    if (!kept) continue;

    if (kept.blocks.length < origCh.blocks.length) {
      const trimmedBody = kept.blocks
        .map((b) => ("text" in b ? b.text : ""))
        .join("\n\n");
      outParts.push(`${sec.headingLine}\n\n${trimmedBody}`);
    } else {
      outParts.push(`${sec.headingLine}\n${sec.bodyLines.join("\n")}`.trim());
    }
  }

  return outParts
    .join("\n\n")
    .replace(/[ \t\f\v\u00a0]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function parseHtmlToBlocks(xhtml: string, maxBlocks = 250): DocBlock[] {
  const blocks: DocBlock[] = [];
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(xhtml)?.[1] ?? xhtml;
  const clean = body.replace(
    /<(script|style|svg|head|noscript)\b[\s\S]*?<\/\1\s*>/gi,
    "",
  );
  const re = /<(h[1-6]|p|li|blockquote|pre)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(clean)) !== null && blocks.length < maxBlocks) {
    const tag = m[1]!.toLowerCase();
    const text = decodeEntities(
      m[2]!.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, ""),
    )
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    if (tag === "h1") blocks.push({ type: "h1", text });
    else if (tag === "h2") blocks.push({ type: "h2", text });
    else if (tag.startsWith("h")) blocks.push({ type: "h3", text });
    else if (tag === "li") blocks.push({ type: "li", text });
    else if (tag === "blockquote") blocks.push({ type: "quote", text });
    else if (tag === "pre") blocks.push({ type: "code", text });
    else blocks.push({ type: "p", text });
  }
  if (!blocks.length) {
    const plain = decodeEntities(clean.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (plain)
      blocks.push({
        type: "p",
        text: plain.slice(0, maxBlocks > 500 ? 100_000 : 4000),
      });
  }
  return blocks;
}

/** Chapter, block, and part byte limits when extracting a rich preview or full text from an EPUB archive. */
export interface EpubInspectLimits {
  maxChapters?: number;
  maxBlocksPerChapter?: number;
  maxTotalBlocks?: number;
  maxPartBytes?: number;
}

async function inspectEpubFromReader(
  readPart: (relPath: string, limit: number) => Promise<string>,
  listRelPaths: () => Promise<string[]>,
  baseMeta: Array<[string, string]>,
  hasThumb: boolean,
  limits: EpubInspectLimits = {},
): Promise<RichDocumentPreview | null> {
  const maxChapters = limits.maxChapters ?? 12;
  const maxBlocksPerChapter = limits.maxBlocksPerChapter ?? 250;
  const maxTotalBlocks = limits.maxTotalBlocks ?? 300;
  const maxPartBytes = limits.maxPartBytes ?? 512 * 1024;

  const containerXml = await readPart("META-INF/container.xml", 64 * 1024);
  let rootPath = xmlAttr(containerXml, "rootfile", "full-path").replace(
    /\\/g,
    "/",
  );
  if (!rootPath) {
    const allNames = await listRelPaths();
    rootPath =
      allNames.find((n) => /\.opf$/i.test(n)) ??
      (allNames.includes("content.opf") ? "content.opf" : "");
  }
  const opf = rootPath ? await readPart(rootPath, 512 * 1024) : "";
  const opfDir =
    rootPath && rootPath.includes("/")
      ? rootPath.slice(0, rootPath.lastIndexOf("/") + 1)
      : "";
  const manifest = new Map<string, string>();
  for (const item of opf.matchAll(/<item\b([^>]+)\/?>/g)) {
    const id = /\bid="([^"]+)"/.exec(item[1]!)?.[1];
    const href = /\bhref="([^"]+)"/.exec(item[1]!)?.[1];
    if (id && href) manifest.set(id, decodeEntities(href).replace(/\\/g, "/"));
  }
  const spineIds = [...opf.matchAll(/<itemref\b[^>]*\bidref="([^"]+)"/g)].map(
    (m) => m[1]!,
  );
  const chapterPaths: string[] = [];
  for (const idref of spineIds) {
    const href = manifest.get(idref);
    if (!href) continue;
    const entryPath = nodePath.posix.normalize(opfDir + href.split("#")[0]!);
    if (!chapterPaths.includes(entryPath)) chapterPaths.push(entryPath);
  }
  if (chapterPaths.length === 0) {
    const allNames = await listRelPaths();
    const fallback = allNames
      .filter(
        (n) => /\.(?:xhtml|html|htm)$/i.test(n) && !/^META-INF\//i.test(n),
      )
      .sort((a, b) =>
        a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }),
      );
    chapterPaths.push(...fallback);
  }

  const bookTitle = xmlText(opf, "dc:title") || undefined;
  const author = xmlText(opf, "dc:creator") || undefined;
  const language = xmlText(opf, "dc:language") || undefined;
  const publisher = xmlText(opf, "dc:publisher") || undefined;
  const pubDate = xmlText(opf, "dc:date") || undefined;

  const chapters: Array<{ title: string; blocks: DocBlock[] }> = [];
  const allBlocks: DocBlock[] = [];
  for (const entryPath of chapterPaths.slice(0, maxChapters)) {
    let xhtml = await readPart(entryPath, maxPartBytes);
    if (!xhtml && entryPath.includes("%")) {
      try {
        xhtml = await readPart(decodeURIComponent(entryPath), maxPartBytes);
      } catch {}
    }
    if (!xhtml) continue;
    const cBlocks = parseHtmlToBlocks(xhtml, maxBlocksPerChapter);
    if (!cBlocks.length) continue;
    let firstHeading = cBlocks.find(
      (b) => b.type === "h1" || b.type === "h2" || b.type === "h3",
    );
    if (!firstHeading && cBlocks[0] && cBlocks[0].type === "p") {
      const candidate = cBlocks[0].text.trim();
      if (
        candidate.length > 0 &&
        candidate.length <= 90 &&
        (/^(?:chapter|prologue|epilogue|part|book|section|act|scene|introduction|foreword|preface|afterword|acknowledg|dedication|contents|table of contents)\b/i.test(
          candidate,
        ) ||
          (candidate.length <= 70 &&
            candidate === candidate.toUpperCase() &&
            /[A-Z]/.test(candidate)))
      ) {
        cBlocks[0] = { type: "h2", text: candidate };
        firstHeading = cBlocks[0];
      }
    }
    const rawHtmlTitle = xmlText(xhtml, "title").trim();
    const usableHtmlTitle =
      rawHtmlTitle &&
      (!bookTitle || rawHtmlTitle.toLowerCase() !== bookTitle.toLowerCase()) &&
      !/^unknown$/i.test(rawHtmlTitle)
        ? rawHtmlTitle
        : "";
    const chTitle =
      (firstHeading && "text" in firstHeading ? firstHeading.text : "") ||
      usableHtmlTitle ||
      `Section ${chapters.length + 1}`;
    chapters.push({ title: chTitle, blocks: cBlocks });
  }

  const cleanedChapters = filterEpubBackMatterAndDuplicates(
    chapters,
    bookTitle,
  );
  for (const ch of cleanedChapters) {
    allBlocks.push(...ch.blocks);
  }

  const meta: Array<[string, string]> = [...baseMeta];
  const hasMetaKey = (k: string) =>
    meta.some(([mk]) => mk.toLowerCase() === k.toLowerCase());
  if (bookTitle && !hasMetaKey("Title")) meta.unshift(["Title", bookTitle]);
  if (author && !hasMetaKey("Author")) meta.push(["Author", author]);
  if (language && !hasMetaKey("Language")) meta.push(["Language", language]);
  if (publisher && !hasMetaKey("Publisher"))
    meta.push(["Publisher", publisher]);
  if (pubDate && !hasMetaKey("Date")) meta.push(["Date", pubDate.slice(0, 10)]);
  if (cleanedChapters.length > 0 && !hasMetaKey("Chapters"))
    meta.push(["Chapters", String(cleanedChapters.length)]);

  const plainText = allBlocks
    .map((b) =>
      b.type === "table" ? b.rows.map((r) => r.join("\t")).join("\n") : b.text,
    )
    .join("\n\n");
  return {
    kind: "document",
    formatLabel: "E-Book (EPUB)",
    ...(bookTitle ? { title: bookTitle } : {}),
    ...(author ? { author } : {}),
    meta,
    blocks: allBlocks.slice(0, maxTotalBlocks),
    chapters: cleanedChapters,
    plainText,
    hasThumb,
  };
}

function parseMarkdownToBlocksAndChapters(
  mdText: string,
  defaultTitle: string,
  maxBlocks = 2500,
): {
  title?: string;
  blocks: DocBlock[];
  chapters: Array<{ title: string; blocks: DocBlock[] }>;
  plainText: string;
} {
  const blocks: DocBlock[] = [];
  const chapters: Array<{ title: string; blocks: DocBlock[] }> = [];
  let currentChapter: { title: string; blocks: DocBlock[] } = {
    title: defaultTitle,
    blocks: [],
  };
  let detectedTitle: string | undefined;

  const sanitizedMd = stripBackMatterPromoAndDuplicateChapters(
    mdText,
    defaultTitle,
  );
  const lines = sanitizedMd.replace(/\r\n/g, "\n").split("\n");
  let inCode = false;
  let codeLines: string[] = [];
  let paraLines: string[] = [];

  const pushBlock = (b: DocBlock) => {
    if (blocks.length >= maxBlocks) return;
    blocks.push(b);
    currentChapter.blocks.push(b);
  };
  const flushPara = () => {
    if (!paraLines.length) return;
    const text = paraLines.join(" ").trim();
    paraLines = [];
    if (text) pushBlock({ type: "p", text });
  };

  for (const rawLine of lines) {
    if (blocks.length >= maxBlocks) break;
    if (rawLine.trim().startsWith("```")) {
      flushPara();
      if (inCode) {
        pushBlock({ type: "code", text: codeLines.join("\n") });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }
    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }
    const line = rawLine.trim();
    if (!line || /^(?:[-*_#~][ \t]*){3,}$|^#$|^\*$/.test(line)) {
      flushPara();
      continue;
    }
    const hMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (hMatch) {
      flushPara();
      const lvl = hMatch[1]!.length;
      const hText = hMatch[2]!.trim();
      const bType = lvl === 1 ? "h1" : lvl === 2 ? "h2" : "h3";
      if (lvl === 1 && !detectedTitle) detectedTitle = hText;
      if (lvl <= 2 && currentChapter.blocks.length > 0) {
        chapters.push(currentChapter);
        currentChapter = { title: hText, blocks: [] };
      } else if (currentChapter.blocks.length === 0) {
        currentChapter.title = hText;
      }
      pushBlock({ type: bType, text: hText });
      continue;
    }
    if (/^[-*+]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
      flushPara();
      pushBlock({
        type: "li",
        text: line.replace(/^(?:[-*+]|\d+\.)\s+/, "").trim(),
      });
      continue;
    }
    if (line.startsWith(">")) {
      flushPara();
      pushBlock({ type: "quote", text: line.replace(/^>\s*/, "").trim() });
      continue;
    }
    paraLines.push(line);
  }
  flushPara();
  if (inCode && codeLines.length)
    pushBlock({ type: "code", text: codeLines.join("\n") });
  if (currentChapter.blocks.length > 0) chapters.push(currentChapter);

  const plainText = blocks
    .map((b) =>
      b.type === "table" ? b.rows.map((r) => r.join("\t")).join("\n") : b.text,
    )
    .join("\n\n");
  return {
    ...(detectedTitle ? { title: detectedTitle } : {}),
    blocks,
    chapters,
    plainText,
  };
}

function parseGenericXmlDocumentBlocks(
  xml: string,
  maxBlocks = 1500,
): {
  title?: string;
  blocks: DocBlock[];
  plainText: string;
} {
  const blocks: DocBlock[] = [];
  let title: string | undefined;
  const tagRe =
    /<(?:sf:p|p|lit|title|heading|string|text|item|note)\b[^>]*>([\s\S]*?)<\/(?:sf:p|p|lit|title|heading|string|text|item|note)>/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(xml)) !== null && blocks.length < maxBlocks) {
    const raw = decodeEntities(m[1]!.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (!raw || raw.length < 2) continue;
    if (
      /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(raw) ||
      /^[A-Za-z0-9+/=]{40,}$/.test(raw)
    )
      continue;
    const isHeading = /^<(?:title|heading)\b/i.test(m[0]);
    if (isHeading && !title) title = raw;
    blocks.push({ type: isHeading ? "h2" : "p", text: raw });
  }
  const plainText = blocks.map((b) => ("text" in b ? b.text : "")).join("\n\n");
  return { ...(title ? { title } : {}), blocks, plainText };
}

/**
 * Inspects an unpacked macOS document package directory on disk (`.epub`, `.ibooks`, `.rtfd`,
 * `.textbundle`, `.scriv`, `.ulysses`, `.pages`, `.numbers`, `.key`, `.playground`,
 * `.playgroundbook`, `.oo3`, `.mindnode`, `.graffle`).
 */
export async function inspectPackageDirectoryRich(
  dirPath: string,
  hasThumb = false,
  limits: EpubInspectLimits = {},
): Promise<RichPreview | null> {
  const baseName = nodePath.basename(dirPath);
  const lowerName = baseName.toLowerCase();
  const stemTitle = baseName.replace(/\.[^.]+$/, "");
  const maxTotalBlocks = limits.maxTotalBlocks ?? 300;
  const resolvedRoot = nodePath.resolve(dirPath);
  const realRoot = await fsp.realpath(resolvedRoot).catch(() => resolvedRoot);
  const isInsideRealRoot = (realCandidate: string): boolean =>
    realCandidate === realRoot ||
    realCandidate.startsWith(realRoot + nodePath.sep);

  const readPart = async (
    relPath: string,
    limit = 512 * 1024,
  ): Promise<string> => {
    const normalizedRel = relPath
      .replace(/^[\\/]+/, "")
      .split(/[\\/]/)
      .join(nodePath.sep);
    const full = nodePath.resolve(resolvedRoot, normalizedRel);
    if (!full.startsWith(resolvedRoot + nodePath.sep) && full !== resolvedRoot)
      return "";
    try {
      const lst = await fsp.lstat(full);
      if (lst.isSymbolicLink() || !lst.isFile() || lst.size === 0) return "";
      const realFull = await fsp.realpath(full);
      if (!isInsideRealRoot(realFull)) return "";
      if (lst.size <= limit) return await fsp.readFile(realFull, "utf8");
      const h = await fsp.open(realFull, "r");
      try {
        const buf = Buffer.alloc(limit);
        const { bytesRead } = await h.read(buf, 0, limit, 0);
        return buf.subarray(0, bytesRead).toString("utf8");
      } finally {
        await h.close();
      }
    } catch {
      return "";
    }
  };

  const readPartBytes = async (
    relPath: string,
    limit = 4 * 1024 * 1024,
  ): Promise<Buffer | null> => {
    const normalizedRel = relPath
      .replace(/^[\\/]+/, "")
      .split(/[\\/]/)
      .join(nodePath.sep);
    const full = nodePath.resolve(resolvedRoot, normalizedRel);
    if (!full.startsWith(resolvedRoot + nodePath.sep) && full !== resolvedRoot)
      return null;
    try {
      const lst = await fsp.lstat(full);
      if (lst.isSymbolicLink() || !lst.isFile() || lst.size === 0) return null;
      const realFull = await fsp.realpath(full);
      if (!isInsideRealRoot(realFull)) return null;
      if (lst.size <= limit) return await fsp.readFile(realFull);
      const h = await fsp.open(realFull, "r");
      try {
        const buf = Buffer.alloc(limit);
        const { bytesRead } = await h.read(buf, 0, limit, 0);
        return buf.subarray(0, bytesRead);
      } finally {
        await h.close();
      }
    } catch {
      return null;
    }
  };

  let cachedRelPaths: string[] | null = null;
  const listRelPaths = async (): Promise<string[]> => {
    if (cachedRelPaths) return cachedRelPaths;
    const out: string[] = [];
    const stack: Array<{ abs: string; rel: string }> = [
      { abs: realRoot, rel: "" },
    ];
    while (stack.length > 0 && out.length < 2000) {
      const cur = stack.pop()!;
      let entries: Array<{
        name: string;
        isDirectory(): boolean;
        isFile(): boolean;
        isSymbolicLink(): boolean;
      }>;
      try {
        entries = await fsp.readdir(cur.abs, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const d of entries) {
        if (d.name === ".DS_Store" || d.isSymbolicLink()) continue;
        const rel = cur.rel ? `${cur.rel}/${d.name}` : d.name;
        const abs = nodePath.join(cur.abs, d.name);
        const realAbs = await fsp.realpath(abs).catch(() => null);
        if (!realAbs || !isInsideRealRoot(realAbs)) continue;
        if (d.isDirectory()) {
          stack.push({ abs: realAbs, rel });
        } else if (d.isFile()) {
          out.push(rel);
        }
      }
    }
    cachedRelPaths = out;
    return out;
  };

  // 1. macOS .rtfd bundle (contains TXT.rtf or *.rtf + optional attachments)
  if (lowerName.endsWith(".rtfd")) {
    let rtfText = await readPart("TXT.rtf", 2 * 1024 * 1024);
    if (!rtfText) {
      const all = await listRelPaths();
      const firstRtf = all.find((p) => /\.rtf$/i.test(p));
      if (firstRtf) rtfText = await readPart(firstRtf, 2 * 1024 * 1024);
    }
    if (!rtfText) return null;
    const { blocks, plainText, meta } = parseRtfDocument(rtfText);
    const allFiles = await listRelPaths();
    const attachments = allFiles.filter((f) => !/\.rtf$/i.test(f));
    return {
      kind: "document",
      formatLabel: "Rich Text Bundle (RTFD)",
      title: stemTitle,
      meta: [
        ["Package format", "macOS RTFD Bundle"],
        ["Paragraphs", String(blocks.length)],
        ...(attachments.length
          ? [["Attachments", String(attachments.length)] as [string, string]]
          : []),
        ...meta,
      ],
      blocks: blocks.slice(0, maxTotalBlocks),
      plainText,
      hasThumb,
    };
  }

  // 2. .textbundle (Markdown + info.json + assets/)
  if (lowerName.endsWith(".textbundle")) {
    const all = await listRelPaths();
    const mdFile =
      all.find((f) => /^text\.(?:md|markdown|txt|text)$/i.test(f)) ??
      all.find((f) => /\.(?:md|markdown|txt)$/i.test(f));
    if (!mdFile) return null;
    const mdText = await readPart(mdFile, 4 * 1024 * 1024);
    const infoRaw = await readPart("info.json", 64 * 1024);
    let creator = "";
    try {
      const info = JSON.parse(infoRaw);
      if (info?.creatorIdentifier) creator = String(info.creatorIdentifier);
    } catch {}
    const parsed = parseMarkdownToBlocksAndChapters(
      mdText,
      stemTitle,
      maxTotalBlocks,
    );
    const assets = all.filter((f) => f.startsWith("assets/"));
    return {
      kind: "document",
      formatLabel: "TextBundle Markdown Package (.textbundle)",
      title: parsed.title || stemTitle,
      meta: [
        ["Package format", "TextBundle"],
        ["Text file", mdFile],
        ...(creator ? [["Creator", creator] as [string, string]] : []),
        ...(assets.length
          ? [["Bundled assets", String(assets.length)] as [string, string]]
          : []),
      ],
      blocks: parsed.blocks,
      chapters: parsed.chapters,
      plainText: parsed.plainText,
      hasThumb,
    };
  }

  // 3. .scriv (Scrivener 2 / 3 Writing Project Bundle)
  if (lowerName.endsWith(".scriv")) {
    const all = await listRelPaths();
    const scrivxRel = all.find((f) => /\.scrivx$/i.test(f));
    const scrivxXml = scrivxRel
      ? await readPart(scrivxRel, 2 * 1024 * 1024)
      : "";
    const binderTitles = new Map<string, string>();
    const orderedIds: string[] = [];
    for (const item of scrivxXml.matchAll(
      /<BinderItem\b([^>]*)>([\s\S]*?)<\/BinderItem>/g,
    )) {
      const attrs = item[1]!;
      const inner = item[2]!;
      const uuid =
        /\bUUID="([^"]+)"/i.exec(attrs)?.[1] ??
        /\bID="([^"]+)"/i.exec(attrs)?.[1];
      const titleMatch = /<Title>([\s\S]*?)<\/Title>/i.exec(inner);
      const t = titleMatch ? decodeEntities(titleMatch[1]!.trim()) : "";
      if (uuid) {
        orderedIds.push(uuid);
        if (t) binderTitles.set(uuid, t);
      }
    }
    const rtfPaths = all.filter(
      (f) =>
        /^Files\/(?:Data|Docs)\/.*\.(?:rtf|txt)$/i.test(f) &&
        !/notes\.rtf$/i.test(f),
    );
    rtfPaths.sort((a, b) => {
      const idA = orderedIds.findIndex((id) => a.includes(id));
      const idB = orderedIds.findIndex((id) => b.includes(id));
      if (idA >= 0 && idB >= 0) return idA - idB;
      if (idA >= 0) return -1;
      if (idB >= 0) return 1;
      return a.localeCompare(b, undefined, { numeric: true });
    });

    const chapters: Array<{ title: string; blocks: DocBlock[] }> = [];
    const allBlocks: DocBlock[] = [];
    for (const rel of rtfPaths.slice(0, limits.maxChapters ?? 120)) {
      const raw = await readPart(rel, 1024 * 1024);
      if (!raw.trim()) continue;
      const parsed = /\.rtf$/i.test(rel)
        ? parseRtfDocument(raw)
        : parseMarkdownToBlocksAndChapters(raw, nodePath.basename(rel));
      if (!parsed.blocks.length) continue;
      const matchedId = orderedIds.find((id) => rel.includes(id));
      const chTitle =
        (matchedId && binderTitles.get(matchedId)) ||
        `Section ${chapters.length + 1}`;
      const chBlocks: DocBlock[] = [
        { type: "h2", text: chTitle },
        ...parsed.blocks,
      ];
      chapters.push({ title: chTitle, blocks: chBlocks });
      allBlocks.push(...chBlocks);
    }
    if (!allBlocks.length) return null;
    const plainText = allBlocks
      .map((b) =>
        b.type === "table"
          ? b.rows.map((r) => r.join("\t")).join("\n")
          : b.text,
      )
      .join("\n\n");
    return {
      kind: "document",
      formatLabel: "Scrivener Project (.scriv)",
      title: stemTitle,
      meta: [
        ["Package format", "Scrivener Project Bundle"],
        ["Binder sections", String(chapters.length)],
      ],
      blocks: allBlocks.slice(0, maxTotalBlocks),
      chapters,
      plainText,
      hasThumb,
    };
  }

  // 4. .ulysses (Ulysses Sheet Package)
  if (lowerName.endsWith(".ulysses")) {
    const all = await listRelPaths();
    const xmlRel =
      all.find((f) => /^Content\.xml$/i.test(f)) ??
      all.find((f) => /\.xml$/i.test(f));
    if (!xmlRel) return null;
    const xml = await readPart(xmlRel, 2 * 1024 * 1024);
    const parsed = parseGenericXmlDocumentBlocks(xml, maxTotalBlocks);
    if (!parsed.blocks.length) return null;
    return {
      kind: "document",
      formatLabel: "Ulysses Sheet (.ulysses)",
      title: parsed.title || stemTitle,
      meta: [
        ["Package format", "Ulysses Sheet Bundle"],
        ["Paragraphs", String(parsed.blocks.length)],
      ],
      blocks: parsed.blocks,
      plainText: parsed.plainText,
      hasThumb,
    };
  }

  // 5. .playground and .playgroundbook (Swift Playgrounds Package)
  if (
    lowerName.endsWith(".playground") ||
    lowerName.endsWith(".playgroundbook")
  ) {
    const all = await listRelPaths();
    const codeAndDocFiles = all
      .filter((f) => /\.(?:swift|md|markdown|txt)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    if (!codeAndDocFiles.length) return null;
    const chapters: Array<{ title: string; blocks: DocBlock[] }> = [];
    const allBlocks: DocBlock[] = [];
    for (const rel of codeAndDocFiles.slice(0, limits.maxChapters ?? 60)) {
      const content = await readPart(rel, 512 * 1024);
      if (!content.trim()) continue;
      const chTitle = rel;
      const chBlocks: DocBlock[] = [{ type: "h2", text: chTitle }];
      if (/\.swift$/i.test(rel)) {
        // Extract /// or /*: playground prose comments and Swift code
        chBlocks.push({ type: "code", text: content.trim() });
      } else {
        const mdParsed = parseMarkdownToBlocksAndChapters(
          content,
          chTitle,
          500,
        );
        chBlocks.push(...mdParsed.blocks);
      }
      chapters.push({ title: chTitle, blocks: chBlocks });
      allBlocks.push(...chBlocks);
    }
    const plainText = allBlocks
      .map((b) =>
        b.type === "table"
          ? b.rows.map((r) => r.join("\t")).join("\n")
          : b.text,
      )
      .join("\n\n");
    return {
      kind: "document",
      formatLabel: lowerName.endsWith(".playgroundbook")
        ? "Swift Playground Book (.playgroundbook)"
        : "Swift Playground (.playground)",
      title: stemTitle,
      meta: [
        ["Package format", "Swift Playgrounds Bundle"],
        ["Source / Page files", String(codeAndDocFiles.length)],
      ],
      blocks: allBlocks.slice(0, maxTotalBlocks),
      chapters,
      plainText,
      hasThumb,
    };
  }

  // 6. Apple iWork (.pages, .numbers, .key) and Omni / MindNode (.oo3, .mindnode, .graffle) package directories
  if (/\.(?:pages|numbers|key|oo3|mindnode|graffle)$/i.test(lowerName)) {
    const all = await listRelPaths();
    const pdfRel =
      all.find((f) => /(?:^|\/)Preview\.pdf$/i.test(f)) ??
      all.find((f) => /\.pdf$/i.test(f));
    if (pdfRel) {
      const pdfBytes = await readPartBytes(pdfRel, 4 * 1024 * 1024);
      if (pdfBytes) {
        const { text: pdfText, outline } = extractPdfStreamsText(
          pdfBytes.toString("latin1"),
        );
        if (pdfText.trim()) {
          const blocks: DocBlock[] = pdfText
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, maxTotalBlocks)
            .map((text) => ({ type: "p", text }));
          return {
            kind: "document",
            formatLabel: `macOS Package Document (${nodePath.extname(baseName).toUpperCase()})`,
            title: outline[0] || stemTitle,
            meta: [
              [
                "Package format",
                `${nodePath.extname(baseName).slice(1).toUpperCase()} Package Bundle`,
              ],
              ["Preview source", pdfRel],
              ["Paragraphs", String(blocks.length)],
            ],
            blocks,
            plainText: pdfText,
            hasThumb,
          };
        }
      }
    }
    const xmlRel =
      all.find((f) =>
        /(?:^|\/)(?:index\.xml|index\.apxl|contents\.xml|data\.plist)$/i.test(
          f,
        ),
      ) ?? all.find((f) => /\.(?:xml|apxl|plist)$/i.test(f));
    if (xmlRel) {
      const xml = await readPart(xmlRel, 2 * 1024 * 1024);
      const parsed = parseGenericXmlDocumentBlocks(xml, maxTotalBlocks);
      if (parsed.blocks.length) {
        return {
          kind: "document",
          formatLabel: `macOS Package Document (${nodePath.extname(baseName).toUpperCase()})`,
          title: parsed.title || stemTitle,
          meta: [
            [
              "Package format",
              `${nodePath.extname(baseName).slice(1).toUpperCase()} Package Bundle`,
            ],
            ["Content XML", xmlRel],
          ],
          blocks: parsed.blocks,
          plainText: parsed.plainText,
          hasThumb,
        };
      }
    }
  }

  // 7. Unpacked .epub or .ibooks package directory (contains META-INF/container.xml or .opf)
  const hasContainer = await readPart("META-INF/container.xml", 16 * 1024);
  if (
    !hasContainer &&
    !lowerName.endsWith(".epub") &&
    !lowerName.endsWith(".ibooks")
  ) {
    const topFiles = await fsp
      .readdir(resolvedRoot)
      .catch(() => [] as string[]);
    if (!topFiles.some((f) => /\.opf$/i.test(f))) return null;
  }

  return await inspectEpubFromReader(
    readPart,
    listRelPaths,
    [
      [
        "Package format",
        lowerName.endsWith(".ibooks")
          ? "Apple Books (.ibooks) Bundle"
          : "macOS EPUB Bundle",
      ],
    ],
    hasThumb,
    limits,
  );
}

/**
 * Extracts all chapters and blocks from either an unpacked `.epub` directory bundle or a zipped `.epub` file,
 * without preview-only chapter caps so Phonon Voice Reader can read entire books from cover to cover.
 */
export async function extractFullEpubRich(
  filePath: string,
  isDir: boolean,
): Promise<RichDocumentPreview | null> {
  const fullLimits: EpubInspectLimits = {
    maxChapters: 2000,
    maxBlocksPerChapter: 10_000,
    maxTotalBlocks: 200_000,
    maxPartBytes: 4 * 1024 * 1024,
  };
  if (isDir) {
    const res = await inspectPackageDirectoryRich(filePath, false, fullLimits);
    return res && res.kind === "document" ? res : null;
  }
  const st = await fsp.stat(filePath).catch(() => null);
  if (!st || !st.isFile() || st.size === 0) return null;
  const handle = await fsp.open(filePath, "r");
  try {
    const entries = await readCentralDirectory(handle, st.size);
    const byName = new Map(entries.map((e) => [e.name, e]));
    const readPart = async (
      name: string,
      limit = 4 * 1024 * 1024,
    ): Promise<string> => {
      const e = byName.get(name);
      if (!e || e.isDir || (e.flags & 1) !== 0) return "";
      try {
        return (await readZipEntry(handle, st.size, e, limit)).toString("utf8");
      } catch {
        return "";
      }
    };
    const listRelPaths = async () =>
      entries.filter((e) => !e.isDir).map((e) => e.name);
    const epubRich = await inspectEpubFromReader(
      readPart,
      listRelPaths,
      [],
      false,
      fullLimits,
    );
    if (epubRich) return epubRich;
    const ext = nodePath.extname(filePath).slice(1).toLowerCase();
    const zipRich = await inspectZipBasedRich(
      handle,
      filePath,
      st.size,
      ext,
      false,
    );
    return zipRich && zipRich.kind === "document" ? zipRich : null;
  } catch {
    return null;
  } finally {
    await handle.close();
  }
}

export async function inspectZipBasedRich(
  handle: fsp.FileHandle,
  path: string,
  size: number,
  ext: string,
  hasThumb: boolean,
): Promise<RichPreview | null> {
  if (ext === "xlsx" || ext === "ods" || ext === "xlsm") {
    try {
      const wb = await readSpreadsheet(path);
      const docMeta = await zipDocument(handle, size, ext).catch(() => ({
        groups: [],
        kind: "Spreadsheet",
      }));
      return {
        kind: "spreadsheet",
        formatLabel:
          ext === "ods"
            ? "OpenDocument Spreadsheet (ODS)"
            : "Excel Workbook (XLSX)",
        meta: flattenGroups(docMeta.groups),
        sheets: wb.slice(0, 20).map((s) => {
          const totalRows = s.rows.length;
          const totalCols = s.rows.reduce((m, r) => Math.max(m, r.length), 0);
          const headers = (s.rows[0] ?? [])
            .slice(0, 50)
            .map((c, i) => String(c || `Col ${i + 1}`));
          const rows = s.rows
            .slice(1, 201)
            .map((r) => r.slice(0, 50).map((c) => String(c ?? "")));
          return {
            name: s.name,
            headers,
            rows,
            totalRows: Math.max(0, totalRows - 1),
            totalCols,
          };
        }),
        hasThumb,
      };
    } catch {
      // fall through to generic zip inspection if malformed
    }
  }

  let entries: CentralEntry[];
  try {
    entries = await readCentralDirectory(handle, size);
  } catch {
    return null;
  }
  const byName = new Map(entries.map((e) => [e.name, e]));
  const readPart = async (
    name: string,
    limit = 1024 * 1024,
  ): Promise<string> => {
    const e = byName.get(name);
    if (!e || e.isDir || (e.flags & 1) !== 0) return "";
    try {
      return (await readZipEntry(handle, size, e, limit)).toString("utf8");
    } catch {
      return "";
    }
  };

  const names = entries.map((e) => e.name);
  const docMeta = await zipDocument(handle, size, ext).catch(() => ({
    groups: [],
    kind: "Zip archive",
  }));
  const meta = flattenGroups(docMeta.groups);

  // Word document (.docx / .docm)
  if (byName.has("word/document.xml")) {
    const xml = await readPart("word/document.xml", 2 * 1024 * 1024);
    const core = await readPart("docProps/core.xml", 256 * 1024);
    const { blocks, plainText } = parseDocxBlocks(xml);
    return {
      kind: "document",
      formatLabel: "Word Document (DOCX)",
      title: xmlText(core, "dc:title") || undefined,
      author: xmlText(core, "dc:creator") || undefined,
      meta,
      blocks,
      plainText,
      hasThumb,
    };
  }

  // PowerPoint presentation (.pptx / .ppsx)
  const slideNames = names
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/i.test(n))
    .sort((a, b) => {
      const na = Number(/slide(\d+)\.xml/i.exec(a)?.[1] ?? 0);
      const nb = Number(/slide(\d+)\.xml/i.exec(b)?.[1] ?? 0);
      return na - nb;
    });
  if (slideNames.length > 0) {
    const slides: RichPresentationPreview["slides"] = [];
    for (const sName of slideNames.slice(0, 60)) {
      const num = Number(
        /slide(\d+)\.xml/i.exec(sName)?.[1] ?? slides.length + 1,
      );
      const xml = await readPart(sName, 512 * 1024);
      let title = "";
      const bullets: string[] = [];
      for (const sp of xml.matchAll(/<p:sp\b[\s\S]*?<\/p:sp>/g)) {
        const isTitle = /<p:ph\b[^>]*type="(?:title|ctrTitle)"/i.test(sp[0]);
        const paras: string[] = [];
        for (const p of sp[0].matchAll(/<a:p\b[\s\S]*?<\/a:p>/g)) {
          const line = [...p[0].matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
            .map((t) => decodeEntities(t[1]!))
            .join("")
            .trim();
          if (line) paras.push(line);
        }
        if (isTitle && !title && paras.length) {
          title = paras.join(" ");
        } else {
          bullets.push(...paras);
        }
      }
      if (!title && bullets.length) title = bullets.shift()!;
      const notesXml = await readPart(
        `ppt/notesSlides/notesSlide${num}.xml`,
        256 * 1024,
      );
      const notes = notesXml
        ? [...notesXml.matchAll(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/g)]
            .map((t) => decodeEntities(t[1]!))
            .join(" ")
            .replace(/\s+/g, " ")
            .trim()
        : "";
      slides.push({
        number: num,
        title: title || `Slide ${num}`,
        bullets,
        ...(notes ? { notes } : {}),
      });
    }
    const plainText = slides
      .map(
        (s) =>
          `[Slide ${s.number}: ${s.title}]\n${s.bullets.map((b) => `• ${b}`).join("\n")}`,
      )
      .join("\n\n");
    return {
      kind: "presentation",
      formatLabel: "PowerPoint Presentation (PPTX)",
      meta,
      slides,
      plainText,
      hasThumb,
    };
  }

  // OpenDocument Text (.odt) or Presentation (.odp)
  const mimetype = (await readPart("mimetype", 1024)).trim();
  if (
    byName.has("content.xml") &&
    (mimetype.includes("opendocument") || ext === "odt" || ext === "odp")
  ) {
    const contentXml = await readPart("content.xml", 2 * 1024 * 1024);
    const metaXml = await readPart("meta.xml", 256 * 1024);
    if (
      mimetype.includes("presentation") ||
      ext === "odp" ||
      contentXml.includes("<draw:page")
    ) {
      const slides: RichPresentationPreview["slides"] = [];
      let idx = 1;
      for (const page of contentXml.matchAll(
        /<draw:page\b([\s\S]*?)<\/draw:page>/g,
      )) {
        const pageAttr = page[1]!;
        const pageName = /draw:name="([^"]+)"/.exec(pageAttr)?.[1] ?? "";
        const paras = [
          ...page[0].matchAll(/<text:p\b[^>]*>([\s\S]*?)<\/text:p>/g),
        ]
          .map((p) => decodeEntities(p[1]!.replace(/<[^>]+>/g, "")).trim())
          .filter(Boolean);
        const title = paras.shift() || pageName || `Slide ${idx}`;
        slides.push({ number: idx++, title, bullets: paras });
      }
      const plainText = slides
        .map(
          (s) =>
            `[Slide ${s.number}: ${s.title}]\n${s.bullets.map((b) => `• ${b}`).join("\n")}`,
        )
        .join("\n\n");
      return {
        kind: "presentation",
        formatLabel: "OpenDocument Presentation (ODP)",
        meta,
        slides,
        plainText,
        hasThumb,
      };
    }
    const { blocks, plainText } = parseOdtBlocks(contentXml);
    return {
      kind: "document",
      formatLabel: "OpenDocument Text (ODT)",
      title: xmlText(metaXml, "dc:title") || undefined,
      author:
        xmlText(metaXml, "dc:creator") ||
        xmlText(metaXml, "meta:initial-creator") ||
        undefined,
      meta,
      blocks,
      plainText,
      hasThumb,
    };
  }

  // EPUB / iBooks E-Book (.epub, .ibooks)
  if (
    mimetype === "application/epub+zip" ||
    mimetype.includes("ibooks") ||
    byName.has("META-INF/container.xml") ||
    ext === "epub" ||
    ext === "ibooks"
  ) {
    const epubRich = await inspectEpubFromReader(
      readPart,
      async () => entries.filter((e) => !e.isDir).map((e) => e.name),
      meta,
      hasThumb,
    );
    if (epubRich) return epubRich;
  }

  // Zipped Apple iWork (.pages, .numbers, .key) or Omni/MindNode (.oo3, .mindnode, .graffle) package
  if (["pages", "numbers", "key", "oo3", "mindnode", "graffle"].includes(ext)) {
    const stemTitle = nodePath.basename(path).replace(/\.[^.]+$/, "");
    const pdfEntry = entries.find(
      (e) => !e.isDir && /(?:^|\/)Preview\.pdf$/i.test(e.name),
    );
    if (pdfEntry && (pdfEntry.flags & 1) === 0) {
      try {
        const pdfBytes = await readZipEntry(
          handle,
          size,
          pdfEntry,
          4 * 1024 * 1024,
        );
        const { text: pdfText, outline } = extractPdfStreamsText(
          pdfBytes.toString("latin1"),
        );
        if (pdfText.trim()) {
          const blocks: DocBlock[] = pdfText
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean)
            .slice(0, 300)
            .map((text) => ({ type: "p", text }));
          return {
            kind: "document",
            formatLabel: `Apple / macOS Document (${ext.toUpperCase()})`,
            title: outline[0] || stemTitle,
            meta,
            blocks,
            plainText: pdfText,
            hasThumb,
          };
        }
      } catch {}
    }
    const xmlEntry = entries.find(
      (e) =>
        !e.isDir &&
        /(?:^|\/)(?:index\.xml|index\.apxl|contents\.xml|data\.plist)$/i.test(
          e.name,
        ),
    );
    if (xmlEntry) {
      const xml = await readPart(xmlEntry.name, 2 * 1024 * 1024);
      const parsed = parseGenericXmlDocumentBlocks(xml, 300);
      if (parsed.blocks.length) {
        return {
          kind: "document",
          formatLabel: `Apple / macOS Document (${ext.toUpperCase()})`,
          title: parsed.title || stemTitle,
          meta,
          blocks: parsed.blocks,
          plainText: parsed.plainText,
          hasThumb,
        };
      }
    }
  }

  // Generic ZIP / JAR / APK / WHL / CBZ archive
  let uncompressed = 0;
  let compressed = 0;
  let files = 0;
  let folders = 0;
  let encrypted = 0;
  for (const e of entries) {
    if (e.isDir) folders++;
    else {
      files++;
      uncompressed += e.usize;
      compressed += e.csize;
      if (e.flags & 1) encrypted++;
    }
  }
  return {
    kind: "archive",
    formatLabel: docMeta.kind || "ZIP Archive",
    meta,
    totalEntries: entries.length,
    files,
    folders,
    uncompressed,
    compressed,
    encrypted,
    entries: entries.slice(0, 400).map((e) => ({
      name: e.name,
      size: e.usize,
      packed: e.csize,
      dir: e.isDir,
      encrypted: (e.flags & 1) !== 0,
    })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// PDF Text & Metadata Extraction
// ---------------------------------------------------------------------------------------------------------------

function extractPdfStreamsText(rawLatin1: string): {
  text: string;
  outline: string[];
} {
  const outline: string[] = [];
  const pieces: string[] = [];

  const extractBtEt = (streamContent: string) => {
    for (const bt of streamContent.matchAll(
      /\bBT\b([\s\S]{1,65536}?)\bET\b/g,
    )) {
      const block = bt[1]!;
      const lineParts: string[] = [];
      const tokRe =
        /\((?:\\.|[^\\()])*\)\s*(?:Tj|'|")|<[0-9a-fA-F\s]+>\s*Tj|\[([\s\S]*?)\]\s*TJ|\b(?:Td|TD|T\*)\b/g;
      let m: RegExpExecArray | null;
      while ((m = tokRe.exec(block)) !== null) {
        const tok = m[0]!;
        if (tok === "Td" || tok === "TD" || tok === "T*") {
          lineParts.push("\n");
        } else if (m[1] !== undefined) {
          const arr = m[1]!;
          for (const sub of arr.matchAll(
            /\((?:\\.|[^\\()])*\)|<[0-9a-fA-F\s]+>|-?\d+(?:\.\d+)?/g,
          )) {
            const st = sub[0]!;
            if (st.startsWith("(") || st.startsWith("<")) {
              lineParts.push(pdfString(st));
            } else if (Number(st) < -180) {
              lineParts.push(" ");
            }
          }
        } else {
          const strEnd = tok.lastIndexOf(")");
          const hexEnd = tok.lastIndexOf(">");
          const rawLit =
            strEnd > 0
              ? tok.slice(0, strEnd + 1)
              : hexEnd > 0
                ? tok.slice(0, hexEnd + 1)
                : tok;
          lineParts.push(pdfString(rawLit));
          if (tok.endsWith("'") || tok.endsWith('"')) lineParts.push("\n");
        }
      }
      const joined = lineParts
        .join("")
        .replace(/[ \t]+/g, " ")
        .trim();
      if (joined) pieces.push(joined);
    }
  };

  extractBtEt(rawLatin1);

  let at = 0;
  let inflatedCount = 0;
  while (inflatedCount < 80 && pieces.join("\n").length < 32_000) {
    const sIdx = rawLatin1.indexOf("stream", at);
    if (sIdx < 0) break;
    at = sIdx + 6;
    const prevCh = rawLatin1[sIdx - 1] ?? "";
    if (/[a-zA-Z]/.test(prevCh)) continue;
    let dataStart = sIdx + 6;
    if (rawLatin1[dataStart] === "\r" && rawLatin1[dataStart + 1] === "\n")
      dataStart += 2;
    else if (rawLatin1[dataStart] === "\n" || rawLatin1[dataStart] === "\r")
      dataStart += 1;
    else continue;
    const eIdx = rawLatin1.indexOf("endstream", dataStart);
    if (eIdx < 0) break;
    at = eIdx + 9;
    let dataEnd = eIdx;
    if (rawLatin1[dataEnd - 1] === "\n") dataEnd--;
    if (rawLatin1[dataEnd - 1] === "\r") dataEnd--;
    if (dataEnd <= dataStart || dataEnd - dataStart > 2 * 1024 * 1024) continue;
    const dictSlice = rawLatin1.slice(Math.max(0, sIdx - 300), sIdx);
    if (!/\/FlateDecode\b/.test(dictSlice)) continue;
    const rawBuf = Buffer.from(rawLatin1.slice(dataStart, dataEnd), "latin1");
    let inflated: Buffer | null = null;
    try {
      inflated = inflateSync(rawBuf, { maxOutputLength: 2 * 1024 * 1024 });
    } catch {
      try {
        inflated = inflateRawSync(rawBuf, { maxOutputLength: 2 * 1024 * 1024 });
      } catch {
        inflated = null;
      }
    }
    if (inflated) {
      inflatedCount++;
      extractBtEt(inflated.toString("latin1"));
    }
  }

  for (const m of rawLatin1.matchAll(
    /\/Title\s*(\((?:\\.|[^\\()])*\)|<[0-9a-fA-F]+>)/g,
  )) {
    const t = pdfString(m[1]!).trim();
    if (t && !outline.includes(t) && outline.length < 60) outline.push(t);
  }

  return { text: pieces.join("\n\n").slice(0, 32_000), outline };
}

export async function inspectPdfRich(
  src: Source,
  hasThumb: boolean,
): Promise<RichPdfPreview> {
  const info = await parsePdf(src);
  const groups = pdfGroups(info);
  const headBuf = await src.read(0, Math.min(src.size, 4 * 1024 * 1024));
  const { text: extractedText, outline } = extractPdfStreamsText(
    headBuf.toString("latin1"),
  );
  return {
    kind: "pdf",
    formatLabel: `PDF Document${info.version ? ` (v${info.version})` : ""}`,
    pages: info.pages,
    pageSize: info.pageSize,
    version: info.version,
    encrypted: info.encrypted,
    meta: flattenGroups(groups),
    flags: info.flags,
    outline,
    extractedText,
    hasThumb,
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Kindle MOBI / AZW / AZW3 / AZW4 / PRC / PalmDOC & KFX Inspector (delegated to fmPreviewMobi.ts)
// ---------------------------------------------------------------------------------------------------------------

import {
  decompressPalmDocLz77,
  inspectKindleMobiRich as inspectKindleMobiRichImpl,
  isNonProseKindlePreview,
} from "./fmPreviewMobi";

export { decompressPalmDocLz77, isNonProseKindlePreview };

/**
 * Inspects Kindle e-books (`.mobi`, `.azw`, `.azw3`, `.azw4`, `.prc`, `.kfx`) and PalmDOC
 * (`BOOKMOBI` / `TEXtREAd`) containers, returning structured blocks, chapters, metadata, or a clear
 * DRM/KFX notice without requiring external Calibre binaries.
 */
export async function inspectKindleMobiRich(
  src: Source,
  absPath: string,
  head: Buffer,
  hasThumb = false,
  platform: string = process.platform,
): Promise<RichDocumentPreview | null> {
  return inspectKindleMobiRichImpl(src, absPath, head, hasThumb, platform, {
    filterEpubBackMatterAndDuplicates,
    extractPdfStreamsText,
  });
}
