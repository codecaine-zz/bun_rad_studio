/**
 * SimpleGUI Pack 2: Data Grid, Visualization & Smart Media/Input Components.
 *
 * Provides pure TypeScript ISO/IEC 18004 QR Code encoding and unit conversion utilities,
 * default control dimensions, theme-aware CSS (`PACK_GRID_VIZ_CSS`), and browser-safe
 * hydration runtime (`PACK_GRID_VIZ_JS`) for 7 studio-grade components:
 * `spreadsheetGrid`, `multiSeriesChart`, `ganttTimeline`, `qrCode`, `unitInput`,
 * `imageCropper`, and `micRecorder`.
 */

/** Identifier union for Pack 2 Data Grid, Visualization, and Smart Media/Input components. */
export type GridVizComponentType =
  | "spreadsheetGrid"
  | "multiSeriesChart"
  | "ganttTimeline"
  | "qrCode"
  | "unitInput"
  | "imageCropper"
  | "micRecorder";

/** Default `[width, height]` pixel dimensions for each Pack 2 component. */
export const PACK_GRID_VIZ_SIZES: Record<
  GridVizComponentType,
  [number, number]
> = {
  spreadsheetGrid: [640, 320],
  multiSeriesChart: [580, 280],
  ganttTimeline: [640, 300],
  qrCode: [220, 260],
  unitInput: [260, 42],
  imageCropper: [480, 320],
  micRecorder: [360, 96],
};

/** Error correction level supported by the ISO/IEC 18004 QR Code encoder. */
export type QrEcLevel = "L" | "M" | "Q" | "H";

/** Rendering options for `encodeQrSvg`. */
export interface QrSvgOptions {
  /** Output SVG width and height in pixels (default `200`). */
  size?: number;
  /** Quiet-zone border thickness in QR modules (default `4` per ISO/IEC 18004). */
  margin?: number;
  /** Dark module fill color (default `"#0f172a"`). */
  fg?: string;
  /** Light background fill color (default `"#ffffff"`). */
  bg?: string;
  /** Reed-Solomon error correction level (default `"M"`). */
  ecLevel?: QrEcLevel;
}

/** Supported inline editor / renderer modes for a `spreadsheetGrid` column. */
export type SpreadsheetColumnType =
  "text" | "number" | "select" | "checkbox" | "readonly";

/** Column schema definition for `spreadsheetGrid`. */
export interface SpreadsheetColumn {
  /** Property key (for object rows) or identifier of the column. */
  key: string;
  /** Header text displayed at the top of the column (defaults to `key`). */
  label?: string;
  /** Cell data & inline editor type (default `"text"`). */
  type?: SpreadsheetColumnType;
  /** Column width in pixels (default `120`). */
  width?: number;
  /** Allowed option values when `type === "select"`. */
  options?: string[];
  /** Pins this column to the left edge of the horizontal scroll viewport when `true`. */
  pinned?: boolean;
  /** Horizontal cell alignment (`"left" | "center" | "right"`). */
  align?: "left" | "center" | "right";
  /** Whether clicking the column header sorts rows by this column (default `true`). */
  sortable?: boolean;
}

/** Descriptor for an edited cell tracked in `spreadsheetGrid`. */
export interface SpreadsheetDirtyCell {
  /** Zero-based row index in the current view. */
  row: number;
  /** Zero-based column index. */
  col: number;
  /** Column key string. */
  key: string;
  /** Baseline value prior to user edits. */
  oldValue: any;
  /** Current modified value. */
  newValue: any;
}

/** Payload emitted on `change` by `spreadsheetGrid`. */
export interface SpreadsheetChangePayload {
  /** Zero-based row index of the changed cell (`-1` on bulk reset). */
  row: number;
  /** Zero-based column index of the changed cell (`-1` on bulk reset). */
  col: number;
  /** Column key of the changed cell (`""` on bulk reset). */
  key: string;
  /** Previous cell value before the edit. */
  oldValue: any;
  /** Updated cell value after the edit. */
  newValue: any;
  /** Total number of dirty cells across the grid. */
  dirtyCount: number;
  /** Snapshot of all rows in their normalized array or record shape. */
  rows: any[][] | Record<string, any>[];
}

/** Payload emitted on `click` by `spreadsheetGrid`. */
export interface SpreadsheetClickPayload {
  /** Zero-based row index clicked. */
  row: number;
  /** Zero-based column index clicked. */
  col: number;
  /** Current cell value at `(row, col)`. */
  value: any;
}

/** Configuration options for the `spreadsheetGrid` component. */
export interface SpreadsheetGridOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Column definitions as header strings or `SpreadsheetColumn` specs. */
  columns?: Array<string | SpreadsheetColumn>;
  /** Initial 2D array rows or array of row objects. */
  rows?: any[][] | Record<string, any>[];
  /** Whether to render the sticky left row-number gutter (default `true`). */
  rowNumbers?: boolean;
  /** Whether to render the top action/status toolbar (default `true`). */
  toolbar?: boolean;
  /** Fixed virtualized row height in pixels (default `30`). */
  rowHeight?: number;
  /** Disables all cell edits and paste mutations when `true`. */
  readOnly?: boolean;
  /** Event callback invoked when cell values change. */
  onChange?: (
    window: any,
    payload: SpreadsheetChangePayload,
  ) => void | Promise<void> | unknown;
  /** Event callback invoked when a cell is clicked. */
  onClick?: (
    window: any,
    payload: SpreadsheetClickPayload,
  ) => void | Promise<void> | unknown;
}

/** Supported visual chart rendering variants for `multiSeriesChart`. */
export type ChartVariant = "line" | "area" | "bar" | "stackedBar";

/** Single named data series plotted in `multiSeriesChart`. */
export interface ChartSeries {
  /** Unique series display name shown in legend and hover tooltip. */
  name: string;
  /** Numeric Y values aligned with `labels`. */
  data: number[];
  /** Optional CSS color or semantic token override. */
  color?: string;
  /** Initial hidden state in the interactive legend (`false` by default). */
  hidden?: boolean;
}

/** Horizontal reference threshold line rendered across `multiSeriesChart`. */
export interface ChartThreshold {
  /** Y-axis value at which to draw the dashed reference line. */
  value: number;
  /** Optional label badge rendered beside the threshold line. */
  label?: string;
  /** Optional stroke/text color for the threshold line. */
  color?: string;
}

/** Payload emitted on `click` by `multiSeriesChart`. */
export interface ChartClickPayload {
  /** Name of the clicked series. */
  series: string;
  /** Zero-based index of the series. */
  seriesIndex: number;
  /** Zero-based X category index. */
  index: number;
  /** X-axis category label at `index`. */
  label: string;
  /** Numeric value of the clicked datum. */
  value: number;
}

/** Configuration options for the `multiSeriesChart` component. */
export interface MultiSeriesChartOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Chart visualization geometry (default `"line"`). */
  variant?: ChartVariant;
  /** Optional chart header title. */
  title?: string;
  /** X-axis category labels. */
  labels?: string[];
  /** Plotted data series collection. */
  series?: ChartSeries[];
  /** Optional horizontal dashed reference thresholds. */
  thresholds?: ChartThreshold[];
  /** Optional explicit minimum Y-axis bound. */
  yMin?: number;
  /** Optional explicit maximum Y-axis bound. */
  yMax?: number;
  /** Optional suffix/unit appended to Y-axis ticks and tooltip values. */
  unit?: string;
  /** Whether to draw point markers on line/area series (default `true`). */
  showDots?: boolean;
  /** Event callback invoked when a series point or bar is clicked. */
  onClick?: (
    window: any,
    payload: ChartClickPayload,
  ) => void | Promise<void> | unknown;
  /** Optional change callback when series visibility is toggled. */
  onChange?: (
    window: any,
    series: ChartSeries[],
  ) => void | Promise<void> | unknown;
}

/** Single scheduled task item in `ganttTimeline`. */
export interface GanttTask {
  /** Unique task identifier (referenced by `dependsOn`). */
  id: string;
  /** Human-readable task label. */
  label: string;
  /** Optional phase/ swimlane group badge text. */
  group?: string;
  /** Inclusive start date in ISO `YYYY-MM-DD` format. */
  start: string;
  /** Inclusive end date in ISO `YYYY-MM-DD` format. */
  end: string;
  /** Completion percentage clamped to `0..100`. */
  progress?: number;
  /** Optional bar accent color. */
  color?: string;
  /** Optional predecessor task IDs linked via SVG dependency connectors. */
  dependsOn?: string[];
}

/** Payload emitted on `change` by `ganttTimeline` after dragging or resizing a task bar. */
export interface GanttChangePayload {
  /** Updated task that was shifted or resized. */
  task: GanttTask;
  /** Full cloned task array after the update. */
  tasks: GanttTask[];
}

/** Configuration options for the `ganttTimeline` component. */
export interface GanttTimelineOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Optional header title. */
  title?: string;
  /** Scheduled tasks to display on the horizontal timeline. */
  tasks?: GanttTask[];
  /** Optional reference ISO `YYYY-MM-DD` date for the vertical `Today` marker. */
  today?: string;
  /** Pixel width per calendar day column (default `28`). */
  dayWidth?: number;
  /** Disables drag-shifting and edge-resizing when `true`. */
  readOnly?: boolean;
  /** Event callback invoked when a task date span changes via pointer drag/resize. */
  onChange?: (
    window: any,
    payload: GanttChangePayload,
  ) => void | Promise<void> | unknown;
  /** Event callback invoked when a task row or bar is clicked. */
  onClick?: (window: any, task: GanttTask) => void | Promise<void> | unknown;
}

/** Payload emitted on `click` by `qrCode` action buttons. */
export interface QrCodeClickPayload {
  /** Triggered action (`"copy"` text or `"svg"` markup copy/export). */
  action: "copy" | "svg";
  /** Encoded text payload. */
  value: string;
  /** Generated SVG markup string. */
  svg: string;
}

/** Configuration options for the `qrCode` component. */
export interface QrCodeOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Primary text/URL payload to encode (alias of `value`). */
  text?: string;
  /** Primary text/URL payload to encode (alias of `text`). */
  value?: string;
  /** Optional card header title. */
  title?: string;
  /** Optional subtitle/caption below the QR code. */
  caption?: string;
  /** Rendered SVG side length in pixels (default `156`). */
  size?: number;
  /** Quiet-zone border modules (default `4`). */
  margin?: number;
  /** Foreground dark module color (default `"#0f172a"`). */
  fg?: string;
  /** Background light color (default `"#ffffff"`). */
  bg?: string;
  /** Error correction level (default `"M"`). */
  ecLevel?: QrEcLevel;
  /** Whether to show Copy / SVG buttons (default `true`). */
  copyButton?: boolean;
  /** Event callback invoked when Copy or SVG export is clicked. */
  onClick?: (
    window: any,
    payload: QrCodeClickPayload,
  ) => void | Promise<void> | unknown;
  /** Optional callback invoked when QR value updates. */
  onChange?: (window: any, value: string) => void | Promise<void> | unknown;
}

/** Built-in physical & digital unit preset family names for `unitInput` and `convertUnitValue`. */
export type UnitPresetName =
  "duration" | "bytes" | "length" | "temperature" | "frequency";

/** Normalized payload emitted on `change` and returned by `getValue()` in `unitInput`. */
export interface UnitValuePayload {
  /** Normalized numeric value expressed in `baseUnit`. */
  value: number;
  /** Numeric value currently shown in the `<input>` expressed in `unit`. */
  displayValue: number;
  /** Currently selected display unit symbol. */
  unit: string;
  /** Canonical base unit symbol used for `value`. */
  baseUnit: string;
  /** Human-readable formatted string (`"<displayValue> <unit>"`). */
  formatted: string;
}

/** Configuration options for the `unitInput` component. */
export interface UnitInputOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Built-in unit family preset (`"duration" | "bytes" | "length" | "temperature" | "frequency"`). */
  preset?: UnitPresetName;
  /** Custom multiplicative unit map (`{ unitName: factorInBaseUnits }`). */
  units?: Record<string, number>;
  /** Canonical unit in which normalized `value` is emitted (defaults to first unit in preset/map). */
  baseUnit?: string;
  /** Initial active display unit shown in the `<select>` switcher. */
  unit?: string;
  /** Initial numeric value in `baseUnit`. */
  value?: number;
  /** Converts the displayed number into the newly selected unit on switch when `true` (default `true`). */
  convertOnSwitch?: boolean;
  /** Maximum decimal places used when formatting converted display values (default `4`). */
  precision?: number;
  /** Optional inline/floating field label. */
  label?: string;
  /** Optional `<input type="number">` step attribute. */
  step?: number | "any";
  /** Optional minimum display input value. */
  min?: number;
  /** Optional maximum display input value. */
  max?: number;
  /** Disables both numeric input and unit selector when `true`. */
  disabled?: boolean;
  /** Event callback invoked with `{ value, displayValue, unit, baseUnit, formatted }` on input or unit switch. */
  onChange?: (
    window: any,
    payload: UnitValuePayload,
  ) => void | Promise<void> | unknown;
  /** Optional click callback. */
  onClick?: (
    window: any,
    payload: UnitValuePayload,
  ) => void | Promise<void> | unknown;
}

/** Interactive editing/redaction tool modes supported by `imageCropper`. */
export type ImageCropperTool =
  "crop" | "pixelate" | "blackout" | "box" | "arrow";

/** Aspect ratio lock preset or numeric `width / height` ratio for `imageCropper`. */
export type ImageCropperAspect =
  "free" | "1:1" | "16:9" | "4:3" | number | null;

/** Rectangular crop region in logical canvas coordinates. */
export interface ImageCropRect {
  /** Left coordinate in logical canvas pixels. */
  x: number;
  /** Top coordinate in logical canvas pixels. */
  y: number;
  /** Width in logical canvas pixels. */
  w: number;
  /** Height in logical canvas pixels. */
  h: number;
}

/** Privacy redaction or callout annotation drawn onto `imageCropper`. */
export interface ImageCropperAnnotation {
  /** Annotation kind (`"pixelate" | "blackout" | "box" | "arrow"`). */
  type: "pixelate" | "blackout" | "box" | "arrow";
  /** Start/left X coordinate. */
  x: number;
  /** Start/top Y coordinate. */
  y: number;
  /** Width (for rectangles) or delta X. */
  w?: number;
  /** Height (for rectangles) or delta Y. */
  h?: number;
  /** Optional explicit end X coordinate (primarily for `"arrow"`). */
  x2?: number;
  /** Optional explicit end Y coordinate (primarily for `"arrow"`). */
  y2?: number;
  /** Optional stroke/fill color for `"box"`, `"arrow"`, or `"blackout"`. */
  color?: string;
  /** Optional mosaic cell size in pixels for `"pixelate"` (default `10`). */
  blockSize?: number;
}

/** Snapshot returned by `getState()` and emitted by `imageCropper`. */
export interface ImageCropperState {
  /** Currently active toolbar tool. */
  tool: ImageCropperTool;
  /** Active aspect preset label or numeric ratio. */
  aspect: ImageCropperAspect;
  /** Current crop rectangle. */
  crop: ImageCropRect;
  /** Applied redaction and callout annotations. */
  annotations: ImageCropperAnnotation[];
  /** Whether at least one undo snapshot is available. */
  canUndo: boolean;
  /** Included on `Apply` clicks: exported cropped + redacted image data URL. */
  dataUrl?: string;
}

/** Configuration options for the `imageCropper` component. */
export interface ImageCropperOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Optional source image URL or `data:image/...` URI; renders synthetic studio diagram when omitted. */
  src?: string;
  /** Initial active tool (default `"crop"`). */
  tool?: ImageCropperTool;
  /** Initial aspect ratio preset (default `"free"`). */
  aspect?: ImageCropperAspect;
  /** Initial crop bounds. */
  crop?: ImageCropRect;
  /** Initial redaction/callout annotations. */
  annotations?: ImageCropperAnnotation[];
  /** Logical canvas stage width (default `460`). */
  canvasWidth?: number;
  /** Logical canvas stage height (default `240`). */
  canvasHeight?: number;
  /** Event callback invoked when crop bounds, tool edits, undo, or reset occur. */
  onChange?: (
    window: any,
    state: ImageCropperState,
  ) => void | Promise<void> | unknown;
  /** Event callback invoked when `Apply` is clicked with `{ ...state, dataUrl }`. */
  onClick?: (
    window: any,
    state: ImageCropperState,
  ) => void | Promise<void> | unknown;
}

/** Operational lifecycle state of `micRecorder`. */
export type MicRecorderStateName =
  "idle" | "recording" | "recorded" | "playing";

/** State & WAV output payload emitted by `micRecorder`. */
export interface MicRecorderPayload {
  /** Current recorder state (`"idle" | "recording" | "recorded" | "playing"`). */
  state: MicRecorderStateName;
  /** Recorded or elapsed duration in milliseconds. */
  durationMs: number;
  /** 16-bit PCM WAV `data:audio/wav;base64,...` URI when a recording is available. */
  wavDataUrl?: string;
  /** Formatted `MM:SS.d` timer text. */
  formattedTime?: string;
}

/** Configuration options for the `micRecorder` component. */
export interface MicRecorderOptions {
  /** Optional control identifier. */
  id?: string;
  /** Optional control width in pixels. */
  width?: number;
  /** Optional control height in pixels. */
  height?: number;
  /** Optional label/title shown in the recorder bar. */
  title?: string;
  /** Target PCM WAV sample rate in Hz (default `16000`). */
  sampleRate?: number;
  /** Optional maximum recording duration in milliseconds before automatic stop. */
  maxDurationMs?: number;
  /** Number of live level meter bars (default `16`). */
  bars?: number;
  /** Event callback invoked on state transitions (`start`, `stop`, `reset`, `simulate`). */
  onChange?: (
    window: any,
    payload: MicRecorderPayload,
  ) => void | Promise<void> | unknown;
  /** Event callback invoked when a recording finishes (`stop` or `simulate`) with the WAV data URL. */
  onClick?: (
    window: any,
    payload: MicRecorderPayload,
  ) => void | Promise<void> | unknown;
}

// ============================================================================
// Pure TypeScript Helpers: Unit Presets & Conversion
// ============================================================================

/**
 * Built-in unit conversion factor tables keyed by `UnitPresetName`.
 *
 * Multiplicative presets store each unit's factor relative to the preset's canonical base unit
 * (`ms`, `B`, `px`, `Hz`). Temperature (`C`, `F`, `K`) is listed for unit discovery and converted
 * via exact affine formulas in `convertUnitValue`.
 */
export const UNIT_PRESETS: Record<
  UnitPresetName,
  Readonly<Record<string, number>>
> = {
  duration: {
    ms: 1,
    s: 1000,
    min: 60_000,
    h: 3_600_000,
  },
  bytes: {
    B: 1,
    KB: 1024,
    MB: 1_048_576,
    GB: 1_073_741_824,
    TB: 1_099_511_627_776,
  },
  length: {
    px: 1,
    rem: 16,
    em: 16,
    "%": 0.16,
  },
  temperature: {
    C: 1,
    F: 1,
    K: 1,
  },
  frequency: {
    Hz: 1,
    kHz: 1000,
    MHz: 1_000_000,
    GHz: 1_000_000_000,
  },
};

