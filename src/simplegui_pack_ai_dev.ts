/**
 * SimpleGUI Pack 1: AI & Power Developer Components.
 *
 * Provides pure TypeScript helpers (`compileQueryPredicate`, `compileQuerySql`, `describeCron`, `getNextCronRuns`),
 * default component dimensions (`PACK_AI_DEV_SIZES`), client-side styles (`PACK_AI_DEV_CSS`), and browser-safe
 * hydration scripts (`PACK_AI_DEV_JS`) for 7 specialized developer & AI workflow components:
 * `chatThread`, `promptComposer`, `logViewer`, `queryBuilder`, `nodeGraph`, `cronBuilder`, and `hexViewer`.
 */

import type { SimpleWindow } from "./simplegui.ts";

/** Identifier union for Pack 1 (AI & Power Developer) UI components. */
export type AiDevComponentType =
  | "chatThread"
  | "promptComposer"
  | "logViewer"
  | "queryBuilder"
  | "nodeGraph"
  | "cronBuilder"
  | "hexViewer";

/** Default `[width, height]` pixel dimensions for each Pack 1 component. */
export const PACK_AI_DEV_SIZES: Record<AiDevComponentType, [number, number]> = {
  chatThread: [560, 360],
  promptComposer: [560, 110],
  logViewer: [640, 320],
  queryBuilder: [600, 260],
  nodeGraph: [640, 380],
  cronBuilder: [540, 260],
  hexViewer: [620, 320],
};

// ============================================================================
// TypeScript Option & Payload Interfaces
// ============================================================================

/** Supported speaker roles in a `chatThread` conversation. */
export type ChatRole = "user" | "assistant" | "system" | "tool";

/** Single message item displayed inside a `chatThread` component. */
export interface ChatMessage {
  /** Optional stable identifier for the message. */
  id?: string;
  /** Role of the message author (`user`, `assistant`, `system`, or `tool`). */
  role: ChatRole;
  /** Markdown/text content of the message (escaped safely on render). */
  content: string;
  /** Optional reasoning / chain-of-thought text rendered in a collapsible `<details>` block. */
  thinking?: string;
  /** Optional model identifier badge (e.g. `"claude-3.7-sonnet"` or `"gpt-4o"`). */
  model?: string;
  /** Optional token usage count displayed in the message footer/header. */
  tokens?: number;
  /** Optional generation latency in milliseconds. */
  latencyMs?: number;
  /** Optional human-readable or ISO timestamp string. */
  timestamp?: string;
}

/** Optional metadata supplied during or at the end of a streamed assistant response. */
export interface ChatStreamMeta {
  /** Reasoning / thinking trace text to attach or update on the active streamed message. */
  thinking?: string;
  /** Model badge string. */
  model?: string;
  /** Total token count. */
  tokens?: number;
  /** Total generation latency in milliseconds. */
  latencyMs?: number;
  /** Timestamp label. */
  timestamp?: string;
}

/** Configuration options for the `chatThread` component. */
export interface ChatThreadOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Initial conversation messages. */
  messages?: ChatMessage[];
  /** Whether an assistant response is currently streaming. */
  streaming?: boolean;
  /** Placeholder text displayed when the thread has no messages. */
  emptyText?: string;
  /** Automatically keep scrolled to the latest message (defaults to `true`). */
  autoScroll?: boolean;
  /** Fired when messages finish streaming or update. */
  onChange?: (
    window: SimpleWindow,
    messages: ChatMessage[],
  ) => void | Promise<void> | unknown;
  /** Fired when an interactive action (such as code-block Copy) is clicked. */
  onClick?: (
    window: SimpleWindow,
    payload: {
      action: string;
      code?: string;
      language?: string;
      index?: number;
    },
  ) => void | Promise<void> | unknown;
}

/** Attachment chip metadata displayed in `promptComposer`. */
export interface PromptAttachment {
  /** Optional unique attachment identifier. */
  id?: string;
  /** Display filename or label of the attachment. */
  name: string;
  /** Optional byte count or formatted size string. */
  size?: number | string;
  /** Optional MIME type or category label. */
  type?: string;
}

/** Payload emitted by `promptComposer` on `click` (`submit`, `stop`, or `attach`). */
export interface PromptComposerClickPayload {
  /** Triggered composer action. */
  action: "submit" | "stop" | "attach";
  /** Current prompt text value. */
  text: string;
  /** Currently selected model identifier. */
  model: string;
  /** Current attachment list snapshot. */
  attachments: PromptAttachment[];
}

/** Configuration options for the `promptComposer` component. */
export interface PromptComposerOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Initial prompt text. */
  value?: string;
  /** Placeholder shown in the auto-growing textarea. */
  placeholder?: string;
  /** Available model presets (`string` or `{ label, value }`). */
  models?: Array<string | { label: string; value: string }>;
  /** Initially selected model value. */
  model?: string;
  /** Initial attachments rendered as removable chips. */
  attachments?: PromptAttachment[];
  /** Whether generation is currently active (switches Send button to Stop). */
  generating?: boolean;
  /** Whether to clear the prompt text automatically upon submit (defaults to `false`). */
  clearOnSubmit?: boolean;
  /** Fired whenever the prompt text changes. */
  onChange?: (
    window: SimpleWindow,
    text: string,
  ) => void | Promise<void> | unknown;
  /** Fired when `Send` (`submit`), `Stop` (`stop`), or `+ Attach` (`attach`) is triggered. */
  onClick?: (
    window: SimpleWindow,
    payload: PromptComposerClickPayload,
  ) => void | Promise<void> | unknown;
}

/** Severity level for structured log entries in `logViewer`. */
export type LogSeverity = "debug" | "info" | "warn" | "error";

/** Structured log entry rendered by `logViewer`. */
export interface LogEntry {
  /** Optional timestamp string (e.g. `"12:04:09.120"` or ISO string). */
  timestamp?: string;
  /** Severity level (`debug`, `info`, `warn`, `error`, case-insensitive). */
  level?: LogSeverity | Uppercase<LogSeverity>;
  /** Log line message text. */
  message: string;
  /** Optional logger / subsystem name. */
  source?: string;
  /** Optional structured JSON metadata rendered in a collapsible details block. */
  meta?: Record<string, any> | unknown;
}

/** Configuration options for the `logViewer` component. */
export interface LogViewerOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Initial log entries (structured `LogEntry` objects or raw log strings). */
  logs?: Array<LogEntry | string>;
  /** Alias for `logs`. */
  entries?: Array<LogEntry | string>;
  /** Initial severity filter (`"ALL"`, `"DEBUG"`, `"INFO"`, `"WARN"`, `"ERROR"`). */
  level?: LogSeverity | "all" | Uppercase<LogSeverity | "all">;
  /** Initial substring or `/regex/flags` filter query. */
  search?: string;
  /** Keep viewport pinned to newest entries as logs arrive (defaults to `true`). */
  followTail?: boolean;
  /** Fixed virtualized row height in pixels (defaults to `26`). */
  itemHeight?: number;
  /** Optional maximum retained entries ring-buffer limit. */
  maxEntries?: number;
  /** Fired when filter level or search query changes. */
  onChange?: (
    window: SimpleWindow,
    state: { level: string; search: string; visibleCount: number },
  ) => void | Promise<void> | unknown;
  /** Fired when a log row or toolbar Copy action is clicked. */
  onClick?: (
    window: SimpleWindow,
    payload: any,
  ) => void | Promise<void> | unknown;
}

/** Comparison operators supported by `queryBuilder`, `compileQueryPredicate`, and `compileQuerySql`. */
export type QueryOperator =
  | "equals"
  | "notEquals"
  | "contains"
  | "notContains"
  | "startsWith"
  | "endsWith"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "isEmpty"
  | "isNotEmpty";

/** Field metadata definition for `queryBuilder`. */
export interface QueryFieldSpec {
  /** Column / property name used in predicates and SQL generation. */
  name: string;
  /** Optional human-friendly label shown in the field dropdown. */
  label?: string;
  /** Optional input data type (`string`, `number`, `boolean`, `date`, `select`). */
  type?: "string" | "number" | "boolean" | "date" | "select";
  /** Optional enumerated options when `type === "select"`. */
  options?: Array<string | { label: string; value: string | number }>;
  /** Optional value input placeholder. */
  placeholder?: string;
}

/** Leaf comparison rule inside a `QueryGroup`. */
export interface QueryRule {
  /** Optional rule identifier. */
  id?: string;
  /** Optional node kind discriminator. */
  kind?: "rule";
  /** Target column / field name. */
  field: string;
  /** Comparison operator. */
  operator: QueryOperator;
  /** Comparison operand (ignored for `isEmpty` and `isNotEmpty`). */
  value?: any;
}

/** Recursive boolean combinator group (`AND` / `OR`) of rules and nested groups. */
export interface QueryGroup {
  /** Optional group identifier. */
  id?: string;
  /** Optional node kind discriminator. */
  kind?: "group";
  /** Boolean combinator joining child rules/groups. */
  combinator: "AND" | "OR";
  /** Ordered list of leaf `QueryRule` items and/or nested `QueryGroup` items. */
  rules: Array<QueryRule | QueryGroup>;
}

/** SQL dialect supported by `compileQuerySql` and `queryBuilder`. */
export type SqlDialect = "sqlite" | "postgres" | "mysql";

/** Parameterized SQL compilation result returned by `compileQuerySql`. */
export interface CompiledQuerySql {
  /** Parameterized SQL boolean expression (without leading `WHERE ` keyword). */
  where: string;
  /** Ordered bound parameter values corresponding to `?` or `$1..$n` placeholders. */
  params: any[];
}

/** Configuration options for the `queryBuilder` component. */
export interface QueryBuilderOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Available queryable fields (`string` column names or `QueryFieldSpec` objects). */
  fields?: Array<string | QueryFieldSpec>;
  /** Initial root `QueryGroup` state. */
  value?: QueryGroup;
  /** Alias for `value`. */
  group?: QueryGroup;
  /** Target SQL dialect for placeholder & identifier quoting (defaults to `"sqlite"`). */
  dialect?: SqlDialect;
  /** Whether to display the live parameterized SQL `WHERE` preview footer (defaults to `true`). */
  showSqlPreview?: boolean;
  /** Fired whenever rules, operators, values, or combinators change. */
  onChange?: (
    window: SimpleWindow,
    payload: { group: QueryGroup; sql: string; params: any[] },
  ) => void | Promise<void> | unknown;
  /** Fired on interactive button clicks if needed. */
  onClick?: (
    window: SimpleWindow,
    payload: any,
  ) => void | Promise<void> | unknown;
}

/** Execution status state of a node in `nodeGraph`. */
export type NodeGraphStatus =
  "idle" | "running" | "success" | "warning" | "error";

/** Port descriptor on a `NodeGraphNode`. */
export interface NodeGraphPortSpec {
  /** Port identifier (defaults to port label or index). */
  id?: string;
  /** Display label next to the port socket. */
  label: string;
}

/** Draggable workflow node card in `nodeGraph`. */
export interface NodeGraphNode {
  /** Unique node identifier. */
  id: string;
  /** Primary card title. */
  title: string;
  /** Optional secondary subtitle / node type description. */
  subtitle?: string;
  /** Horizontal canvas coordinate in graph space. */
  x: number;
  /** Vertical canvas coordinate in graph space. */
  y: number;
  /** Optional runtime status pill/dot (`idle`, `running`, `success`, `warning`, `error`). */
  status?: NodeGraphStatus;
  /** Optional status/metric badge string (e.g. `"14ms"` or `"200 OK"`). */
  badge?: string;
  /** Input port labels or specs rendered on the left edge of the card. */
  inputs?: Array<string | NodeGraphPortSpec>;
  /** Output port labels or specs rendered on the right edge of the card. */
  outputs?: Array<string | NodeGraphPortSpec>;
}

/** Directed cubic-bezier connection between an output port and an input port in `nodeGraph`. */
export interface NodeGraphEdge {
  /** Optional unique edge identifier. */
  id?: string;
  /** Source `NodeGraphNode.id`. */
  from: string;
  /** Source output port index or port name/id (defaults to `0`). */
  fromPort?: number | string;
  /** Target `NodeGraphNode.id`. */
  to: string;
  /** Target input port index or port name/id (defaults to `0`). */
  toPort?: number | string;
  /** Whether to animate dashed flow along this edge. */
  animated?: boolean;
  /** Optional edge caption. */
  label?: string;
}

export type {
  NodeGraphStatus as GraphNodeStatus,
  NodeGraphPortSpec as GraphPortSpec,
  NodeGraphNode as GraphNode,
  NodeGraphEdge as GraphEdge,
};

/** Configuration options for the `nodeGraph` component. */
export interface NodeGraphOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Initial workflow nodes. */
  nodes?: NodeGraphNode[];
  /** Initial directed edges connecting node ports. */
  edges?: NodeGraphEdge[];
  /** Animate all edges with dashed flow strokes by default. */
  animated?: boolean;
  /** Initial zoom factor (`0.25` to `2.5`, defaults to `1`). */
  zoom?: number;
  /** Initial horizontal pan offset in pixels (defaults to `0`). */
  panX?: number;
  /** Initial vertical pan offset in pixels (defaults to `0`). */
  panY?: number;
  /** Disable node dragging, edge linking, and edge deletion when `true`. */
  readOnly?: boolean;
  /** Fired when nodes are dragged or edges are linked/removed. */
  onChange?: (
    window: SimpleWindow,
    graph: { nodes: NodeGraphNode[]; edges: NodeGraphEdge[] },
  ) => void | Promise<void> | unknown;
  /** Fired when a node card or SVG edge is clicked. */
  onClick?: (
    window: SimpleWindow,
    payload: { kind: "node" | "edge"; item: NodeGraphNode | NodeGraphEdge },
  ) => void | Promise<void> | unknown;
}

/** Configuration options for the `cronBuilder` component. */
export interface CronBuilderOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Initial 5-field cron expression (defaults to every 5 minutes). */
  value?: string;
  /** Alias for `value`. */
  expression?: string;
  /** Optional deterministic ISO reference timestamp for computing Next 5 Runs. */
  fromDate?: string;
  /** Fired whenever the cron expression changes via presets, field controls, weekday pills, or raw input. */
  onChange?: (
    window: SimpleWindow,
    payload: { expression: string; description: string; nextRuns: string[] },
  ) => void | Promise<void> | unknown;
  /** Fired when a preset chip is clicked. */
  onClick?: (
    window: SimpleWindow,
    payload: any,
  ) => void | Promise<void> | unknown;
}

/** Configuration options for the `hexViewer` component. */
export interface HexViewerOptions {
  /** Optional control ID. */
  id?: string;
  /** Explicit width override in pixels. */
  width?: number;
  /** Explicit height override in pixels. */
  height?: number;
  /** Raw byte array or `Uint8Array` buffer to inspect. */
  bytes?: number[] | Uint8Array;
  /** Hexadecimal string payload (e.g. `"48 65 6c 6c 6f"` or `"deadbeef"`), used if `bytes` is omitted. */
  hex?: string;
  /** UTF-8 text payload encoded to bytes when `bytes` and `hex` are omitted. */
  text?: string;
  /** Initially selected byte offset (`0`-based). */
  selectedOffset?: number;
  /** Fired when a byte cell (hex or ASCII) is selected. */
  onChange?: (
    window: SimpleWindow,
    payload: { offset: number; uint8: number; hex: string },
  ) => void | Promise<void> | unknown;
  /** Fired when a byte cell is clicked. */
  onClick?: (
    window: SimpleWindow,
    payload: { offset: number; uint8: number; hex: string },
  ) => void | Promise<void> | unknown;
}

// ============================================================================
// Pure TypeScript Helpers (Query Predicate, Parameterized SQL, Cron Engine)
// ============================================================================

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function isQueryGroupNode(node: QueryRule | QueryGroup): node is QueryGroup {
  return (
    Boolean(node) &&
    typeof node === "object" &&
    Array.isArray((node as QueryGroup).rules)
  );
}

function readRowField(
  row: Record<string, any> | any[],
  field: string,
  columns?: string[],
): any {
  if (!row || typeof row !== "object") return undefined;
  if (Array.isArray(row)) {
    if (columns) {
      const idx = columns.indexOf(field);
      return idx >= 0 ? row[idx] : undefined;
    }
    const numIdx = Number(field);
    return Number.isInteger(numIdx) && numIdx >= 0 ? row[numIdx] : undefined;
  }
  if (FORBIDDEN_KEYS.has(field)) return undefined;
  if (Object.prototype.hasOwnProperty.call(row, field)) {
    return row[field];
  }
  if (field.includes(".")) {
    const parts = field.split(".");
    let cur: any = row;
    for (const part of parts) {
      if (
        cur === null ||
        cur === undefined ||
        typeof cur !== "object" ||
        FORBIDDEN_KEYS.has(part) ||
        !Object.prototype.hasOwnProperty.call(cur, part)
      ) {
        return undefined;
      }
      cur = cur[part];
    }
    return cur;
  }
  return undefined;
}

function toFiniteNumber(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string") {
    const trimmed = v.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function evalEquals(actual: any, expected: any): boolean {
  if (actual === expected) return true;
  if (actual === null || actual === undefined) {
    return expected === null || expected === undefined;
  }
  if (expected === null || expected === undefined) return false;
  if (typeof actual === "boolean" || typeof expected === "boolean") {
    return String(actual).toLowerCase() === String(expected).toLowerCase();
  }
  const na = toFiniteNumber(actual);
  const nb = toFiniteNumber(expected);
  if (
    na !== null &&
    nb !== null &&
    (typeof actual === "number" || typeof expected === "number")
  ) {
    return na === nb;
  }
  return String(actual) === String(expected);
}

function evalRule(
  rule: QueryRule,
  row: Record<string, any> | any[],
  columns?: string[],
): boolean {
  const actual = readRowField(row, rule.field, columns);
  const op = rule.operator;
  const target = rule.value;

  switch (op) {
    case "isEmpty":
      return actual === null || actual === undefined || actual === "";
    case "isNotEmpty":
      return actual !== null && actual !== undefined && actual !== "";
    case "equals":
      return evalEquals(actual, target);
    case "notEquals":
      return !evalEquals(actual, target);
    case "contains": {
      if (actual === null || actual === undefined) return false;
      return String(actual)
        .toLowerCase()
        .includes(String(target ?? "").toLowerCase());
    }
    case "notContains": {
      if (actual === null || actual === undefined) return true;
      return !String(actual)
        .toLowerCase()
        .includes(String(target ?? "").toLowerCase());
    }
    case "startsWith": {
      if (actual === null || actual === undefined) return false;
      return String(actual)
        .toLowerCase()
        .startsWith(String(target ?? "").toLowerCase());
    }
    case "endsWith": {
      if (actual === null || actual === undefined) return false;
      return String(actual)
        .toLowerCase()
        .endsWith(String(target ?? "").toLowerCase());
    }
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      if (actual === null || actual === undefined || actual === "")
        return false;
      if (target === null || target === undefined || target === "")
        return false;
      const na = toFiniteNumber(actual);
      const nb = toFiniteNumber(target);
      if (na !== null && nb !== null) {
        if (op === "gt") return na > nb;
        if (op === "gte") return na >= nb;
        if (op === "lt") return na < nb;
        return na <= nb;
      }
      const sa = String(actual);
      const sb = String(target);
      if (op === "gt") return sa > sb;
      if (op === "gte") return sa >= sb;
      if (op === "lt") return sa < sb;
      return sa <= sb;
    }
    default:
      return false;
  }
}