function normalizeTempSymbol(u: string): "C" | "F" | "K" | null {
  const cleaned = u.trim().replace(/^°/, "").toUpperCase();
  if (cleaned === "C" || cleaned === "F" || cleaned === "K") return cleaned;
  return null;
}

function lookupFactor(
  map: Readonly<Record<string, number>>,
  unit: string,
): number | undefined {
  const direct = map[unit];
  if (direct !== undefined) return direct;
  const trimmed = unit.trim();
  if (map[trimmed] !== undefined) return map[trimmed];
  const lower = trimmed.toLowerCase();
  for (const key of Object.keys(map)) {
    if (key.toLowerCase() === lower) return map[key];
  }
  return undefined;
}

/**
 * Converts a numeric `value` from `fromUnit` into `toUnit` across built-in `UNIT_PRESETS`
 * (including exact affine `C` / `F` / `K` temperature conversions) or a `customUnits` factor table.
 *
 * @param value Numeric magnitude expressed in `fromUnit`.
 * @param fromUnit Source unit symbol (e.g. `"ms"`, `"KB"`, `"C"`, `"rem"`, `"MHz"`).
 * @param toUnit Target unit symbol.
 * @param customUnits Optional custom multiplicative unit map (`{ unit: baseFactor }`).
 * @returns Converted numeric value in `toUnit`.
 */
export function convertUnitValue(
  value: number,
  fromUnit: string,
  toUnit: string,
  customUnits?: Record<string, number>,
): number {
  if (!Number.isFinite(value)) return Number.NaN;
  if (fromUnit === toUnit) return value;

  if (customUnits) {
    const cf = lookupFactor(customUnits, fromUnit);
    const ct = lookupFactor(customUnits, toUnit);
    if (cf !== undefined && ct !== undefined) {
      if (ct === 0) throw new Error(`Invalid zero unit factor for "${toUnit}"`);
      return (value * cf) / ct;
    }
  }

  const tf = normalizeTempSymbol(fromUnit);
  const tt = normalizeTempSymbol(toUnit);
  if (tf !== null && tt !== null) {
    if (tf === tt) return value;
    let celsius: number;
    if (tf === "C") celsius = value;
    else if (tf === "F") celsius = ((value - 32) * 5) / 9;
    else celsius = value - 273.15;

    if (tt === "C") return celsius;
    if (tt === "F") return (celsius * 9) / 5 + 32;
    return celsius + 273.15;
  }

  const presetNames: UnitPresetName[] = [
    "duration",
    "bytes",
    "length",
    "frequency",
  ];
  for (const name of presetNames) {
    const table = UNIT_PRESETS[name];
    const fFrom = lookupFactor(table, fromUnit);
    const fTo = lookupFactor(table, toUnit);
    if (fFrom !== undefined && fTo !== undefined) {
      return (value * fFrom) / fTo;
    }
  }

  throw new Error(
    `Unsupported unit conversion from "${fromUnit}" to "${toUnit}"`,
  );
}

// ============================================================================
// Pure TypeScript Helpers: ISO/IEC 18004 QR Code Encoder (Versions 1-10)
// ============================================================================

// Total codewords (data + ECC) for QR Versions 1..10 per ISO/IEC 18004 Table 9.
const QR_TOTAL_CODEWORDS: readonly number[] = [
  0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346,
];

// Error correction codewords per block for [L, M, Q, H], Versions 1..10.
const QR_EC_PER_BLOCK: Readonly<Record<QrEcLevel, readonly number[]>> = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28],
};

// Number of Reed-Solomon error correction blocks for [L, M, Q, H], Versions 1..10.
const QR_NUM_BLOCKS: Readonly<Record<QrEcLevel, readonly number[]>> = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8],
};

// Alignment pattern center coordinates for Versions 1..10.
const QR_ALIGNMENT_POS: readonly (readonly number[])[] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

// ISO/IEC 18004 2-bit format indicator per EC level.
const QR_EC_FORMAT_BITS: Readonly<Record<QrEcLevel, number>> = {
  L: 1,
  M: 0,
  Q: 3,
  H: 2,
};

function gfMul(x: number, y: number): number {
  let z = 0;
  for (let i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsComputeDivisor(degree: number): Uint8Array {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i++) {
    for (let j = 0; j < degree; j++) {
      result[j] = gfMul(result[j] ?? 0, root);
      if (j + 1 < degree) {
        result[j] = (result[j] ?? 0) ^ (result[j + 1] ?? 0);
      }
    }
    root = gfMul(root, 0x02);
  }
  return result;
}

function rsComputeRemainder(data: Uint8Array, divisor: Uint8Array): Uint8Array {
  const result = new Uint8Array(divisor.length);
  for (let i = 0; i < data.length; i++) {
    const factor = (data[i] ?? 0) ^ (result[0] ?? 0);
    result.copyWithin(0, 1);
    result[divisor.length - 1] = 0;
    for (let j = 0; j < divisor.length; j++) {
      result[j] = (result[j] ?? 0) ^ gfMul(divisor[j] ?? 0, factor);
    }
  }
  return result;
}

function appendBits(val: number, len: number, out: number[]): void {
  for (let i = len - 1; i >= 0; i--) {
    out.push((val >>> i) & 1);
  }
}

function qrMaskBit(mask: number, row: number, col: number): boolean {
  switch (mask) {
    case 0:
      return (row + col) % 2 === 0;
    case 1:
      return row % 2 === 0;
    case 2:
      return col % 3 === 0;
    case 3:
      return (row + col) % 3 === 0;
    case 4:
      return (Math.floor(row / 2) + Math.floor(col / 2)) % 2 === 0;
    case 5:
      return ((row * col) % 2) + ((row * col) % 3) === 0;
    case 6:
      return (((row * col) % 2) + ((row * col) % 3)) % 2 === 0;
    default:
      return (((row + col) % 2) + ((row * col) % 3)) % 2 === 0;
  }
}

function drawFormatBits(
  modules: boolean[][],
  isFunc: boolean[][],
  ecLevel: QrEcLevel,
  mask: number,
): void {
  const size = modules.length;
  const data = (QR_EC_FORMAT_BITS[ecLevel] << 3) | mask;
  let rem = data;
  for (let i = 0; i < 10; i++) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  const setMod = (r: number, c: number, dark: boolean) => {
    const row = modules[r];
    const fnRow = isFunc[r];
    if (row) row[c] = dark;
    if (fnRow) fnRow[c] = true;
  };

  for (let i = 0; i <= 5; i++) setMod(i, 8, ((bits >>> i) & 1) !== 0);
  setMod(7, 8, ((bits >>> 6) & 1) !== 0);
  setMod(8, 8, ((bits >>> 7) & 1) !== 0);
  setMod(8, 7, ((bits >>> 8) & 1) !== 0);
  for (let i = 9; i < 15; i++) setMod(8, 14 - i, ((bits >>> i) & 1) !== 0);

  for (let i = 0; i < 8; i++) setMod(8, size - 1 - i, ((bits >>> i) & 1) !== 0);
  for (let i = 8; i < 15; i++)
    setMod(size - 15 + i, 8, ((bits >>> i) & 1) !== 0);
  setMod(size - 8, 8, true);
}

function computeMaskPenalty(modules: boolean[][]): number {
  const size = modules.length;
  let score = 0;

  // Rule 1: Runs of >= 5 consecutive modules of identical color in rows & columns
  for (let r = 0; r < size; r++) {
    const row = modules[r]!;
    let runLen = 1;
    for (let c = 1; c < size; c++) {
      if (row[c] === row[c - 1]) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }
  for (let c = 0; c < size; c++) {
    let runLen = 1;
    for (let r = 1; r < size; r++) {
      if (modules[r]![c] === modules[r - 1]![c]) {
        runLen++;
      } else {
        if (runLen >= 5) score += 3 + (runLen - 5);
        runLen = 1;
      }
    }
    if (runLen >= 5) score += 3 + (runLen - 5);
  }

  // Rule 2: 2x2 blocks of identical color
  for (let r = 0; r < size - 1; r++) {
    const r0 = modules[r]!;
    const r1 = modules[r + 1]!;
    for (let c = 0; c < size - 1; c++) {
      const v = r0[c];
      if (v === r0[c + 1] && v === r1[c] && v === r1[c + 1]) {
        score += 3;
      }
    }
  }

  // Rule 3: 1:1:3:1:1 finder-like pattern preceded or followed by 4 light modules
  const isLightAt = (r: number, c: number): boolean => {
    if (r < 0 || r >= size || c < 0 || c >= size) return true;
    return modules[r]![c] === false;
  };
  for (let r = 0; r < size; r++) {
    const row = modules[r]!;
    for (let c = 0; c <= size - 7; c++) {
      if (
        row[c] &&
        !row[c + 1] &&
        row[c + 2] &&
        row[c + 3] &&
        row[c + 4] &&
        !row[c + 5] &&
        row[c + 6]
      ) {
        const leftLight =
          isLightAt(r, c - 1) &&
          isLightAt(r, c - 2) &&
          isLightAt(r, c - 3) &&
          isLightAt(r, c - 4);
        const rightLight =
          isLightAt(r, c + 7) &&
          isLightAt(r, c + 8) &&
          isLightAt(r, c + 9) &&
          isLightAt(r, c + 10);
        if (leftLight || rightLight) score += 40;
      }
    }
  }
  for (let c = 0; c < size; c++) {
    for (let r = 0; r <= size - 7; r++) {
      if (
        modules[r]![c] &&
        !modules[r + 1]![c] &&
        modules[r + 2]![c] &&
        modules[r + 3]![c] &&
        modules[r + 4]![c] &&
        !modules[r + 5]![c] &&
        modules[r + 6]![c]
      ) {
        const topLight =
          isLightAt(r - 1, c) &&
          isLightAt(r - 2, c) &&
          isLightAt(r - 3, c) &&
          isLightAt(r - 4, c);
        const botLight =
          isLightAt(r + 7, c) &&
          isLightAt(r + 8, c) &&
          isLightAt(r + 9, c) &&
          isLightAt(r + 10, c);
        if (topLight || botLight) score += 40;
      }
    }
  }

  // Rule 4: Dark/light module balance
  let darkCount = 0;
  for (let r = 0; r < size; r++) {
    const row = modules[r]!;
    for (let c = 0; c < size; c++) {
      if (row[c]) darkCount++;
    }
  }
  const total = size * size;
  score += Math.floor(Math.abs(darkCount * 20 - total * 10) / total) * 10;

  return score;
}

/**
 * Encodes `text` as a standards-compliant ISO/IEC 18004 QR Code boolean module matrix
 * (`true` = dark module, `false` = light module) using UTF-8 Byte mode across Versions 1–10,
 * GF(256) Reed-Solomon error correction, function patterns, and 8-mask penalty evaluation.
 *
 * @param text UTF-8 string payload to encode.
 * @param ecLevel Error correction level (`"L" | "M" | "Q" | "H"`, default `"M"`).
 * @returns Square 2D boolean matrix of dimension `17 + 4 * version` (`21..57`).
 */
export function encodeQrMatrix(
  text: string,
  ecLevel: QrEcLevel = "M",
): boolean[][] {
  const level: QrEcLevel =
    ecLevel === "L" || ecLevel === "M" || ecLevel === "Q" || ecLevel === "H"
      ? ecLevel
      : "M";
  const utf8 = new TextEncoder().encode(String(text ?? ""));

  // Select smallest Version 1..10 capable of holding Byte-mode header + payload
  let version = 0;
  for (let v = 1; v <= 10; v++) {
    const totalCw = QR_TOTAL_CODEWORDS[v] ?? 0;
    const ecCw =
      (QR_EC_PER_BLOCK[level][v] ?? 0) * (QR_NUM_BLOCKS[level][v] ?? 0);
    const dataCapacityBits = (totalCw - ecCw) * 8;
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + utf8.length * 8 <= dataCapacityBits) {
      version = v;
      break;
    }
  }
  if (version === 0) {
    throw new Error(
      `QR payload length (${utf8.length} UTF-8 bytes) exceeds Version 10-${level} capacity`,
    );
  }

  const totalCw = QR_TOTAL_CODEWORDS[version]!;
  const ecPerBlock = QR_EC_PER_BLOCK[level][version]!;
  const numBlocks = QR_NUM_BLOCKS[level][version]!;
  const dataCwCount = totalCw - ecPerBlock * numBlocks;
  const dataCapacityBits = dataCwCount * 8;

  // Build data bit stream: Byte mode (0100) + character count + UTF-8 bytes + terminator + pad bytes
  const bits: number[] = [];
  appendBits(0b0100, 4, bits);
  appendBits(utf8.length, version <= 9 ? 8 : 16, bits);
  for (let i = 0; i < utf8.length; i++) {
    appendBits(utf8[i] ?? 0, 8, bits);
  }
  appendBits(0, Math.min(4, dataCapacityBits - bits.length), bits);
  appendBits(0, (8 - (bits.length % 8)) % 8, bits);
  let padToggle = 0;
  while (bits.length < dataCapacityBits) {
    appendBits(padToggle === 0 ? 0xec : 0x11, 8, bits);
    padToggle ^= 1;
  }

  const dataBytes = new Uint8Array(dataCwCount);
  for (let i = 0; i < bits.length; i++) {
    const idx = i >>> 3;
    dataBytes[idx] = ((dataBytes[idx] ?? 0) << 1) | (bits[i] ?? 0);
  }

  // Split into short & long blocks, compute GF(256) Reed-Solomon ECC, and interleave
  const numShortBlocks = numBlocks - (dataCwCount % numBlocks);
  const shortBlockLen = Math.floor(dataCwCount / numBlocks);
  const rsDiv = rsComputeDivisor(ecPerBlock);

  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let b = 0; b < numBlocks; b++) {
    const blockLen = shortBlockLen + (b < numShortBlocks ? 0 : 1);
    const block = dataBytes.subarray(offset, offset + blockLen);
    offset += blockLen;
    dataBlocks.push(block);
    ecBlocks.push(rsComputeRemainder(block, rsDiv));
  }

  const allCodewords: number[] = [];
  const maxDataLen = shortBlockLen + (numShortBlocks < numBlocks ? 1 : 0);
  for (let i = 0; i < maxDataLen; i++) {
    for (let b = 0; b < numBlocks; b++) {
      const blk = dataBlocks[b]!;
      if (i < blk.length) allCodewords.push(blk[i] ?? 0);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let b = 0; b < numBlocks; b++) {
      allCodewords.push(ecBlocks[b]![i] ?? 0);
    }
  }

  // Construct matrix & function module mask
  const size = 17 + version * 4;
  const baseMods: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );
  const isFunc: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false),
  );

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    baseMods[r]![c] = dark;
    isFunc[r]![c] = true;
  };

  // Timing patterns
  for (let i = 0; i < size; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Three 7x7 finder patterns + 1-module white separators
  const drawFinder = (centerR: number, centerC: number) => {
    for (let dr = -4; dr <= 4; dr++) {
      for (let dc = -4; dc <= 4; dc++) {
        const dist = Math.max(Math.abs(dr), Math.abs(dc));
        setFn(centerR + dr, centerC + dc, dist !== 2 && dist !== 4);
      }
    }
  };
  drawFinder(3, 3);
  drawFinder(3, size - 4);
  drawFinder(size - 4, 3);

  // Alignment patterns (Versions 2..10)
  const alignCoords = QR_ALIGNMENT_POS[version] ?? [];
  for (let i = 0; i < alignCoords.length; i++) {
    for (let j = 0; j < alignCoords.length; j++) {
      if (
        (i === 0 && j === 0) ||
        (i === 0 && j === alignCoords.length - 1) ||
        (i === alignCoords.length - 1 && j === 0)
      ) {
        continue;
      }
      const cr = alignCoords[i]!;
      const cc = alignCoords[j]!;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFn(cr + dr, cc + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Reserve format info bits (and dark module)
  drawFormatBits(baseMods, isFunc, level, 0);

  // Version information bits (Versions 7..10)
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const vBits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = ((vBits >>> i) & 1) !== 0;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFn(a, b, dark);
      setFn(b, a, dark);
    }
  }

  // Zigzag placement of interleaved data + ECC codewords
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r]![c]) {
          let dark = false;
          if (bitIdx < totalBits) {
            const cw = allCodewords[bitIdx >>> 3] ?? 0;
            dark = ((cw >>> (7 - (bitIdx & 7))) & 1) !== 0;
            bitIdx++;
          }
          baseMods[r]![c] = dark;
        }
      }
    }
  }

  // Evaluate all 8 ISO/IEC 18004 masks and pick the lowest penalty
  let bestMatrix: boolean[][] = baseMods;
  let bestPenalty = Number.POSITIVE_INFINITY;
  for (let mask = 0; mask < 8; mask++) {
    const candidate: boolean[][] = baseMods.map((row) => row.slice());
    for (let r = 0; r < size; r++) {
      const cRow = candidate[r]!;
      const fRow = isFunc[r]!;
      for (let c = 0; c < size; c++) {
        if (!fRow[c] && qrMaskBit(mask, r, c)) {
          cRow[c] = !cRow[c];
        }
      }
    }
    drawFormatBits(candidate, isFunc, level, mask);
    const penalty = computeMaskPenalty(candidate);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestMatrix = candidate;
    }
  }

  return bestMatrix;
}

function escapeXmlAttr(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Renders an ISO/IEC 18004 QR Code for `text` as a crisp, self-contained `<svg>` string
 * with configurable pixel `size`, quiet-zone `margin`, colors, and error correction level.
 *
 * @param text UTF-8 string payload to encode.
 * @param opts Optional SVG sizing, margin, foreground/background color, and EC level settings.
 * @returns Complete `<svg xmlns="http://www.w3.org/2000/svg" ...>` markup string.
 */
export function encodeQrSvg(text: string, opts: QrSvgOptions = {}): string {
  const matrix = encodeQrMatrix(text, opts.ecLevel ?? "M");
  const modCount = matrix.length;
  const margin =
    opts.margin !== undefined ? Math.max(0, Math.trunc(opts.margin)) : 4;
  const size =
    opts.size !== undefined ? Math.max(32, Math.trunc(opts.size)) : 200;
  const fg = escapeXmlAttr(opts.fg ?? "#0f172a");
  const bg = escapeXmlAttr(opts.bg ?? "#ffffff");
  const viewSize = modCount + margin * 2;

  const parts: string[] = [];
  for (let r = 0; r < modCount; r++) {
    const row = matrix[r]!;
    let c = 0;
    while (c < modCount) {
      if (!row[c]) {
        c++;
        continue;
      }
      let run = 1;
      while (c + run < modCount && row[c + run]) run++;
      parts.push(`M${c + margin} ${r + margin}h${run}v1h-${run}z`);
      c += run;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" ` +
    `viewBox="0 0 ${viewSize} ${viewSize}" shape-rendering="crispEdges" role="img" aria-label="QR Code">` +
    `<rect width="${viewSize}" height="${viewSize}" fill="${bg}"/>` +
    `<path fill="${fg}" d="${parts.join("")}"/>` +
    `</svg>`
  );
}

// ============================================================================
// Pack 2 Stylesheet (String.raw — NO backticks, ${ }, </script>, or </style>)
// ============================================================================

/** Theme-aware stylesheet for Pack 2 components, concatenated into `<style id="sgu-style">`. */
export const PACK_GRID_VIZ_CSS: string = String.raw`
/* Pack 2: Data Grid, Visualization & Smart Media/Input Components */
.sgu-gv-btn{display:inline-flex;align-items:center;justify-content:center;gap:5px;height:26px;padding:0 9px;border-radius:var(--sg-radius-md,6px);border:1px solid var(--sg-hairline,rgba(148,163,184,.28));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 6%,var(--card-bg,#1e293b));color:var(--theme-fg,#e2e8f0);font-size:11.5px;font-weight:600;cursor:pointer;user-select:none;transition:background-color .14s ease,border-color .14s ease,color .14s ease}
.sgu-gv-btn:hover{background:color-mix(in srgb,var(--accent,#38bdf8) 14%,var(--card-bg,#1e293b));border-color:color-mix(in srgb,var(--accent,#38bdf8) 52%,var(--sg-hairline,rgba(148,163,184,.35)))}
.sgu-gv-btn.sgu-on{background:color-mix(in srgb,var(--accent,#38bdf8) 22%,var(--card-bg,#1e293b));border-color:var(--accent,#38bdf8);color:var(--accent,#38bdf8);font-weight:700}
.sgu-gv-btn.sgu-pri{background:var(--accent,#38bdf8);border-color:color-mix(in srgb,var(--accent,#38bdf8) 76%,#000 24%);color:#fff}
.sgu-gv-btn.sgu-pri:hover{filter:brightness(1.07)}
.sgu-gv-btn.sgu-rec{background:color-mix(in srgb,var(--danger,#ef4444) 18%,var(--card-bg,#1e293b));border-color:color-mix(in srgb,var(--danger,#ef4444) 65%,transparent);color:var(--danger,#ef4444)}
.sgu-gv-btn[disabled]{opacity:.45;cursor:not-allowed;pointer-events:none}
.sgu-gv-btn:focus-visible,.sgu-sg-vp:focus-visible,.sgu-sg-th:focus-visible,.sgu-msc-pill:focus-visible,.sgu-ui-inp:focus-visible,.sgu-ui-sel:focus-visible,.sgu-ic-cv:focus-visible,.sgu-gt-bar:focus-visible{outline:2px solid var(--sg-focus-ring,var(--accent,#38bdf8));outline-offset:2px}

/* 1. spreadsheetGrid */
.sgu-sg{display:flex;flex-direction:column;height:100%;width:100%;overflow:hidden;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.26));background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0)}
.sgu-sg-tb{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:5px 8px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.22));background:color-mix(in srgb,var(--card-bg,#1e293b) 92%,var(--theme-fg,#e2e8f0) 8%);flex:0 0 auto}
.sgu-sg-tb-acts{display:flex;align-items:center;gap:6px}
.sgu-sg-stat{font-size:11.5px;color:var(--theme-muted,#94a3b8);font-variant-numeric:tabular-nums}
.sgu-sg-vp{flex:1;min-height:0;overflow:auto;position:relative;outline:none;scrollbar-width:thin}
.sgu-sg-head{display:flex;position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--card-bg,#1e293b) 88%,var(--theme-fg,#e2e8f0) 12%);border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.28));min-width:max-content}
.sgu-sg-th{display:flex;align-items:center;justify-content:space-between;gap:4px;height:30px;padding:0 8px;font-size:11.5px;font-weight:700;color:var(--theme-fg,#e2e8f0);border-right:1px solid var(--sg-hairline,rgba(148,163,184,.2));user-select:none;cursor:pointer;flex:0 0 auto;background:inherit}
.sgu-sg-th:hover{background:color-mix(in srgb,var(--accent,#38bdf8) 12%,var(--card-bg,#1e293b))}
.sgu-sg-th.sgu-sg-num{justify-content:center;color:var(--theme-muted,#94a3b8);cursor:default}
.sgu-sg-th.sgu-sg-pin,.sgu-sg-cell.sgu-sg-pin{position:sticky;z-index:3;background:color-mix(in srgb,var(--card-bg,#1e293b) 96%,var(--theme-fg,#e2e8f0) 4%);box-shadow:1px 0 0 var(--sg-hairline,rgba(148,163,184,.3))}
.sgu-sg-head .sgu-sg-th.sgu-sg-pin{z-index:6;background:color-mix(in srgb,var(--card-bg,#1e293b) 86%,var(--theme-fg,#e2e8f0) 14%)}
.sgu-sg-body{position:relative;min-width:max-content}
.sgu-sg-row{display:flex;position:absolute;left:0;min-width:max-content;border-bottom:1px solid color-mix(in srgb,var(--sg-hairline,rgba(148,163,184,.2)) 65%,transparent)}
.sgu-sg-row:nth-child(even){background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 2.5%,transparent)}
.sgu-sg-row:hover .sgu-sg-cell:not(.sgu-sg-editing):not(.sgu-active),.sgu-sg-table tbody tr:hover td:not(.sgu-sg-editing){background:color-mix(in srgb,var(--accent,var(--rad-accent,#6366f1)) 6%,var(--card-bg,var(--rad-surface,#1e293b)))}
.sgu-sg-row:hover .sgu-sg-cell.sgu-sg-pin:not(.sgu-sg-editing):not(.sgu-active),.sgu-sg-table tbody tr:hover td.sgu-sg-pin:not(.sgu-sg-editing){background:color-mix(in srgb,var(--accent,var(--rad-accent,#6366f1)) 8%,var(--card-bg,var(--rad-surface,#1e293b)))}
.sgu-sg-cell{position:relative;display:flex;align-items:center;padding:0 8px;font-size:12.5px;border-right:1px solid color-mix(in srgb,var(--sg-hairline,rgba(148,163,184,.2)) 70%,transparent);flex:0 0 auto;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;cursor:cell;user-select:none}
.sgu-sg-cell.sgu-sg-gutter{justify-content:center;font-size:11px;color:var(--theme-muted,#94a3b8);font-variant-numeric:tabular-nums;cursor:default}
.sgu-sg-cell.sgu-active{box-shadow:inset 0 0 0 2px var(--accent,#38bdf8);background:color-mix(in srgb,var(--accent,#38bdf8) 10%,var(--card-bg,#1e293b));z-index:2}
.sgu-sg-cell.sgu-dirty::after{content:"";position:absolute;top:0;right:0;border-style:solid;border-width:0 7px 7px 0;border-color:transparent var(--warning,#f59e0b) transparent transparent}
.sgu-sg-cell.sgu-ro{color:var(--theme-muted,#94a3b8)}
.sgu-sg-ed{width:100%;height:100%;border:0;outline:0;background:var(--input-bg,var(--card-bg,#0f172a));color:var(--theme-fg,#e2e8f0);font:inherit;padding:0 2px}

/* 2. multiSeriesChart */
.sgu-msc{display:flex;flex-direction:column;height:100%;width:100%;padding:10px 12px;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.26));background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0);position:relative;overflow:hidden}
.sgu-msc-hd{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:6px;flex:0 0 auto}
.sgu-msc-title{font-weight:700;font-size:13px;letter-spacing:-.01em}
.sgu-msc-leg{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-left:auto}
.sgu-msc-pill{display:inline-flex;align-items:center;gap:5px;height:22px;padding:0 8px;border-radius:999px;border:1px solid var(--sg-hairline,rgba(148,163,184,.28));background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 5%,transparent);color:var(--theme-fg,#e2e8f0);font-size:11px;font-weight:600;cursor:pointer;transition:opacity .14s ease,background-color .14s ease}
.sgu-msc-pill:hover{background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 11%,transparent)}
.sgu-msc-pill.sgu-off{opacity:.42;text-decoration:line-through}
.sgu-msc-dot{width:8px;height:8px;border-radius:50%;flex:0 0 auto}
.sgu-msc-stage{flex:1;min-height:0;position:relative;width:100%}
.sgu-msc-stage svg{width:100%;height:100%;display:block;overflow:visible}
.sgu-msc-thresh-pill{fill:color-mix(in srgb,var(--card-bg,#0f172a) 92%,transparent)}
.sgu-msc-thresh-lbl{fill:color-mix(in srgb,var(--sgu-th-c,var(--warning,#f59e0b)) 52%,var(--theme-fg,#e2e8f0))}
.sgu-msc-pt,.sgu-msc-bar{cursor:pointer;transition:opacity .12s ease}
.sgu-msc-bar:hover{opacity:.86}
.sgu-msc-tip{position:absolute;pointer-events:none;z-index:10;min-width:124px;padding:6px 9px;border-radius:var(--sg-radius-md,6px);background:color-mix(in srgb,var(--card-bg,#0f172a) 95%,var(--theme-fg,#fff) 5%);border:1px solid var(--sg-hairline,rgba(148,163,184,.34));box-shadow:0 6px 18px rgba(0,0,0,.32);font-size:11.5px;display:none}
.sgu-msc-tip-hd{font-weight:700;margin-bottom:4px;padding-bottom:3px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.2))}
.sgu-msc-tip-row{display:flex;align-items:center;justify-content:space-between;gap:10px;line-height:1.5;font-variant-numeric:tabular-nums}

/* 3. ganttTimeline */
.sgu-gt{display:flex;flex-direction:column;height:100%;width:100%;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.26));background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0);overflow:hidden}
.sgu-gt-top{display:flex;align-items:center;justify-content:space-between;padding:5px 10px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.22));font-size:12px;font-weight:700;background:color-mix(in srgb,var(--card-bg,#1e293b) 92%,var(--theme-fg,#e2e8f0) 8%)}
.sgu-gt-wrap{display:flex;flex:1;min-height:0;overflow:auto;position:relative;scrollbar-width:thin}
.sgu-gt-side{position:sticky;left:0;z-index:5;width:216px;flex:0 0 216px;background:color-mix(in srgb,var(--card-bg,#1e293b) 96%,var(--theme-fg,#e2e8f0) 4%);border-right:1px solid var(--sg-hairline,rgba(148,163,184,.28))}
.sgu-gt-side-hd{height:28px;display:flex;align-items:center;padding:0 10px;font-size:11px;font-weight:700;color:var(--theme-muted,#94a3b8);border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.26));position:sticky;top:0;background:inherit;z-index:6}
.sgu-gt-side-row{height:34px;display:flex;align-items:center;gap:6px;padding:0 10px;font-size:12px;border-bottom:1px solid color-mix(in srgb,var(--sg-hairline,rgba(148,163,184,.18)) 70%,transparent);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.sgu-gt-side-row>span:last-child{overflow:hidden;text-overflow:ellipsis;min-width:0}
.sgu-gt-grp{font-size:9.5px;font-weight:700;padding:1px 5px;border-radius:4px;background:color-mix(in srgb,var(--accent,#38bdf8) 16%,transparent);color:var(--accent,#38bdf8);flex:0 0 auto}
.sgu-gt-main{position:relative;flex:1 0 auto}
.sgu-gt-dates{display:flex;height:28px;position:sticky;top:0;z-index:4;background:color-mix(in srgb,var(--card-bg,#1e293b) 90%,var(--theme-fg,#e2e8f0) 10%);border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.26))}
.sgu-gt-day{flex:0 0 auto;display:flex;align-items:center;justify-content:center;font-size:10px;color:var(--theme-muted,#94a3b8);border-right:1px solid color-mix(in srgb,var(--sg-hairline,rgba(148,163,184,.16)) 65%,transparent);font-variant-numeric:tabular-nums;user-select:none}
.sgu-gt-day.sgu-wknd{background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 4%,transparent)}
.sgu-gt-canvas{position:relative}
.sgu-gt-gridrow{height:34px;border-bottom:1px solid color-mix(in srgb,var(--sg-hairline,rgba(148,163,184,.18)) 70%,transparent)}
.sgu-gt-today{position:absolute;top:0;bottom:0;width:2px;background:var(--danger,#ef4444);z-index:3;pointer-events:none}
.sgu-gt-today-tag{position:absolute;top:2px;left:3px;padding:1px 4px;border-radius:3px;background:var(--danger,#ef4444);color:#fff;font-size:9px;font-weight:700;line-height:1.2}
.sgu-gt-deps{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;overflow:visible}
.sgu-gt-bar{position:absolute;height:22px;border-radius:6px;background:color-mix(in srgb,var(--sgu-tc,var(--accent,#38bdf8)) 30%,var(--card-bg,#1e293b));border:1px solid var(--sgu-tc,var(--accent,#38bdf8));display:flex;align-items:center;overflow:hidden;cursor:grab;user-select:none;touch-action:none;z-index:3}
.sgu-gt-bar:active{cursor:grabbing}
.sgu-gt-prog{position:absolute;left:0;top:0;bottom:0;background:color-mix(in srgb,var(--sgu-tc,var(--accent,#38bdf8)) 68%,transparent);pointer-events:none}
.sgu-gt-bar-lbl{position:relative;z-index:1;padding:0 8px;font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
.sgu-gt-grip{position:absolute;top:0;bottom:0;width:7px;cursor:ew-resize;z-index:2}
.sgu-gt-grip-l{left:0}.sgu-gt-grip-r{right:0}

/* 4. qrCode */
.sgu-qr{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;height:100%;width:100%;padding:10px;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.26));background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0);text-align:center}
.sgu-qr-title{flex:0 0 auto;font-size:12.5px;font-weight:700;line-height:1.3;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sgu-qr-box{flex:0 1 auto;min-height:0;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;padding:4px;border-radius:8px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,.18);line-height:0}
.sgu-qr-box svg{display:block;max-width:100%;max-height:100%;width:auto;height:auto}
.sgu-qr-cap{flex:0 0 auto;font-size:11px;line-height:1.3;color:var(--theme-muted,#94a3b8);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sgu-qr-acts{flex:0 0 auto;display:flex;align-items:center;gap:6px;margin-top:2px}

/* 5. unitInput */
.sgu-ui{display:flex;align-items:center;height:100%;width:100%;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.32));background:var(--input-bg,var(--card-bg,#1e293b));color:var(--theme-fg,#e2e8f0);overflow:hidden;transition:border-color .15s ease,box-shadow .15s ease}
.sgu-ui:focus-within{border-color:var(--accent,#38bdf8);box-shadow:0 0 0 3px var(--sg-focus-glow,color-mix(in srgb,var(--accent,#38bdf8) 22%,transparent))}
.sgu-ui-lbl{padding:0 9px;font-size:11.5px;font-weight:600;color:var(--theme-muted,#94a3b8);border-right:1px solid var(--sg-hairline,rgba(148,163,184,.22));white-space:nowrap;user-select:none}
.sgu-ui-inp{flex:1;min-width:0;height:100%;border:0;outline:0;background:transparent;color:inherit;padding:0 10px;font-size:13px;font-variant-numeric:tabular-nums;font-family:inherit}
.sgu-ui-sel{height:100%;border:0;border-left:1px solid var(--sg-hairline,rgba(148,163,184,.24));outline:0;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 6%,var(--card-bg,#1e293b));color:var(--accent,#38bdf8);padding:0 8px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit}

/* 6. imageCropper */
.sgu-ic{display:flex;flex-direction:column;height:100%;width:100%;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.26));background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0);overflow:hidden}
.sgu-ic-tb{display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:5px 8px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,.22));background:color-mix(in srgb,var(--card-bg,#1e293b) 92%,var(--theme-fg,#e2e8f0) 8%)}
.sgu-ic-sep{width:1px;height:18px;background:var(--sg-hairline,rgba(148,163,184,.28));margin:0 2px}
.sgu-ic-grow{flex:1}
.sgu-ic-stage{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:6px;background:color-mix(in srgb,#020617 32%,var(--card-bg,#0f172a));overflow:hidden;position:relative}
.sgu-ic-cv{max-width:100%;max-height:100%;border-radius:4px;cursor:crosshair;touch-action:none;border:1px solid var(--sg-hairline,rgba(148,163,184,.25))}

/* 7. micRecorder */
.sgu-mr{display:flex;align-items:center;gap:10px;height:100%;width:100%;padding:10px 12px;border-radius:var(--sg-radius-md,8px);border:1px solid var(--sg-hairline,rgba(148,163,184,.26));background:var(--card-bg,#1e293b);color:var(--theme-fg,#e2e8f0)}
.sgu-mr-mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px}
.sgu-mr-info{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11.5px}
.sgu-mr-time{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:700;font-size:13px;font-variant-numeric:tabular-nums}
.sgu-mr-badge{padding:1px 7px;border-radius:999px;font-size:10.5px;font-weight:700;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 10%,transparent);color:var(--theme-muted,#94a3b8)}
.sgu-mr-badge.sgu-live{background:color-mix(in srgb,var(--danger,#ef4444) 20%,transparent);color:var(--danger,#ef4444)}
.sgu-mr-badge.sgu-done{background:color-mix(in srgb,var(--success,#22c55e) 20%,transparent);color:var(--success,#22c55e)}
.sgu-mr-meter{display:flex;align-items:flex-end;gap:2px;height:24px;padding:2px 4px;border-radius:5px;background:color-mix(in srgb,var(--theme-fg,#e2e8f0) 5%,transparent)}
.sgu-mr-bar{flex:1;min-height:3px;height:18%;border-radius:2px;background:var(--accent,#38bdf8);transition:height .08s linear,background-color .12s ease}
.sgu-mr-acts{display:flex;align-items:center;gap:5px}

@media (prefers-reduced-motion:reduce){
  .sgu-gv-btn,.sgu-msc-pill,.sgu-msc-pt,.sgu-msc-bar,.sgu-ui,.sgu-mr-bar{transition:none!important;animation:none!important}
}
`;

// ============================================================================
// Pack 2 Client Runtime (String.raw — NO backticks, ${ }, </script>, or </style>)
// ============================================================================

/** Browser-safe IIFE registering all 7 Pack 2 components on `window.SimpleUI.reg`. */
export const PACK_GRID_VIZ_JS: string = String.raw`
(function(){
var U = (typeof window !== "undefined" && window.SimpleUI) || null;
if (!U || !U.reg) return;
var R = U.reg;
var SVG_NS = "http://www.w3.org/2000/svg";
var PALETTE = ["#38bdf8", "#a78bfa", "#34d399", "#fbbf24", "#f87171", "#f472b6", "#2dd4bf"];

function E(tag, cls, text) {
  var el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text !== undefined && text !== null) el.textContent = String(text);
  if (tag === "button") {
    el.type = "button";
    el.setAttribute("data-no-theme", "1");
  }
  return el;
}

function SE(tag, attrs) {
  var el = document.createElementNS(SVG_NS, tag);
  if (attrs) {
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k) && attrs[k] !== undefined && attrs[k] !== null) {
        el.setAttribute(k, String(attrs[k]));
      }
    }
  }
  return el;
}

function nt(node) {
  if (node && node.querySelectorAll) {
    var bs = node.querySelectorAll("button");
    for (var i = 0; i < bs.length; i++) bs[i].setAttribute("data-no-theme", "1");
  }
  return node;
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
    try { fn(val); } catch (e) {}
  }
}

function mkBtn(label, cls, fn) {
  var b = E("button", "sgu-gv-btn" + (cls ? " " + cls : ""), label);
  if (fn) on(b, "click", fn);
  return b;
}

function escAttr(s) {
  return String(s === undefined || s === null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function writeClip(text) {
  var str = String(text === undefined || text === null ? "" : text);
  if (typeof window.__radClipboardWrite === "function") {
    try { return Promise.resolve(window.__radClipboardWrite(str)); } catch (e) {}
  }
  if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    return navigator.clipboard.writeText(str).catch(function(){});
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

function cloneVal(v) {
  if (Array.isArray(v)) return v.map(cloneVal);
  if (v && typeof v === "object") {
    var o = {};
    for (var k in v) {
      if (Object.prototype.hasOwnProperty.call(v, k)) o[k] = cloneVal(v[k]);
    }
    return o;
  }
  return v;
}

/* ---- Shared Unit Conversion in Client JS ---- */
var UNIT_PRESETS_JS = {
  duration: { ms: 1, s: 1000, min: 60000, h: 3600000 },
  bytes: { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
  length: { px: 1, rem: 16, em: 16, "%": 0.16 },
  temperature: { C: 1, F: 1, K: 1 },
  frequency: { Hz: 1, kHz: 1000, MHz: 1000000, GHz: 1000000000 }
};

function findFactor(map, u) {
  if (!map || !u) return undefined;
  if (map[u] !== undefined) return map[u];
  var tr = String(u).trim();
  if (map[tr] !== undefined) return map[tr];
  var lo = tr.toLowerCase();
  for (var k in map) {
    if (Object.prototype.hasOwnProperty.call(map, k) && k.toLowerCase() === lo) return map[k];
  }
  return undefined;
}

function normTemp(u) {
  var s = String(u || "").trim().replace(/^\u00B0/, "").toUpperCase();
  return (s === "C" || s === "F" || s === "K") ? s : null;
}

function convertUnitJS(val, fromU, toU, custom) {
  var n = Number(val);
  if (!isFinite(n)) return 0;
  if (fromU === toU) return n;
  if (custom) {
    var cf = findFactor(custom, fromU);
    var ct = findFactor(custom, toU);
    if (cf !== undefined && ct !== undefined && ct !== 0) return (n * cf) / ct;
  }
  var tf = normTemp(fromU), tt = normTemp(toU);
  if (tf && tt) {
    if (tf === tt) return n;
    var cel = tf === "C" ? n : (tf === "F" ? (n - 32) * 5 / 9 : n - 273.15);
    return tt === "C" ? cel : (tt === "F" ? cel * 9 / 5 + 32 : cel + 273.15);
  }
  var names = ["duration", "bytes", "length", "frequency"];
  for (var i = 0; i < names.length; i++) {
    var tbl = UNIT_PRESETS_JS[names[i]];
    var f1 = findFactor(tbl, fromU), f2 = findFactor(tbl, toU);
    if (f1 !== undefined && f2 !== undefined && f2 !== 0) return (n * f1) / f2;
  }
  return n;
}

/* ---- Shared ISO/IEC 18004 QR Encoder in Client JS ---- */
var QR_TOT = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
var QR_EC = {
  L: [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18],
  M: [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26],
  Q: [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24],
  H: [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28]
};
var QR_BLK = {
  L: [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4],
  M: [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5],
  Q: [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8],
  H: [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8]
};
var QR_ALN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
var QR_FMT = { L: 1, M: 0, Q: 3, H: 2 };

function utf8Bytes(str) {
  var s = String(str === undefined || str === null ? "" : str);
  if (typeof TextEncoder !== "undefined") return Array.prototype.slice.call(new TextEncoder().encode(s));
  var out = [];
  for (var i = 0; i < s.length; i++) {
    var c = s.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) { out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f)); }
    else if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) {
      var c2 = s.charCodeAt(++i);
      var cp = 0x10000 + (((c & 0x3ff) << 10) | (c2 & 0x3ff));
      out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else { out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f)); }
  }
  return out;
}

function gfMulJS(x, y) {
  var z = 0;
  for (var i = 7; i >= 0; i--) {
    z = (z << 1) ^ ((z >>> 7) * 0x11d);
    z ^= ((y >>> i) & 1) * x;
  }
  return z;
}

function rsDivJS(deg) {
  var res = [];
  for (var k = 0; k < deg; k++) res.push(0);
  res[deg - 1] = 1;
  var root = 1;
  for (var i = 0; i < deg; i++) {
    for (var j = 0; j < deg; j++) {
      res[j] = gfMulJS(res[j], root);
      if (j + 1 < deg) res[j] ^= res[j + 1];
    }
    root = gfMulJS(root, 2);
  }
  return res;
}

function rsRemJS(data, div) {
  var deg = div.length, res = [];
  for (var k = 0; k < deg; k++) res.push(0);
  for (var i = 0; i < data.length; i++) {
    var factor = data[i] ^ res[0];
    res.shift();
    res.push(0);
    for (var j = 0; j < deg; j++) res[j] ^= gfMulJS(div[j], factor);
  }
  return res;
}

function qrPushBits(val, len, out) {
  for (var i = len - 1; i >= 0; i--) out.push((val >>> i) & 1);
}

function qrMaskAt(m, r, c) {
  if (m === 0) return (r + c) % 2 === 0;
  if (m === 1) return r % 2 === 0;
  if (m === 2) return c % 3 === 0;
  if (m === 3) return (r + c) % 3 === 0;
  if (m === 4) return (Math.floor(r / 2) + Math.floor(c / 2)) % 2 === 0;
  if (m === 5) return ((r * c) % 2) + ((r * c) % 3) === 0;
  if (m === 6) return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
  return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
}

function qrFormatJS(mods, fn, lvl, mask) {
  var sz = mods.length, data = (QR_FMT[lvl] << 3) | mask, rem = data;
  for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  var bits = ((data << 10) | rem) ^ 0x5412;
  function sm(r, c, d) { mods[r][c] = d; fn[r][c] = true; }
  for (var a = 0; a <= 5; a++) sm(a, 8, ((bits >>> a) & 1) !== 0);
  sm(7, 8, ((bits >>> 6) & 1) !== 0);
  sm(8, 8, ((bits >>> 7) & 1) !== 0);
  sm(8, 7, ((bits >>> 8) & 1) !== 0);
  for (var b = 9; b < 15; b++) sm(8, 14 - b, ((bits >>> b) & 1) !== 0);
  for (var k = 0; k < 8; k++) sm(8, sz - 1 - k, ((bits >>> k) & 1) !== 0);
  for (var m = 8; m < 15; m++) sm(sz - 15 + m, 8, ((bits >>> m) & 1) !== 0);
  sm(sz - 8, 8, true);
}

function qrPenaltyJS(mods) {
  var sz = mods.length, sc = 0, r, c, run;
  for (r = 0; r < sz; r++) {
    run = 1;
    for (c = 1; c < sz; c++) {
      if (mods[r][c] === mods[r][c - 1]) run++;
      else { if (run >= 5) sc += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) sc += 3 + (run - 5);
  }
  for (c = 0; c < sz; c++) {
    run = 1;
    for (r = 1; r < sz; r++) {
      if (mods[r][c] === mods[r - 1][c]) run++;
      else { if (run >= 5) sc += 3 + (run - 5); run = 1; }
    }
    if (run >= 5) sc += 3 + (run - 5);
  }
  for (r = 0; r < sz - 1; r++) {
    for (c = 0; c < sz - 1; c++) {
      var v = mods[r][c];
      if (v === mods[r][c + 1] && v === mods[r + 1][c] && v === mods[r + 1][c + 1]) sc += 3;
    }
  }
  function lt(rr, cc) { return rr < 0 || rr >= sz || cc < 0 || cc >= sz ? true : !mods[rr][cc]; }
  for (r = 0; r < sz; r++) {
    for (c = 0; c <= sz - 7; c++) {
      if (mods[r][c] && !mods[r][c + 1] && mods[r][c + 2] && mods[r][c + 3] && mods[r][c + 4] && !mods[r][c + 5] && mods[r][c + 6]) {
        if ((lt(r, c - 1) && lt(r, c - 2) && lt(r, c - 3) && lt(r, c - 4)) || (lt(r, c + 7) && lt(r, c + 8) && lt(r, c + 9) && lt(r, c + 10))) sc += 40;
      }
    }
  }
  for (c = 0; c < sz; c++) {
    for (r = 0; r <= sz - 7; r++) {
      if (mods[r][c] && !mods[r + 1][c] && mods[r + 2][c] && mods[r + 3][c] && mods[r + 4][c] && !mods[r + 5][c] && mods[r + 6][c]) {
        if ((lt(r - 1, c) && lt(r - 2, c) && lt(r - 3, c) && lt(r - 4, c)) || (lt(r + 7, c) && lt(r + 8, c) && lt(r + 9, c) && lt(r + 10, c))) sc += 40;
      }
    }
  }
  var dark = 0;
  for (r = 0; r < sz; r++) for (c = 0; c < sz; c++) if (mods[r][c]) dark++;
  var tot = sz * sz;
  sc += Math.floor(Math.abs(dark * 20 - tot * 10) / tot) * 10;
  return sc;
}

function encodeQrSvgJS(text, opts) {
  opts = opts || {};
  var lvl = (opts.ecLevel === "L" || opts.ecLevel === "M" || opts.ecLevel === "Q" || opts.ecLevel === "H") ? opts.ecLevel : "M";
  var bytes = utf8Bytes(text);
  var ver = 0;
  for (var v = 1; v <= 10; v++) {
    var cap = (QR_TOT[v] - QR_EC[lvl][v] * QR_BLK[lvl][v]) * 8;
    if (4 + (v <= 9 ? 8 : 16) + bytes.length * 8 <= cap) { ver = v; break; }
  }
  if (!ver) { ver = 10; bytes = bytes.slice(0, (QR_TOT[10] - QR_EC[lvl][10] * QR_BLK[lvl][10]) - 3); }
  var totCw = QR_TOT[ver], ecPb = QR_EC[lvl][ver], nBlk = QR_BLK[lvl][ver];
  var dataCw = totCw - ecPb * nBlk, dataBits = dataCw * 8, bits = [];
  qrPushBits(4, 4, bits);
  qrPushBits(bytes.length, ver <= 9 ? 8 : 16, bits);
  for (var i = 0; i < bytes.length; i++) qrPushBits(bytes[i], 8, bits);
  qrPushBits(0, Math.min(4, dataBits - bits.length), bits);
  qrPushBits(0, (8 - (bits.length % 8)) % 8, bits);
  var pad = 0;
  while (bits.length < dataBits) { qrPushBits(pad ? 0x11 : 0xec, 8, bits); pad ^= 1; }
  var dBytes = [];
  for (var bi = 0; bi < dataCw; bi++) dBytes.push(0);
  for (var bIdx = 0; bIdx < bits.length; bIdx++) dBytes[bIdx >>> 3] = (dBytes[bIdx >>> 3] << 1) | bits[bIdx];
  var nShort = nBlk - (dataCw % nBlk), shortLen = Math.floor(dataCw / nBlk), div = rsDivJS(ecPb);
  var dBlks = [], eBlks = [], off = 0;
  for (var b = 0; b < nBlk; b++) {
    var bl = shortLen + (b < nShort ? 0 : 1);
    var sub = dBytes.slice(off, off + bl);
    off += bl;
    dBlks.push(sub);
    eBlks.push(rsRemJS(sub, div));
  }
  var all = [], maxD = shortLen + (nShort < nBlk ? 1 : 0);
  for (var ci = 0; ci < maxD; ci++) for (var b1 = 0; b1 < nBlk; b1++) if (ci < dBlks[b1].length) all.push(dBlks[b1][ci]);
  for (var ei = 0; ei < ecPb; ei++) for (var b2 = 0; b2 < nBlk; b2++) all.push(eBlks[b2][ei]);

  var sz = 17 + ver * 4, mods = [], fn = [];
  for (var r0 = 0; r0 < sz; r0++) {
    var mr = [], fr = [];
    for (var c0 = 0; c0 < sz; c0++) { mr.push(false); fr.push(false); }
    mods.push(mr); fn.push(fr);
  }
  function sf(r, c, d) { if (r >= 0 && r < sz && c >= 0 && c < sz) { mods[r][c] = d; fn[r][c] = true; } }
  for (var t = 0; t < sz; t++) { sf(6, t, t % 2 === 0); sf(t, 6, t % 2 === 0); }
  function fnd(cr, cc) {
    for (var dr = -4; dr <= 4; dr++) for (var dc = -4; dc <= 4; dc++) {
      var dist = Math.max(Math.abs(dr), Math.abs(dc));
      sf(cr + dr, cc + dc, dist !== 2 && dist !== 4);
    }
  }
  fnd(3, 3); fnd(3, sz - 4); fnd(sz - 4, 3);
  var ac = QR_ALN[ver];
  for (var ai = 0; ai < ac.length; ai++) for (var aj = 0; aj < ac.length; aj++) {
    if ((ai === 0 && aj === 0) || (ai === 0 && aj === ac.length - 1) || (ai === ac.length - 1 && aj === 0)) continue;
    for (var adr = -2; adr <= 2; adr++) for (var adc = -2; adc <= 2; adc++) {
      sf(ac[ai] + adr, ac[aj] + adc, Math.max(Math.abs(adr), Math.abs(adc)) !== 1);
    }
  }
  qrFormatJS(mods, fn, lvl, 0);
  if (ver >= 7) {
    var vrem = ver;
    for (var vi = 0; vi < 12; vi++) vrem = (vrem << 1) ^ ((vrem >>> 11) * 0x1f25);
    var vbits = (ver << 12) | vrem;
    for (var vj = 0; vj < 18; vj++) {
      var vd = ((vbits >>> vj) & 1) !== 0, va = sz - 11 + (vj % 3), vb = Math.floor(vj / 3);
      sf(va, vb, vd); sf(vb, va, vd);
    }
  }
  var bitP = 0, totB = all.length * 8;
  for (var right = sz - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    var up = ((right + 1) & 2) === 0;
    for (var vert = 0; vert < sz; vert++) {
      var rr = up ? sz - 1 - vert : vert;
      for (var jj = 0; jj < 2; jj++) {
        var cc = right - jj;
        if (!fn[rr][cc]) {
          var dk = false;
          if (bitP < totB) { dk = ((all[bitP >>> 3] >>> (7 - (bitP & 7))) & 1) !== 0; bitP++; }
          mods[rr][cc] = dk;
        }
      }
    }
  }
  var best = mods, bestP = 1e12;
  for (var mk = 0; mk < 8; mk++) {
    var cand = mods.map(function(row){ return row.slice(); });
    for (var mr2 = 0; mr2 < sz; mr2++) for (var mc2 = 0; mc2 < sz; mc2++) {
      if (!fn[mr2][mc2] && qrMaskAt(mk, mr2, mc2)) cand[mr2][mc2] = !cand[mr2][mc2];
    }
    qrFormatJS(cand, fn, lvl, mk);
    var pen = qrPenaltyJS(cand);
    if (pen < bestP) { bestP = pen; best = cand; }
  }
  var margin = opts.margin !== undefined ? Math.max(0, opts.margin | 0) : 4;
  var pxSize = opts.size !== undefined ? Math.max(32, opts.size | 0) : 156;
  var fg = escAttr(opts.fg || "#0f172a"), bg = escAttr(opts.bg || "#ffffff");
  var vs = sz + margin * 2, dParts = [];
  for (var pr = 0; pr < sz; pr++) {
    var pc = 0;
    while (pc < sz) {
      if (!best[pr][pc]) { pc++; continue; }
      var prun = 1;
      while (pc + prun < sz && best[pr][pc + prun]) prun++;
      dParts.push("M" + (pc + margin) + " " + (pr + margin) + "h" + prun + "v1h-" + prun + "z");
      pc += prun;
    }
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" width="' + pxSize + '" height="' + pxSize +
    '" viewBox="0 0 ' + vs + " " + vs + '" shape-rendering="crispEdges" role="img" aria-label="QR Code">' +
    '<rect width="' + vs + '" height="' + vs + '" fill="' + bg + '"/>' +
    '<path fill="' + fg + '" d="' + dParts.join("") + '"/></svg>';
}

/* ============================================================================
 * 1. spreadsheetGrid
 * ============================================================================ */
R.spreadsheetGrid = function(el, c) {
  var rowH = Math.max(22, Number(c.rowHeight) || 30);
  var showRowNums = c.rowNumbers !== false;
  var showToolbar = c.toolbar !== false;
  var readOnly = !!c.readOnly;
  var gutterW = showRowNums ? 44 : 0;

  var rawCols = Array.isArray(c.columns) ? c.columns : [];
  var rawRows = Array.isArray(c.rows) ? c.rows : [];
  if (!rawCols.length && rawRows.length) {
    if (Array.isArray(rawRows[0])) {
      for (var k0 = 0; k0 < rawRows[0].length; k0++) rawCols.push(String.fromCharCode(65 + (k0 % 26)));
    } else if (rawRows[0] && typeof rawRows[0] === "object") {
      rawCols = Object.keys(rawRows[0]);
    }
  }
  var cols = rawCols.map(function(col, idx) {
    if (typeof col === "string") {
      return { key: col, label: col, type: "text", width: 120, options: [], pinned: false, align: "left", sortable: true, idx: idx };
    }
    return {
      key: String(col.key !== undefined ? col.key : ("col_" + idx)),
      label: String(col.label !== undefined ? col.label : (col.key !== undefined ? col.key : ("Col " + (idx + 1)))),
      type: col.type || "text",
      width: Math.max(52, Number(col.width) || 120),
      options: Array.isArray(col.options) ? col.options.map(String) : [],
      pinned: !!col.pinned,
      align: col.align || (col.type === "number" ? "right" : (col.type === "checkbox" ? "center" : "left")),
      sortable: col.sortable !== false,
      idx: idx
    };
  });

  // Compute sticky left offsets for pinned columns
  var pinRun = gutterW;
  for (var pi = 0; pi < cols.length; pi++) {
    if (cols[pi].pinned) {
      cols[pi].stickyLeft = pinRun;
      pinRun += cols[pi].width;
    } else {
      cols[pi].stickyLeft = null;
    }
  }

  var isObjectMode = false;
  var baseRecords = [];
  var curRecords = [];
  var viewOrder = [];
  var sortCol = -1;
  var sortDir = 0; // 0 none, 1 asc, -1 desc
  var activeRow = 0;
  var activeCol = 0;
  var editing = null; // { row, col }
  var nextRid = 1;

  function coerceForCol(colSpec, rawVal) {
    if (colSpec.type === "checkbox") {
      if (typeof rawVal === "boolean") return rawVal;
      var s = String(rawVal === undefined || rawVal === null ? "" : rawVal).trim().toLowerCase();
      return s === "true" || s === "1" || s === "yes" || s === "x";
    }
    if (colSpec.type === "number") {
      if (rawVal === "" || rawVal === null || rawVal === undefined) return 0;
      var n = Number(rawVal);
      return isNaN(n) ? 0 : n;
    }
    return rawVal === undefined || rawVal === null ? "" : rawVal;
  }

  function loadRows(inputRows) {
    var arr = Array.isArray(inputRows) ? inputRows : [];
    if (arr.length > 0) {
      isObjectMode = !Array.isArray(arr[0]) && typeof arr[0] === "object" && arr[0] !== null;
    } else {
      isObjectMode = rawCols.length > 0 && typeof rawCols[0] === "object";
    }
    baseRecords = [];
    curRecords = [];
    viewOrder = [];
    for (var r = 0; r < arr.length; r++) {
      var rid = nextRid++;
      var vals = [];
      var src = arr[r];
      for (var ci = 0; ci < cols.length; ci++) {
        var rawV = Array.isArray(src) ? src[ci] : (src && typeof src === "object" ? src[cols[ci].key] : "");
        vals.push(coerceForCol(cols[ci], rawV));
      }
      baseRecords.push({ rid: rid, cells: vals.slice() });
      curRecords.push({ rid: rid, cells: vals.slice() });
      viewOrder.push(r);
    }
    sortCol = -1;
    sortDir = 0;
    editing = null;
    if (activeRow >= curRecords.length) activeRow = Math.max(0, curRecords.length - 1);
    if (activeCol >= cols.length) activeCol = 0;
  }

  function applySort() {
    viewOrder = [];
    for (var i = 0; i < curRecords.length; i++) viewOrder.push(i);
    if (sortCol >= 0 && sortDir !== 0 && cols[sortCol]) {
      var colSpec = cols[sortCol];
      viewOrder.sort(function(ia, ib) {
        var va = curRecords[ia].cells[sortCol];
        var vb = curRecords[ib].cells[sortCol];
        var cmp = 0;
        if (colSpec.type === "number" || (typeof va === "number" && typeof vb === "number")) {
          cmp = (Number(va) || 0) - (Number(vb) || 0);
        } else {
          cmp = String(va).localeCompare(String(vb), undefined, { numeric: true, sensitivity: "base" });
        }
        return cmp !== 0 ? cmp * sortDir : (ia - ib);
      });
    }
  }

  function resolveColIdx(colRef) {
    if (typeof colRef === "number") return (colRef >= 0 && colRef < cols.length) ? colRef : -1;
    for (var i = 0; i < cols.length; i++) {
      if (cols[i].key === String(colRef)) return i;
    }
    var parsed = Number(colRef);
    return (!isNaN(parsed) && parsed >= 0 && parsed < cols.length) ? parsed : -1;
  }

  function isCellDirty(dataIdx, ci) {
    if (!baseRecords[dataIdx] || !curRecords[dataIdx]) return true;
    return baseRecords[dataIdx].cells[ci] !== curRecords[dataIdx].cells[ci];
  }

  function getDirtyList() {
    var out = [];
    for (var vr = 0; vr < viewOrder.length; vr++) {
      var di = viewOrder[vr];
      for (var ci = 0; ci < cols.length; ci++) {
        if (isCellDirty(di, ci)) {
          out.push({
            row: vr,
            col: ci,
            key: cols[ci].key,
            oldValue: baseRecords[di] ? baseRecords[di].cells[ci] : undefined,
            newValue: curRecords[di].cells[ci]
          });
        }
      }
    }
    return out;
  }

  function exportRows() {
    var out = [];
    for (var vr = 0; vr < viewOrder.length; vr++) {
      var rec = curRecords[viewOrder[vr]];
      if (isObjectMode) {
        var obj = {};
        for (var ci = 0; ci < cols.length; ci++) obj[cols[ci].key] = rec.cells[ci];
        out.push(obj);
      } else {
        out.push(rec.cells.slice());
      }
    }
    return out;
  }

  function toTsv() {
    var lines = [];
    lines.push(cols.map(function(col){ return col.label; }).join("\t"));
    for (var vr = 0; vr < viewOrder.length; vr++) {
      var rec = curRecords[viewOrder[vr]];
      lines.push(rec.cells.map(function(v){ return String(v === undefined || v === null ? "" : v).replace(/[\t\r\n]/g, " "); }).join("\t"));
    }
    return lines.join("\n");
  }

  var rootWrap = E("div", "sgu-sg");
  var statEl = E("span", "sgu-sg-stat");
  var resetBtn = mkBtn("Reset Edits", "", function() {
    for (var i = 0; i < curRecords.length; i++) {
      if (baseRecords[i]) curRecords[i].cells = baseRecords[i].cells.slice();
    }
    curRecords = curRecords.slice(0, baseRecords.length);
    editing = null;
    applySort();
    render();
    emit(el, "change", { row: -1, col: -1, key: "", oldValue: null, newValue: null, dirtyCount: 0, rows: exportRows() });
  });
  resetBtn.setAttribute("data-action", "reset");
  var copyBtn = mkBtn("Copy TSV", "", function() {
    writeClip(toTsv());
  });
  copyBtn.setAttribute("data-action", "copy-tsv");

  if (showToolbar) {
    var tb = E("div", "sgu-sg-tb");
    var acts = E("div", "sgu-sg-tb-acts");
    acts.appendChild(resetBtn);
    acts.appendChild(copyBtn);
    tb.appendChild(acts);
    tb.appendChild(statEl);
    rootWrap.appendChild(tb);
  }

  var vp = E("div", "sgu-sg-vp");
  vp.tabIndex = 0;
  vp.setAttribute("role", "grid");
  var headEl = E("div", "sgu-sg-head");
  var bodyEl = E("div", "sgu-sg-body");
  vp.appendChild(headEl);
  vp.appendChild(bodyEl);
  rootWrap.appendChild(vp);
  el.appendChild(rootWrap);

  function renderHeader() {
    headEl.textContent = "";
    if (showRowNums) {
      var gth = E("div", "sgu-sg-th sgu-sg-num sgu-sg-pin", "#");
      gth.style.width = gutterW + "px";
      gth.style.left = "0px";
      headEl.appendChild(gth);
    }
    cols.forEach(function(col, ci) {
      var th = E("div", "sgu-sg-th" + (col.pinned ? " sgu-sg-pin" : ""));
      th.style.width = col.width + "px";
      if (col.pinned) th.style.left = col.stickyLeft + "px";
      th.setAttribute("data-col", String(ci));
      th.appendChild(E("span", "", col.label));
      var ind = sortCol === ci ? (sortDir === 1 ? "\u25B2" : (sortDir === -1 ? "\u25BC" : "")) : "";
      th.appendChild(E("span", "", ind));
      if (col.sortable) {
        on(th, "click", function() {
          if (sortCol !== ci) { sortCol = ci; sortDir = 1; }
          else if (sortDir === 1) sortDir = -1;
          else { sortCol = -1; sortDir = 0; }
          editing = null;
          applySort();
          render();
        });
      }
      headEl.appendChild(th);
    });
  }

  function commitSingleCell(vr, ci, nextRaw) {
    if (readOnly || vr < 0 || vr >= viewOrder.length || ci < 0 || ci >= cols.length) return false;
    var colSpec = cols[ci];
    if (colSpec.type === "readonly") return false;
    var di = viewOrder[vr];
    var oldVal = curRecords[di].cells[ci];
    var newVal = coerceForCol(colSpec, nextRaw);
    if (oldVal === newVal) return false;
    curRecords[di].cells[ci] = newVal;
    var dirtyCount = getDirtyList().length;
    emit(el, "change", {
      row: vr,
      col: ci,
      key: colSpec.key,
      oldValue: oldVal,
      newValue: newVal,
      dirtyCount: dirtyCount,
      rows: exportRows()
    });
    return true;
  }

  function renderBody() {
    var totalRows = viewOrder.length;
    bodyEl.style.height = (totalRows * rowH) + "px";
    bodyEl.textContent = "";

    var scrollTop = vp.scrollTop || 0;
    var viewH = vp.clientHeight || 260;
    var startR = Math.max(0, Math.floor(scrollTop / rowH) - 6);
    var endR = Math.min(totalRows, Math.ceil((scrollTop + viewH) / rowH) + 6);

    for (var vr = startR; vr < endR; vr++) {
      (function(rowIdx) {
        var di = viewOrder[rowIdx];
        var rec = curRecords[di];
        var rowEl = E("div", "sgu-sg-row");
        rowEl.style.top = (rowIdx * rowH) + "px";
        rowEl.style.height = rowH + "px";
        rowEl.setAttribute("data-row", String(rowIdx));

        if (showRowNums) {
          var gut = E("div", "sgu-sg-cell sgu-sg-gutter sgu-sg-pin", String(rowIdx + 1));
          gut.style.width = gutterW + "px";
          gut.style.height = rowH + "px";
          gut.style.left = "0px";
          rowEl.appendChild(gut);
        }

        cols.forEach(function(colSpec, colIdx) {
          var val = rec.cells[colIdx];
          var dirty = isCellDirty(di, colIdx);
          var isAct = activeRow === rowIdx && activeCol === colIdx;
          var isEd = editing && editing.row === rowIdx && editing.col === colIdx;
          var cls = "sgu-sg-cell" +
            (colSpec.pinned ? " sgu-sg-pin" : "") +
            (isEd ? " sgu-sg-editing" : "") +
            (isAct ? " sgu-active" : "") +
            (dirty ? " sgu-dirty" : "") +
            (colSpec.type === "readonly" || readOnly ? " sgu-ro" : "");
          var cell = E("div", cls);
          cell.style.width = colSpec.width + "px";
          cell.style.height = rowH + "px";
          cell.style.justifyContent = colSpec.align === "right" ? "flex-end" : (colSpec.align === "center" ? "center" : "flex-start");
          if (colSpec.pinned) cell.style.left = colSpec.stickyLeft + "px";
          cell.setAttribute("data-row", String(rowIdx));
          cell.setAttribute("data-col", String(colIdx));

          if (isEd && !readOnly && colSpec.type !== "readonly" && colSpec.type !== "checkbox") {
            var edNode;
            if (colSpec.type === "select") {
              edNode = E("select", "sgu-sg-ed");
              colSpec.options.forEach(function(optStr) {
                var opt = E("option", "", optStr);
                opt.value = optStr;
                if (String(val) === optStr) opt.selected = true;
                edNode.appendChild(opt);
              });
              on(edNode, "change", function() {
                editing = null;
                commitSingleCell(rowIdx, colIdx, edNode.value);
                render();
                vp.focus();
              });
            } else {
              edNode = E("input", "sgu-sg-ed");
              edNode.type = colSpec.type === "number" ? "number" : "text";
              edNode.value = String(val === undefined || val === null ? "" : val);
            }
            on(edNode, "keydown", function(ke) {
              ke.stopPropagation();
              if (ke.key === "Enter") {
                ke.preventDefault();
                var v = edNode.value;
                editing = null;
                commitSingleCell(rowIdx, colIdx, v);
                if (activeRow + 1 < viewOrder.length) activeRow++;
                render();
                vp.focus();
              } else if (ke.key === "Escape") {
                ke.preventDefault();
                editing = null;
                render();
                vp.focus();
              } else if (ke.key === "Tab") {
                ke.preventDefault();
                var v2 = edNode.value;
                editing = null;
                commitSingleCell(rowIdx, colIdx, v2);
                var nextC = activeCol + (ke.shiftKey ? -1 : 1);
                if (nextC >= 0 && nextC < cols.length) activeCol = nextC;
                render();
                vp.focus();
              }
            });
            on(edNode, "blur", function() {
              if (editing && editing.row === rowIdx && editing.col === colIdx) {
                var v3 = edNode.value;
                editing = null;
                commitSingleCell(rowIdx, colIdx, v3);
                render();
              }
            });
            cell.appendChild(edNode);
            setTimeout(function() { try { edNode.focus(); if (edNode.select) edNode.select(); } catch (e) {} }, 0);
          } else if (colSpec.type === "checkbox") {
            var chk = E("input");
            chk.type = "checkbox";
            chk.checked = !!val;
            chk.disabled = readOnly;
            on(chk, "change", function(ce) {
              ce.stopPropagation();
              activeRow = rowIdx;
              activeCol = colIdx;
              commitSingleCell(rowIdx, colIdx, chk.checked);
              render();
            });
            cell.appendChild(chk);
          } else {
            cell.textContent = String(val === undefined || val === null ? "" : val);
          }

          on(cell, "click", function(ev) {
            if (ev.target && ev.target.tagName === "INPUT" && colSpec.type === "checkbox") return;
            activeRow = rowIdx;
            activeCol = colIdx;
            if (!isEd) {
              editing = null;
              renderBody();
              vp.focus();
            }
            emit(el, "click", { row: rowIdx, col: colIdx, value: curRecords[di].cells[colIdx] });
          });

          on(cell, "dblclick", function() {
            if (readOnly || colSpec.type === "readonly" || colSpec.type === "checkbox") return;
            activeRow = rowIdx;
            activeCol = colIdx;
            editing = { row: rowIdx, col: colIdx };
            renderBody();
          });

          rowEl.appendChild(cell);
        });

        bodyEl.appendChild(rowEl);
      })(vr);
    }

    var dirtyTotal = getDirtyList().length;
    statEl.textContent = viewOrder.length + " rows" + (dirtyTotal ? " \u2022 " + dirtyTotal + " edited" : "");
    resetBtn.disabled = dirtyTotal === 0;
  }

  function render() {
    renderHeader();
    renderBody();
    nt(rootWrap);
  }

  function ensureVisible() {
    var top = activeRow * rowH;
    var vh = vp.clientHeight || 260;
    if (top < vp.scrollTop) vp.scrollTop = top;
    else if (top + rowH > vp.scrollTop + vh) vp.scrollTop = top + rowH - vh;
  }

  on(vp, "scroll", renderBody);

  on(vp, "keydown", function(e) {
    if (editing || !viewOrder.length || !cols.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      activeRow = Math.min(viewOrder.length - 1, activeRow + 1);
      ensureVisible();
      renderBody();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      activeRow = Math.max(0, activeRow - 1);
      ensureVisible();
      renderBody();
    } else if (e.key === "ArrowRight" || (e.key === "Tab" && !e.shiftKey)) {
      e.preventDefault();
      activeCol = Math.min(cols.length - 1, activeCol + 1);
      renderBody();
    } else if (e.key === "ArrowLeft" || (e.key === "Tab" && e.shiftKey)) {
      e.preventDefault();
      activeCol = Math.max(0, activeCol - 1);
      renderBody();
    } else if (e.key === "Enter" || e.key === "F2") {
      e.preventDefault();
      var cs = cols[activeCol];
      if (!readOnly && cs && cs.type !== "readonly") {
        if (cs.type === "checkbox") {
          var di = viewOrder[activeRow];
          commitSingleCell(activeRow, activeCol, !curRecords[di].cells[activeCol]);
          renderBody();
        } else {
          editing = { row: activeRow, col: activeCol };
          renderBody();
        }
      }
    } else if (e.key === " " && cols[activeCol] && cols[activeCol].type === "checkbox" && !readOnly) {
      e.preventDefault();
      var di2 = viewOrder[activeRow];
      commitSingleCell(activeRow, activeCol, !curRecords[di2].cells[activeCol]);
      renderBody();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "c") {
      writeClip(toTsv());
    }
  });

  function doPasteTsv(tsvText, sRow, sCol) {
    if (readOnly || !cols.length) return 0;
    var raw = String(tsvText === undefined || tsvText === null ? "" : tsvText);
    if (!raw) return 0;
    var lines = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop();
    var r0 = sRow !== undefined ? Math.max(0, sRow | 0) : activeRow;
    var c0 = sCol !== undefined ? Math.max(0, sCol | 0) : activeCol;
    var lastChange = null;
    var changedCount = 0;

    for (var lr = 0; lr < lines.length; lr++) {
      var targetVr = r0 + lr;
      while (targetVr >= viewOrder.length) {
        var nRid = nextRid++;
        var blank = cols.map(function(cs){ return coerceForCol(cs, ""); });
        curRecords.push({ rid: nRid, cells: blank });
        viewOrder.push(curRecords.length - 1);
      }
      var di = viewOrder[targetVr];
      var cells = lines[lr].split("\t");
      for (var lc = 0; lc < cells.length; lc++) {
        var targetCi = c0 + lc;
        if (targetCi >= cols.length) break;
        var cs2 = cols[targetCi];
        if (cs2.type === "readonly") continue;
        var prev = curRecords[di].cells[targetCi];
        var next = coerceForCol(cs2, cells[lc]);
        if (prev !== next) {
          curRecords[di].cells[targetCi] = next;
          changedCount++;
          lastChange = { row: targetVr, col: targetCi, key: cs2.key, oldValue: prev, newValue: next };
        }
      }
    }
    render();
    if (lastChange) {
      emit(el, "change", {
        row: lastChange.row,
        col: lastChange.col,
        key: lastChange.key,
        oldValue: lastChange.oldValue,
        newValue: lastChange.newValue,
        dirtyCount: getDirtyList().length,
        rows: exportRows()
      });
    }
    return changedCount;
  }

  on(vp, "paste", function(pe) {
    if (editing || readOnly) return;
    var txt = "";
    if (pe.clipboardData && typeof pe.clipboardData.getData === "function") txt = pe.clipboardData.getData("text/plain");
    else if (pe.clipboardDataText) txt = pe.clipboardDataText;
    if (txt) {
      pe.preventDefault();
      doPasteTsv(txt, activeRow, activeCol);
    }
  });

  loadRows(rawRows);
  render();

  return {
    setRows: function(rows) { loadRows(rows); render(); },
    getRows: exportRows,
    getCell: function(r, colRef) {
      var ci = resolveColIdx(colRef);
      if (r < 0 || r >= viewOrder.length || ci < 0) return undefined;
      return curRecords[viewOrder[r]].cells[ci];
    },
    setCell: function(r, colRef, val) {
      var ci = resolveColIdx(colRef);
      if (r < 0 || r >= viewOrder.length || ci < 0) return false;
      var ok = commitSingleCell(r, ci, val);
      render();
      return ok;
    },
    pasteTsv: doPasteTsv,
    getDirtyCells: getDirtyList,
    clearDirty: function() {
      baseRecords = curRecords.map(function(rec){ return { rid: rec.rid, cells: rec.cells.slice() }; });
      render();
    }
  };
};

/* ============================================================================
 * 2. multiSeriesChart
 * ============================================================================ */
var mscSeq = 0;
R.multiSeriesChart = function(el, c) {
  var instUid = "msc" + (++mscSeq);
  var variant = c.variant || "line";
  var unit = c.unit ? String(c.unit) : "";
  var labels = Array.isArray(c.labels) ? c.labels.map(String) : [];
  var thresholds = Array.isArray(c.thresholds) ? c.thresholds.slice() : [];
  var series = [];

  function normSeries(list) {
    return (Array.isArray(list) ? list : []).map(function(s, idx) {
      return {
        name: String(s && s.name !== undefined ? s.name : ("Series " + (idx + 1))),
        data: Array.isArray(s && s.data) ? s.data.map(function(v){ var n = Number(v); return isFinite(n) ? n : 0; }) : [],
        color: (s && s.color) || PALETTE[idx % PALETTE.length],
        hidden: !!(s && s.hidden)
      };
    });
  }
  series = normSeries(c.series);

  var wrap = E("div", "sgu-msc");
  var hd = E("div", "sgu-msc-hd");
  if (c.title) hd.appendChild(E("span", "sgu-msc-title", c.title));
  var legEl = E("div", "sgu-msc-leg");
  hd.appendChild(legEl);
  var stage = E("div", "sgu-msc-stage");
  var tip = E("div", "sgu-msc-tip");
  stage.appendChild(tip);
  wrap.appendChild(hd);
  wrap.appendChild(stage);
  el.appendChild(wrap);

  var svgEl = null;
  var xhairLine = null;
  var plotGeom = null;

  function fmtVal(n) {
    var abs = Math.abs(n);
    var s = abs >= 1000 && Math.floor(n) === n ? n.toLocaleString() : String(Math.round(n * 100) / 100);
    return s + unit;
  }

  function draw() {
    legEl.textContent = "";
    series.forEach(function(s) {
      var pill = E("button", "sgu-msc-pill" + (s.hidden ? " sgu-off" : ""));
      pill.setAttribute("data-series", s.name);
      var dot = E("span", "sgu-msc-dot");
      dot.style.background = s.color;
      pill.appendChild(dot);
      pill.appendChild(E("span", "", s.name));
      on(pill, "click", function() {
        s.hidden = !s.hidden;
        draw();
        emit(el, "change", cloneVal(series));
      });
      legEl.appendChild(pill);
    });

    if (svgEl && svgEl.parentNode) svgEl.parentNode.removeChild(svgEl);
    var W = 540, H = 210;
    var padL = 46, padR = 16, padT = 14, padB = 26;
    var pw = W - padL - padR, ph = H - padT - padB;
    svgEl = SE("svg", { viewBox: "0 0 " + W + " " + H, preserveAspectRatio: "none" });

    var visible = [];
    series.forEach(function(s, si) { if (!s.hidden) visible.push({ s: s, si: si }); });

    var maxCount = labels.length;
    series.forEach(function(s) { if (s.data.length > maxCount) maxCount = s.data.length; });
    if (maxCount === 0) maxCount = 1;

    var minY = c.yMin !== undefined ? Number(c.yMin) : 0;
    var maxY = c.yMax !== undefined ? Number(c.yMax) : -Infinity;
    if (variant === "stackedBar") {
      for (var xi = 0; xi < maxCount; xi++) {
        var sum = 0;
        visible.forEach(function(v) { sum += Math.max(0, v.s.data[xi] || 0); });
        if (sum > maxY) maxY = sum;
      }
    } else {
      visible.forEach(function(v) {
        v.s.data.forEach(function(val) {
          if (c.yMin === undefined && val < minY) minY = val;
          if (val > maxY) maxY = val;
        });
      });
    }
    thresholds.forEach(function(th) {
      var tv = Number(th.value);
      if (isFinite(tv)) {
        if (c.yMin === undefined && tv < minY) minY = tv;
        if (c.yMax === undefined && tv > maxY) maxY = tv;
      }
    });
    if (!isFinite(maxY) || maxY <= minY) maxY = minY + 10;
    if (c.yMax === undefined) maxY = maxY + (maxY - minY) * 0.08;

    function yOf(val) {
      return padT + ph - ((val - minY) / (maxY - minY)) * ph;
    }
    function xCat(idx) {
      if (variant === "bar" || variant === "stackedBar") {
        return padL + ((idx + 0.5) / maxCount) * pw;
      }
      return maxCount <= 1 ? padL + pw / 2 : padL + (idx / (maxCount - 1)) * pw;
    }

    plotGeom = { W: W, H: H, padL: padL, padR: padR, padT: padT, padB: padB, pw: pw, ph: ph, maxCount: maxCount, xCat: xCat };

    // Y-axis ticks & gridlines
    var ticks = 4;
    for (var ti = 0; ti <= ticks; ti++) {
      var tv2 = minY + ((maxY - minY) * ti) / ticks;
      var ty = yOf(tv2);
      svgEl.appendChild(SE("line", {
        x1: padL, y1: ty, x2: padL + pw, y2: ty,
        stroke: "var(--sg-hairline, rgba(148,163,184,0.22))", "stroke-width": 1
      }));
      var tl = SE("text", {
        x: padL - 6, y: ty + 3.5, "text-anchor": "end",
        fill: "var(--theme-muted, #94a3b8)", "font-size": "10"
      });
      tl.textContent = fmtVal(tv2);
      svgEl.appendChild(tl);
    }

    // X-axis labels
    var stride = Math.max(1, Math.ceil(maxCount / 8));
    for (var li = 0; li < maxCount; li += stride) {
      var xl = SE("text", {
        x: xCat(li), y: H - 6, "text-anchor": "middle",
        fill: "var(--theme-muted, #94a3b8)", "font-size": "10"
      });
      xl.textContent = labels[li] !== undefined ? labels[li] : String(li + 1);
      svgEl.appendChild(xl);
    }

    if (variant === "area") {
      var defs = SE("defs");
      visible.forEach(function(v, gi) {
        var gradId = instUid + "-g-" + gi;
        var lg = SE("linearGradient", { id: gradId, x1: "0", y1: "0", x2: "0", y2: "1" });
        lg.appendChild(SE("stop", { offset: "0%", "stop-color": v.s.color, "stop-opacity": "0.38" }));
        lg.appendChild(SE("stop", { offset: "100%", "stop-color": v.s.color, "stop-opacity": "0.02" }));
        defs.appendChild(lg);
        v.gradId = gradId;
      });
      svgEl.appendChild(defs);
    }

    // Series geometry
    var baseZeroY = yOf(Math.max(minY, 0));
    if (variant === "bar" && visible.length) {
      var bandW = (pw / maxCount) * 0.74;
      var subW = Math.max(3, bandW / visible.length - 2);
      visible.forEach(function(v, vi) {
        for (var i = 0; i < maxCount; i++) {
          var val = v.s.data[i] || 0;
          var cx = xCat(i) - bandW / 2 + vi * (bandW / visible.length);
          var topY = Math.min(yOf(val), baseZeroY);
          var bh = Math.max(1.5, Math.abs(baseZeroY - yOf(val)));
          var rect = SE("rect", {
            x: cx, y: topY, width: subW, height: bh, rx: 2.5,
            fill: v.s.color, class: "sgu-msc-bar",
            "data-series": v.s.name, "data-index": i
          });
          (function(sObj, sIdx, dIdx, dVal) {
            on(rect, "click", function(ev) {
              ev.stopPropagation();
              emit(el, "click", { series: sObj.name, seriesIndex: sIdx, index: dIdx, label: labels[dIdx] || String(dIdx), value: dVal });
            });
          })(v.s, v.si, i, val);
          svgEl.appendChild(rect);
        }
      });
    } else if (variant === "stackedBar" && visible.length) {
      var sBandW = Math.max(6, (pw / maxCount) * 0.62);
      for (var i2 = 0; i2 < maxCount; i2++) {
        var acc = 0;
        visible.forEach(function(v) {
          var val2 = Math.max(0, v.s.data[i2] || 0);
          var y0 = yOf(acc);
          var y1 = yOf(acc + val2);
          acc += val2;
          var rect2 = SE("rect", {
            x: xCat(i2) - sBandW / 2, y: y1, width: sBandW, height: Math.max(1, y0 - y1), rx: 1.5,
            fill: v.s.color, class: "sgu-msc-bar",
            "data-series": v.s.name, "data-index": i2
          });
          (function(sObj, sIdx, dIdx, dVal) {
            on(rect2, "click", function(ev) {
              ev.stopPropagation();
              emit(el, "click", { series: sObj.name, seriesIndex: sIdx, index: dIdx, label: labels[dIdx] || String(dIdx), value: dVal });
            });
          })(v.s, v.si, i2, val2);
          svgEl.appendChild(rect2);
        });
      }
    } else {
      visible.forEach(function(v) {
        var pts = [];
        for (var i3 = 0; i3 < maxCount; i3++) {
          var dv = v.s.data[i3] !== undefined ? v.s.data[i3] : 0;
          pts.push({ x: xCat(i3), y: yOf(dv), val: dv, idx: i3 });
        }
        if (!pts.length) return;
        var dStr = pts.map(function(p, k){ return (k ? "L" : "M") + p.x.toFixed(1) + " " + p.y.toFixed(1); }).join(" ");
        if (variant === "area") {
          var areaD = dStr + " L" + pts[pts.length - 1].x.toFixed(1) + " " + baseZeroY.toFixed(1) +
            " L" + pts[0].x.toFixed(1) + " " + baseZeroY.toFixed(1) + " Z";
          svgEl.appendChild(SE("path", { d: areaD, fill: "url(#" + v.gradId + ")" }));
        }
        svgEl.appendChild(SE("path", {
          d: dStr, fill: "none", stroke: v.s.color, "stroke-width": 2.2,
          "stroke-linecap": "round", "stroke-linejoin": "round", "data-series": v.s.name
        }));
        if (c.showDots !== false) {
          pts.forEach(function(p) {
            var circ = SE("circle", {
              cx: p.x, cy: p.y, r: 3.5, fill: v.s.color,
              stroke: "var(--card-bg, #1e293b)", "stroke-width": 1.5,
              class: "sgu-msc-pt", "data-series": v.s.name, "data-index": p.idx
            });
            (function(sObj, sIdx, pt) {
              on(circ, "click", function(ev) {
                ev.stopPropagation();
                emit(el, "click", { series: sObj.name, seriesIndex: sIdx, index: pt.idx, label: labels[pt.idx] || String(pt.idx), value: pt.val });
              });
            })(v.s, v.si, p);
            svgEl.appendChild(circ);
          });
        }
      });
    }

    // Dashed threshold lines + left-aligned high-contrast pill badges
    thresholds.forEach(function(th) {
      var tv3 = Number(th.value);
      if (!isFinite(tv3)) return;
      var ty3 = yOf(tv3);
      var tc = th.color || "var(--warning, #f59e0b)";
      svgEl.appendChild(SE("line", {
        x1: padL, y1: ty3, x2: padL + pw, y2: ty3,
        stroke: tc, "stroke-width": 1.4, "stroke-dasharray": "5 4", class: "sgu-msc-thresh"
      }));
      if (th.label) {
        var lblStr = String(th.label);
        var pillX = padL + 8;
        var pillY = Math.max(padT + 2, Math.min(padT + ph - 15, Math.round(ty3 - 14)));
        var pillW = Math.max(24, Math.min(pw - 16, Math.ceil(lblStr.length * 5.8) + 12));
        var thRect = SE("rect", {
          x: pillX, y: pillY, width: pillW, height: 13, rx: 4,
          fill: "var(--card-bg, #0f172a)", "fill-opacity": "0.92",
          stroke: tc, "stroke-width": 1, "pointer-events": "none",
          class: "sgu-msc-thresh-pill"
        });
        svgEl.appendChild(thRect);
        var thTxt = SE("text", {
          x: pillX + 6, y: pillY + 9.5, "text-anchor": "start",
          fill: "var(--theme-fg, #f8fafc)", "font-size": "9.5", "font-weight": "700",
          "pointer-events": "none", class: "sgu-msc-thresh-lbl"
        });
        thTxt.style.setProperty("--sgu-th-c", tc);
        thTxt.textContent = lblStr;
        svgEl.appendChild(thTxt);
      }
    });

    // Crosshair line
    xhairLine = SE("line", {
      x1: padL, y1: padT, x2: padL, y2: padT + ph,
      stroke: "var(--accent, #38bdf8)", "stroke-width": 1, "stroke-dasharray": "3 3",
      class: "sgu-msc-xhair", visibility: "hidden"
    });
    svgEl.appendChild(xhairLine);

    on(svgEl, "pointermove", function(ev) {
      if (!plotGeom || !visible.length) return;
      var rect = svgEl.getBoundingClientRect();
      var rw = rect.width || plotGeom.W;
      var relX = ((ev.clientX - rect.left) / rw) * plotGeom.W;
      var bestIdx = 0, bestDist = 1e9;
      for (var k = 0; k < plotGeom.maxCount; k++) {
        var d = Math.abs(plotGeom.xCat(k) - relX);
        if (d < bestDist) { bestDist = d; bestIdx = k; }
      }
      var cx = plotGeom.xCat(bestIdx);
      xhairLine.setAttribute("x1", String(cx));
      xhairLine.setAttribute("x2", String(cx));
      xhairLine.setAttribute("visibility", "visible");

      tip.textContent = "";
      tip.appendChild(E("div", "sgu-msc-tip-hd", labels[bestIdx] !== undefined ? labels[bestIdx] : ("#" + (bestIdx + 1))));
      visible.forEach(function(v) {
        var row = E("div", "sgu-msc-tip-row");
        var left = E("span", "");
        left.style.display = "inline-flex";
        left.style.alignItems = "center";
        left.style.gap = "5px";
        var sw = E("span", "sgu-msc-dot");
        sw.style.background = v.s.color;
        left.appendChild(sw);
        left.appendChild(E("span", "", v.s.name));
        row.appendChild(left);
        row.appendChild(E("b", "", fmtVal(v.s.data[bestIdx] || 0)));
        tip.appendChild(row);
      });
      tip.style.display = "block";
      var pctLeft = (cx / plotGeom.W) * 100;
      tip.style.left = (pctLeft > 62 ? Math.max(2, pctLeft - 28) : Math.min(70, pctLeft + 3)) + "%";
      tip.style.top = "8px";
    });

    on(svgEl, "pointerleave", function() {
      if (xhairLine) xhairLine.setAttribute("visibility", "hidden");
      tip.style.display = "none";
    });

    stage.insertBefore(svgEl, tip);
    nt(wrap);
  }

  draw();

  return {
    setSeries: function(nextSeries, nextLabels) {
      series = normSeries(nextSeries);
      if (Array.isArray(nextLabels)) labels = nextLabels.map(String);
      draw();
    },
    toggleSeries: function(name) {
      var target = null;
      series.forEach(function(s) { if (s.name === String(name)) target = s; });
      if (!target) return false;
      target.hidden = !target.hidden;
      draw();
      return !target.hidden;
    },
    getSeries: function() { return cloneVal(series); }
  };
};

/* ============================================================================
 * 3. ganttTimeline
 * ============================================================================ */
var gtSeq = 0;
R.ganttTimeline = function(el, c) {
  var markerId = "sgu-gt-arr-" + (++gtSeq);
  var dayW = Math.max(16, Number(c.dayWidth) || 28);
  var readOnly = !!c.readOnly;
  var DAY_MS = 86400000;

  function parseDay(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
    if (!m) {
      var now = new Date();
      return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
    }
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function fmtDay(ms) {
    var d = new Date(ms);
    var y = d.getUTCFullYear();
    var m = d.getUTCMonth() + 1;
    var day = d.getUTCDate();
    return y + "-" + (m < 10 ? "0" : "") + m + "-" + (day < 10 ? "0" : "") + day;
  }

  function normTasks(list) {
    return (Array.isArray(list) ? list : []).map(function(t, idx) {
      var sMs = parseDay(t && t.start);
      var eMs = parseDay(t && (t.end || t.start));
      if (eMs < sMs) eMs = sMs;
      var prog = t && t.progress !== undefined ? Math.max(0, Math.min(100, Number(t.progress) || 0)) : 0;
      return {
        id: String(t && t.id !== undefined ? t.id : ("task_" + (idx + 1))),
        label: String(t && t.label !== undefined ? t.label : ("Task " + (idx + 1))),
        group: t && t.group ? String(t.group) : undefined,
        start: fmtDay(sMs),
        end: fmtDay(eMs),
        progress: prog,
        color: t && t.color ? String(t.color) : PALETTE[idx % PALETTE.length],
        dependsOn: Array.isArray(t && t.dependsOn) ? t.dependsOn.map(String) : []
      };
    });
  }

  var tasks = normTasks(c.tasks);
  var rootEl = E("div", "sgu-gt");
  if (c.title) {
    var topEl = E("div", "sgu-gt-top");
    topEl.appendChild(E("span", "", c.title));
    rootEl.appendChild(topEl);
  }
  var wrapEl = E("div", "sgu-gt-wrap");
  var sideEl = E("div", "sgu-gt-side");
  var mainEl = E("div", "sgu-gt-main");
  wrapEl.appendChild(sideEl);
  wrapEl.appendChild(mainEl);
  rootEl.appendChild(wrapEl);
  el.appendChild(rootEl);

  function render() {
    sideEl.textContent = "";
    mainEl.textContent = "";
    sideEl.appendChild(E("div", "sgu-gt-side-hd", "Task"));

    var nowMs = parseDay(c.today || fmtDay(Date.now()));
    var minMs = tasks.length ? Infinity : nowMs - 2 * DAY_MS;
    var maxMs = tasks.length ? -Infinity : nowMs + 11 * DAY_MS;
    tasks.forEach(function(t) {
      var s = parseDay(t.start), e = parseDay(t.end);
      if (s < minMs) minMs = s;
      if (e > maxMs) maxMs = e;
    });
    if (c.today) {
      if (nowMs < minMs) minMs = nowMs;
      if (nowMs > maxMs) maxMs = nowMs;
    } else if (Math.abs(nowMs - minMs) <= 21 * DAY_MS || Math.abs(nowMs - maxMs) <= 21 * DAY_MS) {
      if (nowMs < minMs) minMs = nowMs;
      if (nowMs > maxMs) maxMs = nowMs;
    }

    var startRange = minMs - 2 * DAY_MS;
    var endRange = Math.max(startRange + 13 * DAY_MS, maxMs + 3 * DAY_MS);
    var totalDays = Math.round((endRange - startRange) / DAY_MS) + 1;
    var totalW = totalDays * dayW;
    var rowH = 34;

    mainEl.style.width = totalW + "px";
    var datesEl = E("div", "sgu-gt-dates");
    datesEl.style.width = totalW + "px";
    for (var d = 0; d < totalDays; d++) {
      var curMs = startRange + d * DAY_MS;
      var dt = new Date(curMs);
      var dow = dt.getUTCDay();
      var cell = E("div", "sgu-gt-day" + (dow === 0 || dow === 6 ? " sgu-wknd" : ""), (dt.getUTCMonth() + 1) + "/" + dt.getUTCDate());
      cell.style.width = dayW + "px";
      datesEl.appendChild(cell);
    }
    mainEl.appendChild(datesEl);

    var canvasEl = E("div", "sgu-gt-canvas");
    canvasEl.style.width = totalW + "px";
    canvasEl.style.height = Math.max(rowH, tasks.length * rowH) + "px";

    // Today marker (placed at exact date when in range, or clamped inside timeline)
    var todayDayIdx = Math.max(0, Math.min(totalDays - 1, Math.round((nowMs - startRange) / DAY_MS)));
    var todayEl = E("div", "sgu-gt-today");
    todayEl.style.left = (todayDayIdx * dayW + Math.floor(dayW / 2)) + "px";
    todayEl.appendChild(E("span", "sgu-gt-today-tag", "Today"));
    canvasEl.appendChild(todayEl);

    var posById = {};
    tasks.forEach(function(task, idx) {
      var sRow = E("div", "sgu-gt-side-row");
      if (task.group) sRow.appendChild(E("span", "sgu-gt-grp", task.group));
      sRow.appendChild(E("span", "", task.label));
      on(sRow, "click", function() { emit(el, "click", cloneVal(task)); });
      sideEl.appendChild(sRow);

      canvasEl.appendChild(E("div", "sgu-gt-gridrow"));

      var sIdx = Math.round((parseDay(task.start) - startRange) / DAY_MS);
      var eIdx = Math.round((parseDay(task.end) - startRange) / DAY_MS);
      var leftPx = sIdx * dayW;
      var widthPx = Math.max(1, eIdx - sIdx + 1) * dayW;
      var topPx = idx * rowH + 6;
      posById[task.id] = { x1: leftPx, x2: leftPx + widthPx, y: topPx + 11 };

      var bar = E("div", "sgu-gt-bar");
      bar.tabIndex = 0;
      bar.setAttribute("data-task-id", task.id);
      bar.style.left = leftPx + "px";
      bar.style.top = topPx + "px";
      bar.style.width = widthPx + "px";
      bar.style.setProperty("--sgu-tc", task.color || "#38bdf8");
      bar.title = task.label + " (" + task.start + " \u2192 " + task.end + ")";

      var prog = E("div", "sgu-gt-prog");
      prog.style.width = (task.progress || 0) + "%";
      bar.appendChild(prog);
      bar.appendChild(E("span", "sgu-gt-bar-lbl", task.label));

      var gripL = E("div", "sgu-gt-grip sgu-gt-grip-l");
      gripL.setAttribute("data-grip", "start");
      var gripR = E("div", "sgu-gt-grip sgu-gt-grip-r");
      gripR.setAttribute("data-grip", "end");
      bar.appendChild(gripL);
      bar.appendChild(gripR);

      var dragState = null;
      on(bar, "pointerdown", function(pe) {
        if (readOnly) return;
        var mode = "move";
        if (pe.target === gripL || (pe.target && pe.target.getAttribute && pe.target.getAttribute("data-grip") === "start")) mode = "start";
        else if (pe.target === gripR || (pe.target && pe.target.getAttribute && pe.target.getAttribute("data-grip") === "end")) mode = "end";
        dragState = {
          mode: mode,
          startX: pe.clientX,
          origStart: parseDay(task.start),
          origEnd: parseDay(task.end),
          deltaDays: 0,
          moved: false
        };
        if (bar.setPointerCapture && pe.pointerId !== undefined) {
          try { bar.setPointerCapture(pe.pointerId); } catch (e) {}
        }
      });

      on(bar, "pointermove", function(pe) {
        if (!dragState) return;
        var dx = pe.clientX - dragState.startX;
        if (Math.abs(dx) > 3) dragState.moved = true;
        var dd = Math.round(dx / dayW);
        dragState.deltaDays = dd;
        var ns = dragState.origStart, ne = dragState.origEnd;
        if (dragState.mode === "move") {
          ns += dd * DAY_MS;
          ne += dd * DAY_MS;
        } else if (dragState.mode === "start") {
          ns = Math.min(dragState.origEnd, dragState.origStart + dd * DAY_MS);
        } else {
          ne = Math.max(dragState.origStart, dragState.origEnd + dd * DAY_MS);
        }
        var nl = Math.round((ns - startRange) / DAY_MS) * dayW;
        var nw = Math.max(1, Math.round((ne - ns) / DAY_MS) + 1) * dayW;
        bar.style.left = nl + "px";
        bar.style.width = nw + "px";
      });

      function finishDrag(pe) {
        if (!dragState) return;
        var st = dragState;
        dragState = null;
        if (bar.releasePointerCapture && pe && pe.pointerId !== undefined) {
          try { bar.releasePointerCapture(pe.pointerId); } catch (e) {}
        }
        if (st.deltaDays !== 0) {
          if (st.mode === "move") {
            task.start = fmtDay(st.origStart + st.deltaDays * DAY_MS);
            task.end = fmtDay(st.origEnd + st.deltaDays * DAY_MS);
          } else if (st.mode === "start") {
            task.start = fmtDay(Math.min(st.origEnd, st.origStart + st.deltaDays * DAY_MS));
          } else {
            task.end = fmtDay(Math.max(st.origStart, st.origEnd + st.deltaDays * DAY_MS));
          }
          render();
          emit(el, "change", { task: cloneVal(task), tasks: cloneVal(tasks) });
        } else if (!st.moved) {
          emit(el, "click", cloneVal(task));
        }
      }

      on(bar, "pointerup", finishDrag);
      on(bar, "pointercancel", finishDrag);
      canvasEl.appendChild(bar);
    });

    // Dependency SVG overlay
    var depSvg = SE("svg", { class: "sgu-gt-deps", width: totalW, height: Math.max(rowH, tasks.length * rowH) });
    var defs = SE("defs");
    var marker = SE("marker", { id: markerId, markerWidth: "6", markerHeight: "6", refX: "5", refY: "3", orient: "auto" });
    marker.appendChild(SE("path", { d: "M0,0 L6,3 L0,6 Z", fill: "var(--theme-muted, #94a3b8)" }));
    defs.appendChild(marker);
    depSvg.appendChild(defs);

    tasks.forEach(function(task) {
      var dst = posById[task.id];
      if (!dst || !task.dependsOn) return;
      task.dependsOn.forEach(function(predId) {
        var src = posById[predId];
        if (!src) return;
        var midX = src.x2 + Math.max(8, (dst.x1 - src.x2) / 2);
        var pathD = "M" + src.x2 + " " + src.y + " C" + midX + " " + src.y + " " + midX + " " + dst.y + " " + dst.x1 + " " + dst.y;
        depSvg.appendChild(SE("path", {
          d: pathD, fill: "none", stroke: "var(--theme-muted, #94a3b8)",
          "stroke-width": 1.4, "marker-end": "url(#" + markerId + ")", class: "sgu-gt-dep"
        }));
      });
    });
    canvasEl.appendChild(depSvg);
    mainEl.appendChild(canvasEl);
    nt(rootEl);
  }

  render();

  return {
    setTasks: function(next) { tasks = normTasks(next); render(); },
    updateTask: function(id, patch) {
      var found = null;
      tasks.forEach(function(t) {
        if (t.id === String(id) && patch && typeof patch === "object") {
          if (patch.label !== undefined) t.label = String(patch.label);
          if (patch.group !== undefined) t.group = patch.group ? String(patch.group) : undefined;
          if (patch.start !== undefined) t.start = fmtDay(parseDay(patch.start));
          if (patch.end !== undefined) t.end = fmtDay(parseDay(patch.end));
          if (parseDay(t.end) < parseDay(t.start)) t.end = t.start;
          if (patch.progress !== undefined) t.progress = Math.max(0, Math.min(100, Number(patch.progress) || 0));
          if (patch.color !== undefined) t.color = String(patch.color);
          if (Array.isArray(patch.dependsOn)) t.dependsOn = patch.dependsOn.map(String);
          found = t;
        }
      });
      if (found) render();
      return found ? cloneVal(found) : null;
    },
    getTasks: function() { return cloneVal(tasks); }
  };
};

/* ============================================================================
 * 4. qrCode
 * ============================================================================ */
R.qrCode = function(el, c) {
  var curText = String(c.text !== undefined ? c.text : (c.value !== undefined ? c.value : "https://example.com"));
  var curSvg = "";
  var qrOpts = {
    size: Number(c.size) || 152,
    margin: c.margin !== undefined ? Number(c.margin) : 4,
    fg: c.fg || "#0f172a",
    bg: c.bg || "#ffffff",
    ecLevel: c.ecLevel || "M"
  };

  var card = E("div", "sgu-qr");
  if (c.title) card.appendChild(E("div", "sgu-qr-title", c.title));
  var box = E("div", "sgu-qr-box");
  card.appendChild(box);
  var capEl = E("div", "sgu-qr-cap", c.caption !== undefined ? c.caption : curText);
  card.appendChild(capEl);

  if (c.copyButton !== false) {
    var acts = E("div", "sgu-qr-acts");
    var copyTextBtn = mkBtn("Copy", "", function() {
      writeClip(curText);
      emit(el, "click", { action: "copy", value: curText, svg: curSvg });
    });
    copyTextBtn.setAttribute("data-action", "copy");
    var copySvgBtn = mkBtn("SVG", "", function() {
      writeClip(curSvg);
      emit(el, "click", { action: "svg", value: curText, svg: curSvg });
    });
    copySvgBtn.setAttribute("data-action", "svg");
    acts.appendChild(copyTextBtn);
    acts.appendChild(copySvgBtn);
    card.appendChild(acts);
  }
  el.appendChild(card);

  function paint() {
    curSvg = encodeQrSvgJS(curText, qrOpts);
    box.innerHTML = curSvg;
    if (c.caption === undefined) capEl.textContent = curText;
    nt(card);
  }
  paint();

  return {
    setValue: function(txt) {
      curText = String(txt === undefined || txt === null ? "" : txt);
      paint();
    },
    getValue: function() { return curText; },
    getSvg: function() { return curSvg; }
  };
};

/* ============================================================================
 * 5. unitInput
 * ============================================================================ */
R.unitInput = function(el, c) {
  var customMap = (c.units && typeof c.units === "object") ? c.units : null;
  var presetTbl = (!customMap && c.preset && UNIT_PRESETS_JS[c.preset]) ? UNIT_PRESETS_JS[c.preset] : UNIT_PRESETS_JS.duration;
  var activeTbl = customMap || presetTbl;
  var unitKeys = Object.keys(activeTbl);
  if (!unitKeys.length) unitKeys = ["px"];

  var baseUnit = (c.baseUnit && unitKeys.indexOf(c.baseUnit) >= 0) ? c.baseUnit : unitKeys[0];
  var curUnit = (c.unit && unitKeys.indexOf(c.unit) >= 0) ? c.unit : baseUnit;
  var convertOnSwitch = c.convertOnSwitch !== false;
  var prec = c.precision !== undefined ? Math.max(0, Math.min(10, Number(c.precision) | 0)) : 4;

  var baseVal = c.value !== undefined && isFinite(Number(c.value)) ? Number(c.value) : 0;
  var dispVal = roundNice(convertUnitJS(baseVal, baseUnit, curUnit, customMap));

  function roundNice(n) {
    if (!isFinite(n)) return 0;
    return Number(n.toFixed(prec));
  }

  function payload() {
    return {
      value: Number(baseVal.toFixed(8)),
      displayValue: dispVal,
      unit: curUnit,
      baseUnit: baseUnit,
      formatted: dispVal + " " + curUnit
    };
  }

  var wrap = E("div", "sgu-ui");
  if (c.label) wrap.appendChild(E("span", "sgu-ui-lbl", c.label));
  var inp = E("input", "sgu-ui-inp");
  inp.type = "number";
  inp.step = c.step !== undefined ? String(c.step) : "any";
  if (c.min !== undefined) inp.min = String(c.min);
  if (c.max !== undefined) inp.max = String(c.max);
  if (c.disabled) inp.disabled = true;
  inp.value = String(dispVal);

  var sel = E("select", "sgu-ui-sel");
  if (c.disabled) sel.disabled = true;
  unitKeys.forEach(function(u) {
    var opt = E("option", "", u);
    opt.value = u;
    if (u === curUnit) opt.selected = true;
    sel.appendChild(opt);
  });

  on(inp, "input", function() {
    var parsed = parseFloat(inp.value);
    dispVal = isNaN(parsed) ? 0 : parsed;
    baseVal = convertUnitJS(dispVal, curUnit, baseUnit, customMap);
    emit(el, "change", payload());
  });

  on(sel, "change", function() {
    var prevUnit = curUnit;
    var nextUnit = sel.value;
    if (nextUnit === prevUnit) return;
    curUnit = nextUnit;
    if (convertOnSwitch) {
      dispVal = roundNice(convertUnitJS(baseVal, baseUnit, curUnit, customMap));
      inp.value = String(dispVal);
    } else {
      baseVal = convertUnitJS(dispVal, curUnit, baseUnit, customMap);
    }
    emit(el, "change", payload());
  });

  wrap.appendChild(inp);
  wrap.appendChild(sel);
  el.appendChild(wrap);

  return {
    setValue: function(nextBase, optUnit) {
      baseVal = isFinite(Number(nextBase)) ? Number(nextBase) : 0;
      if (optUnit && unitKeys.indexOf(optUnit) >= 0) {
        curUnit = optUnit;
        sel.value = curUnit;
      }
      dispVal = roundNice(convertUnitJS(baseVal, baseUnit, curUnit, customMap));
      inp.value = String(dispVal);
    },
    setUnit: function(nextUnit) {
      if (unitKeys.indexOf(nextUnit) < 0) return;
      curUnit = nextUnit;
      sel.value = curUnit;
      if (convertOnSwitch) {
        dispVal = roundNice(convertUnitJS(baseVal, baseUnit, curUnit, customMap));
        inp.value = String(dispVal);
      } else {
        baseVal = convertUnitJS(dispVal, curUnit, baseUnit, customMap);
      }
    },
    getValue: payload
  };
};

/* ============================================================================
 * 6. imageCropper
 * ============================================================================ */
R.imageCropper = function(el, c) {
  var cw = Math.max(120, Number(c.canvasWidth) || 460);
  var ch = Math.max(90, Number(c.canvasHeight) || 240);

  function defaultCrop() {
    if (c.crop && typeof c.crop === "object") {
      return clampCrop(c.crop.x, c.crop.y, c.crop.w, c.crop.h, null);
    }
    return { x: Math.round(cw * 0.12), y: Math.round(ch * 0.12), w: Math.round(cw * 0.76), h: Math.round(ch * 0.76) };
  }

  function ratioNum(asp) {
    if (asp === "1:1") return 1;
    if (asp === "16:9") return 16 / 9;
    if (asp === "4:3") return 4 / 3;
    if (typeof asp === "number" && asp > 0) return asp;
    return null;
  }

  function clampCrop(x, y, w, h, rNum) {
    var nx = Math.max(0, Math.min(cw - 16, Math.round(Number(x) || 0)));
    var ny = Math.max(0, Math.min(ch - 16, Math.round(Number(y) || 0)));
    var nw = Math.max(16, Math.min(cw - nx, Math.round(Number(w) || 64)));
    var nh = Math.max(16, Math.min(ch - ny, Math.round(Number(h) || 64)));
    if (rNum) {
      nh = Math.round(nw / rNum);
      if (ny + nh > ch) {
        nh = ch - ny;
        nw = Math.max(16, Math.round(nh * rNum));
      }
    }
    return { x: nx, y: ny, w: nw, h: nh };
  }

  var curTool = c.tool || "crop";
  var curAspect = c.aspect !== undefined ? c.aspect : "free";
  var crop = clampCrop(defaultCrop().x, defaultCrop().y, defaultCrop().w, defaultCrop().h, ratioNum(curAspect));
  var annotations = Array.isArray(c.annotations) ? cloneVal(c.annotations) : [];
  var history = [];
  var previewAnn = null;
  var loadedImg = null;

  function pushUndo() {
    history.push({ crop: cloneVal(crop), annotations: cloneVal(annotations) });
    if (history.length > 40) history.shift();
  }

  function safe2d(canvas) {
    if (!canvas || typeof canvas.getContext !== "function") return null;
    if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent || "") && String(canvas.getContext).indexOf("tryWrapperForImpl") >= 0) {
      return null;
    }
    try { return canvas.getContext("2d"); } catch (e) { return null; }
  }

  var wrap = E("div", "sgu-ic");
  var tb = E("div", "sgu-ic-tb");
  var toolBtns = {};
  var aspectBtns = {};

  [
    ["crop", "Crop"],
    ["pixelate", "Pixelate"],
    ["blackout", "Blackout"],
    ["box", "Box"],
    ["arrow", "Arrow"]
  ].forEach(function(pair) {
    var b = mkBtn(pair[1], curTool === pair[0] ? "sgu-on" : "", function() {
      api.setTool(pair[0]);
    });
    b.setAttribute("data-tool", pair[0]);
    toolBtns[pair[0]] = b;
    tb.appendChild(b);
  });

  tb.appendChild(E("span", "sgu-ic-sep"));

  [
    ["free", "Free"],
    ["1:1", "1:1"],
    ["16:9", "16:9"],
    ["4:3", "4:3"]
  ].forEach(function(pair) {
    var b = mkBtn(pair[1], String(curAspect) === pair[0] ? "sgu-on" : "", function() {
      api.setAspect(pair[0]);
    });
    b.setAttribute("data-aspect", pair[0]);
    aspectBtns[pair[0]] = b;
    tb.appendChild(b);
  });

  tb.appendChild(E("span", "sgu-ic-grow"));

  var undoBtn = mkBtn("Undo", "", function() { api.undo(); });
  undoBtn.setAttribute("data-action", "undo");
  var resetBtn = mkBtn("Reset", "", function() { api.reset(); });
  resetBtn.setAttribute("data-action", "reset");
  var applyBtn = mkBtn("Apply", "sgu-pri", function() {
    var url = api.exportDataUrl();
    var st = getStateObj();
    st.dataUrl = url;
    emit(el, "click", st);
    emit(el, "change", getStateObj());
  });
  applyBtn.setAttribute("data-action", "apply");
  tb.appendChild(undoBtn);
  tb.appendChild(resetBtn);
  tb.appendChild(applyBtn);

  var stage = E("div", "sgu-ic-stage");
  var cv = E("canvas", "sgu-ic-cv");
  cv.width = cw;
  cv.height = ch;
  cv.tabIndex = 0;
  stage.appendChild(cv);
  wrap.appendChild(tb);
  wrap.appendChild(stage);
  el.appendChild(wrap);

  if (c.src && typeof Image !== "undefined") {
    var im = new Image();
    im.onload = function() { loadedImg = im; paint(); };
    im.src = String(c.src);
  }

  function drawSceneOnto(ctx, w, h, annList) {
    if (loadedImg) {
      try { ctx.drawImage(loadedImg, 0, 0, w, h); } catch (e) {}
    } else {
      ctx.fillStyle = "#0f172a";
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(148,163,184,0.12)";
      ctx.lineWidth = 1;
      for (var gx = 0; gx < w; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
      for (var gy = 0; gy < h; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(28, 28, w - 56, h - 56);
      ctx.fillStyle = "#38bdf8";
      ctx.fillRect(48, h - 96, 36, 52);
      ctx.fillStyle = "#a78bfa";
      ctx.fillRect(98, h - 124, 36, 80);
      ctx.fillStyle = "#34d399";
      ctx.fillRect(148, h - 142, 36, 98);
      ctx.fillStyle = "#fbbf24";
      ctx.fillRect(198, h - 110, 36, 66);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "700 13px system-ui,sans-serif";
      ctx.fillText("STUDIO PREVIEW CANVAS", 48, 56);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "11px ui-monospace,monospace";
      ctx.fillText("token: [SYNTHETIC-DEMO-8842]", 48, 76);
    }

    annList.forEach(function(a) {
      if (!a) return;
      var ax = Number(a.x) || 0, ay = Number(a.y) || 0;
      var aw = Number(a.w) || 0, ah = Number(a.h) || 0;
      if (a.type === "blackout") {
        ctx.fillStyle = a.color || "#020617";
        ctx.fillRect(ax, ay, aw, ah);
      } else if (a.type === "pixelate") {
        var bs = Math.max(4, Number(a.blockSize) || 10);
        var rx = Math.min(ax, ax + aw), ry = Math.min(ay, ay + ah);
        var rw = Math.abs(aw), rh = Math.abs(ah);
        for (var py = ry; py < ry + rh; py += bs) {
          for (var px = rx; px < rx + rw; px += bs) {
            var shade = (((Math.floor(px / bs) + Math.floor(py / bs)) % 3) * 26) + 42;
            ctx.fillStyle = "rgb(" + shade + "," + (shade + 12) + "," + (shade + 28) + ")";
            ctx.fillRect(px, py, Math.min(bs, rx + rw - px), Math.min(bs, ry + rh - py));
          }
        }
      } else if (a.type === "box") {
        ctx.strokeStyle = a.color || "#ef4444";
        ctx.lineWidth = 2.2;
        ctx.strokeRect(ax, ay, aw, ah);
      } else if (a.type === "arrow") {
        var tx = a.x2 !== undefined ? Number(a.x2) : ax + aw;
        var ty = a.y2 !== undefined ? Number(a.y2) : ay + ah;
        var ang = Math.atan2(ty - ay, tx - ax);
        ctx.strokeStyle = a.color || "#f59e0b";
        ctx.fillStyle = a.color || "#f59e0b";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        var head = 9;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx - head * Math.cos(ang - 0.45), ty - head * Math.sin(ang - 0.45));
        ctx.lineTo(tx - head * Math.cos(ang + 0.45), ty - head * Math.sin(ang + 0.45));
        ctx.closePath();
        ctx.fill();
      }
    });
  }

  function syncToolbar() {
    for (var tk in toolBtns) toolBtns[tk].classList.toggle("sgu-on", tk === curTool);
    for (var ak in aspectBtns) aspectBtns[ak].classList.toggle("sgu-on", ak === String(curAspect));
    undoBtn.disabled = history.length === 0;
  }

  function paint() {
    syncToolbar();
    var ctx = safe2d(cv);
    if (!ctx) return;
    ctx.clearRect(0, 0, cw, ch);
    var list = previewAnn ? annotations.concat([previewAnn]) : annotations;
    drawSceneOnto(ctx, cw, ch, list);

    // Dim outside crop rect
    ctx.fillStyle = "rgba(2, 6, 23, 0.56)";
    ctx.fillRect(0, 0, cw, crop.y);
    ctx.fillRect(0, crop.y + crop.h, cw, ch - (crop.y + crop.h));
    ctx.fillRect(0, crop.y, crop.x, crop.h);
    ctx.fillRect(crop.x + crop.w, crop.y, cw - (crop.x + crop.w), crop.h);

    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = 1.6;
    ctx.strokeRect(crop.x, crop.y, crop.w, crop.h);
  }

  var drag = null;
  function canvasPt(ev) {
    var r = cv.getBoundingClientRect();
    var sx = r.width ? cw / r.width : 1;
    var sy = r.height ? ch / r.height : 1;
    return {
      x: Math.max(0, Math.min(cw, Math.round((ev.clientX - r.left) * sx))),
      y: Math.max(0, Math.min(ch, Math.round((ev.clientY - r.top) * sy)))
    };
  }

  on(cv, "pointerdown", function(ev) {
    var p = canvasPt(ev);
    drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y };
    if (cv.setPointerCapture && ev.pointerId !== undefined) {
      try { cv.setPointerCapture(ev.pointerId); } catch (e) {}
    }
  });

  on(cv, "pointermove", function(ev) {
    if (!drag) return;
    var p = canvasPt(ev);
    drag.x1 = p.x;
    drag.y1 = p.y;
    var rx = Math.min(drag.x0, drag.x1), ry = Math.min(drag.y0, drag.y1);
    var rw = Math.abs(drag.x1 - drag.x0), rh = Math.abs(drag.y1 - drag.y0);
    if (curTool === "crop") {
      if (rw >= 8 && rh >= 8) crop = clampCrop(rx, ry, rw, rh, ratioNum(curAspect));
    } else if (curTool === "arrow") {
      previewAnn = { type: "arrow", x: drag.x0, y: drag.y0, x2: drag.x1, y2: drag.y1, w: drag.x1 - drag.x0, h: drag.y1 - drag.y0 };
    } else {
      previewAnn = { type: curTool, x: rx, y: ry, w: rw, h: rh };
    }
    paint();
  });

  function endDrag() {
    if (!drag) return;
    var d = drag;
    drag = null;
    var rw = Math.abs(d.x1 - d.x0), rh = Math.abs(d.y1 - d.y0);
    if (rw >= 4 || rh >= 4) {
      if (curTool === "crop") {
        pushUndo();
        crop = clampCrop(Math.min(d.x0, d.x1), Math.min(d.y0, d.y1), Math.max(16, rw), Math.max(16, rh), ratioNum(curAspect));
      } else if (previewAnn) {
        pushUndo();
        annotations.push(previewAnn);
      }
      previewAnn = null;
      paint();
      emit(el, "change", getStateObj());
    } else {
      previewAnn = null;
      paint();
    }
  }
  on(cv, "pointerup", endDrag);
  on(cv, "pointercancel", endDrag);

  function getStateObj() {
    return {
      tool: curTool,
      aspect: curAspect,
      crop: cloneVal(crop),
      annotations: cloneVal(annotations),
      canUndo: history.length > 0
    };
  }

  var api = {
    setTool: function(t) {
      curTool = t || "crop";
      paint();
    },
    setAspect: function(r) {
      curAspect = r === null || r === undefined ? "free" : r;
      var rn = ratioNum(curAspect);
      if (rn) crop = clampCrop(crop.x, crop.y, crop.w, crop.h, rn);
      paint();
      emit(el, "change", getStateObj());
    },
    addAnnotation: function(ann) {
      if (!ann || typeof ann !== "object") return;
      pushUndo();
      annotations.push({
        type: ann.type || "box",
        x: Number(ann.x) || 0,
        y: Number(ann.y) || 0,
        w: ann.w !== undefined ? Number(ann.w) : 40,
        h: ann.h !== undefined ? Number(ann.h) : 24,
        x2: ann.x2 !== undefined ? Number(ann.x2) : undefined,
        y2: ann.y2 !== undefined ? Number(ann.y2) : undefined,
        color: ann.color,
        blockSize: ann.blockSize
      });
      paint();
      emit(el, "change", getStateObj());
    },
    setCrop: function(rect) {
      if (!rect || typeof rect !== "object") return;
      pushUndo();
      crop = clampCrop(rect.x, rect.y, rect.w, rect.h, ratioNum(curAspect));
      paint();
      emit(el, "change", getStateObj());
    },
    undo: function() {
      if (!history.length) return false;
      var prev = history.pop();
      crop = prev.crop;
      annotations = prev.annotations;
      paint();
      emit(el, "change", getStateObj());
      return true;
    },
    reset: function() {
      history = [];
      curAspect = c.aspect !== undefined ? c.aspect : "free";
      crop = clampCrop(defaultCrop().x, defaultCrop().y, defaultCrop().w, defaultCrop().h, ratioNum(curAspect));
      annotations = Array.isArray(c.annotations) ? cloneVal(c.annotations) : [];
      paint();
      emit(el, "change", getStateObj());
    },
    getState: getStateObj,
    exportDataUrl: function() {
      var outCv = E("canvas");
      outCv.width = crop.w;
      outCv.height = crop.h;
      var octx = safe2d(outCv);
      if (octx && typeof outCv.toDataURL === "function") {
        octx.save();
        octx.translate(-crop.x, -crop.y);
        drawSceneOnto(octx, cw, ch, annotations);
        octx.restore();
        try { return outCv.toDataURL("image/png"); } catch (e) {}
      }
      // Deterministic headless SVG data URL fallback when 2D canvas is unavailable in JSDOM
      var svgParts = [
        '<svg xmlns="http://www.w3.org/2000/svg" width="' + crop.w + '" height="' + crop.h + '" viewBox="' + crop.x + " " + crop.y + " " + crop.w + " " + crop.h + '">',
        '<rect x="0" y="0" width="' + cw + '" height="' + ch + '" fill="#0f172a"/>'
      ];
      annotations.forEach(function(a) {
        if (a.type === "blackout" || a.type === "pixelate") {
          svgParts.push('<rect x="' + (a.x || 0) + '" y="' + (a.y || 0) + '" width="' + (a.w || 20) + '" height="' + (a.h || 20) + '" fill="#020617"/>');
        } else if (a.type === "box") {
          svgParts.push('<rect x="' + (a.x || 0) + '" y="' + (a.y || 0) + '" width="' + (a.w || 20) + '" height="' + (a.h || 20) + '" fill="none" stroke="#ef4444" stroke-width="2"/>');
        } else if (a.type === "arrow") {
          svgParts.push('<line x1="' + (a.x || 0) + '" y1="' + (a.y || 0) + '" x2="' + (a.x2 !== undefined ? a.x2 : (a.x || 0) + (a.w || 20)) + '" y2="' + (a.y2 !== undefined ? a.y2 : (a.y || 0) + (a.h || 20)) + '" stroke="#f59e0b" stroke-width="2"/>');
        }
      });
      svgParts.push("</svg>");
      var rawSvg = svgParts.join("");
      var b64 = typeof btoa === "function" ? btoa(rawSvg) : encodeURIComponent(rawSvg);
      return "data:image/svg+xml;base64," + b64;
    }
  };

  paint();
  nt(wrap);
  return api;
};

/* ============================================================================
 * 7. micRecorder
 * ============================================================================ */
R.micRecorder = function(el, c) {
  var sampleRate = Math.max(8000, Number(c.sampleRate) || 16000);
  var numBars = Math.max(4, Number(c.bars) || 16);
  var maxDur = c.maxDurationMs ? Math.max(100, Number(c.maxDurationMs)) : 0;

  var state = "idle"; // idle | recording | recorded | playing
  var durationMs = 0;
  var wavDataUrl = "";
  var startTs = 0;
  var tickTimer = null;
  var pcmChunks = [];
  var mediaStream = null;
  var audioCtx = null;
  var scriptNode = null;
  var activeAudio = null;

  function fmtTime(ms) {
    var clamped = Math.max(0, Math.round(ms));
    var tenths = Math.floor((clamped % 1000) / 100);
    var totalSec = Math.floor(clamped / 1000);
    var mins = Math.floor(totalSec / 60);
    var secs = totalSec % 60;
    return (mins < 10 ? "0" : "") + mins + ":" + (secs < 10 ? "0" : "") + secs + "." + tenths;
  }

  function toBase64(bytes) {
    var bin = "";
    var chunk = 8192;
    for (var i = 0; i < bytes.length; i += chunk) {
      var sub = bytes.subarray ? bytes.subarray(i, i + chunk) : bytes.slice(i, i + chunk);
      for (var j = 0; j < sub.length; j++) bin += String.fromCharCode(sub[j]);
    }
    return typeof btoa === "function" ? btoa(bin) : "";
  }

  function encodeWav16(samples, sr) {
    var count = samples.length;
    var dataLen = count * 2;
    var buf = new ArrayBuffer(44 + dataLen);
    var view = new DataView(buf);
    function wStr(off, s) {
      for (var i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    }
    wStr(0, "RIFF");
    view.setUint32(4, 36 + dataLen, true);
    wStr(8, "WAVE");
    wStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sr, true);
    view.setUint32(28, sr * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    wStr(36, "data");
    view.setUint32(40, dataLen, true);
    var pos = 44;
    for (var k = 0; k < count; k++) {
      var s = Math.max(-1, Math.min(1, samples[k] || 0));
      view.setInt16(pos, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
      pos += 2;
    }
    return "data:audio/wav;base64," + toBase64(new Uint8Array(buf));
  }

  function synthSine(durMs, freqHz) {
    var count = Math.max(1, Math.round((sampleRate * durMs) / 1000));
    var out = new Float32Array(count);
    var fade = Math.min(Math.floor(count / 8), Math.round(sampleRate * 0.01));
    for (var i = 0; i < count; i++) {
      var env = 0.75;
      if (fade > 0 && i < fade) env *= i / fade;
      else if (fade > 0 && i > count - fade) env *= (count - i) / fade;
      out[i] = Math.sin((2 * Math.PI * freqHz * i) / sampleRate) * env;
    }
    return out;
  }

  var wrap = E("div", "sgu-mr");
  var recBtn = mkBtn("\u25CF Record", "sgu-rec", function() {
    if (state === "recording") api.stop();
    else api.start();
  });
  recBtn.setAttribute("data-action", "record-toggle");

  var mid = E("div", "sgu-mr-mid");
  var info = E("div", "sgu-mr-info");
  var timeEl = E("span", "sgu-mr-time", "00:00.0");
  var badgeEl = E("span", "sgu-mr-badge", "Ready");
  info.appendChild(timeEl);
  if (c.title) info.appendChild(E("span", "", c.title));
  info.appendChild(badgeEl);

  var meterEl = E("div", "sgu-mr-meter");
  var barEls = [];
  for (var bi = 0; bi < numBars; bi++) {
    var bEl = E("span", "sgu-mr-bar");
    barEls.push(bEl);
    meterEl.appendChild(bEl);
  }
  mid.appendChild(info);
  mid.appendChild(meterEl);

  var acts = E("div", "sgu-mr-acts");
  var playBtn = mkBtn("\u25B6 Play", "", function() {
    if (!wavDataUrl) return;
    if (state === "playing" && activeAudio) {
      try { activeAudio.pause(); } catch (e) {}
      activeAudio = null;
      state = "recorded";
      syncUI();
      return;
    }
    state = "playing";
    syncUI();
    if (typeof Audio !== "undefined") {
      try {
        activeAudio = new Audio(wavDataUrl);
        activeAudio.onended = function() { state = "recorded"; activeAudio = null; syncUI(); };
        var p = activeAudio.play();
        if (p && typeof p.catch === "function") p.catch(function() { state = "recorded"; syncUI(); });
        return;
      } catch (e) {}
    }
    state = "recorded";
    syncUI();
  });
  playBtn.setAttribute("data-action", "play");

  var resetBtn = mkBtn("Reset", "", function() { api.reset(); });
  resetBtn.setAttribute("data-action", "reset");
  acts.appendChild(playBtn);
  acts.appendChild(resetBtn);

  wrap.appendChild(recBtn);
  wrap.appendChild(mid);
  wrap.appendChild(acts);
  el.appendChild(wrap);

  function setMeterLevels(phase, amp) {
    for (var i = 0; i < barEls.length; i++) {
      var pct = amp <= 0 ? 15 : Math.max(12, Math.min(100, Math.round((0.35 + 0.65 * Math.abs(Math.sin(phase + i * 0.55))) * amp * 100)));
      barEls[i].style.height = pct + "%";
      barEls[i].style.background = pct > 82 ? "var(--danger, #ef4444)" : (pct > 60 ? "var(--warning, #f59e0b)" : "var(--accent, #38bdf8)");
    }
  }

  function syncUI() {
    timeEl.textContent = fmtTime(durationMs);
    if (state === "recording") {
      recBtn.textContent = "\u23F9 Stop";
      badgeEl.textContent = "Recording";
      badgeEl.className = "sgu-mr-badge sgu-live";
    } else if (state === "recorded") {
      recBtn.textContent = "\u25CF Record";
      badgeEl.textContent = "Recorded";
      badgeEl.className = "sgu-mr-badge sgu-done";
    } else if (state === "playing") {
      recBtn.textContent = "\u25CF Record";
      badgeEl.textContent = "Playing";
      badgeEl.className = "sgu-mr-badge sgu-done";
    } else {
      recBtn.textContent = "\u25CF Record";
      badgeEl.textContent = "Ready";
      badgeEl.className = "sgu-mr-badge";
    }
    playBtn.disabled = !wavDataUrl || state === "recording";
    resetBtn.disabled = state === "idle" && !wavDataUrl && durationMs === 0;
    nt(wrap);
  }

  function cleanupLiveAudio() {
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    if (scriptNode) { try { scriptNode.disconnect(); } catch (e) {} scriptNode = null; }
    if (mediaStream && mediaStream.getTracks) {
      mediaStream.getTracks().forEach(function(tr) { try { tr.stop(); } catch (e) {} });
    }
    mediaStream = null;
    if (audioCtx && typeof audioCtx.close === "function") {
      try { audioCtx.close(); } catch (e) {}
    }
    audioCtx = null;
  }

  function statePayload() {
    var out = { state: state, durationMs: durationMs, formattedTime: fmtTime(durationMs) };
    if (wavDataUrl) out.wavDataUrl = wavDataUrl;
    return out;
  }

  var api = {
    start: function() {
      if (state === "recording") return statePayload();
      cleanupLiveAudio();
      pcmChunks = [];
      wavDataUrl = "";
      durationMs = 0;
      state = "recording";
      startTs = Date.now();
      setMeterLevels(0.4, 0.6);
      syncUI();

      tickTimer = setInterval(function() {
        durationMs = Math.max(0, Date.now() - startTs);
        timeEl.textContent = fmtTime(durationMs);
        setMeterLevels(durationMs / 140, 0.72);
        if (maxDur > 0 && durationMs >= maxDur) api.stop();
      }, 80);

      if (typeof navigator !== "undefined" && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream) {
          if (state !== "recording") {
            stream.getTracks().forEach(function(tr) { tr.stop(); });
            return;
          }
          mediaStream = stream;
          var AC = window.AudioContext || window.webkitAudioContext;
          if (AC) {
            audioCtx = new AC({ sampleRate: sampleRate });
            var srcNode = audioCtx.createMediaStreamSource(stream);
            scriptNode = audioCtx.createScriptProcessor(2048, 1, 1);
            scriptNode.onaudioprocess = function(ev) {
              if (state !== "recording") return;
              var ch0 = ev.inputBuffer.getChannelData(0);
              pcmChunks.push(new Float32Array(ch0));
            };
            srcNode.connect(scriptNode);
            scriptNode.connect(audioCtx.destination);
          }
        }).catch(function() {});
      }

      emit(el, "change", statePayload());
      return statePayload();
    },
    stop: function() {
      if (state !== "recording") return statePayload();
      durationMs = Math.max(100, Date.now() - startTs);
      cleanupLiveAudio();
      var merged;
      if (pcmChunks.length) {
        var total = 0;
        pcmChunks.forEach(function(ch) { total += ch.length; });
        merged = new Float32Array(total);
        var off = 0;
        pcmChunks.forEach(function(ch) { merged.set(ch, off); off += ch.length; });
      } else {
        merged = synthSine(durationMs, 440);
      }
      wavDataUrl = encodeWav16(merged, sampleRate);
      state = "recorded";
      setMeterLevels(1.2, 0.45);
      syncUI();
      var p = statePayload();
      emit(el, "change", p);
      emit(el, "click", p);
      return p;
    },
    reset: function() {
      cleanupLiveAudio();
      if (activeAudio) { try { activeAudio.pause(); } catch (e) {} activeAudio = null; }
      pcmChunks = [];
      wavDataUrl = "";
      durationMs = 0;
      state = "idle";
      setMeterLevels(0, 0);
      syncUI();
      var p = statePayload();
      emit(el, "change", p);
      return p;
    },
    simulate: function(durMs, freqHz) {
      cleanupLiveAudio();
      var d = durMs !== undefined && Number(durMs) > 0 ? Math.round(Number(durMs)) : 500;
      var f = freqHz !== undefined && Number(freqHz) > 0 ? Number(freqHz) : 440;
      var samples = synthSine(d, f);
      durationMs = d;
      wavDataUrl = encodeWav16(samples, sampleRate);
      state = "recorded";
      setMeterLevels(f / 100, 0.8);
      syncUI();
      var p = statePayload();
      emit(el, "change", p);
      emit(el, "click", p);
      return p;
    },
    getState: statePayload
  };

  syncUI();
  return api;
};

if (typeof U.hydrate === "function" && typeof document !== "undefined" && document.body) {
  U.hydrate(document);
}
})();
`;