/**
 * Compiles a recursive `QueryGroup` (`AND` / `OR` tree) into an in-memory predicate function
 * capable of filtering either `Record<string, any>` object rows or positional `any[]` tuple rows
 * (when `columns` header names are provided).
 */
export function compileQueryPredicate(
  group: QueryGroup,
): (row: Record<string, any> | any[], columns?: string[]) => boolean {
  function evalGroup(
    g: QueryGroup,
    row: Record<string, any> | any[],
    columns?: string[],
  ): boolean {
    if (!g || !Array.isArray(g.rules) || g.rules.length === 0) return true;
    const isOr = String(g.combinator).toUpperCase() === "OR";
    if (isOr) {
      for (const item of g.rules) {
        const matched = isQueryGroupNode(item)
          ? evalGroup(item, row, columns)
          : evalRule(item, row, columns);
        if (matched) return true;
      }
      return false;
    }
    for (const item of g.rules) {
      const matched = isQueryGroupNode(item)
        ? evalGroup(item, row, columns)
        : evalRule(item, row, columns);
      if (!matched) return false;
    }
    return true;
  }

  return (row: Record<string, any> | any[], columns?: string[]): boolean =>
    evalGroup(group, row, columns);
}

function quoteSqlIdentifier(rawField: string, dialect: SqlDialect): string {
  const clean =
    String(rawField || "")
      .replace(/\0/g, "")
      .trim() || "column";
  const quoteOne = (seg: string): string => {
    if (dialect === "mysql") {
      return "`" + seg.replace(/`/g, "``") + "`";
    }
    return '"' + seg.replace(/"/g, '""') + '"';
  };
  if (/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(clean)) {
    return clean.split(".").map(quoteOne).join(".");
  }
  return quoteOne(clean);
}

const VALID_QUERY_OPS = new Set<QueryOperator>([
  "equals",
  "notEquals",
  "contains",
  "notContains",
  "startsWith",
  "endsWith",
  "gt",
  "gte",
  "lt",
  "lte",
  "isEmpty",
  "isNotEmpty",
]);

/**
 * Compiles a recursive `QueryGroup` into a safe, parameterized SQL `WHERE` expression and ordered `params` array.
 * Identifiers are strictly quoted per dialect (`"col"` for SQLite/Postgres, `` `col` `` for MySQL), and all
 * operand values use bound parameter placeholders (`?` for SQLite/MySQL, `$1..$n` for Postgres).
 */
export function compileQuerySql(
  group: QueryGroup,
  dialect: SqlDialect = "sqlite",
): CompiledQuerySql {
  const params: any[] = [];
  const nextPlaceholder = (val: any): string => {
    params.push(val);
    return dialect === "postgres" ? `$${params.length}` : "?";
  };
  const likeKeyword = dialect === "postgres" ? "ILIKE" : "LIKE";

  function buildRule(rule: QueryRule): string {
    const col = quoteSqlIdentifier(rule.field, dialect);
    const op: QueryOperator = VALID_QUERY_OPS.has(rule.operator)
      ? rule.operator
      : "equals";
    const val = rule.value ?? "";

    switch (op) {
      case "isEmpty":
        return `(${col} IS NULL OR ${col} = '')`;
      case "isNotEmpty":
        return `(${col} IS NOT NULL AND ${col} != '')`;
      case "equals":
        return `${col} = ${nextPlaceholder(val)}`;
      case "notEquals":
        return `${col} != ${nextPlaceholder(val)}`;
      case "gt":
        return `${col} > ${nextPlaceholder(val)}`;
      case "gte":
        return `${col} >= ${nextPlaceholder(val)}`;
      case "lt":
        return `${col} < ${nextPlaceholder(val)}`;
      case "lte":
        return `${col} <= ${nextPlaceholder(val)}`;
      case "contains":
        return `${col} ${likeKeyword} ${nextPlaceholder(`%${String(val)}%`)}`;
      case "notContains":
        return `${col} NOT ${likeKeyword} ${nextPlaceholder(`%${String(val)}%`)}`;
      case "startsWith":
        return `${col} ${likeKeyword} ${nextPlaceholder(`${String(val)}%`)}`;
      case "endsWith":
        return `${col} ${likeKeyword} ${nextPlaceholder(`%${String(val)}`)}`;
    }
  }

  function buildGroup(g: QueryGroup, isRoot: boolean): string {
    if (!g || !Array.isArray(g.rules) || g.rules.length === 0) {
      return isRoot ? "1 = 1" : "";
    }
    const comb = String(g.combinator).toUpperCase() === "OR" ? "OR" : "AND";
    const parts: string[] = [];
    for (const item of g.rules) {
      if (isQueryGroupNode(item)) {
        const sub = buildGroup(item, false);
        if (sub) parts.push(sub);
      } else if (item && typeof item === "object") {
        parts.push(buildRule(item));
      }
    }
    if (parts.length === 0) return isRoot ? "1 = 1" : "";
    if (parts.length === 1) return parts[0]!;
    const joined = parts.join(` ${comb} `);
    return isRoot ? joined : `(${joined})`;
  }

  const where = buildGroup(group, true);
  return { where, params };
}

// --- Cron Parser, Plain-English Describer, and Next-Runs Calculator ---

const MONTH_ALIASES: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const DOW_ALIASES: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const MONTH_NAMES = [
  "",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const DOW_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const CRON_MACROS: Record<string, string> = {
  "@yearly": "0 0 1 1 *",
  "@annually": "0 0 1 1 *",
  "@monthly": "0 0 1 * *",
  "@weekly": "0 0 * * 0",
  "@daily": "0 0 * * *",
  "@midnight": "0 0 * * *",
  "@hourly": "0 * * * *",
};

interface ParsedCronField {
  raw: string;
  wildcard: boolean;
  values: Set<number>;
}

interface ParsedCron {
  minute: ParsedCronField;
  hour: ParsedCronField;
  dom: ParsedCronField;
  month: ParsedCronField;
  dow: ParsedCronField;
}

function parseCronToken(
  tok: string,
  min: number,
  max: number,
  aliases?: Record<string, number>,
  isDow = false,
): number | null {
  const upper = tok.trim().toUpperCase();
  if (!upper) return null;
  if (aliases && aliases[upper] !== undefined) {
    return aliases[upper]!;
  }
  if (!/^\d+$/.test(upper)) return null;
  let n = Number(upper);
  if (isDow && n === 7) n = 0;
  if (n < min || n > max) return null;
  return n;
}

function parseCronField(
  rawField: string,
  min: number,
  max: number,
  aliases?: Record<string, number>,
  isDow = false,
): ParsedCronField | null {
  const raw = rawField.trim();
  if (!raw) return null;
  if (raw === "*") {
    const values = new Set<number>();
    for (let v = min; v <= max; v++) values.add(v);
    return { raw, wildcard: true, values };
  }

  const values = new Set<number>();
  const segments = raw.split(",");
  for (const seg of segments) {
    if (!seg) return null;
    const slashParts = seg.split("/");
    if (slashParts.length > 2) return null;
    const rangePart = slashParts[0]!;
    let step = 1;
    if (slashParts.length === 2) {
      if (!/^\d+$/.test(slashParts[1]!)) return null;
      step = Number(slashParts[1]!);
      if (step <= 0) return null;
    }

    let start = min;
    let end = max;
    if (rangePart === "*") {
      start = min;
      end = max;
    } else if (rangePart.includes("-")) {
      const bounds = rangePart.split("-");
      if (bounds.length !== 2) return null;
      const a = parseCronToken(bounds[0]!, min, max, aliases, false);
      let b = parseCronToken(bounds[1]!, min, isDow ? 7 : max, aliases, false);
      if (a === null || b === null) return null;
      if (isDow && b === 7 && a > 0) {
        // e.g. 5-7 -> Fri, Sat, Sun
        for (let v = a; v <= 7; v += step) {
          values.add(v === 7 ? 0 : v);
        }
        continue;
      }
      if (isDow && b === 7) b = 0;
      if (a > b || b > max) return null;
      start = a;
      end = b;
    } else {
      const single = parseCronToken(rangePart, min, max, aliases, isDow);
      if (single === null) return null;
      if (slashParts.length === 2) {
        start = single;
        end = max;
      } else {
        values.add(single);
        continue;
      }
    }

    for (let v = start; v <= end; v += step) {
      values.add(isDow && v === 7 ? 0 : v);
    }
  }

  if (values.size === 0) return null;
  return { raw, wildcard: false, values };
}

function parseCronExpression(expr: string): ParsedCron | null {
  const trimmed = String(expr || "").trim();
  if (!trimmed) return null;
  const normalized = CRON_MACROS[trimmed.toLowerCase()] ?? trimmed;
  const parts = normalized.split(/\s+/);
  if (parts.length !== 5) return null;

  const minute = parseCronField(parts[0]!, 0, 59);
  const hour = parseCronField(parts[1]!, 0, 23);
  const dom = parseCronField(parts[2]!, 1, 31);
  const month = parseCronField(parts[3]!, 1, 12, MONTH_ALIASES, false);
  const dow = parseCronField(parts[4]!, 0, 6, DOW_ALIASES, true);

  if (!minute || !hour || !dom || !month || !dow) return null;
  return { minute, hour, dom, month, dow };
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatList(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0]!;
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function describeDowField(dow: ParsedCronField): string {
  const sorted = Array.from(dow.values).sort((a, b) => a - b);
  const key = sorted.join(",");
  if (key === "1,2,3,4,5") return "on weekdays (Monday–Friday)";
  if (key === "0,6") return "on weekends (Saturday and Sunday)";
  return "on " + formatList(sorted.map((d) => DOW_NAMES[d] ?? String(d)));
}

/**
 * Returns a clear plain-English explanation of a standard 5-field cron expression
 * (`minute hour dayOfMonth month dayOfWeek`), or an error description if invalid.
 */
export function describeCron(expr: string): string {
  const parsed = parseCronExpression(expr);
  if (!parsed) {
    return "Invalid cron expression (expected 5 fields: minute hour day month weekday)";
  }

  const { minute, hour, dom, month, dow } = parsed;

  // Common exact idioms
  if (
    minute.wildcard &&
    hour.wildcard &&
    dom.wildcard &&
    month.wildcard &&
    dow.wildcard
  ) {
    return "Every minute";
  }

  const minStepMatch = /^\*\/(\d+)$/.exec(minute.raw);
  if (
    minStepMatch &&
    hour.wildcard &&
    dom.wildcard &&
    month.wildcard &&
    dow.wildcard
  ) {
    const step = Number(minStepMatch[1]);
    return step === 1 ? "Every minute" : `Every ${step} minutes`;
  }

  const mins = Array.from(minute.values).sort((a, b) => a - b);
  const hrs = Array.from(hour.values).sort((a, b) => a - b);

  let timePart = "";
  if (minute.wildcard && hour.wildcard) {
    timePart = "Every minute";
  } else if (minStepMatch && hour.wildcard) {
    timePart = `Every ${Number(minStepMatch[1])} minutes`;
  } else if (!minute.wildcard && hour.wildcard) {
    if (mins.length === 1 && mins[0] === 0) {
      timePart = "Every hour, on the hour";
    } else {
      timePart = `At minute ${formatList(mins.map(String))} of every hour`;
    }
  } else if (minute.wildcard && !hour.wildcard) {
    const hrStep = /^\*\/(\d+)$/.exec(hour.raw);
    if (hrStep) {
      timePart = `Every minute of every ${Number(hrStep[1])} hours`;
    } else {
      timePart = `Every minute during hour ${formatList(hrs.map((h) => pad2(h) + ":00"))}`;
    }
  } else {
    const hrStep = /^\*\/(\d+)$/.exec(hour.raw);
    if (hrStep && mins.length === 1) {
      timePart = `At minute ${pad2(mins[0]!)} past every ${Number(hrStep[1])} hours`;
    } else if (mins.length === 1 && hrs.length <= 4) {
      timePart = `At ${formatList(hrs.map((h) => `${pad2(h)}:${pad2(mins[0]!)}`))}`;
    } else {
      timePart = `At minute ${formatList(mins.map(String))} past hour ${formatList(hrs.map(String))}`;
    }
  }

  const clauses: string[] = [timePart];

  if (!dom.wildcard && !dow.wildcard) {
    const domSorted = Array.from(dom.values).sort((a, b) => a - b);
    clauses.push(
      `on day ${formatList(domSorted.map(String))} of the month or ${describeDowField(dow).replace(/^on /, "")}`,
    );
  } else if (!dom.wildcard) {
    const domStep = /^\*\/(\d+)$/.exec(dom.raw);
    if (domStep) {
      clauses.push(`every ${Number(domStep[1])} days`);
    } else {
      const domSorted = Array.from(dom.values).sort((a, b) => a - b);
      clauses.push(`on day ${formatList(domSorted.map(String))} of the month`);
    }
  } else if (!dow.wildcard) {
    clauses.push(describeDowField(dow));
  } else if (!minute.wildcard && !hour.wildcard && month.wildcard) {
    clauses.push("every day");
  }

  if (!month.wildcard) {
    const mSorted = Array.from(month.values).sort((a, b) => a - b);
    clauses.push(
      `in ${formatList(mSorted.map((m) => MONTH_NAMES[m] ?? String(m)))}`,
    );
  }

  return clauses.join(" ");
}

function cronMatchesDay(
  parsed: ParsedCron,
  dayOfMonth: number,
  dayOfWeek: number,
): boolean {
  const domMatch = parsed.dom.values.has(dayOfMonth);
  const dowMatch = parsed.dow.values.has(dayOfWeek);
  if (!parsed.dom.wildcard && !parsed.dow.wildcard) {
    return domMatch || dowMatch;
  }
  if (!parsed.dom.wildcard) return domMatch;
  if (!parsed.dow.wildcard) return dowMatch;
  return true;
}

/**
 * Computes deterministic UTC ISO-8601 timestamps (`YYYY-MM-DDTHH:mm:00.000Z`) for the next `count`
 * upcoming minutes strictly after `fromDate` that satisfy the 5-field cron expression `expr`.
 * Returns an empty array if `expr` is invalid or `count <= 0`.
 */
export function getNextCronRuns(
  expr: string,
  count = 5,
  fromDate: Date = new Date(),
): string[] {
  if (count <= 0 || !Number.isFinite(count)) return [];
  const parsed = parseCronExpression(expr);
  if (!parsed) return [];
  const baseMs = fromDate instanceof Date ? fromDate.getTime() : Date.now();
  if (!Number.isFinite(baseMs)) return [];

  const targetCount = Math.min(Math.trunc(count), 500);
  const results: string[] = [];

  // Start strictly at the next whole UTC minute after `fromDate`
  let cursorMs = Math.floor(baseMs / 60000) * 60000 + 60000;
  // Cap search window at 10 years so impossible dates (e.g. Feb 31) terminate fast
  const maxMs = cursorMs + 10 * 366 * 24 * 3600 * 1000;

  while (results.length < targetCount && cursorMs <= maxMs) {
    const d = new Date(cursorMs);
    const yr = d.getUTCFullYear();
    const mo = d.getUTCMonth() + 1;

    if (!parsed.month.values.has(mo)) {
      cursorMs = Date.UTC(yr, mo, 1, 0, 0, 0, 0);
      continue;
    }

    const dom = d.getUTCDate();
    const dow = d.getUTCDay();
    if (!cronMatchesDay(parsed, dom, dow)) {
      cursorMs = Date.UTC(yr, mo - 1, dom + 1, 0, 0, 0, 0);
      continue;
    }

    const hr = d.getUTCHours();
    if (!parsed.hour.values.has(hr)) {
      cursorMs = Date.UTC(yr, mo - 1, dom, hr + 1, 0, 0, 0);
      continue;
    }

    const mn = d.getUTCMinutes();
    if (!parsed.minute.values.has(mn)) {
      cursorMs += 60000;
      continue;
    }

    results.push(d.toISOString());
    cursorMs += 60000;
  }

  return results;
}

// ============================================================================
// Built-In Presets (Cron Schedules & Ready-to-Use Node Graph DAGs)
// ============================================================================

/** Built-in 5-field cron schedule presets for `cronBuilder`, `describeCron`, and `getNextCronRuns`. */
export const CRON_PRESETS = {
  everyMinute: "* * * * *",
  every5Minutes: "*/5 * * * *",
  every15Minutes: "*/15 * * * *",
  hourly: "0 * * * *",
  dailyMidnight: "0 0 * * *",
  daily9am: "0 9 * * *",
  weekdays9am: "0 9 * * 1-5",
  weeklyMonday: "0 8 * * 1",
  monthlyFirst: "0 0 1 * *",
} as const;

/** Key union of built-in `CRON_PRESETS` schedule names. */
export type CronPresetName = keyof typeof CRON_PRESETS;

/**
 * Ready-to-use `nodeGraph` DAG preset factories.
 * Each factory returns fresh cloned `nodes` and `edges` arrays on every call so mutating one graph never pollutes another.
 */
export const NODE_GRAPH_PRESETS = {
  etlPipeline(): { nodes: NodeGraphNode[]; edges: NodeGraphEdge[] } {
    return {
      nodes: [
        {
          id: "ingest",
          title: "Ingest Stream",
          subtitle: "JSONL Reader",
          x: 22,
          y: 34,
          status: "success",
          badge: "120k/s",
          outputs: ["rows"],
        },
        {
          id: "guard",
          title: "Schema Guard",
          subtitle: "Strict Validator",
          x: 22,
          y: 210,
          status: "running",
          badge: "99.98%",
          inputs: ["rows"],
          outputs: ["clean", "deadletter"],
        },
        {
          id: "sink",
          title: "SQLite WAL Sink",
          subtitle: "/tmp/demo/metrics.db",
          x: 318,
          y: 34,
          status: "success",
          badge: "4ms",
          inputs: ["clean"],
        },
        {
          id: "dlq",
          title: "Dead-Letter Queue",
          subtitle: "Retry Buffer",
          x: 318,
          y: 210,
          status: "warning",
          badge: "2 queued",
          inputs: ["deadletter"],
        },
      ],
      edges: [
        {
          id: "e_ingest_guard",
          from: "ingest",
          fromPort: 0,
          to: "guard",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_guard_sink",
          from: "guard",
          fromPort: 0,
          to: "sink",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_guard_dlq",
          from: "guard",
          fromPort: 1,
          to: "dlq",
          toPort: 0,
        },
      ],
    };
  },
  aiRagAgent(): { nodes: NodeGraphNode[]; edges: NodeGraphEdge[] } {
    return {
      nodes: [
        {
          id: "query",
          title: "User Query",
          subtitle: "Prompt Normalizer",
          x: 22,
          y: 34,
          status: "success",
          badge: "2ms",
          outputs: ["embedding", "intent"],
        },
        {
          id: "retriever",
          title: "Vector Retriever",
          subtitle: "Top-K Cosine",
          x: 22,
          y: 210,
          status: "success",
          badge: "14ms",
          inputs: ["embedding"],
          outputs: ["chunks"],
        },
        {
          id: "router",
          title: "Tool Router",
          subtitle: "Function Dispatch",
          x: 318,
          y: 34,
          status: "running",
          badge: "2 tools",
          inputs: ["intent"],
          outputs: ["context"],
        },
        {
          id: "synth",
          title: "LLM Synthesizer",
          subtitle: "gemini-2.5-flash",
          x: 318,
          y: 210,
          status: "running",
          badge: "stream",
          inputs: ["chunks", "context"],
          outputs: ["answer"],
        },
      ],
      edges: [
        {
          id: "e_query_retriever",
          from: "query",
          fromPort: 0,
          to: "retriever",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_query_router",
          from: "query",
          fromPort: 1,
          to: "router",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_retriever_synth",
          from: "retriever",
          fromPort: 0,
          to: "synth",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_router_synth",
          from: "router",
          fromPort: 0,
          to: "synth",
          toPort: 1,
        },
      ],
    };
  },
  mediaTranscode(): { nodes: NodeGraphNode[]; edges: NodeGraphEdge[] } {
    return {
      nodes: [
        {
          id: "source",
          title: "Source Clip",
          subtitle: "/tmp/demo/input.mov",
          x: 22,
          y: 34,
          status: "success",
          badge: "4K 60fps",
          outputs: ["stream"],
        },
        {
          id: "demux",
          title: "FFmpeg Demux",
          subtitle: "Video + PCM Split",
          x: 22,
          y: 210,
          status: "success",
          badge: "8ms",
          inputs: ["stream"],
          outputs: ["video", "audio"],
        },
        {
          id: "encoder",
          title: "H.265 Encoder",
          subtitle: "CRF 22 · Main10",
          x: 318,
          y: 34,
          status: "running",
          badge: "142 fps",
          inputs: ["video"],
          outputs: ["mp4"],
        },
        {
          id: "thumb",
          title: "Waveform Thumb",
          subtitle: "Peak SVG Generator",
          x: 318,
          y: 210,
          status: "idle",
          badge: "ready",
          inputs: ["audio"],
          outputs: ["svg"],
        },
      ],
      edges: [
        {
          id: "e_source_demux",
          from: "source",
          fromPort: 0,
          to: "demux",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_demux_encoder",
          from: "demux",
          fromPort: 0,
          to: "encoder",
          toPort: 0,
          animated: true,
        },
        {
          id: "e_demux_thumb",
          from: "demux",
          fromPort: 1,
          to: "thumb",
          toPort: 0,
        },
      ],
    };
  },
} as const;

/** Key union of built-in `NODE_GRAPH_PRESETS` factory names. */
export type NodeGraphPresetName = keyof typeof NODE_GRAPH_PRESETS;

// ============================================================================
// Client CSS (String.raw — NO backticks, NO ${ }, NO closing style tag)
// ============================================================================

/** Client CSS stylesheet rules for all 7 Pack 1 AI & Power Developer components. */
export const PACK_AI_DEV_CSS: string = String.raw`
/* === Pack 1: AI & Power Developer Components === */
.sgu-aid-card{display:flex;flex-direction:column;height:100%;width:100%;background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0);border:1px solid var(--sg-hairline,var(--card-border,rgba(148,163,184,.24)));border-radius:var(--sg-radius-md,8px);overflow:hidden;box-shadow:inset 0 1px 0 var(--sg-specular-card,rgba(255,255,255,.05))}
.sgu-aid-pill{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;border-radius:999px;border:1px solid var(--sg-hairline,rgba(148,163,184,.28));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 6%,var(--input-bg,var(--card-bg,#1e293b)));color:var(--theme-fg,#e2e8f0);font-size:11.5px;font-weight:600;cursor:pointer;transition:background-color .14s ease,border-color .14s ease,color .14s ease;white-space:nowrap}
.sgu-aid-pill:hover{background:color-mix(in srgb,var(--accent,#38bdf8) 14%,var(--input-bg,transparent));border-color:color-mix(in srgb,var(--accent,#38bdf8) 48%,var(--sg-hairline,transparent))}
.sgu-aid-pill.sgu-on{background:color-mix(in srgb,var(--accent,#38bdf8) 20%,var(--input-bg,transparent));border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8);font-weight:700}
.sgu-aid-inp,.sgu-aid-sel{background:var(--input-bg,var(--card-bg,#1e293b));color:var(--theme-fg,#e2e8f0);border:1px solid var(--sg-hairline,rgba(148,163,184,.32));border-radius:var(--sg-radius-md,8px);padding:5px 9px;font-size:12.5px;font-family:inherit;outline:none;transition:border-color .14s ease,box-shadow .14s ease}
.sgu-aid-inp::placeholder{color:var(--theme-muted,#94a3b8);opacity:.8}
.sgu-aid-inp:focus,.sgu-aid-sel:focus{border-color:var(--accent,#38bdf8);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent,#38bdf8) 22%,transparent)}
.sgu-aid-pill:focus-visible,.sgu-aid-inp:focus-visible,.sgu-aid-sel:focus-visible,.sgu-ct-copy:focus-visible,.sgu-pc-send:focus-visible,.sgu-pc-attach:focus-visible,.sgu-pc-att-del:focus-visible,.sgu-pc-ta:focus-visible,.sgu-qb-btn:focus-visible,.sgu-ng:focus-visible,.sgu-ng-tb button:focus-visible,.sgu-ng-port:focus-visible,.sgu-hv-cell:focus-visible{outline:2px solid var(--sg-focus-ring,var(--accent,#38bdf8));outline-offset:2px}

/* 1. chatThread */
.sgu-ct-list{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:10px;scrollbar-width:thin}
.sgu-ct-empty{margin:auto;color:var(--theme-muted,#94a3b8);font-size:12.5px;text-align:center;padding:24px}
.sgu-ct-msg{display:flex;flex-direction:column;gap:4px;max-width:88%;padding:9px 12px;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.22));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 4%,var(--card-bg,#1e293b));align-self:flex-start;word-break:break-word}
.sgu-ct-msg.sgu-ct-user{align-self:flex-end;background:color-mix(in srgb,var(--accent,#38bdf8) 16%,var(--card-bg,#1e293b));border-color:color-mix(in srgb,var(--accent,#38bdf8) 42%,var(--sg-hairline,transparent))}
.sgu-ct-msg.sgu-ct-system{align-self:center;max-width:94%;font-size:12px;background:color-mix(in srgb,var(--warning,#f59e0b) 10%,var(--card-bg,#1e293b));border-color:color-mix(in srgb,var(--warning,#f59e0b) 36%,var(--sg-hairline,transparent))}
.sgu-ct-msg.sgu-ct-tool{align-self:flex-start;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;background:color-mix(in srgb,var(--success,#22c55e) 9%,var(--card-bg,#1e293b));border-color:color-mix(in srgb,var(--success,#22c55e) 35%,var(--sg-hairline,transparent))}
.sgu-ct-hdr{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:11px;color:var(--theme-muted,#94a3b8)}
.sgu-ct-role{font-weight:800;text-transform:uppercase;letter-spacing:.04em;color:var(--theme-fg,#e2e8f0)}
.sgu-ct-user .sgu-ct-role{color:var(--accent,#38bdf8)}
.sgu-ct-tool .sgu-ct-role{color:var(--success,#22c55e)}
.sgu-ct-system .sgu-ct-role{color:var(--warning,#f59e0b)}
.sgu-ct-meta{margin-left:auto;display:inline-flex;gap:6px;font-variant-numeric:tabular-nums}
.sgu-ct-badge{padding:1px 6px;border-radius:999px;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 8%,transparent);font-size:10.5px;font-weight:600}
.sgu-ct-think{margin:2px 0 4px;border:1px dashed var(--sg-hairline,rgba(148,163,184,.3));border-radius:6px;padding:4px 8px;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 3%,transparent);font-size:12px;color:var(--theme-muted,#94a3b8)}
.sgu-ct-think summary{cursor:pointer;font-weight:600;user-select:none}
.sgu-ct-think-body{margin-top:4px;white-space:pre-wrap;font-size:11.5px}
.sgu-ct-body{line-height:1.5;font-size:13px}
.sgu-ct-body p{margin:0 0 6px}.sgu-ct-body p:last-child{margin-bottom:0}
.sgu-ct-inline{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;padding:1px 5px;border-radius:4px;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 10%,var(--input-bg,transparent));border:1px solid var(--sg-hairline,rgba(148,163,184,.2))}
.sgu-ct-codeblock{margin:6px 0;border:1px solid var(--sg-hairline,rgba(148,163,184,.28));border-radius:6px;overflow:hidden;background:var(--input-bg,color-mix(in srgb,var(--card-bg,#0f172a) 85%,#000 15%))}
.sgu-ct-codehdr{display:flex;align-items:center;justify-content:space-between;padding:4px 8px;font-size:11px;color:var(--theme-muted,#94a3b8);border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.2));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 5%,transparent)}
.sgu-ct-copy{background:transparent;border:1px solid var(--sg-hairline,rgba(148,163,184,.3));color:var(--theme-fg,#e2e8f0);border-radius:4px;padding:2px 7px;font-size:11px;font-weight:600;cursor:pointer}
.sgu-ct-copy:hover{border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8)}
.sgu-ct-pre{margin:0;padding:8px 10px;overflow-x:auto;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;line-height:1.45;white-space:pre}
.sgu-ct-stream{display:flex;align-items:center;gap:7px;padding:6px 12px;border-top:1px solid var(--sg-hairline,rgba(148,163,184,.2));font-size:11.5px;color:var(--accent,#38bdf8);font-weight:600;background:color-mix(in srgb,var(--accent,#38bdf8) 7%,var(--card-bg,transparent))}
.sgu-ct-dot{width:7px;height:7px;border-radius:50%;background:var(--accent,#38bdf8);animation:sgu-aid-pulse 1.1s ease-in-out infinite}
@keyframes sgu-aid-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.82)}}

/* 2. promptComposer */
.sgu-pc{padding:8px 10px;gap:6px;background:var(--input-bg,var(--card-bg,#1e293b))}
.sgu-pc:focus-within{border-color:var(--accent,#38bdf8);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent,#38bdf8) 20%,transparent)}
.sgu-pc-atts{display:flex;flex-wrap:wrap;gap:5px;align-items:center}
.sgu-pc-att{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;font-size:11.5px;font-weight:600;background:color-mix(in srgb,var(--accent,#38bdf8) 14%,var(--card-bg,transparent));border:1px solid color-mix(in srgb,var(--accent,#38bdf8) 38%,var(--sg-hairline,transparent));color:var(--theme-fg,#e2e8f0)}
.sgu-pc-att small{color:var(--theme-muted,#94a3b8);font-weight:500}
.sgu-pc-att-del{background:transparent;border:0;color:inherit;cursor:pointer;font-size:11px;padding:0 2px;opacity:.72;line-height:1}
.sgu-pc-att-del:hover{opacity:1;color:var(--danger,#ef4444)}
.sgu-pc-ta{flex:1;width:100%;min-height:38px;max-height:160px;resize:none;border:0;outline:0;background:transparent;color:var(--theme-fg,#e2e8f0);font-family:inherit;font-size:13px;line-height:1.45;padding:2px 0}
.sgu-pc-ta::placeholder{color:var(--theme-muted,#94a3b8);opacity:.8}
.sgu-pc-bar{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding-top:4px;border-top:1px solid var(--sg-hairline,rgba(148,163,184,.18))}
.sgu-pc-attach{background:transparent;border:1px dashed var(--sg-hairline,rgba(148,163,184,.38));color:var(--theme-fg,#e2e8f0);border-radius:999px;height:26px;padding:0 10px;font-size:11.5px;font-weight:600;cursor:pointer}
.sgu-pc-attach:hover{border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8)}
.sgu-pc-model{height:26px;padding:0 8px;border-radius:999px;font-size:11.5px;font-weight:600}
.sgu-pc-est{margin-left:auto;font-size:11px;color:var(--theme-muted,#94a3b8);font-variant-numeric:tabular-nums}
.sgu-pc-send{height:28px;padding:0 13px;border-radius:999px;border:1px solid color-mix(in srgb,var(--accent,#38bdf8) 75%,#000 15%);background:var(--accent,#38bdf8);color:#fff;font-size:12px;font-weight:700;cursor:pointer;transition:filter .14s ease}
.sgu-pc-send:hover{filter:brightness(1.08)}
.sgu-pc-send.sgu-pc-stop{background:var(--danger,#ef4444);border-color:color-mix(in srgb,var(--danger,#ef4444) 75%,#000 15%)}

/* 3. logViewer */
.sgu-lv-tb{display:flex;align-items:center;gap:5px;flex-wrap:wrap;padding:6px 8px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.22));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 3%,var(--card-bg,transparent))}
.sgu-lv-search{flex:1;min-width:120px;height:26px;padding:0 8px;font-size:12px}
.sgu-lv-vp{flex:1;overflow:auto;position:relative;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;background:var(--input-bg,var(--card-bg,#0f172a));scrollbar-width:thin}
.sgu-lv-inner{position:relative;width:100%}
.sgu-lv-row{position:absolute;left:0;right:0;display:flex;align-items:center;gap:7px;padding:0 10px;border-bottom:1px solid color-mix(in srgb,var(--sg-hairline,rgba(148,163,184,.16)) 55%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.sgu-lv-row:hover{background:color-mix(in srgb,var(--accent,#38bdf8) 10%,transparent)}
.sgu-lv-row.sgu-lv-open{height:auto!important;min-height:26px;z-index:3;white-space:normal;align-items:flex-start;padding-top:4px;padding-bottom:6px;background:var(--card-bg,#1e293b);box-shadow:0 4px 12px rgba(0,0,0,.22)}
.sgu-lv-ts{color:var(--theme-muted,#94a3b8);font-size:11px;flex:0 0 auto}
.sgu-lv-lvl{font-size:10.5px;font-weight:800;padding:1px 5px;border-radius:4px;flex:0 0 auto;text-transform:uppercase}
.sgu-lv-debug{color:var(--theme-muted,#94a3b8);background:color-mix(in srgb,var(--theme-muted,#94a3b8) 16%,transparent)}
.sgu-lv-info{color:var(--accent,#38bdf8);background:color-mix(in srgb,var(--accent,#38bdf8) 16%,transparent)}
.sgu-lv-warn{color:var(--warning,#f59e0b);background:color-mix(in srgb,var(--warning,#f59e0b) 18%,transparent)}
.sgu-lv-error{color:var(--danger,#ef4444);background:color-mix(in srgb,var(--danger,#ef4444) 18%,transparent)}
.sgu-lv-msg{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.sgu-lv-open .sgu-lv-msg{overflow:visible;white-space:pre-wrap;word-break:break-word}
.sgu-lv-mark{background:color-mix(in srgb,var(--warning,#f59e0b) 42%,transparent);color:inherit;border-radius:2px;padding:0 1px}
.sgu-lv-meta{font-size:11px;flex:0 0 auto}
.sgu-lv-meta summary{cursor:pointer;color:var(--accent,#38bdf8);font-weight:600}
.sgu-lv-meta pre{margin:4px 0 0;padding:6px;border-radius:4px;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 6%,var(--card-bg,transparent));border:1px solid var(--sg-hairline,rgba(148,163,184,.22));max-height:140px;overflow:auto;white-space:pre-wrap}

/* 4. queryBuilder */
.sgu-qb-body{flex:1;overflow:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
.sgu-qb-group{display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.28));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 3%,var(--card-bg,transparent))}
.sgu-qb-ghdr{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.sgu-qb-rules{display:flex;flex-direction:column;gap:6px;padding-left:8px;border-left:2px solid color-mix(in srgb,var(--accent,#38bdf8) 38%,var(--sg-hairline,transparent))}
.sgu-qb-rule{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.sgu-qb-val{flex:1;min-width:100px}
.sgu-qb-btn{height:25px;padding:0 8px;border-radius:6px;border:1px solid var(--sg-hairline,rgba(148,163,184,.3));background:var(--input-bg,var(--card-bg,#1e293b));color:var(--theme-fg,#e2e8f0);font-size:11.5px;font-weight:600;cursor:pointer}
.sgu-qb-btn:hover{border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8)}
.sgu-qb-btn.sgu-on{background:color-mix(in srgb,var(--accent,#38bdf8) 20%,var(--input-bg,transparent));border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8);font-weight:700}
.sgu-qb-del{color:var(--theme-muted,#94a3b8)}.sgu-qb-del:hover{border-color:var(--danger,#ef4444);color:var(--danger,#ef4444)}
.sgu-qb-sql{padding:7px 10px;border-top:1px solid var(--sg-hairline,rgba(148,163,184,.22));background:var(--input-bg,color-mix(in srgb,var(--card-bg,#0f172a) 90%,#000 10%));font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.sgu-qb-sql-code{color:var(--accent,#38bdf8);word-break:break-all}
.sgu-qb-sql-params{color:var(--theme-muted,#94a3b8);font-size:11px}

/* 5. nodeGraph */
.sgu-ng{position:relative;flex:1;width:100%;height:100%;overflow:hidden;user-select:none;outline:none;background-color:var(--input-bg,var(--card-bg,#0f172a));background-image:radial-gradient(color-mix(in srgb,var(--theme-muted,#94a3b8) 28%,transparent) 1px,transparent 1px);background-size:18px 18px;cursor:grab}
.sgu-ng.sgu-ng-panning{cursor:grabbing}
.sgu-ng-stage{position:absolute;left:0;top:0;width:0;height:0;transform-origin:0 0}
.sgu-ng-svg{position:absolute;left:0;top:0;width:4000px;height:4000px;overflow:visible;pointer-events:none}
.sgu-ng-edge-hit{fill:none;stroke:transparent;stroke-width:14px;pointer-events:stroke;cursor:pointer}
.sgu-ng-edge{fill:none;stroke:color-mix(in srgb,var(--accent,#38bdf8) 72%,var(--theme-muted,#94a3b8));stroke-width:2.2px;pointer-events:none;transition:stroke .12s ease,stroke-width .12s ease}
.sgu-ng-edge-g.sgu-sel .sgu-ng-edge{stroke:var(--warning,#f59e0b);stroke-width:3.2px}
.sgu-ng-edge-anim{stroke-dasharray:7 5;animation:sgu-ng-dash .9s linear infinite}
.sgu-ng-wire{fill:none;stroke:var(--accent,#38bdf8);stroke-width:2px;stroke-dasharray:4 4;pointer-events:none}
@keyframes sgu-ng-dash{to{stroke-dashoffset:-24}}
.sgu-ng-node{position:absolute;width:188px;border-radius:var(--sg-radius-md,8px);background:var(--card-bg,#1e293b);border:1.5px solid var(--sg-hairline,rgba(148,163,184,.32));box-shadow:0 4px 14px rgba(0,0,0,.24);color:var(--theme-fg,#e2e8f0);cursor:move}
.sgu-ng-node.sgu-sel{border-color:var(--accent,#38bdf8);box-shadow:0 0 0 2px color-mix(in srgb,var(--accent,#38bdf8) 28%,transparent),0 6px 18px rgba(0,0,0,.3)}
.sgu-ng-nhdr{display:flex;align-items:center;gap:6px;padding:6px 9px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.2));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 4%,transparent);border-radius:7px 7px 0 0}
.sgu-ng-dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto;background:var(--theme-muted,#94a3b8)}
.sgu-ng-st-running .sgu-ng-dot{background:var(--accent,#38bdf8);animation:sgu-aid-pulse 1s ease-in-out infinite}
.sgu-ng-st-success .sgu-ng-dot{background:var(--success,#22c55e)}
.sgu-ng-st-warning .sgu-ng-dot{background:var(--warning,#f59e0b)}
.sgu-ng-st-error .sgu-ng-dot{background:var(--danger,#ef4444)}
.sgu-ng-title{font-weight:700;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1}
.sgu-ng-badge{font-size:10px;font-weight:700;padding:1px 5px;border-radius:999px;background:color-mix(in srgb,var(--accent,#38bdf8) 18%,transparent);color:var(--accent,#38bdf8)}
.sgu-ng-sub{padding:3px 9px 4px;font-size:11px;color:var(--theme-muted,#94a3b8);border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.14))}
.sgu-ng-ports{display:flex;justify-content:space-between;gap:8px;padding:6px 0}
.sgu-ng-pcol{display:flex;flex-direction:column;gap:4px;min-width:0}
.sgu-ng-prow{display:flex;align-items:center;gap:5px;height:20px;font-size:11px;padding:0 6px}
.sgu-ng-pcol-out .sgu-ng-prow{justify-content:flex-end}
.sgu-ng-port{width:11px;height:11px;border-radius:50%;border:2px solid var(--accent,#38bdf8);background:var(--card-bg,#1e293b);cursor:crosshair;padding:0;flex:0 0 auto;transition:transform .12s ease,background-color .12s ease}
.sgu-ng-port.sgu-ng-in{margin-left:-12px}
.sgu-ng-port.sgu-ng-out{margin-right:-12px}
.sgu-ng-port:hover,.sgu-ng-port.sgu-armed{background:var(--accent,#38bdf8);transform:scale(1.25)}
.sgu-ng-tb{position:absolute;right:8px;bottom:8px;display:flex;align-items:center;gap:4px;padding:4px 6px;border-radius:var(--sg-radius-md,8px);background:color-mix(in srgb,var(--card-bg,#1e293b) 92%,transparent);border:1px solid var(--sg-hairline,rgba(148,163,184,.3));z-index:5}
.sgu-ng-tb button{height:24px;min-width:26px;padding:0 7px;border-radius:5px;border:1px solid var(--sg-hairline,rgba(148,163,184,.25));background:var(--input-bg,var(--card-bg,#1e293b));color:var(--theme-fg,#e2e8f0);font-size:11.5px;font-weight:700;cursor:pointer}
.sgu-ng-tb button:hover{border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8)}
.sgu-ng-zlbl{font-size:11px;font-weight:600;color:var(--theme-muted,#94a3b8);padding:0 4px;font-variant-numeric:tabular-nums}

/* 6. cronBuilder */
.sgu-cb{padding:8px 10px;gap:7px;overflow-y:auto}
.sgu-cb-presets{display:flex;flex-wrap:wrap;gap:4px}
.sgu-cb-top{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.sgu-cb-raw{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-weight:700;width:150px}
.sgu-cb-desc{flex:1;min-width:160px;font-size:12px;font-weight:600;color:var(--accent,#38bdf8)}
.sgu-cb-desc.sgu-cb-err{color:var(--danger,#ef4444)}
.sgu-cb-grid{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
.sgu-cb-cell{display:flex;flex-direction:column;gap:2px}
.sgu-cb-cell label{font-size:10.5px;font-weight:700;color:var(--theme-muted,#94a3b8);text-transform:uppercase}
.sgu-cb-cell input{width:100%;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px;padding:4px 6px}
.sgu-cb-dows{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.sgu-cb-dows-lbl{font-size:11px;color:var(--theme-muted,#94a3b8);font-weight:600;margin-right:2px}
.sgu-cb-runs-wrap{display:flex;flex-direction:column;gap:3px;padding-top:4px;border-top:1px solid var(--sg-hairline,rgba(148,163,184,.2))}
.sgu-cb-runs-hdr{font-size:10.5px;font-weight:700;text-transform:uppercase;color:var(--theme-muted,#94a3b8)}
.sgu-cb-runs{margin:0;padding:0;list-style:none;display:flex;flex-wrap:wrap;gap:5px}
.sgu-cb-runs li{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;padding:2px 6px;border-radius:4px;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 6%,var(--input-bg,transparent));border:1px solid var(--sg-hairline,rgba(148,163,184,.2))}

/* 7. hexViewer */
.sgu-hv-tb{display:flex;align-items:center;gap:8px;padding:6px 8px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.22));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 3%,var(--card-bg,transparent))}
.sgu-hv-search{flex:1;height:26px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}
.sgu-hv-stat{font-size:11px;color:var(--theme-muted,#94a3b8);font-variant-numeric:tabular-nums}
.sgu-hv-hdr{display:flex;align-items:center;gap:8px;padding:3px 8px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.2));font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:700;color:var(--theme-muted,#94a3b8)}
.sgu-hv-vp{flex:1;overflow:auto;position:relative;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11.5px;background:var(--input-bg,var(--card-bg,#0f172a));scrollbar-width:thin}
.sgu-hv-inner{position:relative;width:100%}
.sgu-hv-row{position:absolute;left:0;right:0;height:22px;display:flex;align-items:center;gap:8px;padding:0 8px;white-space:nowrap}
.sgu-hv-off{width:62px;color:var(--theme-muted,#94a3b8);flex:0 0 auto;user-select:none}
.sgu-hv-hex{display:flex;gap:2px;flex:0 0 auto}
.sgu-hv-hex .sgu-hv-gap{margin-right:4px}
.sgu-hv-asc{display:flex;flex:0 0 auto;padding-left:6px;border-left:1px solid var(--sg-hairline,rgba(148,163,184,.2))}
.sgu-hv-cell{display:inline-flex;align-items:center;justify-content:center;border-radius:3px;cursor:pointer;padding:0 1px;line-height:18px}
.sgu-hv-byte{width:18px}
.sgu-hv-chr{width:8.5px;padding:0}
.sgu-hv-cell:hover{background:color-mix(in srgb,var(--accent,#38bdf8) 18%,transparent)}
.sgu-hv-cell.sgu-hv-match{background:color-mix(in srgb,var(--warning,#f59e0b) 32%,transparent);color:var(--theme-fg,#e2e8f0)}
.sgu-hv-cell.sgu-hv-sel{background:var(--accent,#38bdf8);color:#fff;font-weight:700}
.sgu-hv-insp{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;padding:6px 8px;border-top:1px solid var(--sg-hairline,rgba(148,163,184,.24));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 4%,var(--card-bg,transparent));font-size:11px}
.sgu-hv-ikv{display:flex;flex-direction:column;min-width:0}
.sgu-hv-ikv span{font-size:9.5px;font-weight:700;text-transform:uppercase;color:var(--theme-muted,#94a3b8)}
.sgu-hv-ikv code{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

@media (prefers-reduced-motion:reduce){
  .sgu-ct-dot,.sgu-ng-edge-anim,.sgu-ng-st-running .sgu-ng-dot{animation:none!important}
  .sgu-aid-pill,.sgu-aid-inp,.sgu-aid-sel,.sgu-pc-send,.sgu-ng-port,.sgu-ng-edge{transition-duration:.01ms!important}
}
`;

// ============================================================================
// Client JS (String.raw — NO backticks, NO ${ }, NO closing script tag)
// ============================================================================

/** Browser-safe IIFE registering all 7 Pack 1 components onto `window.SimpleUI.reg`. */
export const PACK_AI_DEV_JS: string = String.raw`
(function(){
var W = typeof window !== "undefined" ? window : null;
var U = W && W.SimpleUI;
if (!U || !U.reg) return;
var R = U.reg;
var BT = "\x60";
var FENCE = BT + BT + BT;

function E(tag, cls, text) {
  var e = document.createElement(tag);
  if (tag === "button") {
    e.type = "button";
    e.setAttribute("data-no-theme", "1");
  }
  if (cls) e.className = cls;
  if (text !== undefined && text !== null) e.textContent = String(text);
  return e;
}
function on(el, ev, fn) {
  el.addEventListener(ev, fn);
  return el;
}
function rootOf(el) {
  return el && el.closest ? el.closest("[id]") : null;
}
function emit(el, kind, val) {
  var r = rootOf(el);
  if (!r || !r.id) return;
  var fn = window["on_" + r.id + "_" + kind];
  if (typeof fn === "function") {
    try { fn(val); } catch (err) {}
  }
}
function nt(node) {
  if (!node || !node.querySelectorAll) return node;
  var bs = node.querySelectorAll("button");
  for (var i = 0; i < bs.length; i++) {
    bs[i].setAttribute("data-no-theme", "1");
    if (!bs[i].getAttribute("type")) bs[i].type = "button";
  }
  return node;
}
function copyClip(text) {
  var str = String(text === undefined || text === null ? "" : text);
  if (typeof window.__radClipboardWrite === "function") {
    try { return Promise.resolve(window.__radClipboardWrite(str)); } catch (e) {}
  }
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try { return navigator.clipboard.writeText(str).catch(function(){}); } catch (e) {}
  }
  try {
    var ta = E("textarea");
    ta.value = str;
    ta.style.cssText = "position:fixed;opacity:0;pointer-events:none";
    document.body.appendChild(ta);
    ta.select();
    if (document.execCommand) document.execCommand("copy");
    ta.remove();
  } catch (e) {}
  return Promise.resolve();
}
function pad2(n) { return (n < 10 ? "0" : "") + n; }
function hexByte(b) {
  var s = (b & 255).toString(16).toUpperCase();
  return s.length < 2 ? "0" + s : s;
}
function hexOff(n) {
  var s = Math.max(0, n >>> 0).toString(16).toUpperCase();
  while (s.length < 8) s = "0" + s;
  return s;
}

/* --- Safe DOM Markdown Renderer for chatThread (Zero innerHTML / Zero XSS) --- */
var INLINE_MD_RE = new RegExp("(\\x60[^\\x60]+\\x60|\\*\\*[^*]+\\*\\*|\\*[^*\\n]+\\*)", "g");
function appendInlineMd(host, lineText) {
  var last = 0;
  INLINE_MD_RE.lastIndex = 0;
  var m;
  while ((m = INLINE_MD_RE.exec(lineText)) !== null) {
    if (m.index > last) {
      host.appendChild(document.createTextNode(lineText.slice(last, m.index)));
    }
    var tok = m[0];
    if (tok.charAt(0) === BT) {
      host.appendChild(E("code", "sgu-ct-inline", tok.slice(1, -1)));
    } else if (tok.slice(0, 2) === "**") {
      host.appendChild(E("strong", "", tok.slice(2, -2)));
    } else {
      host.appendChild(E("em", "", tok.slice(1, -1)));
    }
    last = m.index + tok.length;
  }
  if (last < lineText.length) {
    host.appendChild(document.createTextNode(lineText.slice(last)));
  }
}

function renderMarkdownBlock(container, rawText, onCopyCode) {
  container.textContent = "";
  var src = String(rawText === undefined || rawText === null ? "" : rawText);
  var pos = 0;
  while (pos < src.length) {
    var fStart = src.indexOf(FENCE, pos);
    if (fStart < 0) {
      renderProseChunk(container, src.slice(pos));
      break;
    }
    if (fStart > pos) {
      renderProseChunk(container, src.slice(pos, fStart));
    }
    var afterOpen = fStart + 3;
    var nl = src.indexOf("\n", afterOpen);
    var lang = "";
    var codeStart = afterOpen;
    if (nl >= 0) {
      lang = src.slice(afterOpen, nl).trim();
      codeStart = nl + 1;
    } else {
      lang = src.slice(afterOpen).trim();
      codeStart = src.length;
    }
    var fEnd = src.indexOf(FENCE, codeStart);
    var codeBody = "";
    if (fEnd < 0) {
      codeBody = src.slice(codeStart);
      pos = src.length;
    } else {
      codeBody = src.slice(codeStart, fEnd);
      if (codeBody.slice(-1) === "\n") codeBody = codeBody.slice(0, -1);
      pos = fEnd + 3;
    }
    (function(langLabel, codeStr) {
      var blk = E("div", "sgu-ct-codeblock");
      var hdr = E("div", "sgu-ct-codehdr");
      hdr.appendChild(E("span", "sgu-ct-codelang", langLabel || "code"));
      var cpBtn = E("button", "sgu-ct-copy", "Copy");
      on(cpBtn, "click", function() {
        copyClip(codeStr);
        cpBtn.textContent = "Copied!";
        setTimeout(function() { cpBtn.textContent = "Copy"; }, 1200);
        if (onCopyCode) onCopyCode(codeStr, langLabel);
      });
      hdr.appendChild(cpBtn);
      blk.appendChild(hdr);
      var pre = E("pre", "sgu-ct-pre");
      pre.appendChild(E("code", "", codeStr));
      blk.appendChild(pre);
      container.appendChild(blk);
    })(lang, codeBody);
  }
}

function renderProseChunk(container, chunk) {
  var trimmed = chunk.replace(/^\n+|\n+$/g, "");
  if (!trimmed) return;
  var paras = trimmed.split(/\n{2,}/);
  for (var p = 0; p < paras.length; p++) {
    var pEl = E("p");
    var lines = paras[p].split("\n");
    for (var l = 0; l < lines.length; l++) {
      if (l > 0) pEl.appendChild(E("br"));
      appendInlineMd(pEl, lines[l]);
    }
    container.appendChild(pEl);
  }
}

/* ==========================================================================
 * 1. chatThread
 * ========================================================================== */
R.chatThread = function(el, c) {
  var wrap = E("div", "sgu-aid-card sgu-ct");
  var list = E("div", "sgu-ct-list");
  var streamBar = E("div", "sgu-ct-stream");
  streamBar.appendChild(E("span", "sgu-ct-dot"));
  streamBar.appendChild(E("span", "sgu-ct-stream-txt", "Generating response..."));
  wrap.appendChild(list);
  wrap.appendChild(streamBar);
  el.appendChild(wrap);

  function normMsg(m) {
    if (!m || typeof m !== "object") {
      return { role: "user", content: String(m === undefined ? "" : m) };
    }
    var role = m.role === "assistant" || m.role === "system" || m.role === "tool" ? m.role : "user";
    var out = { role: role, content: String(m.content === undefined || m.content === null ? "" : m.content) };
    if (m.id !== undefined) out.id = String(m.id);
    if (m.thinking !== undefined && m.thinking !== null && m.thinking !== "") out.thinking = String(m.thinking);
    if (m.model !== undefined && m.model !== null && m.model !== "") out.model = String(m.model);
    if (m.tokens !== undefined && m.tokens !== null) out.tokens = Number(m.tokens);
    if (m.latencyMs !== undefined && m.latencyMs !== null) out.latencyMs = Number(m.latencyMs);
    if (m.timestamp !== undefined && m.timestamp !== null && m.timestamp !== "") out.timestamp = String(m.timestamp);
    return out;
  }

  function cloneMsg(m) {
    var cp = { role: m.role, content: m.content };
    if (m.id !== undefined) cp.id = m.id;
    if (m.thinking !== undefined) cp.thinking = m.thinking;
    if (m.model !== undefined) cp.model = m.model;
    if (m.tokens !== undefined) cp.tokens = m.tokens;
    if (m.latencyMs !== undefined) cp.latencyMs = m.latencyMs;
    if (m.timestamp !== undefined) cp.timestamp = m.timestamp;
    return cp;
  }

  var messages = (c.messages || []).map(normMsg);
  var streaming = !!c.streaming;
  var activeStreamIdx = -1;

  function applyMeta(target, meta) {
    if (!meta || typeof meta !== "object") return;
    if (meta.thinking !== undefined) target.thinking = String(meta.thinking);
    if (meta.model !== undefined) target.model = String(meta.model);
    if (meta.tokens !== undefined) target.tokens = Number(meta.tokens);
    if (meta.latencyMs !== undefined) target.latencyMs = Number(meta.latencyMs);
    if (meta.timestamp !== undefined) target.timestamp = String(meta.timestamp);
  }

  function buildMsgNode(m, idx) {
    var item = E("div", "sgu-ct-msg sgu-ct-" + m.role);
    item.setAttribute("data-role", m.role);
    var hdr = E("div", "sgu-ct-hdr");
    hdr.appendChild(E("span", "sgu-ct-role", m.role));
    if (m.model) hdr.appendChild(E("span", "sgu-ct-badge sgu-ct-model", m.model));
    var metaSpan = E("span", "sgu-ct-meta");
    if (m.tokens !== undefined && !isNaN(m.tokens)) metaSpan.appendChild(E("span", "sgu-ct-tokens", m.tokens + " tok"));
    if (m.latencyMs !== undefined && !isNaN(m.latencyMs)) metaSpan.appendChild(E("span", "sgu-ct-lat", m.latencyMs + "ms"));
    if (m.timestamp) metaSpan.appendChild(E("span", "sgu-ct-ts", m.timestamp));
    if (metaSpan.childNodes.length) hdr.appendChild(metaSpan);
    item.appendChild(hdr);

    if (m.thinking) {
      var det = E("details", "sgu-ct-think");
      det.appendChild(E("summary", "", "Thinking"));
      det.appendChild(E("div", "sgu-ct-think-body", m.thinking));
      item.appendChild(det);
    }

    var body = E("div", "sgu-ct-body");
    renderMarkdownBlock(body, m.content, function(code, lang) {
      emit(el, "click", { action: "copyCode", code: code, language: lang, index: idx });
    });
    item.appendChild(body);
    return item;
  }

  function scrollBottom() {
    if (c.autoScroll !== false) {
      list.scrollTop = list.scrollHeight;
    }
  }

  function draw() {
    list.textContent = "";
    if (!messages.length) {
      list.appendChild(E("div", "sgu-ct-empty", c.emptyText || "No messages yet."));
    } else {
      for (var i = 0; i < messages.length; i++) {
        list.appendChild(buildMsgNode(messages[i], i));
      }
    }
    streamBar.style.display = streaming ? "flex" : "none";
    nt(wrap);
    scrollBottom();
  }

  draw();

  return {
    appendMessage: function(msg) {
      var nm = normMsg(msg);
      messages.push(nm);
      if (messages.length === 1) draw();
      else {
        list.appendChild(buildMsgNode(nm, messages.length - 1));
        nt(wrap);
        scrollBottom();
      }
      return cloneMsg(nm);
    },
    appendStreamChunk: function(delta, meta) {
      streaming = true;
      var chunkStr = String(delta === undefined || delta === null ? "" : delta);
      if (activeStreamIdx < 0 || activeStreamIdx >= messages.length) {
        var sm = normMsg({ role: "assistant", content: chunkStr });
        applyMeta(sm, meta);
        messages.push(sm);
        activeStreamIdx = messages.length - 1;
      } else {
        messages[activeStreamIdx].content += chunkStr;
        applyMeta(messages[activeStreamIdx], meta);
      }
      draw();
    },
    finishStream: function(meta) {
      var idx = activeStreamIdx >= 0 && activeStreamIdx < messages.length ? activeStreamIdx : (messages.length - 1);
      if (idx >= 0 && messages[idx] && messages[idx].role === "assistant") {
        applyMeta(messages[idx], meta);
      }
      activeStreamIdx = -1;
      streaming = false;
      draw();
      emit(el, "change", messages.map(cloneMsg));
    },
    setMessages: function(msgs) {
      messages = (msgs || []).map(normMsg);
      activeStreamIdx = -1;
      draw();
    },
    getMessages: function() {
      return messages.map(cloneMsg);
    },
    clear: function() {
      messages = [];
      activeStreamIdx = -1;
      streaming = false;
      draw();
    }
  };
};

/* ==========================================================================
 * 2. promptComposer
 * ========================================================================== */
R.promptComposer = function(el, c) {
  var wrap = E("div", "sgu-aid-card sgu-pc");
  var attBar = E("div", "sgu-pc-atts");
  var ta = E("textarea", "sgu-pc-ta");
  ta.placeholder = c.placeholder || "Ask anything... (Enter to send, Shift+Enter for newline)";
  ta.value = c.value !== undefined && c.value !== null ? String(c.value) : "";
  ta.rows = 1;

  var bar = E("div", "sgu-pc-bar");
  var attachBtn = E("button", "sgu-pc-attach", "+ Attach");
  var modelSel = E("select", "sgu-aid-sel sgu-pc-model");
  var estBadge = E("span", "sgu-pc-est");
  var sendBtn = E("button", "sgu-pc-send");

  var rawModels = Array.isArray(c.models) && c.models.length ? c.models : ["gpt-4o", "claude-3.7-sonnet", "gemini-2.5-pro"];
  var models = rawModels.map(function(m) {
    if (m && typeof m === "object") {
      var val = m.value !== undefined ? String(m.value) : String(m.label || "");
      return { label: m.label !== undefined ? String(m.label) : val, value: val };
    }
    return { label: String(m), value: String(m) };
  });
  var curModel = c.model !== undefined && c.model !== null ? String(c.model) : (models[0] ? models[0].value : "");
  if (curModel && !models.some(function(m) { return m.value === curModel; })) {
    models.unshift({ label: curModel, value: curModel });
  }
  models.forEach(function(m) {
    var opt = E("option", "", m.label);
    opt.value = m.value;
    if (m.value === curModel) opt.selected = true;
    modelSel.appendChild(opt);
  });

  function normAtt(a) {
    if (!a || typeof a !== "object") return { name: String(a || "file") };
    var o = { name: String(a.name || "attachment") };
    if (a.id !== undefined) o.id = String(a.id);
    if (a.size !== undefined) o.size = a.size;
    if (a.type !== undefined) o.type = String(a.type);
    return o;
  }
  function cloneAtts() {
    return atts.map(function(a) {
      var cp = { name: a.name };
      if (a.id !== undefined) cp.id = a.id;
      if (a.size !== undefined) cp.size = a.size;
      if (a.type !== undefined) cp.type = a.type;
      return cp;
    });
  }

  var atts = (c.attachments || []).map(normAtt);
  var generating = !!c.generating;

  function fmtSize(sz) {
    if (sz === undefined || sz === null || sz === "") return "";
    if (typeof sz === "number") {
      return sz >= 1024 ? (sz / 1024).toFixed(1) + " KB" : sz + " B";
    }
    return String(sz);
  }

  function renderAtts() {
    attBar.textContent = "";
    attBar.style.display = atts.length ? "flex" : "none";
    atts.forEach(function(a, idx) {
      var chip = E("span", "sgu-pc-att");
      chip.appendChild(E("span", "sgu-pc-att-name", a.name));
      var sz = fmtSize(a.size);
      if (sz) chip.appendChild(E("small", "", sz));
      var del = E("button", "sgu-pc-att-del", "\u2715");
      del.title = "Remove " + a.name;
      on(del, "click", function() {
        atts.splice(idx, 1);
        renderAtts();
      });
      chip.appendChild(del);
      attBar.appendChild(chip);
    });
    nt(attBar);
  }

  function updateEstAndGrow() {
    var txt = ta.value || "";
    var chars = txt.length;
    var toks = chars ? Math.max(1, Math.ceil(chars / 4)) : 0;
    estBadge.textContent = "~" + toks + " tok \u00B7 " + chars + " chars";
    var lines = txt.split("\n").length;
    ta.style.height = "auto";
    var sh = ta.scrollHeight || (lines * 20 + 16);
    ta.style.height = Math.min(160, Math.max(38, sh)) + "px";
  }

  function syncGenBtn() {
    sendBtn.classList.toggle("sgu-pc-stop", generating);
    sendBtn.textContent = generating ? "\u25A0 Stop" : "\u27A4 Send";
  }

  function payload(action) {
    return {
      action: action,
      text: ta.value,
      model: curModel,
      attachments: cloneAtts()
    };
  }

  function triggerSubmit() {
    var p = payload("submit");
    if (c.clearOnSubmit) {
      ta.value = "";
      updateEstAndGrow();
    }
    emit(el, "click", p);
  }

  on(ta, "input", function() {
    updateEstAndGrow();
    emit(el, "change", ta.value);
  });

  on(ta, "keydown", function(e) {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      if (!generating) triggerSubmit();
    }
  });

  on(modelSel, "change", function() {
    curModel = modelSel.value;
  });

  on(attachBtn, "click", function() {
    emit(el, "click", payload("attach"));
  });

  on(sendBtn, "click", function() {
    if (generating) {
      emit(el, "click", payload("stop"));
    } else {
      triggerSubmit();
    }
  });

  bar.appendChild(attachBtn);
  bar.appendChild(modelSel);
  bar.appendChild(estBadge);
  bar.appendChild(sendBtn);

  wrap.appendChild(attBar);
  wrap.appendChild(ta);
  wrap.appendChild(bar);
  el.appendChild(wrap);

  renderAtts();
  updateEstAndGrow();
  syncGenBtn();
  nt(wrap);

  return {
    setGenerating: function(v) {
      generating = !!v;
      syncGenBtn();
    },
    isGenerating: function() {
      return generating;
    },
    setValue: function(txt) {
      ta.value = txt === undefined || txt === null ? "" : String(txt);
      updateEstAndGrow();
    },
    getValue: function() {
      return ta.value;
    },
    addAttachment: function(att) {
      atts.push(normAtt(att));
      renderAtts();
    },
    clearAttachments: function() {
      atts = [];
      renderAtts();
    },
    focus: function() {
      ta.focus();
    }
  };
};

/* ==========================================================================
 * 3. logViewer
 * ========================================================================== */
R.logViewer = function(el, c) {
  var wrap = E("div", "sgu-aid-card sgu-lv");
  var tb = E("div", "sgu-lv-tb");
  var vp = E("div", "sgu-lv-vp");
  var inner = E("div", "sgu-lv-inner");
  vp.appendChild(inner);

  var ih = Number(c.itemHeight) > 0 ? Number(c.itemHeight) : 26;
  var maxEntries = Number(c.maxEntries) > 0 ? Number(c.maxEntries) : 0;
  var follow = c.followTail !== false;
  var curLevel = String(c.level || "all").toLowerCase();
  if (["all", "debug", "info", "warn", "error"].indexOf(curLevel) < 0) curLevel = "all";
  var searchQuery = c.search ? String(c.search) : "";
  var seqId = 1;
  var entries = [];
  var view = [];
  var openMeta = {};
  var counts = { all: 0, debug: 0, info: 0, warn: 0, error: 0 };

  var pills = {};
  var pillDefs = ["all", "debug", "info", "warn", "error"];
  pillDefs.forEach(function(lvl) {
    var b = E("button", "sgu-aid-pill sgu-lv-pill" + (curLevel === lvl ? " sgu-on" : ""));
    b.setAttribute("data-level", lvl.toUpperCase());
    on(b, "click", function() {
      setLevelInternal(lvl, true);
    });
    pills[lvl] = b;
    tb.appendChild(b);
  });

  var searchInp = E("input", "sgu-aid-inp sgu-lv-search");
  searchInp.placeholder = "Filter substring or /regex/i...";
  searchInp.value = searchQuery;
  tb.appendChild(searchInp);

  var followBtn = E("button", "sgu-aid-pill sgu-lv-follow" + (follow ? " sgu-on" : ""), "Follow Tail");
  var copyBtn = E("button", "sgu-aid-pill sgu-lv-copy", "Copy");
  var clearBtn = E("button", "sgu-aid-pill sgu-lv-clear", "Clear");
  tb.appendChild(followBtn);
  tb.appendChild(copyBtn);
  tb.appendChild(clearBtn);

  wrap.appendChild(tb);
  wrap.appendChild(vp);
  el.appendChild(wrap);

  var STR_TS_RE = /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?|\d{2}:\d{2}:\d{2}(?:\.\d+)?)\]?\s+/;
  var STR_LVL_RE = /\b(ERROR|FATAL|ERR|WARN|WARNING|DEBUG|TRACE|INFO)\b/i;

  function normLevel(raw) {
    var s = String(raw || "").toLowerCase();
    if (s === "error" || s === "fatal" || s === "err") return "error";
    if (s === "warn" || s === "warning") return "warn";
    if (s === "debug" || s === "trace") return "debug";
    return "info";
  }

  function parseLogEntry(raw) {
    if (typeof raw === "string") {
      var rest = raw;
      var ts = "";
      var tm = STR_TS_RE.exec(rest);
      if (tm) {
        ts = tm[1];
        rest = rest.slice(tm[0].length);
      }
      var lm = STR_LVL_RE.exec(rest);
      var lvl = lm ? normLevel(lm[1]) : "info";
      return { _id: seqId++, timestamp: ts, level: lvl, message: rest, meta: undefined };
    }
    if (raw && typeof raw === "object") {
      return {
        _id: seqId++,
        timestamp: raw.timestamp ? String(raw.timestamp) : "",
        level: raw.level ? normLevel(raw.level) : "info",
        message: String(raw.message !== undefined ? raw.message : (raw.text !== undefined ? raw.text : "")),
        source: raw.source ? String(raw.source) : "",
        meta: raw.meta
      };
    }
    return { _id: seqId++, timestamp: "", level: "info", message: String(raw), meta: undefined };
  }

  function compileMatcher(q) {
    if (!q) return null;
    if (q.length >= 2 && q.charAt(0) === "/") {
      var lastSlash = q.lastIndexOf("/");
      if (lastSlash > 0) {
        var pat = q.slice(1, lastSlash);
        var flags = q.slice(lastSlash + 1);
        if (/^[gimsuy]*$/.test(flags)) {
          try {
            var gFlags = flags.indexOf("g") >= 0 ? flags : flags + "g";
            var testRe = new RegExp(pat, flags.replace(/g/g, ""));
            return { kind: "regex", testRe: testRe, hlPat: pat, hlFlags: gFlags };
          } catch (e) {}
        }
      }
    }
    return { kind: "sub", needle: q.toLowerCase(), len: q.length };
  }

  var matcher = compileMatcher(searchQuery);

  function entryMatches(e) {
    if (curLevel !== "all" && e.level !== curLevel) return false;
    if (!matcher) return true;
    var hay = e.source ? (e.source + " " + e.message) : e.message;
    if (matcher.kind === "regex") {
      return matcher.testRe.test(hay);
    }
    return hay.toLowerCase().indexOf(matcher.needle) >= 0;
  }

  function updatePillLabels() {
    pillDefs.forEach(function(lvl) {
      var b = pills[lvl];
      b.textContent = lvl.toUpperCase() + " (" + counts[lvl] + ")";
      b.classList.toggle("sgu-on", curLevel === lvl);
    });
  }

  function rebuildView() {
    if (curLevel === "all" && !matcher) {
      view = entries;
    } else {
      view = [];
      for (var i = 0; i < entries.length; i++) {
        if (entryMatches(entries[i])) view.push(entries[i]);
      }
    }
    updatePillLabels();
    paint();
  }

  function renderHighlightedMsg(host, text) {
    if (!matcher || !text) {
      host.textContent = text;
      return;
    }
    if (matcher.kind === "sub") {
      var low = text.toLowerCase();
      var n = matcher.needle;
      var pos = 0;
      var idx;
      while ((idx = low.indexOf(n, pos)) >= 0) {
        if (idx > pos) host.appendChild(document.createTextNode(text.slice(pos, idx)));
        host.appendChild(E("mark", "sgu-lv-mark", text.slice(idx, idx + matcher.len)));
        pos = idx + matcher.len;
        if (!matcher.len) break;
      }
      if (pos < text.length) host.appendChild(document.createTextNode(text.slice(pos)));
      return;
    }
    var re = new RegExp(matcher.hlPat, matcher.hlFlags);
    var last = 0;
    var m;
    var guard = 0;
    while ((m = re.exec(text)) !== null && guard++ < 500) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      if (m.index > last) host.appendChild(document.createTextNode(text.slice(last, m.index)));
      host.appendChild(E("mark", "sgu-lv-mark", m[0]));
      last = m.index + m[0].length;
    }
    if (last < text.length) host.appendChild(document.createTextNode(text.slice(last)));
  }

  function paint() {
    inner.style.height = (view.length * ih) + "px";
    if (follow && vp.scrollHeight > vp.clientHeight) {
      vp.scrollTop = view.length * ih;
    }
    var top = vp.scrollTop || 0;
    var vh = vp.clientHeight || 260;
    var start = Math.max(0, Math.floor(top / ih) - 5);
    var end = Math.min(view.length, Math.ceil((top + vh) / ih) + 5);
    inner.textContent = "";
    for (var i = start; i < end; i++) {
      (function(rowIdx) {
        var e = view[rowIdx];
        var isOpen = !!openMeta[e._id];
        var row = E("div", "sgu-lv-row" + (isOpen ? " sgu-lv-open" : ""));
        row.style.top = (rowIdx * ih) + "px";
        row.style.height = ih + "px";
        if (e.timestamp) row.appendChild(E("span", "sgu-lv-ts", e.timestamp));
        row.appendChild(E("span", "sgu-lv-lvl sgu-lv-" + e.level, e.level.toUpperCase()));
        var msgSpan = E("span", "sgu-lv-msg");
        renderHighlightedMsg(msgSpan, e.source ? "[" + e.source + "] " + e.message : e.message);
        row.appendChild(msgSpan);

        if (e.meta !== undefined && e.meta !== null) {
          var det = E("details", "sgu-lv-meta");
          if (isOpen) det.open = true;
          det.appendChild(E("summary", "", "meta"));
          var jsonStr = "";
          try { jsonStr = JSON.stringify(e.meta, null, 2); } catch (err) { jsonStr = String(e.meta); }
          det.appendChild(E("pre", "", jsonStr));
          on(det, "toggle", function() {
            openMeta[e._id] = det.open;
            row.classList.toggle("sgu-lv-open", det.open);
          });
          row.appendChild(det);
        }

        on(row, "click", function(ev) {
          if (ev.target && ev.target.closest && ev.target.closest("details")) return;
          emit(el, "click", { timestamp: e.timestamp, level: e.level, message: e.message, meta: e.meta });
        });
        inner.appendChild(row);
      })(i);
    }
  }

  function resetAll(rawList) {
    entries = [];
    counts = { all: 0, debug: 0, info: 0, warn: 0, error: 0 };
    openMeta = {};
    var arr = rawList || [];
    for (var i = 0; i < arr.length; i++) {
      var parsed = parseLogEntry(arr[i]);
      entries.push(parsed);
      counts.all++;
      counts[parsed.level] = (counts[parsed.level] || 0) + 1;
    }
    if (maxEntries > 0 && entries.length > maxEntries) {
      var drop = entries.splice(0, entries.length - maxEntries);
      for (var d = 0; d < drop.length; d++) {
        counts.all--;
        counts[drop[d].level]--;
      }
    }
    rebuildView();
  }

  function appendMany(rawList) {
    if (!rawList || !rawList.length) return;
    var filteredMode = !(curLevel === "all" && !matcher);
    for (var i = 0; i < rawList.length; i++) {
      var parsed = parseLogEntry(rawList[i]);
      entries.push(parsed);
      counts.all++;
      counts[parsed.level] = (counts[parsed.level] || 0) + 1;
      if (filteredMode && entryMatches(parsed)) {
        view.push(parsed);
      }
    }
    if (maxEntries > 0 && entries.length > maxEntries) {
      var drop = entries.splice(0, entries.length - maxEntries);
      for (var d = 0; d < drop.length; d++) {
        counts.all--;
        counts[drop[d].level]--;
      }
      rebuildView();
      return;
    }
    if (!filteredMode) view = entries;
    updatePillLabels();
    paint();
  }

  function setLevelInternal(lvl, shouldEmit) {
    var nl = String(lvl || "all").toLowerCase();
    if (nl === "warning") nl = "warn";
    if (["all", "debug", "info", "warn", "error"].indexOf(nl) < 0) nl = "all";
    curLevel = nl;
    rebuildView();
    if (shouldEmit) emit(el, "change", { level: curLevel, search: searchQuery, visibleCount: view.length });
  }

  function setSearchInternal(q, shouldEmit) {
    searchQuery = String(q === undefined || q === null ? "" : q);
    if (searchInp.value !== searchQuery) searchInp.value = searchQuery;
    matcher = compileMatcher(searchQuery);
    rebuildView();
    if (shouldEmit) emit(el, "change", { level: curLevel, search: searchQuery, visibleCount: view.length });
  }

  on(vp, "scroll", function() {
    paint();
  });

  on(searchInp, "input", function() {
    setSearchInternal(searchInp.value, true);
  });

  on(followBtn, "click", function() {
    follow = !follow;
    followBtn.classList.toggle("sgu-on", follow);
    if (follow) paint();
  });

  on(copyBtn, "click", function() {
    var lines = view.map(function(e) {
      return (e.timestamp ? e.timestamp + " " : "") + "[" + e.level.toUpperCase() + "] " + e.message;
    }).join("\n");
    copyClip(lines);
    copyBtn.textContent = "Copied!";
    setTimeout(function() { copyBtn.textContent = "Copy"; }, 1100);
    emit(el, "click", { action: "copy", text: lines, count: view.length });
  });

  on(clearBtn, "click", function() {
    resetAll([]);
    emit(el, "change", { level: curLevel, search: searchQuery, visibleCount: 0 });
  });

  resetAll(c.logs || c.entries || []);
  nt(wrap);

  return {
    appendLog: function(entry) { appendMany([entry]); },
    appendLogs: function(list) { appendMany(list || []); },
    setLogs: function(list) { resetAll(list || []); },
    clear: function() { resetAll([]); },
    setLevel: function(lvl) { setLevelInternal(lvl, false); },
    setSearch: function(q) { setSearchInternal(q, false); },
    getVisibleCount: function() { return view.length; }
  };
};

/* ==========================================================================
 * 4. queryBuilder
 * ========================================================================== */
var QB_OPS = [
  ["equals", "= equals"],
  ["notEquals", "!= not equals"],
  ["contains", "contains"],
  ["notContains", "not contains"],
  ["startsWith", "starts with"],
  ["endsWith", "ends with"],
  ["gt", "> greater than"],
  ["gte", ">= greater or equal"],
  ["lt", "< less than"],
  ["lte", "<= less or equal"],
  ["isEmpty", "is empty"],
  ["isNotEmpty", "is not empty"]
];

function quoteIdentJs(raw, dialect) {
  var clean = String(raw || "").replace(/\0/g, "").trim() || "column";
  function q1(seg) {
    if (dialect === "mysql") return BT + seg.split(BT).join(BT + BT) + BT;
    return '"' + seg.replace(/"/g, '""') + '"';
  }
  if (/^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)+$/.test(clean)) {
    return clean.split(".").map(q1).join(".");
  }
  return q1(clean);
}

function compileSqlJs(group, dialect) {
  var d = dialect || "sqlite";
  var params = [];
  function ph(v) {
    params.push(v);
    return d === "postgres" ? "$" + params.length : "?";
  }
  var lk = d === "postgres" ? "ILIKE" : "LIKE";

  function ruleSql(r) {
    var col = quoteIdentJs(r.field, d);
    var op = r.operator || "equals";
    var v = r.value === undefined || r.value === null ? "" : r.value;
    if (op === "isEmpty") return "(" + col + " IS NULL OR " + col + " = '')";
    if (op === "isNotEmpty") return "(" + col + " IS NOT NULL AND " + col + " != '')";
    if (op === "equals") return col + " = " + ph(v);
    if (op === "notEquals") return col + " != " + ph(v);
    if (op === "gt") return col + " > " + ph(v);
    if (op === "gte") return col + " >= " + ph(v);
    if (op === "lt") return col + " < " + ph(v);
    if (op === "lte") return col + " <= " + ph(v);
    if (op === "contains") return col + " " + lk + " " + ph("%" + String(v) + "%");
    if (op === "notContains") return col + " NOT " + lk + " " + ph("%" + String(v) + "%");
    if (op === "startsWith") return col + " " + lk + " " + ph(String(v) + "%");
    if (op === "endsWith") return col + " " + lk + " " + ph("%" + String(v));
    return col + " = " + ph(v);
  }

  function groupSql(g, isRoot) {
    if (!g || !Array.isArray(g.rules) || !g.rules.length) return isRoot ? "1 = 1" : "";
    var comb = String(g.combinator).toUpperCase() === "OR" ? "OR" : "AND";
    var parts = [];
    for (var i = 0; i < g.rules.length; i++) {
      var it = g.rules[i];
      if (it && Array.isArray(it.rules)) {
        var sub = groupSql(it, false);
        if (sub) parts.push(sub);
      } else if (it) {
        parts.push(ruleSql(it));
      }
    }
    if (!parts.length) return isRoot ? "1 = 1" : "";
    if (parts.length === 1) return parts[0];
    var j = parts.join(" " + comb + " ");
    return isRoot ? j : "(" + j + ")";
  }

  var w = groupSql(group, true);
  return { where: w, sql: "WHERE " + w, params: params };
}

R.queryBuilder = function(el, c) {
  var wrap = E("div", "sgu-aid-card sgu-qb");
  var body = E("div", "sgu-qb-body");
  var sqlBar = E("div", "sgu-qb-sql");
  var sqlCode = E("span", "sgu-qb-sql-code");
  var sqlParams = E("span", "sgu-qb-sql-params");
  sqlBar.appendChild(sqlCode);
  sqlBar.appendChild(sqlParams);
  wrap.appendChild(body);
  if (c.showSqlPreview !== false) wrap.appendChild(sqlBar);
  el.appendChild(wrap);

  var dialect = c.dialect || "sqlite";
  var rawFields = Array.isArray(c.fields) && c.fields.length ? c.fields : ["name", "status", "age"];
  var fields = rawFields.map(function(f) {
    if (typeof f === "string") return { name: f, label: f, type: "string" };
    return {
      name: String(f.name || "field"),
      label: String(f.label || f.name || "field"),
      type: f.type || "string",
      options: f.options,
      placeholder: f.placeholder
    };
  });

  function fieldSpecOf(name) {
    for (var i = 0; i < fields.length; i++) {
      if (fields[i].name === name) return fields[i];
    }
    return fields[0] || { name: name || "field", label: name || "field", type: "string" };
  }

  function defaultRule() {
    var f0 = fields[0] || { name: "field", type: "string" };
    return { field: f0.name, operator: "equals", value: f0.type === "number" ? 0 : "" };
  }

  function normGroup(g) {
    if (!g || typeof g !== "object") {
      return { combinator: "AND", rules: [defaultRule()] };
    }
    var comb = String(g.combinator || "AND").toUpperCase() === "OR" ? "OR" : "AND";
    var rules = Array.isArray(g.rules) ? g.rules.map(function(it) {
      if (it && Array.isArray(it.rules)) return normGroup(it);
      return {
        field: String((it && it.field) || (fields[0] ? fields[0].name : "field")),
        operator: (it && it.operator) || "equals",
        value: it && it.value !== undefined ? it.value : ""
      };
    }) : [];
    return { combinator: comb, rules: rules };
  }

  function cloneGroup(g) {
    return {
      combinator: g.combinator,
      rules: g.rules.map(function(it) {
        if (it && Array.isArray(it.rules)) return cloneGroup(it);
        var r = { field: it.field, operator: it.operator };
        if (it.operator !== "isEmpty" && it.operator !== "isNotEmpty") {
          r.value = it.value;
        }
        return r;
      })
    };
  }

  var rootGroup = normGroup(c.value || c.group || { combinator: "AND", rules: [defaultRule()] });

  function updateFooterAndEmit(shouldEmit) {
    var compiled = compileSqlJs(rootGroup, dialect);
    sqlCode.textContent = compiled.sql;
    sqlParams.textContent = "params: " + JSON.stringify(compiled.params);
    if (shouldEmit) {
      emit(el, "change", {
        group: cloneGroup(rootGroup),
        sql: compiled.sql,
        params: compiled.params
      });
    }
  }

  function renderGroup(grp, parentGrp, idxInParent) {
    var gBox = E("div", "sgu-qb-group");
    var hdr = E("div", "sgu-qb-ghdr");

    var andBtn = E("button", "sgu-qb-btn sgu-qb-and" + (grp.combinator === "AND" ? " sgu-on" : ""), "AND");
    var orBtn = E("button", "sgu-qb-btn sgu-qb-or" + (grp.combinator === "OR" ? " sgu-on" : ""), "OR");
    on(andBtn, "click", function() {
      if (grp.combinator !== "AND") {
        grp.combinator = "AND";
        redraw(true);
      }
    });
    on(orBtn, "click", function() {
      if (grp.combinator !== "OR") {
        grp.combinator = "OR";
        redraw(true);
      }
    });
    hdr.appendChild(andBtn);
    hdr.appendChild(orBtn);

    var addRuleBtn = E("button", "sgu-qb-btn sgu-qb-add-rule", "+ Rule");
    on(addRuleBtn, "click", function() {
      grp.rules.push(defaultRule());
      redraw(true);
    });
    hdr.appendChild(addRuleBtn);

    var addGrpBtn = E("button", "sgu-qb-btn sgu-qb-add-group", "+ Group");
    on(addGrpBtn, "click", function() {
      grp.rules.push({ combinator: "AND", rules: [defaultRule()] });
      redraw(true);
    });
    hdr.appendChild(addGrpBtn);

    if (parentGrp) {
      var delGrpBtn = E("button", "sgu-qb-btn sgu-qb-del sgu-qb-del-group", "\u2715");
      delGrpBtn.title = "Remove group";
      on(delGrpBtn, "click", function() {
        parentGrp.rules.splice(idxInParent, 1);
        redraw(true);
      });
      hdr.appendChild(delGrpBtn);
    }

    gBox.appendChild(hdr);

    var listEl = E("div", "sgu-qb-rules");
    grp.rules.forEach(function(item, rIdx) {
      if (item && Array.isArray(item.rules)) {
        listEl.appendChild(renderGroup(item, grp, rIdx));
        return;
      }
      var row = E("div", "sgu-qb-rule");
      var fSel = E("select", "sgu-aid-sel sgu-qb-field");
      var known = false;
      fields.forEach(function(f) {
        var o = E("option", "", f.label);
        o.value = f.name;
        if (f.name === item.field) { o.selected = true; known = true; }
        fSel.appendChild(o);
      });
      if (!known && item.field) {
        var customOpt = E("option", "", item.field);
        customOpt.value = item.field;
        customOpt.selected = true;
        fSel.appendChild(customOpt);
      }
      on(fSel, "change", function() {
        item.field = fSel.value;
        redraw(true);
      });
      row.appendChild(fSel);

      var opSel = E("select", "sgu-aid-sel sgu-qb-op");
      QB_OPS.forEach(function(pair) {
        var o = E("option", "", pair[1]);
        o.value = pair[0];
        if (pair[0] === item.operator) o.selected = true;
        opSel.appendChild(o);
      });
      on(opSel, "change", function() {
        item.operator = opSel.value;
        redraw(true);
      });
      row.appendChild(opSel);

      if (item.operator !== "isEmpty" && item.operator !== "isNotEmpty") {
        var fSpec = fieldSpecOf(item.field);
        if (fSpec.options && fSpec.options.length) {
          var vSel = E("select", "sgu-aid-sel sgu-qb-val");
          fSpec.options.forEach(function(optRaw) {
            var ov = typeof optRaw === "object" ? optRaw.value : optRaw;
            var ol = typeof optRaw === "object" ? optRaw.label : optRaw;
            var oo = E("option", "", ol);
            oo.value = String(ov);
            if (String(item.value) === String(ov)) oo.selected = true;
            vSel.appendChild(oo);
          });
          on(vSel, "change", function() {
            item.value = vSel.value;
            updateFooterAndEmit(true);
          });
          row.appendChild(vSel);
        } else {
          var vInp = E("input", "sgu-aid-inp sgu-qb-val");
          vInp.type = fSpec.type === "number" ? "number" : (fSpec.type === "date" ? "date" : "text");
          vInp.placeholder = fSpec.placeholder || "Value...";
          vInp.value = item.value === undefined || item.value === null ? "" : String(item.value);
          on(vInp, "input", function() {
            if (fSpec.type === "number") {
              var n = Number(vInp.value);
              item.value = vInp.value === "" || isNaN(n) ? vInp.value : n;
            } else {
              item.value = vInp.value;
            }
            updateFooterAndEmit(true);
          });
          row.appendChild(vInp);
        }
      }

      var delBtn = E("button", "sgu-qb-btn sgu-qb-del sgu-qb-del-rule", "\u2715");
      delBtn.title = "Remove rule";
      on(delBtn, "click", function() {
        grp.rules.splice(rIdx, 1);
        redraw(true);
      });
      row.appendChild(delBtn);
      listEl.appendChild(row);
    });

    gBox.appendChild(listEl);
    return gBox;
  }

  function redraw(shouldEmit) {
    body.textContent = "";
    body.appendChild(renderGroup(rootGroup, null, -1));
    nt(wrap);
    updateFooterAndEmit(shouldEmit);
  }

  redraw(false);

  return {
    getValue: function() {
      return cloneGroup(rootGroup);
    },
    setValue: function(grp) {
      rootGroup = normGroup(grp);
      redraw(false);
    },
    toSql: function(dl) {
      return compileSqlJs(rootGroup, dl || dialect);
    }
  };
};

/* ==========================================================================
 * 5. nodeGraph
 * ========================================================================== */
var NG_W = 188;
var NG_HDR = 34;
var NG_SUB = 22;
var NG_PROW = 24;
var ngSeq = 0;

R.nodeGraph = function(el, c) {
  var rootHost = rootOf(el);
  var cleanRootId = (rootHost && rootHost.id) ? String(rootHost.id).replace(/[^A-Za-z0-9_-]/g, "_") : "";
  var markerId = cleanRootId ? (cleanRootId + "_arrow") : ("sgu_ng_" + (++ngSeq) + "_arrow");
  if (cleanRootId && typeof document !== "undefined" && document.getElementById(markerId)) {
    markerId = cleanRootId + "_" + (++ngSeq) + "_arrow";
  }

  var wrap = E("div", "sgu-aid-card");
  var canvas = E("div", "sgu-ng");
  canvas.tabIndex = 0;
  var stage = E("div", "sgu-ng-stage");
  var svgNS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(svgNS, "svg");
  svg.setAttribute("class", "sgu-ng-svg");
  var nodeLayer = E("div", "sgu-ng-nodes");
  stage.appendChild(svg);
  stage.appendChild(nodeLayer);
  canvas.appendChild(stage);

  var tb = E("div", "sgu-ng-tb");
  var fitBtn = E("button", "sgu-ng-fit", "Fit");
  var resetBtn = E("button", "sgu-ng-reset", "100%");
  var zOutBtn = E("button", "sgu-ng-zout", "-");
  var zLbl = E("span", "sgu-ng-zlbl", "100%");
  var zInBtn = E("button", "sgu-ng-zin", "+");
  var delEdgeBtn = E("button", "sgu-ng-del-edge", "\u2715 Edge");
  delEdgeBtn.style.display = "none";
  tb.appendChild(fitBtn);
  tb.appendChild(resetBtn);
  tb.appendChild(zOutBtn);
  tb.appendChild(zLbl);
  tb.appendChild(zInBtn);
  tb.appendChild(delEdgeBtn);
  canvas.appendChild(tb);
  wrap.appendChild(canvas);
  el.appendChild(wrap);

  var zoom = Number(c.zoom) > 0 ? Number(c.zoom) : 1;
  var panX = Number(c.panX) || 0;
  var panY = Number(c.panY) || 0;
  var readOnly = !!c.readOnly;
  var selectedNodeId = null;
  var selectedEdgeIdx = -1;
  var armedPort = null;
  var dragWire = null;

  function normPort(p, idx, prefix) {
    if (p && typeof p === "object") {
      var lbl = String(p.label !== undefined ? p.label : (p.id || (prefix + idx)));
      return { id: String(p.id !== undefined ? p.id : lbl), label: lbl };
    }
    var s = String(p !== undefined ? p : (prefix + idx));
    return { id: s, label: s };
  }

  function normNode(n, idx) {
    var st = n.status || "idle";
    if (["idle", "running", "success", "warning", "error"].indexOf(st) < 0) st = "idle";
    return {
      id: String(n.id !== undefined ? n.id : ("n" + idx)),
      title: String(n.title || n.id || ("Node " + (idx + 1))),
      subtitle: n.subtitle ? String(n.subtitle) : "",
      x: Number(n.x) || 0,
      y: Number(n.y) || 0,
      status: st,
      badge: n.badge !== undefined && n.badge !== null ? String(n.badge) : "",
      inputs: (n.inputs || []).map(function(p, i) { return normPort(p, i, "in"); }),
      outputs: (n.outputs || []).map(function(p, i) { return normPort(p, i, "out"); })
    };
  }

  function normEdge(e, idx) {
    return {
      id: String(e.id !== undefined ? e.id : ("e" + idx + "_" + Date.now())),
      from: String(e.from),
      fromPort: e.fromPort !== undefined ? e.fromPort : 0,
      to: String(e.to),
      toPort: e.toPort !== undefined ? e.toPort : 0,
      animated: e.animated !== undefined ? !!e.animated : !!c.animated,
      label: e.label ? String(e.label) : ""
    };
  }

  function cloneGraph() {
    return {
      nodes: nodes.map(function(n) {
        var o = {
          id: n.id,
          title: n.title,
          x: Math.round(n.x),
          y: Math.round(n.y),
          status: n.status,
          inputs: n.inputs.map(function(p) { return p.label; }),
          outputs: n.outputs.map(function(p) { return p.label; })
        };
        if (n.subtitle) o.subtitle = n.subtitle;
        if (n.badge) o.badge = n.badge;
        return o;
      }),
      edges: edges.map(function(e) {
        var o = { id: e.id, from: e.from, fromPort: e.fromPort, to: e.to, toPort: e.toPort, animated: !!e.animated };
        if (e.label) o.label = e.label;
        return o;
      })
    };
  }

  var nodes = (c.nodes || []).map(normNode);
  var edges = (c.edges || []).map(normEdge);

  function findNode(id) {
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i].id === id) return nodes[i];
    }
    return null;
  }

  function resolvePortIndex(ports, portRef) {
    if (!ports || !ports.length) return 0;
    if (typeof portRef === "number") {
      return Math.max(0, Math.min(ports.length - 1, portRef));
    }
    var s = String(portRef);
    for (var i = 0; i < ports.length; i++) {
      if (ports[i].id === s || ports[i].label === s) return i;
    }
    var num = Number(s);
    if (!isNaN(num) && num >= 0 && num < ports.length) return num;
    return 0;
  }

  function portCoords(node, dir, portRef) {
    var topBase = node.y + NG_HDR + (node.subtitle ? NG_SUB : 0) + 16;
    var list = dir === "out" ? node.outputs : node.inputs;
    var idx = resolvePortIndex(list, portRef);
    var py = topBase + idx * NG_PROW;
    var px = dir === "out" ? (node.x + NG_W) : node.x;
    return { x: px, y: py };
  }

  function bezierPath(x1, y1, x2, y2) {
    var dx = Math.max(48, Math.abs(x2 - x1) * 0.5);
    return "M " + x1 + " " + y1 + " C " + (x1 + dx) + " " + y1 + ", " + (x2 - dx) + " " + y2 + ", " + x2 + " " + y2;
  }

  function applyTransform() {
    zoom = Math.max(0.25, Math.min(2.5, zoom));
    stage.style.transform = "translate(" + Math.round(panX) + "px," + Math.round(panY) + "px) scale(" + zoom.toFixed(3) + ")";
    zLbl.textContent = Math.round(zoom * 100) + "%";
  }

  function appendArrowDefs() {
    var defs = document.createElementNS(svgNS, "defs");
    var marker = document.createElementNS(svgNS, "marker");
    marker.setAttribute("id", markerId);
    marker.setAttribute("viewBox", "0 0 10 10");
    marker.setAttribute("refX", "8");
    marker.setAttribute("refY", "5");
    marker.setAttribute("markerWidth", "6");
    marker.setAttribute("markerHeight", "6");
    marker.setAttribute("orient", "auto-start-reverse");
    var mPath = document.createElementNS(svgNS, "path");
    mPath.setAttribute("d", "M 0 1.5 L 8.5 5 L 0 8.5 z");
    mPath.setAttribute("fill", "var(--accent, var(--rad-accent, #6366f1))");
    mPath.setAttribute("opacity", "0.85");
    marker.appendChild(mPath);
    defs.appendChild(marker);
    svg.appendChild(defs);
  }

  function drawEdges() {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    appendArrowDefs();
    delEdgeBtn.style.display = selectedEdgeIdx >= 0 && !readOnly ? "" : "none";
    edges.forEach(function(ed, idx) {
      var src = findNode(ed.from);
      var dst = findNode(ed.to);
      if (!src || !dst) return;
      var p1 = portCoords(src, "out", ed.fromPort);
      var p2 = portCoords(dst, "in", ed.toPort);
      var d = bezierPath(p1.x, p1.y, p2.x, p2.y);

      var g = document.createElementNS(svgNS, "g");
      g.setAttribute("class", "sgu-ng-edge-g" + (selectedEdgeIdx === idx ? " sgu-sel" : ""));
      g.setAttribute("data-edge-idx", String(idx));

      var hit = document.createElementNS(svgNS, "path");
      hit.setAttribute("class", "sgu-ng-edge-hit");
      hit.setAttribute("d", d);

      var vis = document.createElementNS(svgNS, "path");
      vis.setAttribute("class", "sgu-ng-edge" + (ed.animated ? " sgu-ng-edge-anim" : ""));
      vis.setAttribute("d", d);
      vis.setAttribute("marker-end", "url(#" + markerId + ")");

      on(hit, "click", function(ev) {
        ev.stopPropagation();
        selectedEdgeIdx = idx;
        selectedNodeId = null;
        canvas.focus();
        drawNodes();
        drawEdges();
        emit(el, "click", { kind: "edge", item: cloneGraph().edges[idx] });
      });

      g.appendChild(hit);
      g.appendChild(vis);
      svg.appendChild(g);
    });
    if (dragWire) svg.appendChild(dragWire);
  }

  function tryConnect(fromNodeId, fromPortIdx, toNodeId, toPortIdx) {
    if (readOnly || !fromNodeId || !toNodeId || fromNodeId === toNodeId) return false;
    var exists = edges.some(function(e) {
      return e.from === fromNodeId && String(e.fromPort) === String(fromPortIdx) && e.to === toNodeId && String(e.toPort) === String(toPortIdx);
    });
    if (exists) return false;
    edges.push({
      id: "e_" + fromNodeId + "_" + fromPortIdx + "_" + toNodeId + "_" + toPortIdx,
      from: fromNodeId,
      fromPort: fromPortIdx,
      to: toNodeId,
      toPort: toPortIdx,
      animated: !!c.animated
    });
    armedPort = null;
    drawNodes();
    drawEdges();
    emit(el, "change", cloneGraph());
    return true;
  }

  function drawNodes() {
    nodeLayer.textContent = "";
    nodes.forEach(function(nd) {
      var card = E("div", "sgu-ng-node sgu-ng-st-" + nd.status + (selectedNodeId === nd.id ? " sgu-sel" : ""));
      card.setAttribute("data-node-id", nd.id);
      card.style.left = nd.x + "px";
      card.style.top = nd.y + "px";

      var hdr = E("div", "sgu-ng-nhdr");
      hdr.appendChild(E("span", "sgu-ng-dot"));
      hdr.appendChild(E("span", "sgu-ng-title", nd.title));
      if (nd.badge) hdr.appendChild(E("span", "sgu-ng-badge", nd.badge));
      card.appendChild(hdr);

      if (nd.subtitle) {
        card.appendChild(E("div", "sgu-ng-sub", nd.subtitle));
      }

      var portsWrap = E("div", "sgu-ng-ports");
      var inCol = E("div", "sgu-ng-pcol sgu-ng-pcol-in");
      var outCol = E("div", "sgu-ng-pcol sgu-ng-pcol-out");

      nd.inputs.forEach(function(p, pIdx) {
        var row = E("div", "sgu-ng-prow");
        var sock = E("button", "sgu-ng-port sgu-ng-port-dot sgu-ng-in");
        sock.setAttribute("data-node", nd.id);
        sock.setAttribute("data-port", String(pIdx));
        sock.setAttribute("data-dir", "in");
        sock.title = p.label + " (input)";
        on(sock, "mousedown", function(ev) { ev.stopPropagation(); });
        on(sock, "mouseup", function(ev) {
          ev.stopPropagation();
          if (armedPort && armedPort.dir === "out") {
            if (dragWire) { dragWire = null; }
            tryConnect(armedPort.nodeId, armedPort.portIdx, nd.id, pIdx);
          }
        });
        on(sock, "click", function(ev) {
          ev.stopPropagation();
          if (armedPort && armedPort.dir === "out") {
            tryConnect(armedPort.nodeId, armedPort.portIdx, nd.id, pIdx);
          }
        });
        row.appendChild(sock);
        row.appendChild(E("span", "", p.label));
        inCol.appendChild(row);
      });

      nd.outputs.forEach(function(p, pIdx) {
        var row = E("div", "sgu-ng-prow");
        row.appendChild(E("span", "", p.label));
        var isArmed = armedPort && armedPort.nodeId === nd.id && armedPort.portIdx === pIdx;
        var sock = E("button", "sgu-ng-port sgu-ng-port-dot sgu-ng-out" + (isArmed ? " sgu-armed" : ""));
        sock.setAttribute("data-node", nd.id);
        sock.setAttribute("data-port", String(pIdx));
        sock.setAttribute("data-dir", "out");
        sock.title = p.label + " (output)";
        on(sock, "mousedown", function(ev) {
          ev.stopPropagation();
          if (readOnly) return;
          armedPort = { nodeId: nd.id, portIdx: pIdx, dir: "out", dragging: true };
          var startPt = portCoords(nd, "out", pIdx);
          dragWire = document.createElementNS(svgNS, "path");
          dragWire.setAttribute("class", "sgu-ng-wire");
          dragWire.setAttribute("d", bezierPath(startPt.x, startPt.y, startPt.x + 12, startPt.y));
          dragWire.setAttribute("marker-end", "url(#" + markerId + ")");
          svg.appendChild(dragWire);
        });
        on(sock, "click", function(ev) {
          ev.stopPropagation();
          if (readOnly) return;
          armedPort = { nodeId: nd.id, portIdx: pIdx, dir: "out", dragging: false };
          drawNodes();
        });
        row.appendChild(sock);
        outCol.appendChild(row);
      });

      portsWrap.appendChild(inCol);
      portsWrap.appendChild(outCol);
      card.appendChild(portsWrap);

      on(card, "mousedown", function(ev) {
        if (ev.target && ev.target.closest && ev.target.closest(".sgu-ng-port")) return;
        ev.stopPropagation();
        selectedNodeId = nd.id;
        selectedEdgeIdx = -1;
        delEdgeBtn.style.display = "none";
        var startX = ev.clientX;
        var startY = ev.clientY;
        var origX = nd.x;
        var origY = nd.y;
        var moved = false;

        function onMove(me) {
          if (readOnly) return;
          var dx = (me.clientX - startX) / zoom;
          var dy = (me.clientY - startY) / zoom;
          if (Math.abs(dx) > 1 || Math.abs(dy) > 1) moved = true;
          nd.x = Math.round(origX + dx);
          nd.y = Math.round(origY + dy);
          card.style.left = nd.x + "px";
          card.style.top = nd.y + "px";
          drawEdges();
        }
        function onUp() {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
          drawNodes();
          drawEdges();
          if (moved) {
            emit(el, "change", cloneGraph());
          } else {
            var snap = cloneGraph().nodes.filter(function(x) { return x.id === nd.id; })[0];
            emit(el, "click", { kind: "node", item: snap });
          }
        }
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      });

      nodeLayer.appendChild(card);
    });
    nt(nodeLayer);
  }

  on(window, "mousemove", function(ev) {
    if (!dragWire || !armedPort || !armedPort.dragging) return;
    var src = findNode(armedPort.nodeId);
    if (!src) return;
    var p1 = portCoords(src, "out", armedPort.portIdx);
    var rect = canvas.getBoundingClientRect();
    var gx = (ev.clientX - rect.left - panX) / zoom;
    var gy = (ev.clientY - rect.top - panY) / zoom;
    dragWire.setAttribute("d", bezierPath(p1.x, p1.y, gx, gy));
  });

  on(window, "mouseup", function() {
    if (dragWire) {
      dragWire = null;
      if (armedPort) armedPort.dragging = false;
      drawEdges();
    }
  });

  on(canvas, "mousedown", function(ev) {
    if (ev.target && ev.target.closest && (ev.target.closest(".sgu-ng-node") || ev.target.closest(".sgu-ng-tb") || ev.target.closest(".sgu-ng-edge-g"))) return;
    selectedNodeId = null;
    selectedEdgeIdx = -1;
    armedPort = null;
    drawNodes();
    drawEdges();
    canvas.classList.add("sgu-ng-panning");
    var sx = ev.clientX;
    var sy = ev.clientY;
    var ox = panX;
    var oy = panY;
    function onPan(me) {
      panX = ox + (me.clientX - sx);
      panY = oy + (me.clientY - sy);
      applyTransform();
    }
    function onEnd() {
      canvas.classList.remove("sgu-ng-panning");
      window.removeEventListener("mousemove", onPan);
      window.removeEventListener("mouseup", onEnd);
    }
    window.addEventListener("mousemove", onPan);
    window.addEventListener("mouseup", onEnd);
  });

  on(canvas, "wheel", function(ev) {
    ev.preventDefault();
    var factor = ev.deltaY < 0 ? 1.1 : 0.9;
    zoom = Math.max(0.25, Math.min(2.5, zoom * factor));
    applyTransform();
  });

  function deleteSelectedEdge() {
    if (readOnly || selectedEdgeIdx < 0 || selectedEdgeIdx >= edges.length) return;
    edges.splice(selectedEdgeIdx, 1);
    selectedEdgeIdx = -1;
    drawEdges();
    emit(el, "change", cloneGraph());
  }

  on(canvas, "keydown", function(ev) {
    if (ev.key === "Delete" || ev.key === "Backspace") {
      if (selectedEdgeIdx >= 0) {
        ev.preventDefault();
        deleteSelectedEdge();
      }
    } else if (ev.key === "Escape") {
      armedPort = null;
      selectedEdgeIdx = -1;
      drawNodes();
      drawEdges();
    }
  });

  on(delEdgeBtn, "click", function(ev) {
    ev.stopPropagation();
    deleteSelectedEdge();
  });

  function fitView() {
    if (!nodes.length) {
      zoom = 1;
      panX = 0;
      panY = 0;
      applyTransform();
      return;
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach(function(n) {
      var rows = Math.max(n.inputs.length, n.outputs.length, 1);
      var nh = NG_HDR + (n.subtitle ? NG_SUB : 0) + 16 + rows * NG_PROW;
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + NG_W > maxX) maxX = n.x + NG_W;
      if (n.y + nh > maxY) maxY = n.y + nh;
    });
    var cw = canvas.clientWidth || Number(c.width) || 640;
    var ch = canvas.clientHeight || Number(c.height) || 380;
    var bw = Math.max(120, maxX - minX + 60);
    var bh = Math.max(100, maxY - minY + 60);
    zoom = Math.max(0.25, Math.min(1.5, Math.min(cw / bw, ch / bh)));
    panX = (cw - (maxX - minX) * zoom) / 2 - minX * zoom;
    panY = (ch - (maxY - minY) * zoom) / 2 - minY * zoom;
    applyTransform();
  }

  on(fitBtn, "click", function() { fitView(); });
  on(resetBtn, "click", function() { zoom = 1; panX = 0; panY = 0; applyTransform(); });
  on(zInBtn, "click", function() { zoom = Math.min(2.5, zoom + 0.15); applyTransform(); });
  on(zOutBtn, "click", function() { zoom = Math.max(0.25, zoom - 0.15); applyTransform(); });

  applyTransform();
  drawNodes();
  drawEdges();
  nt(wrap);

  return {
    setNodes: function(list) {
      nodes = (list || []).map(normNode);
      selectedNodeId = null;
      drawNodes();
      drawEdges();
    },
    setEdges: function(list) {
      edges = (list || []).map(normEdge);
      selectedEdgeIdx = -1;
      drawEdges();
    },
    setNodeStatus: function(id, status, badge) {
      var nd = findNode(String(id));
      if (!nd) return;
      if (["idle", "running", "success", "warning", "error"].indexOf(status) >= 0) {
        nd.status = status;
      }
      if (badge !== undefined) nd.badge = badge === null ? "" : String(badge);
      drawNodes();
    },
    fitView: fitView,
    getGraph: cloneGraph
  };
};

/* ==========================================================================
 * 6. cronBuilder
 * ========================================================================== */
var CB_PRESETS = [
  ["Every minute", "* * * * *"],
  ["Every 5m", "*/5 * * * *"],
  ["Every 15m", "*/15 * * * *"],
  ["Hourly", "0 * * * *"],
  ["Daily 03:00", "0 3 * * *"],
  ["Weekdays 09:00", "0 9 * * 1-5"],
  ["Weekly Sun", "0 0 * * 0"],
  ["Monthly 1st", "0 0 1 * *"]
];
var CB_MONTHS = ["", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
var CB_DOWS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
var CB_DOW_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
var CB_MONTH_MAP = { JAN:1, FEB:2, MAR:3, APR:4, MAY:5, JUN:6, JUL:7, AUG:8, SEP:9, OCT:10, NOV:11, DEC:12 };
var CB_DOW_MAP = { SUN:0, MON:1, TUE:2, WED:3, THU:4, FRI:5, SAT:6 };

function parseCronFieldJs(raw, min, max, aliases, isDow) {
  var s = String(raw || "").trim();
  if (!s) return null;
  var set = {};
  var i;
  if (s === "*") {
    for (i = min; i <= max; i++) set[i] = true;
    return { raw: s, wild: true, set: set };
  }
  var parts = s.split(",");
  function tokVal(t, mx, map7) {
    var u = t.trim().toUpperCase();
    if (!u) return null;
    if (aliases && aliases[u] !== undefined) return aliases[u];
    if (!/^\d+$/.test(u)) return null;
    var v = Number(u);
    if (map7 && v === 7) v = 0;
    if (v < min || v > mx) return null;
    return v;
  }
  for (var p = 0; p < parts.length; p++) {
    var seg = parts[p];
    if (!seg) return null;
    var sp = seg.split("/");
    if (sp.length > 2) return null;
    var step = 1;
    if (sp.length === 2) {
      if (!/^\d+$/.test(sp[1])) return null;
      step = Number(sp[1]);
      if (step <= 0) return null;
    }
    var rng = sp[0];
    var a = min, b = max;
    if (rng === "*") {
      a = min; b = max;
    } else if (rng.indexOf("-") >= 0) {
      var bds = rng.split("-");
      if (bds.length !== 2) return null;
      var va = tokVal(bds[0], max, false);
      var vb = tokVal(bds[1], isDow ? 7 : max, false);
      if (va === null || vb === null) return null;
      if (isDow && vb === 7 && va > 0) {
        for (i = va; i <= 7; i += step) set[i === 7 ? 0 : i] = true;
        continue;
      }
      if (isDow && vb === 7) vb = 0;
      if (va > vb || vb > max) return null;
      a = va; b = vb;
    } else {
      var vs = tokVal(rng, max, isDow);
      if (vs === null) return null;
      if (sp.length === 2) { a = vs; b = max; }
      else { set[vs] = true; continue; }
    }
    for (i = a; i <= b; i += step) set[isDow && i === 7 ? 0 : i] = true;
  }
  if (!Object.keys(set).length) return null;
  return { raw: s, wild: false, set: set };
}

function parseCronJs(expr) {
  var t = String(expr || "").trim();
  var macros = { "@yearly":"0 0 1 1 *", "@annually":"0 0 1 1 *", "@monthly":"0 0 1 * *", "@weekly":"0 0 * * 0", "@daily":"0 0 * * *", "@midnight":"0 0 * * *", "@hourly":"0 * * * *" };
  if (macros[t.toLowerCase()]) t = macros[t.toLowerCase()];
  var ps = t.split(/\s+/);
  if (ps.length !== 5) return null;
  var mn = parseCronFieldJs(ps[0], 0, 59, null, false);
  var hr = parseCronFieldJs(ps[1], 0, 23, null, false);
  var dm = parseCronFieldJs(ps[2], 1, 31, null, false);
  var mo = parseCronFieldJs(ps[3], 1, 12, CB_MONTH_MAP, false);
  var dw = parseCronFieldJs(ps[4], 0, 6, CB_DOW_MAP, true);
  if (!mn || !hr || !dm || !mo || !dw) return null;
  return { parts: ps, mn: mn, hr: hr, dm: dm, mo: mo, dw: dw };
}

function sortedKeys(setObj) {
  return Object.keys(setObj).map(Number).sort(function(a, b) { return a - b; });
}

function fmtEnglishList(arr) {
  if (!arr.length) return "";
  if (arr.length === 1) return String(arr[0]);
  if (arr.length === 2) return arr[0] + " and " + arr[1];
  return arr.slice(0, -1).join(", ") + ", and " + arr[arr.length - 1];
}

function describeCronJs(expr) {
  var p = parseCronJs(expr);
  if (!p) return { valid: false, text: "Invalid cron expression (expected 5 fields)" };
  if (p.mn.wild && p.hr.wild && p.dm.wild && p.mo.wild && p.dw.wild) return { valid: true, text: "Every minute" };
  var mStep = /^\*\/(\d+)$/.exec(p.mn.raw);
  if (mStep && p.hr.wild && p.dm.wild && p.mo.wild && p.dw.wild) {
    var st = Number(mStep[1]);
    return { valid: true, text: st === 1 ? "Every minute" : "Every " + st + " minutes" };
  }
  var mins = sortedKeys(p.mn.set);
  var hrs = sortedKeys(p.hr.set);
  var timeStr = "";
  if (p.mn.wild && p.hr.wild) timeStr = "Every minute";
  else if (mStep && p.hr.wild) timeStr = "Every " + Number(mStep[1]) + " minutes";
  else if (!p.mn.wild && p.hr.wild) {
    timeStr = (mins.length === 1 && mins[0] === 0) ? "Every hour, on the hour" : "At minute " + fmtEnglishList(mins) + " of every hour";
  } else if (p.mn.wild && !p.hr.wild) {
    timeStr = "Every minute during hour " + fmtEnglishList(hrs.map(function(h) { return pad2(h) + ":00"; }));
  } else if (mins.length === 1 && hrs.length <= 4) {
    timeStr = "At " + fmtEnglishList(hrs.map(function(h) { return pad2(h) + ":" + pad2(mins[0]); }));
  } else {
    timeStr = "At minute " + fmtEnglishList(mins) + " past hour " + fmtEnglishList(hrs);
  }
  var out = [timeStr];
  if (!p.dm.wild) {
    out.push("on day " + fmtEnglishList(sortedKeys(p.dm.set)) + " of the month");
  }
  if (!p.dw.wild) {
    var dws = sortedKeys(p.dw.set);
    var dk = dws.join(",");
    if (dk === "1,2,3,4,5") out.push("on weekdays (Monday\u2013Friday)");
    else if (dk === "0,6") out.push("on weekends (Saturday and Sunday)");
    else out.push("on " + fmtEnglishList(dws.map(function(d) { return CB_DOWS[d]; })));
  } else if (p.dm.wild && !p.mn.wild && !p.hr.wild && p.mo.wild) {
    out.push("every day");
  }
  if (!p.mo.wild) {
    out.push("in " + fmtEnglishList(sortedKeys(p.mo.set).map(function(m) { return CB_MONTHS[m]; })));
  }
  return { valid: true, text: out.join(" ") };
}

function nextCronRunsJs(expr, count, fromIso) {
  var p = parseCronJs(expr);
  if (!p) return [];
  var base = fromIso ? new Date(fromIso).getTime() : Date.now();
  if (isNaN(base)) base = Date.now();
  var cur = Math.floor(base / 60000) * 60000 + 60000;
  var limit = cur + 10 * 366 * 86400000;
  var res = [];
  while (res.length < count && cur <= limit) {
    var d = new Date(cur);
    var yr = d.getUTCFullYear();
    var mo = d.getUTCMonth() + 1;
    if (!p.mo.set[mo]) { cur = Date.UTC(yr, mo, 1, 0, 0, 0, 0); continue; }
    var dm = d.getUTCDate();
    var dw = d.getUTCDay();
    var dayOk = (!p.dm.wild && !p.dw.wild) ? (!!p.dm.set[dm] || !!p.dw.set[dw]) : (!p.dm.wild ? !!p.dm.set[dm] : (!p.dw.wild ? !!p.dw.set[dw] : true));
    if (!dayOk) { cur = Date.UTC(yr, mo - 1, dm + 1, 0, 0, 0, 0); continue; }
    var hr = d.getUTCHours();
    if (!p.hr.set[hr]) { cur = Date.UTC(yr, mo - 1, dm, hr + 1, 0, 0, 0); continue; }
    var mn = d.getUTCMinutes();
    if (!p.mn.set[mn]) { cur += 60000; continue; }
    res.push(d.toISOString());
    cur += 60000;
  }
  return res;
}

R.cronBuilder = function(el, c) {
  var wrap = E("div", "sgu-aid-card sgu-cb");
  var presetBar = E("div", "sgu-cb-presets");
  var topRow = E("div", "sgu-cb-top");
  var rawInp = E("input", "sgu-aid-inp sgu-cb-raw");
  var descEl = E("div", "sgu-cb-desc");
  topRow.appendChild(rawInp);
  topRow.appendChild(descEl);

  var grid = E("div", "sgu-cb-grid");
  var fieldNames = ["Minute", "Hour", "Day (Month)", "Month", "Day (Week)"];
  var fieldInputs = [];
  fieldNames.forEach(function(lbl, idx) {
    var cell = E("div", "sgu-cb-cell");
    cell.appendChild(E("label", "", lbl));
    var inp = E("input", "sgu-aid-inp sgu-cb-f");
    inp.setAttribute("data-field", String(idx));
    on(inp, "input", function() {
      var parts = fieldInputs.map(function(fi) { return fi.value.trim() || "*"; });
      syncFromExpr(parts.join(" "), "fields", true);
    });
    fieldInputs.push(inp);
    cell.appendChild(inp);
    grid.appendChild(cell);
  });

  var dowBar = E("div", "sgu-cb-dows");
  dowBar.appendChild(E("span", "sgu-cb-dows-lbl", "Weekdays:"));
  var dowBtns = [];
  CB_DOW_SHORT.forEach(function(shortName, dIdx) {
    var b = E("button", "sgu-aid-pill sgu-cb-dow", shortName);
    b.setAttribute("data-dow", String(dIdx));
    on(b, "click", function() {
      var parsed = parseCronJs(curExpr);
      var parts = parsed ? parsed.parts.slice() : ["0", "9", "*", "*", "*"];
      var curDow = parseCronFieldJs(parts[4], 0, 6, CB_DOW_MAP, true);
      var active = (curDow && !curDow.wild) ? sortedKeys(curDow.set) : [];
      var pos = active.indexOf(dIdx);
      if (pos >= 0) active.splice(pos, 1);
      else active.push(dIdx);
      active.sort(function(a, b2) { return a - b2; });
      if (!active.length || active.length === 7) parts[4] = "*";
      else if (active.join(",") === "1,2,3,4,5") parts[4] = "1-5";
      else parts[4] = active.join(",");
      syncFromExpr(parts.join(" "), "dow", true);
    });
    dowBtns.push(b);
    dowBar.appendChild(b);
  });

  var presetBtns = [];
  CB_PRESETS.forEach(function(pair) {
    var b = E("button", "sgu-aid-pill sgu-cb-preset", pair[0]);
    b.setAttribute("data-cron", pair[1]);
    on(b, "click", function() {
      syncFromExpr(pair[1], "preset", true);
      emit(el, "click", { label: pair[0], expression: pair[1] });
    });
    presetBtns.push({ btn: b, expr: pair[1] });
    presetBar.appendChild(b);
  });

  var runsWrap = E("div", "sgu-cb-runs-wrap");
  runsWrap.appendChild(E("div", "sgu-cb-runs-hdr", "Next 5 Runs (UTC)"));
  var runsList = E("ul", "sgu-cb-runs");
  runsWrap.appendChild(runsList);

  wrap.appendChild(presetBar);
  wrap.appendChild(topRow);
  wrap.appendChild(grid);
  wrap.appendChild(dowBar);
  wrap.appendChild(runsWrap);
  el.appendChild(wrap);

  var curExpr = String(c.value || c.expression || "*/5 * * * *").trim();

  on(rawInp, "input", function() {
    syncFromExpr(rawInp.value, "raw", true);
  });

  function syncFromExpr(expr, source, shouldEmit) {
    curExpr = String(expr || "").trim();
    if (source !== "raw") rawInp.value = curExpr;

    var p = parseCronJs(curExpr);
    if (p && source !== "fields") {
      for (var i = 0; i < 5; i++) {
        fieldInputs[i].value = p.parts[i];
      }
    } else if (!p && source !== "fields" && source !== "raw") {
      var rawParts = curExpr.split(/\s+/);
      for (var j = 0; j < 5; j++) fieldInputs[j].value = rawParts[j] || "*";
    }

    presetBtns.forEach(function(item) {
      item.btn.classList.toggle("sgu-on", item.expr === curExpr);
    });

    dowBtns.forEach(function(b, dIdx) {
      var onDay = p && !p.dw.wild && !!p.dw.set[dIdx];
      b.classList.toggle("sgu-on", !!onDay);
    });

    var desc = describeCronJs(curExpr);
    descEl.textContent = desc.text;
    descEl.classList.toggle("sgu-cb-err", !desc.valid);

    var runs = nextCronRunsJs(curExpr, 5, c.fromDate);
    runsList.textContent = "";
    runs.forEach(function(iso) {
      runsList.appendChild(E("li", "", iso));
    });

    if (shouldEmit) {
      emit(el, "change", {
        expression: curExpr,
        description: desc.text,
        nextRuns: runs
      });
    }
  }

  syncFromExpr(curExpr, "init", false);
  nt(wrap);

  return {
    setValue: function(expr) {
      syncFromExpr(expr, "api", false);
    },
    getValue: function() {
      return curExpr;
    }
  };
};

/* ==========================================================================
 * 7. hexViewer
 * ========================================================================== */
function utf8BytesJs(str) {
  var s = String(str || "");
  if (typeof TextEncoder !== "undefined") {
    return new Uint8Array(new TextEncoder().encode(s));
  }
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var code = s.charCodeAt(i);
    if (code < 0x80) out.push(code);
    else if (code < 0x800) { out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f)); }
    else { out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f)); }
  }
  return new Uint8Array(out);
}

function hexToBytesJs(hexStr) {
  var clean = String(hexStr || "").replace(/0x/gi, "").replace(/[^0-9a-fA-F]/g, "");
  var len = Math.floor(clean.length / 2);
  var out = new Uint8Array(len);
  for (var i = 0; i < len; i++) {
    out[i] = parseInt(clean.substr(i * 2, 2), 16) & 255;
  }
  return out;
}

function normalizeBytesInput(input, fallbackHex, fallbackText) {
  if (input instanceof Uint8Array) return new Uint8Array(input);
  if (Array.isArray(input)) {
    var a = new Uint8Array(input.length);
    for (var i = 0; i < input.length; i++) a[i] = Number(input[i]) & 255;
    return a;
  }
  if (input && typeof input === "object") {
    if (input.bytes !== undefined) return normalizeBytesInput(input.bytes);
    if (input.hex !== undefined) return hexToBytesJs(input.hex);
    if (input.text !== undefined) return utf8BytesJs(input.text);
    // Handle JSON-serialized Uint8Array {"0": 72, "1": 101, ...}
    var keys = Object.keys(input).filter(function(k) { return /^\d+$/.test(k); });
    if (keys.length) {
      var maxIdx = -1;
      for (var k = 0; k < keys.length; k++) {
        var idx = Number(keys[k]);
        if (idx > maxIdx) maxIdx = idx;
      }
      var buf = new Uint8Array(maxIdx + 1);
      for (var j = 0; j <= maxIdx; j++) buf[j] = Number(input[j] || 0) & 255;
      return buf;
    }
  }
  if (typeof input === "string") {
    if (/^\s*(0x)?[0-9a-fA-F]{2}([\s,:;-]+(0x)?[0-9a-fA-F]{2})+\s*$/.test(input)) {
      return hexToBytesJs(input);
    }
    return utf8BytesJs(input);
  }
  if (fallbackHex !== undefined && fallbackHex !== null) return hexToBytesJs(fallbackHex);
  if (fallbackText !== undefined && fallbackText !== null) return utf8BytesJs(fallbackText);
  return new Uint8Array(0);
}

R.hexViewer = function(el, c) {
  var wrap = E("div", "sgu-aid-card sgu-hv");
  var tb = E("div", "sgu-hv-tb");
  var searchInp = E("input", "sgu-aid-inp sgu-hv-search");
  searchInp.placeholder = "Search ASCII, hex bytes (48 65), or offset (0x10)...";
  var statLbl = E("span", "sgu-hv-stat");
  tb.appendChild(searchInp);
  tb.appendChild(statLbl);

  var colHdr = E("div", "sgu-hv-hdr");
  var hOff = E("span", "sgu-hv-off", "OFFSET");
  var hHex = E("span", "sgu-hv-hex", "00 01 02 03 04 05 06 07  08 09 0A 0B 0C 0D 0E 0F");
  var hAsc = E("span", "sgu-hv-asc", "ASCII");
  colHdr.appendChild(hOff);
  colHdr.appendChild(hHex);
  colHdr.appendChild(hAsc);

  var vp = E("div", "sgu-hv-vp");
  var inner = E("div", "sgu-hv-inner");
  vp.appendChild(inner);

  var insp = E("div", "sgu-hv-insp");
  var inspFields = [
    ["offset", "Offset"],
    ["uint8", "UInt8"],
    ["int8", "Int8"],
    ["uint16le", "UInt16 LE"],
    ["uint16be", "UInt16 BE"],
    ["binary", "Binary"],
    ["char", "Char"]
  ];
  var inspEls = {};
  inspFields.forEach(function(pair) {
    var kv = E("div", "sgu-hv-ikv");
    kv.appendChild(E("span", "", pair[1]));
    var code = E("code", "", "\u2014");
    code.setAttribute("data-insp", pair[0]);
    inspEls[pair[0]] = code;
    kv.appendChild(code);
    insp.appendChild(kv);
  });

  wrap.appendChild(tb);
  wrap.appendChild(colHdr);
  wrap.appendChild(vp);
  wrap.appendChild(insp);
  el.appendChild(wrap);

  var rowH = 22;
  var bytes = normalizeBytesInput(c.bytes, c.hex, c.text);
  var selOffset = typeof c.selectedOffset === "number" ? c.selectedOffset : (bytes.length ? 0 : -1);
  var matchMap = {};
  var matchCount = 0;

  function charRepr(b) {
    if (b >= 32 && b <= 126) return "'" + String.fromCharCode(b) + "'";
    if (b === 0) return "'\\0'";
    if (b === 9) return "'\\t'";
    if (b === 10) return "'\\n'";
    if (b === 13) return "'\\r'";
    return "0x" + hexByte(b);
  }

  function updateInspector() {
    if (selOffset < 0 || selOffset >= bytes.length) {
      Object.keys(inspEls).forEach(function(k) { inspEls[k].textContent = "\u2014"; });
      return;
    }
    var b0 = bytes[selOffset];
    var i8 = b0 > 127 ? b0 - 256 : b0;
    var hasNext = selOffset + 1 < bytes.length;
    var b1 = hasNext ? bytes[selOffset + 1] : 0;
    var u16le = hasNext ? String((b0 | (b1 << 8)) >>> 0) : "\u2014";
    var u16be = hasNext ? String(((b0 << 8) | b1) >>> 0) : "\u2014";
    var bin = b0.toString(2);
    while (bin.length < 8) bin = "0" + bin;

    inspEls.offset.textContent = "0x" + hexOff(selOffset) + " (" + selOffset + ")";
    inspEls.uint8.textContent = String(b0);
    inspEls.int8.textContent = String(i8);
    inspEls.uint16le.textContent = u16le;
    inspEls.uint16be.textContent = u16be;
    inspEls.binary.textContent = bin;
    inspEls.char.textContent = charRepr(b0);
  }

  function updateStat() {
    var base = bytes.length + " bytes";
    if (searchInp.value.trim()) {
      base += " \u00B7 " + matchCount + " match" + (matchCount === 1 ? "" : "es");
    }
    statLbl.textContent = base;
  }

  function selectByte(off, shouldEmit, scrollInto) {
    if (!bytes.length) {
      selOffset = -1;
      updateInspector();
      paint();
      return null;
    }
    var clamped = Math.max(0, Math.min(bytes.length - 1, Math.trunc(Number(off) || 0)));
    selOffset = clamped;
    if (scrollInto) {
      var targetTop = Math.floor(clamped / 16) * rowH;
      var vh = vp.clientHeight || 220;
      if (targetTop < vp.scrollTop || targetTop + rowH > vp.scrollTop + vh) {
        vp.scrollTop = Math.max(0, targetTop - rowH * 2);
      }
    }
    updateInspector();
    paint();
    var info = { offset: clamped, uint8: bytes[clamped], hex: hexByte(bytes[clamped]) };
    if (shouldEmit) {
      emit(el, "change", info);
      emit(el, "click", info);
    }
    return info;
  }

  function runSearch(qRaw) {
    matchMap = {};
    matchCount = 0;
    var q = String(qRaw || "").trim();
    if (!q || !bytes.length) {
      updateStat();
      paint();
      return;
    }

    // 1. Offset jump: 0x...
    if (/^0x[0-9a-fA-F]+$/i.test(q)) {
      var targetOff = parseInt(q.slice(2), 16);
      if (!isNaN(targetOff) && targetOff >= 0 && targetOff < bytes.length) {
        matchMap[targetOff] = true;
        matchCount = 1;
        selectByte(targetOff, false, true);
      }
      updateStat();
      paint();
      return;
    }

    function searchPatternBytes(pat) {
      if (!pat || !pat.length || pat.length > bytes.length) return -1;
      var firstHit = -1;
      for (var i = 0; i <= bytes.length - pat.length; i++) {
        var ok = true;
        for (var j = 0; j < pat.length; j++) {
          if (bytes[i + j] !== pat[j]) { ok = false; break; }
        }
        if (ok) {
          if (firstHit < 0) firstHit = i;
          matchCount++;
          for (var m = 0; m < pat.length; m++) matchMap[i + m] = true;
        }
      }
      return firstHit;
    }

    var firstOff = -1;
    var isExplicitHex = /^hex:/i.test(q) || /^[0-9a-fA-F]{2}(\s+[0-9a-fA-F]{2})+$/.test(q);
    if (isExplicitHex) {
      var hBytes = hexToBytesJs(q.replace(/^hex:/i, ""));
      firstOff = searchPatternBytes(hBytes);
    } else {
      var aBytes = utf8BytesJs(q);
      firstOff = searchPatternBytes(aBytes);
      if (firstOff < 0 && /^[0-9a-fA-F]+$/.test(q) && q.length % 2 === 0) {
        firstOff = searchPatternBytes(hexToBytesJs(q));
      }
    }

    if (firstOff >= 0) {
      selectByte(firstOff, false, true);
    }
    updateStat();
    paint();
  }

  function paint() {
    var totalRows = Math.ceil(bytes.length / 16);
    inner.style.height = (totalRows * rowH) + "px";
    var top = vp.scrollTop || 0;
    var vh = vp.clientHeight || 220;
    var startRow = Math.max(0, Math.floor(top / rowH) - 3);
    var endRow = Math.min(totalRows, Math.ceil((top + vh) / rowH) + 3);
    inner.textContent = "";

    for (var r = startRow; r < endRow; r++) {
      var baseOff = r * 16;
      var row = E("div", "sgu-hv-row");
      row.style.top = (r * rowH) + "px";
      row.appendChild(E("span", "sgu-hv-off", hexOff(baseOff)));

      var hexCol = E("span", "sgu-hv-hex");
      var ascCol = E("span", "sgu-hv-asc");

      for (var cIdx = 0; cIdx < 16; cIdx++) {
        var off = baseOff + cIdx;
        if (off < bytes.length) {
          (function(byteOff) {
            var b = bytes[byteOff];
            var clsExtra = (byteOff === selOffset ? " sgu-hv-sel" : "") + (matchMap[byteOff] ? " sgu-hv-match" : "");
            var hCell = E("span", "sgu-hv-cell sgu-hv-byte" + (cIdx === 7 ? " sgu-hv-gap" : "") + clsExtra, hexByte(b));
            hCell.setAttribute("data-off", String(byteOff));
            var ch = (b >= 32 && b <= 126) ? String.fromCharCode(b) : ".";
            var aCell = E("span", "sgu-hv-cell sgu-hv-chr" + clsExtra, ch);
            aCell.setAttribute("data-off", String(byteOff));

            on(hCell, "click", function() { selectByte(byteOff, true, false); });
            on(aCell, "click", function() { selectByte(byteOff, true, false); });

            hexCol.appendChild(hCell);
            ascCol.appendChild(aCell);
          })(off);
        } else {
          var padCell = E("span", "sgu-hv-byte" + (cIdx === 7 ? " sgu-hv-gap" : ""), "  ");
          hexCol.appendChild(padCell);
        }
      }

      row.appendChild(hexCol);
      row.appendChild(ascCol);
      inner.appendChild(row);
    }
  }

  on(vp, "scroll", paint);
  on(searchInp, "input", function() {
    runSearch(searchInp.value);
  });

  updateStat();
  updateInspector();
  paint();
  nt(wrap);

  return {
    setBytes: function(data) {
      bytes = normalizeBytesInput(data);
      selOffset = bytes.length ? 0 : -1;
      runSearch(searchInp.value);
      updateInspector();
      paint();
    },
    selectOffset: function(off) {
      return selectByte(off, false, true);
    },
    getBytes: function() {
      return new Uint8Array(bytes);
    }
  };
};

if (typeof U.hydrate === "function" && typeof document !== "undefined" && document.body) {
  U.hydrate(document);
}
})();
`;
