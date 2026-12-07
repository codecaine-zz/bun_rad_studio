/**
 * SimpleGUI DX Helpers (Pack 3 — "1-Line Magic" Window Productivity Helpers).
 *
 * Provides declarative schema-driven forms (`buildAutoForm`), automatic form and reactive state
 * undo/redo stacks (`attachUndoRedo`), auto-discovered keyboard shortcut overlays (`attachShortcutHelpModal`),
 * and background service/database/API health status pills (`attachHealthPill`) for `SimpleWindow`.
 */

import {
  shouldPersistControl,
  type DialogResult,
  type SimpleControlRef,
  type SimpleWindow,
} from "./simplegui.ts";

// ============================================================================
// Shared Internal Utilities
// ============================================================================

/** Escapes `&`, `<`, `>`, `"`, and `'` for safe HTML text and attribute interpolation. */
function escapeHtml(raw: unknown): string {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Converts a `camelCase` or `snake_case` identifier into a human-readable Title Case label. */
function humanizeFieldKey(key: string): string {
  const spaced = String(key || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  if (!spaced) return "Field";
  return spaced
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

/** Deep-clones primitive, array, or plain-object values stored in form snapshots. */
function cloneSnapshotValue<V>(val: V): V {
  if (Array.isArray(val)) {
    return val.map((item) => cloneSnapshotValue(item)) as unknown as V;
  }
  if (val && typeof val === "object") {
    const out: Record<string, any> = {};
    for (const [k, v] of Object.entries(val as Record<string, any>)) {
      out[k] = cloneSnapshotValue(v);
    }
    return out as V;
  }
  return val;
}

/** Structural equality check for primitive, array, and plain-object control values. */
function areValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!areValuesEqual(a[i], b[i])) return false;
    }
    return true;
  }
  if (
    a &&
    b &&
    typeof a === "object" &&
    typeof b === "object" &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const aKeys = Object.keys(a as Record<string, unknown>);
    const bKeys = Object.keys(b as Record<string, unknown>);
    if (aKeys.length !== bKeys.length) return false;
    for (const k of aKeys) {
      if (
        !Object.prototype.hasOwnProperty.call(b, k) ||
        !areValuesEqual(
          (a as Record<string, unknown>)[k],
          (b as Record<string, unknown>)[k],
        )
      ) {
        return false;
      }
    }
    return true;
  }
  return false;
}

/** Collects all visual control specifications currently registered on a `SimpleWindow`. */
function collectWindowControls(win: SimpleWindow): Array<Record<string, any>> {
  const rootList = (win as unknown as { controls?: unknown[] }).controls;
  if (!Array.isArray(rootList)) return [];
  const out: Array<Record<string, any>> = [];
  const visit = (items: unknown[]) => {
    for (const raw of items) {
      if (!raw || typeof raw !== "object") continue;
      const spec = raw as Record<string, any>;
      out.push(spec);
      if (Array.isArray(spec.children)) {
        visit(spec.children);
      }
    }
  };
  visit(rootList);
  return out;
}

/** Generates a collision-free control ID on `win` using `basePrefix`. */
function allocateHelperControlId(
  win: SimpleWindow,
  basePrefix: string,
): string {
  const gen = (
    win as unknown as { generateUniqueId?: (prefix: string) => string }
  ).generateUniqueId;
  if (typeof gen === "function") {
    return gen.call(win, basePrefix);
  }
  let idx = 1;
  while (win.getControlSpec(`${basePrefix}_${idx}`) !== null) {
    idx++;
  }
  return `${basePrefix}_${idx}`;
}

/** Internal per-window metadata map for descriptive shortcut labels registered by DX helpers. */
interface WindowShortcutMeta {
  description: string;
  category: string;
}

const SHORTCUT_META_SYM = Symbol.for("simplegui.dx.shortcutMeta");

function getWindowShortcutMetaMap(
  win: SimpleWindow,
): Map<string, WindowShortcutMeta> {
  const host = win as unknown as Record<
    symbol,
    Map<string, WindowShortcutMeta>
  >;
  let map = host[SHORTCUT_META_SYM];
  if (!map) {
    map = new Map<string, WindowShortcutMeta>();
    host[SHORTCUT_META_SYM] = map;
  }
  return map;
}

function recordWindowShortcutMeta(
  win: SimpleWindow,
  chord: string,
  description: string,
  category: string,
): void {
  const canonical = canonicalizeShortcutChord(chord);
  if (!canonical) return;
  getWindowShortcutMetaMap(win).set(canonical, { description, category });
}

// ============================================================================
// 1. AutoForm — Declarative 1-Call Form Builder
// ============================================================================

/** Declarative rule entry accepted by `SimpleWindow.validateForm`. */
export type ValidationRule = NonNullable<
  Parameters<SimpleWindow["validateForm"]>[0][string]
>;

/** Supported field control types in a declarative `AutoFormSchema`. */
export type AutoFormFieldType =
  | "text"
  | "email"
  | "url"
  | "password"
  | "textarea"
  | "int"
  | "float"
  | "number"
  | "slider"
  | "switch"
  | "checkbox"
  | "select"
  | "radio"
  | "date"
  | "time"
  | "color"
  | "tags";

/** Explicit value/label pair for `"select"` and `"radio"` fields in `AutoFormFieldSpec`. */
export interface AutoFormSelectOption {
  /** Display text shown in the dropdown or radio item. */
  label: string;
  /** Underlying runtime string value returned by `getValues()`. */
  value: string;
}

/** Per-field configuration and validation rules for `buildAutoForm`. */
export interface AutoFormFieldSpec {
  /** Field widget and runtime coercion kind (defaults to `"text"`). */
  type?: AutoFormFieldType;
  /** Display label rendered next to the field (defaults to humanized field name). */
  label?: string;
  /** Default initial value restored on `reset()`. */
  default?: any;
  /** Placeholder text for text-based inputs. */
  placeholder?: string;
  /** Optional inline caption label rendered next to `"switch"` or `"checkbox"` toggles. */
  switchLabel?: string;
  /** Optional tooltip hint attached to the control. */
  tooltip?: string;
  /** Selectable choices for `"select"` or `"radio"` fields. */
  options?: ReadonlyArray<string | AutoFormSelectOption>;
  /** Marks the field as required during validation. */
  required?: boolean;
  /** Minimum character count for string fields. */
  minLength?: number;
  /** Maximum character count for string fields. */
  maxLength?: number;
  /** Minimum numeric bound for `"int"`, `"float"`, `"number"`, and `"slider"` fields. */
  min?: number;
  /** Maximum numeric bound for `"int"`, `"float"`, `"number"`, and `"slider"` fields. */
  max?: number;
  /** Step increment for numeric or slider controls. */
  step?: number;
  /** Regular expression (or pattern string) enforced on non-empty values. */
  pattern?: RegExp | string;
  /** Custom validator receiving the coerced field value and owning `SimpleWindow`; return `true` or an error message string. */
  validate?: (value: any, win: SimpleWindow) => boolean | string;
  /** Custom validation failure message overriding the default rule message. */
  message?: string;
  /** Renders the field control initially disabled when `true`. */
  disabled?: boolean;
  /** Renders the field control as read-only when `true`. */
  readOnly?: boolean;
  /** Optional explicit control width in pixels. */
  width?: number;
  /** Optional explicit control height in pixels. */
  height?: number;
  /** Per-field change callback receiving the owning window and coerced field value. */
  onChange?: (win: SimpleWindow, value: any) => void | Promise<void>;
}

/** Declarative map of field names to `AutoFormFieldSpec` definitions. */
export type AutoFormSchema = Record<string, AutoFormFieldSpec>;

/** Layout, button, ID namespace, and toast options for `buildAutoForm`. */
export interface AutoFormOptions {
  /** Optional card header title; when provided, wraps the form inside an elevated `win.card(title, ...)`. */
  title?: string;
  /** Number of field columns per row (`1`, `2`, or `3`; defaults to `1`). */
  columns?: 1 | 2 | 3;
  /** Horizontal pixel gap between columns when `columns > 1` (defaults to `12`). */
  gap?: number;
  /** Caption for the primary submit button (defaults to `"Submit"`). */
  submitLabel?: string;
  /** Caption for the reset button (defaults to `"Reset"`). */
  resetLabel?: string;
  /** Whether to render the Reset button alongside Submit (defaults to `true`). */
  showReset?: boolean;
  /** Whether to render the footer button row (defaults to `true`). */
  showButtons?: boolean;
  /** Optional string prefix prepended to every generated control ID. */
  idPrefix?: string;
  /** Shows a success toast after a valid submission (`true` for default message or a custom message string). */
  toastOnSuccess?: boolean | string;
  /** Shows an error toast when validation fails (`true` for first validation message or a custom message string). */
  toastOnError?: boolean | string;
}

/** Validation outcome returned by `AutoFormController.validate()`. */
export interface AutoFormValidationResult {
  /** `true` when every field in the schema passed validation. */
  valid: boolean;
  /** Map of schema field keys (and prefixed control IDs when `idPrefix` is set) to error messages. */
  errors: Record<string, string>;
  /** Control ID of the first invalid field, or `null` when valid. */
  firstErrorId: string | null;
  /** Alias of `firstErrorId` matching `SimpleWindow.validateForm`. */
  firstInvalidId: string | null;
  /** Human-readable error message for the first invalid field, or `null` when valid. */
  firstErrorMessage: string | null;
}

/** Submission result returned by `AutoFormController.submit()`. */
export interface AutoFormSubmitResult<T> {
  /** `true` when validation succeeded and `onSubmit` completed. */
  valid: boolean;
  /** Coerced form values keyed by schema property name. */
  values: T;
  /** Validation errors keyed by field name when `valid` is `false`. */
  errors: Record<string, string>;
}

/** Programmatic controller returned by `buildAutoForm`. */
export interface AutoFormController<
  T extends Record<string, any> = Record<string, any>,
> {
  /** Map of schema field names to their underlying `SimpleWindow` control IDs. */
  controlIds: Record<string, string>;
  /** Control ID of the rendered Submit button, or `null` when `showButtons: false`. */
  submitButtonId: string | null;
  /** Control ID of the rendered Reset button, or `null` when hidden. */
  resetButtonId: string | null;
  /** Reads and coerces all schema fields into a typed plain object `T`. */
  getValues: () => T;
  /** Batch-updates one or more schema fields by schema key (or control ID). */
  setValues: (values: Partial<T> & Record<string, any>) => void;
  /** Runs declarative and custom validation across all form fields. */
  validate: (opts?: {
    highlight?: boolean;
    focusFirst?: boolean;
    toastOnError?: boolean;
  }) => AutoFormValidationResult;
  /** Restores every field in the form back to its schema default and clears field error states. */
  reset: () => void;
  /** Validates the form and, when valid, invokes `onSubmit(win, getValues())`. */
  submit: () => Promise<AutoFormSubmitResult<T>>;
}

const EMAIL_FORMAT_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function isValidHttpOrHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

interface NormalizedFieldMeta {
  key: string;
  controlId: string;
  type: AutoFormFieldType;
  label: string;
  spec: AutoFormFieldSpec;
  defaultCoerced: any;
  optionPairs: AutoFormSelectOption[];
  labelToValue: Map<string, string>;
  valueToLabel: Map<string, string>;
}

function normalizeSelectOptions(
  rawOptions?: ReadonlyArray<string | AutoFormSelectOption>,
): {
  optionPairs: AutoFormSelectOption[];
  labelToValue: Map<string, string>;
  valueToLabel: Map<string, string>;
} {
  const optionPairs: AutoFormSelectOption[] = [];
  const labelToValue = new Map<string, string>();
  const valueToLabel = new Map<string, string>();
  if (Array.isArray(rawOptions)) {
    for (const item of rawOptions) {
      if (typeof item === "string") {
        optionPairs.push({ label: item, value: item });
        labelToValue.set(item, item);
        valueToLabel.set(item, item);
      } else if (item && typeof item === "object") {
        const lbl = String(item.label ?? item.value ?? "");
        const val = String(item.value ?? item.label ?? "");
        optionPairs.push({ label: lbl, value: val });
        labelToValue.set(lbl, val);
        valueToLabel.set(val, lbl);
      }
    }
  }
  return { optionPairs, labelToValue, valueToLabel };
}

function parseTagsArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.map((t) => String(t ?? "").trim()).filter((t) => t.length > 0);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    return trimmed
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  return [];
}

function coerceFieldValue(meta: NormalizedFieldMeta, raw: unknown): any {
  switch (meta.type) {
    case "int": {
      if (raw === "" || raw === null || raw === undefined) return 0;
      const n = Number(raw);
      if (!Number.isFinite(n)) return 0;
      const truncated = Math.trunc(n);
      return Object.is(truncated, -0) ? 0 : truncated;
    }
    case "float":
    case "number":
    case "slider": {
      if (raw === "" || raw === null || raw === undefined) return 0;
      const n = Number(raw);
      return Number.isFinite(n) ? (Object.is(n, -0) ? 0 : n) : 0;
    }
    case "switch":
    case "checkbox": {
      if (typeof raw === "boolean") return raw;
      if (typeof raw === "string") {
        const lower = raw.trim().toLowerCase();
        if (
          lower === "true" ||
          lower === "1" ||
          lower === "on" ||
          lower === "yes"
        ) {
          return true;
        }
        if (
          lower === "false" ||
          lower === "0" ||
          lower === "off" ||
          lower === "no" ||
          lower === ""
        ) {
          return false;
        }
      }
      return Boolean(raw);
    }
    case "tags":
      return parseTagsArray(raw);
    case "select":
    case "radio": {
      const s = String(raw ?? "");
      if (meta.labelToValue.has(s)) {
        return meta.labelToValue.get(s)!;
      }
      return s;
    }
    default:
      return String(raw ?? "");
  }
}

function computeFieldDefault(
  type: AutoFormFieldType,
  spec: AutoFormFieldSpec,
  optionPairs: AutoFormSelectOption[],
): any {
  if (spec.default !== undefined) {
    switch (type) {
      case "int": {
        const n = Number(spec.default);
        return Number.isFinite(n) ? Math.trunc(n) : 0;
      }
      case "float":
      case "number":
      case "slider": {
        const n = Number(spec.default);
        return Number.isFinite(n) ? n : (spec.min ?? 0);
      }
      case "switch":
      case "checkbox":
        return Boolean(spec.default);
      case "tags":
        return parseTagsArray(spec.default);
      default:
        return String(spec.default);
    }
  }
  switch (type) {
    case "int":
      return spec.min !== undefined ? Math.trunc(spec.min) : 0;
    case "float":
    case "number":
    case "slider":
      return spec.min !== undefined ? spec.min : 0;
    case "switch":
    case "checkbox":
      return false;
    case "select":
    case "radio":
      return optionPairs[0]?.value ?? "";
    case "color":
      return "#0284c7";
    case "tags":
      return [];
    default:
      return "";
  }
}

/**
 * Builds a complete labeled, validated, type-coerced form on `win` from a declarative `AutoFormSchema`.
 *
 * Supports `1`, `2`, or `3` column layouts, optional card wrapping, built-in `email`/`url`/numeric/length/regex
 * and custom validators wired into `win.validateForm(...)`, automatic runtime value coercion, and Submit/Reset actions.
 */
export function buildAutoForm<
  T extends Record<string, any> = Record<string, any>,
>(
  win: SimpleWindow,
  schema: AutoFormSchema,
  onSubmit?: (win: SimpleWindow, values: T) => void | Promise<void>,
  opts?: AutoFormOptions,
): AutoFormController<T> {
  const columns: 1 | 2 | 3 =
    opts?.columns === 2 || opts?.columns === 3 ? opts.columns : 1;
  const gap = opts?.gap !== undefined ? Math.max(0, opts.gap) : 12;
  const idPrefix = opts?.idPrefix ?? "";
  const showButtons = opts?.showButtons !== false;
  const showReset = opts?.showReset !== false;
  const submitLabel = opts?.submitLabel ?? "Submit";
  const resetLabel = opts?.resetLabel ?? "Reset";

  const controlIds: Record<string, string> = {};
  const metas: NormalizedFieldMeta[] = [];
  const metaByKey = new Map<string, NormalizedFieldMeta>();
  const metaByControlId = new Map<string, NormalizedFieldMeta>();

  for (const [key, rawSpec] of Object.entries(schema)) {
    const spec: AutoFormFieldSpec = rawSpec || {};
    const type: AutoFormFieldType = spec.type ?? "text";
    const controlId = `${idPrefix}${key}`;
    const label = spec.label ?? humanizeFieldKey(key);
    const { optionPairs, labelToValue, valueToLabel } = normalizeSelectOptions(
      spec.options,
    );
    const defaultCoerced = computeFieldDefault(type, spec, optionPairs);

    const meta: NormalizedFieldMeta = {
      key,
      controlId,
      type,
      label,
      spec,
      defaultCoerced,
      optionPairs,
      labelToValue,
      valueToLabel,
    };
    controlIds[key] = controlId;
    metas.push(meta);
    metaByKey.set(key, meta);
    metaByControlId.set(controlId, meta);
  }

  const writeControlRawValue = (
    meta: NormalizedFieldMeta,
    incoming: unknown,
  ) => {
    const coerced = coerceFieldValue(meta, incoming);
    const ctrlSpec = win.getControlSpec(meta.controlId);
    if (meta.type === "tags") {
      const tagsArr = Array.isArray(coerced) ? [...coerced] : [];
      if (ctrlSpec) {
        ctrlSpec.tags = [...tagsArr];
        ctrlSpec.text = tagsArr.join(", ");
      }
      win.setValue(meta.controlId, [...tagsArr]);
      return;
    }
    if (meta.type === "select" || meta.type === "radio") {
      const strVal = String(coerced ?? "");
      const displayOrVal = meta.valueToLabel.get(strVal) ?? strVal;
      win.setValue(meta.controlId, displayOrVal);
      return;
    }
    if (meta.type === "switch" || meta.type === "checkbox") {
      win.setValue(meta.controlId, Boolean(coerced));
      return;
    }
    if (meta.type === "slider") {
      win.setValue(meta.controlId, Number(coerced));
      return;
    }
    if (
      meta.type === "int" ||
      meta.type === "float" ||
      meta.type === "number"
    ) {
      win.setValue(meta.controlId, String(coerced));
      return;
    }
    win.setValue(meta.controlId, String(coerced ?? ""));
  };

  const renderSingleField = (
    meta: NormalizedFieldMeta,
    labelWidth: number,
    controlWidth: number,
  ) => {
    const { spec, controlId, label, type, defaultCoerced, optionPairs } = meta;
    const displayLabel = spec.required ? `${label} *` : label;
    win.addLabel(displayLabel).width(labelWidth);

    let ref: SimpleControlRef;
    switch (type) {
      case "password": {
        const initStr = String(defaultCoerced ?? "");
        ref = win
          .addPasswordInput(spec.placeholder ?? "••••••••", {
            id: controlId,
            width: spec.width ?? controlWidth,
            required: spec.required,
            max_length: spec.maxLength,
            read_only: spec.readOnly,
          })
          .id(controlId);
        win.setValue(controlId, initStr);
        break;
      }
      case "textarea": {
        const initStr = String(defaultCoerced ?? "");
        ref = win
          .addTextArea(controlId, initStr, spec.placeholder ?? "", {
            id: controlId,
            width: spec.width ?? controlWidth,
            height: spec.height ?? 76,
            required: spec.required,
            max_length: spec.maxLength,
            read_only: spec.readOnly,
          })
          .id(controlId);
        win.setValue(controlId, initStr);
        break;
      }
      case "int":
      case "float":
      case "number": {
        const initStr = String(defaultCoerced ?? 0);
        const step =
          spec.step !== undefined ? spec.step : type === "int" ? 1 : "any";
        ref = win.addInput(controlId, initStr, spec.placeholder ?? initStr, {
          width: spec.width ?? controlWidth,
          min: spec.min,
          max: spec.max,
          min_value: spec.min,
          max_value: spec.max,
          step: step as any,
          input_type: "number",
          required: spec.required,
          read_only: spec.readOnly,
        });
        win.setValue(controlId, initStr);
        break;
      }
      case "slider": {
        const min = spec.min ?? 0;
        const max = spec.max ?? 100;
        const initNum = Number(defaultCoerced ?? min);
        ref = win.addSlider(controlId, min, max, initNum, {
          width: spec.width ?? controlWidth,
          step: spec.step,
        });
        win.setValue(controlId, initNum);
        break;
      }
      case "switch": {
        const initBool = Boolean(defaultCoerced);
        ref = win.addSwitch(controlId, spec.switchLabel ?? "", initBool, {
          width: spec.width ?? controlWidth,
        });
        win.setValue(controlId, initBool);
        break;
      }
      case "checkbox": {
        const initBool = Boolean(defaultCoerced);
        ref = win
          .addCheckbox(spec.switchLabel ?? "", initBool, {
            id: controlId,
            width: spec.width ?? controlWidth,
          })
          .id(controlId);
        win.setValue(controlId, initBool);
        break;
      }
      case "select": {
        const labels = optionPairs.map((o) => o.label);
        const initDisplay =
          meta.valueToLabel.get(String(defaultCoerced ?? "")) ??
          String(defaultCoerced ?? labels[0] ?? "");
        ref = win.addDropdown(controlId, labels, initDisplay, {
          width: spec.width ?? controlWidth,
        });
        win.setValue(controlId, initDisplay);
        break;
      }
      case "radio": {
        const items = optionPairs.map((o) => ({
          label: o.label,
          value: o.value,
        }));
        const initVal = String(defaultCoerced ?? optionPairs[0]?.value ?? "");
        ref = win.addRadioGroup(controlId, items, initVal, {
          width: spec.width ?? controlWidth,
          ...(spec.height !== undefined ? { height: spec.height } : {}),
        });
        win.setValue(controlId, initVal);
        break;
      }
      case "date": {
        const initDate = String(defaultCoerced ?? "");
        ref = win
          .addDatePicker(initDate, undefined, {
            id: controlId,
            width: spec.width ?? controlWidth,
            required: spec.required,
            read_only: spec.readOnly,
          })
          .id(controlId);
        win.setValue(controlId, initDate);
        break;
      }
      case "time": {
        const initTime = String(defaultCoerced ?? "");
        ref = win
          .addTimePicker(initTime, undefined, {
            id: controlId,
            width: spec.width ?? controlWidth,
            required: spec.required,
            read_only: spec.readOnly,
          })
          .id(controlId);
        win.setValue(controlId, initTime);
        break;
      }
      case "color": {
        const initColor = String(defaultCoerced || "#0284c7");
        ref = win
          .addColorWell(initColor, undefined, {
            id: controlId,
            width: spec.width ?? Math.min(140, controlWidth),
          })
          .id(controlId);
        win.setValue(controlId, initColor);
        break;
      }
      case "tags": {
        const initTags = Array.isArray(defaultCoerced)
          ? [...defaultCoerced]
          : [];
        ref = win.addTagInputField(controlId, initTags, {
          width: spec.width ?? controlWidth,
          placeholder: spec.placeholder ?? "Add tag...",
        });
        win.setValue(controlId, [...initTags]);
        break;
      }
      case "email":
      case "url":
      case "text":
      default: {
        const initStr = String(defaultCoerced ?? "");
        const fallbackPlaceholder =
          spec.placeholder ??
          (type === "email"
            ? "name@example.com"
            : type === "url"
              ? "https://example.com"
              : "");
        ref = win.addInput(controlId, initStr, fallbackPlaceholder, {
          width: spec.width ?? controlWidth,
          input_type:
            type === "email" ? "email" : type === "url" ? "url" : "text",
          required: spec.required,
          max_length: spec.maxLength,
          read_only: spec.readOnly,
        });
        win.setValue(controlId, initStr);
        break;
      }
    }

    if (spec.height !== undefined && type !== "textarea" && type !== "radio") {
      ref.height(spec.height);
    }
    if (spec.tooltip) {
      ref.tooltip(spec.tooltip);
    }
    if (spec.disabled) {
      ref.enabled(false);
    }
    if (spec.onChange) {
      const userOnChange = spec.onChange;
      ref.onChange(async (w, rawVal) => {
        await userOnChange(w, coerceFieldValue(meta, rawVal));
      });
    }
  };

  let submitButtonId: string | null = null;
  let resetButtonId: string | null = null;

  const renderFormBody = () => {
    const availW = Math.max(260, win.getAvailableWidth());
    const prevSpacing = win.getSpacing();
    if (opts?.gap !== undefined) {
      win.setSpacing(gap);
    }
    try {
      if (columns === 1) {
        const labelW = Math.min(140, Math.max(90, Math.floor(availW * 0.3)));
        const ctrlW = Math.max(120, availW - labelW - gap);
        for (const meta of metas) {
          win.row(() => {
            renderSingleField(meta, labelW, ctrlW);
          });
        }
      } else {
        const totalInterColGap = gap * (columns - 1);
        const cellW = Math.max(
          160,
          Math.floor((availW - totalInterColGap) / columns),
        );
        const labelW = Math.min(110, Math.max(72, Math.floor(cellW * 0.36)));
        const ctrlW = Math.max(84, cellW - labelW - 8);
        for (let i = 0; i < metas.length; i += columns) {
          const rowSlice = metas.slice(i, i + columns);
          win.row(() => {
            for (const meta of rowSlice) {
              renderSingleField(meta, labelW, ctrlW);
            }
          });
        }
      }

      if (showButtons) {
        win.row(() => {
          const submitId = idPrefix
            ? `${idPrefix}submit`
            : allocateHelperControlId(win, "autoform_submit");
          const submitBtn = win.addButton(
            submitLabel,
            async () => {
              await controller.submit();
            },
            { id: submitId },
          );
          submitButtonId = submitBtn.getId();

          if (showReset) {
            const resetId = idPrefix
              ? `${idPrefix}reset`
              : allocateHelperControlId(win, "autoform_reset");
            const resetBtn = win.addButton(
              resetLabel,
              () => {
                controller.reset();
              },
              { id: resetId },
            );
            resetButtonId = resetBtn.getId();
          }
        });
      }
    } finally {
      if (opts?.gap !== undefined) {
        win.setSpacing(prevSpacing);
      }
    }
  };

  if (opts?.title) {
    win.card(opts.title, () => {
      renderFormBody();
    });
  } else {
    renderFormBody();
  }

  // Build declarative + custom rules for `win.validateForm(...)`
  const validationRules: Parameters<SimpleWindow["validateForm"]>[0] = {};
  for (const meta of metas) {
    const { spec, label, type, controlId } = meta;
    const compiledPattern =
      spec.pattern instanceof RegExp
        ? spec.pattern
        : typeof spec.pattern === "string" && spec.pattern.length > 0
          ? new RegExp(spec.pattern)
          : undefined;

    validationRules[controlId] = (rawVal: any, w: SimpleWindow) => {
      // Handle boolean switches/checkboxes where `false` stringifies to `"false"`
      if (type === "switch" || type === "checkbox") {
        const boolVal = coerceFieldValue(meta, rawVal);
        if (spec.required && !boolVal) {
          return spec.message || `${label} is required`;
        }
        if (spec.validate) {
          const customRes = spec.validate(boolVal, w);
          if (customRes === false) return spec.message || `${label} is invalid`;
          if (typeof customRes === "string" && customRes.length > 0) {
            return customRes;
          }
        }
        return true;
      }

      // Handle tags array fields
      if (type === "tags") {
        const tags = coerceFieldValue(meta, rawVal) as string[];
        if (spec.required && tags.length === 0) {
          return spec.message || `${label} is required`;
        }
        if (tags.length > 0) {
          if (spec.minLength !== undefined && tags.length < spec.minLength) {
            return (
              spec.message ||
              `${label} requires at least ${spec.minLength} tag${spec.minLength === 1 ? "" : "s"}`
            );
          }
          if (spec.maxLength !== undefined && tags.length > spec.maxLength) {
            return (
              spec.message ||
              `${label} allows at most ${spec.maxLength} tag${spec.maxLength === 1 ? "" : "s"}`
            );
          }
          if (compiledPattern) {
            const bad = tags.find((t) => !compiledPattern.test(t));
            if (bad !== undefined) {
              return (
                spec.message || `${label} contains an invalid tag "${bad}"`
              );
            }
          }
          if (spec.validate) {
            const customRes = spec.validate(tags, w);
            if (customRes === false)
              return spec.message || `${label} is invalid`;
            if (typeof customRes === "string" && customRes.length > 0) {
              return customRes;
            }
          }
        }
        return true;
      }

      const strVal = String(rawVal ?? "").trim();
      if (spec.required && strVal.length === 0) {
        return spec.message || `${label} is required`;
      }
      if (strVal.length === 0) {
        return true;
      }

      if (
        type === "int" ||
        type === "float" ||
        type === "number" ||
        type === "slider"
      ) {
        const parsed = Number(strVal);
        if (!Number.isFinite(parsed)) {
          return spec.message || `${label} must be a valid number`;
        }
        const coercedNum = coerceFieldValue(meta, rawVal) as number;
        if (spec.min !== undefined && parsed < spec.min) {
          return spec.message || `${label} must be >= ${spec.min}`;
        }
        if (spec.max !== undefined && parsed > spec.max) {
          return spec.message || `${label} must be <= ${spec.max}`;
        }
        if (compiledPattern && !compiledPattern.test(strVal)) {
          return spec.message || `${label} format is invalid`;
        }
        if (spec.validate) {
          const customRes = spec.validate(coercedNum, w);
          if (customRes === false) return spec.message || `${label} is invalid`;
          if (typeof customRes === "string" && customRes.length > 0) {
            return customRes;
          }
        }
        return true;
      }

      if (spec.minLength !== undefined && strVal.length < spec.minLength) {
        return (
          spec.message ||
          `${label} must be at least ${spec.minLength} characters`
        );
      }
      if (spec.maxLength !== undefined && strVal.length > spec.maxLength) {
        return (
          spec.message ||
          `${label} must be at most ${spec.maxLength} characters`
        );
      }
      if (type === "email" && !EMAIL_FORMAT_RE.test(strVal)) {
        return spec.message || `${label} must be a valid email address`;
      }
      if (type === "url" && !isValidHttpOrHttpsUrl(strVal)) {
        return spec.message || `${label} must be a valid URL`;
      }
      if (compiledPattern && !compiledPattern.test(strVal)) {
        return spec.message || `${label} format is invalid`;
      }
      if (spec.validate) {
        const coercedVal = coerceFieldValue(meta, rawVal);
        const customRes = spec.validate(coercedVal, w);
        if (customRes === false) return spec.message || `${label} is invalid`;
        if (typeof customRes === "string" && customRes.length > 0) {
          return customRes;
        }
      }
      return true;
    };
  }

  const getValues = (): T => {
    const result: Record<string, any> = {};
    for (const meta of metas) {
      const raw = win.getValue(meta.controlId);
      result[meta.key] = coerceFieldValue(meta, raw);
    }
    return result as T;
  };

  const setValues = (incoming: Partial<T> & Record<string, any>): void => {
    if (!incoming || typeof incoming !== "object") return;
    for (const [k, val] of Object.entries(incoming)) {
      const meta = metaByKey.get(k) ?? metaByControlId.get(k);
      if (meta) {
        writeControlRawValue(meta, val);
      }
    }
  };

  const validate = (validateOpts?: {
    highlight?: boolean;
    focusFirst?: boolean;
    toastOnError?: boolean;
  }): AutoFormValidationResult => {
    const shouldToastOption =
      validateOpts?.toastOnError !== undefined
        ? validateOpts.toastOnError
        : Boolean(opts?.toastOnError);

    const rawRes = win.validateForm(validationRules, {
      highlight: validateOpts?.highlight,
      focusFirst: validateOpts?.focusFirst,
      toastOnError:
        typeof opts?.toastOnError === "string" &&
        validateOpts?.toastOnError === undefined
          ? false
          : shouldToastOption,
    });

    if (
      !rawRes.valid &&
      typeof opts?.toastOnError === "string" &&
      validateOpts?.toastOnError !== false
    ) {
      win.toast(opts.toastOnError, 2400, "error");
    }

    const mappedErrors: Record<string, string> = {};
    for (const [ctrlId, msg] of Object.entries(rawRes.errors)) {
      const meta = metaByControlId.get(ctrlId);
      if (meta) {
        mappedErrors[meta.key] = msg;
      }
      mappedErrors[ctrlId] = msg;
    }

    return {
      valid: rawRes.valid,
      errors: mappedErrors,
      firstErrorId: rawRes.firstErrorId,
      firstInvalidId: rawRes.firstInvalidId,
      firstErrorMessage: rawRes.firstErrorMessage,
    };
  };

  const reset = (): void => {
    for (const meta of metas) {
      writeControlRawValue(meta, cloneSnapshotValue(meta.defaultCoerced));
      const ctrlSpec = win.getControlSpec(meta.controlId);
      if (ctrlSpec && "error" in ctrlSpec) {
        delete (ctrlSpec as Record<string, any>).error;
      }
    }
  };

  const submit = async (): Promise<AutoFormSubmitResult<T>> => {
    const check = validate();
    const currentVals = getValues();
    if (!check.valid) {
      return {
        valid: false,
        values: currentVals,
        errors: check.errors,
      };
    }
    if (onSubmit) {
      await onSubmit(win, currentVals);
    }
    if (opts?.toastOnSuccess) {
      const msg =
        typeof opts.toastOnSuccess === "string"
          ? opts.toastOnSuccess
          : "Form submitted successfully";
      win.toast(msg, 2200, "success");
    }
    return {
      valid: true,
      values: currentVals,
      errors: {},
    };
  };

  const controller: AutoFormController<T> = {
    controlIds,
    submitButtonId,
    resetButtonId,
    getValues,
    setValues,
    validate,
    reset,
    submit,
  };

  return controller;
}

/**
 * Ready-to-use declarative `AutoFormSchema` presets with synthetic/safe demo defaults.
 */
export const AUTOFORM_PRESETS = {
  databaseConnection: {
    host: {
      type: "text",
      label: "Host",
      required: true,
      default: "db.example.internal",
    },
    port: {
      type: "number",
      label: "Port",
      min: 1,
      max: 65535,
      default: 5432,
    },
    engine: {
      type: "select",
      label: "Engine",
      options: ["PostgreSQL", "SQLite WAL", "MySQL", "ClickHouse"],
      default: "PostgreSQL",
    },
    tlsMode: {
      type: "switch",
      label: "TLS Mode",
      default: true,
      switchLabel: "Require TLS 1.3",
    },
    maxPool: {
      type: "slider",
      label: "Max Pool",
      min: 2,
      max: 128,
      default: 24,
    },
  },
  aiModelEndpoint: {
    provider: {
      type: "select",
      label: "Provider",
      options: [
        "Local Ollama",
        "OpenAI-Compatible",
        "Vertex / Gemini",
        "Anthropic",
      ],
      default: "Vertex / Gemini",
    },
    endpointUrl: {
      type: "text",
      label: "Endpoint URL",
      required: true,
      pattern: "^https?://",
      default: "https://api.example.com/v1",
    },
    modelId: {
      type: "text",
      label: "Model ID",
      required: true,
      default: "gemini-2.5-flash",
    },
    temperature: {
      type: "slider",
      label: "Temperature",
      min: 0,
      max: 100,
      step: 5,
      default: 20,
    },
    streamTokens: {
      type: "switch",
      label: "Stream Tokens",
      default: true,
      switchLabel: "Enable SSE streaming",
    },
  },
  smtpAlerting: {
    smtpHost: {
      type: "text",
      label: "SMTP Host",
      required: true,
      default: "smtp.example.com",
    },
    senderEmail: {
      type: "email",
      label: "Sender Email",
      required: true,
      default: "alerts@example.com",
    },
    severityThreshold: {
      type: "select",
      label: "Severity Threshold",
      options: ["critical", "error", "warn", "info"],
      default: "error",
    },
    quietHours: {
      type: "switch",
      label: "Quiet Hours",
      default: false,
      switchLabel: "Mute non-critical overnight",
    },
  },
  serviceDeploy: {
    serviceName: {
      type: "text",
      label: "Service Name",
      required: true,
      minLength: 3,
      default: "edge-worker-api",
    },
    environment: {
      type: "select",
      label: "Environment",
      options: ["staging", "canary", "production"],
      default: "staging",
    },
    replicas: {
      type: "number",
      label: "Replicas",
      min: 1,
      max: 32,
      default: 3,
    },
    canaryWeightPct: {
      type: "slider",
      label: "Canary Weight %",
      min: 0,
      max: 100,
      step: 5,
      default: 15,
    },
    autoRollback: {
      type: "switch",
      label: "Auto Rollback",
      default: true,
      switchLabel: "Rollback on 5xx spike",
    },
  },
} as const satisfies Record<string, AutoFormSchema>;

/** Key union of built-in `AUTOFORM_PRESETS` schema names. */
export type AutoFormPresetName = keyof typeof AUTOFORM_PRESETS;

// ============================================================================
// 2. UndoRedo — Form & State History Stack
// ============================================================================

/** Immutable snapshot of tracked control values and reactive state keys at a point in time. */
export interface UndoRedoSnapshot {
  /** Cloned map of tracked control IDs to their values. */
  values: Record<string, any>;
  /** Cloned map of tracked `SimpleWindow` state keys to their string values. */
  state: Record<string, string>;
  /** Wall-clock epoch timestamp (`Date.now()`) when the snapshot was captured. */
  timestamp: number;
}

/** Configuration options for `attachUndoRedo`. */
export interface UndoRedoOptions {
  /** Maximum number of snapshots retained in history (defaults to `50`). */
  maxHistory?: number;
  /** Optional reactive `SimpleWindow` state keys (`win.getState` / `win.setState`) to include in snapshots. */
  stateKeys?: string[];
  /** Control IDs excluded from automatic snapshotting. */
  excludeIds?: string[];
  /** Control IDs explicitly opted into snapshotting even if `shouldPersistControl` returns `false`. */
  includeIds?: string[];
  /** Keyboard shortcut chord for Undo, or `false` to disable (defaults to `"ctrl+z"`). */
  undoShortcut?: string | false;
  /** Primary keyboard shortcut chord for Redo, or `false` to disable (defaults to `"ctrl+shift+z"`; also binds `"ctrl+y"`). */
  redoShortcut?: string | false;
  /** Optional Undo button control ID whose `.enabled(...)` state (and click action if unbound) is automatically synced. */
  undoButtonId?: string;
  /** Optional Redo button control ID whose `.enabled(...)` state (and click action if unbound) is automatically synced. */
  redoButtonId?: string;
  /** Optional status bar control ID updated with undo/redo status messages. */
  statusBarId?: string;
  /** Optional callback fired right after an `"undo"` or `"redo"` snapshot is restored. */
  onRestore?: (
    win: SimpleWindow,
    snap: UndoRedoSnapshot,
    kind: "undo" | "redo",
  ) => void;
}

/** Programmatic history controller returned by `attachUndoRedo`. */
export interface UndoRedoController {
  /** Captures a new snapshot if tracked values or state changed since the current snapshot; returns `true` when recorded. */
  record: () => boolean;
  /** Registers a control ID (for example, added after `attachUndoRedo` or explicitly requested) for history tracking. */
  trackControl: (id: string) => void;
  /** Steps backward one snapshot in history and restores its values and state; returns `true` when restored. */
  undo: () => boolean;
  /** Steps forward one snapshot in history and restores its values and state; returns `true` when restored. */
  redo: () => boolean;
  /** Returns `true` when at least one earlier snapshot is available to undo to. */
  canUndo: () => boolean;
  /** Returns `true` when at least one forward snapshot is available to redo to. */
  canRedo: () => boolean;
  /** Clears all undo/redo history and resets the baseline snapshot to the window's current state. */
  clear: () => void;
  /** Returns the total number of snapshots currently stored in the stack (including baseline). */
  getHistorySize: () => number;
  /** Returns the zero-based index of the active snapshot within the history stack. */
  getIndex: () => number;
}

function isAutoEligibleUndoControl(spec: Record<string, any>): boolean {
  if (!spec) return false;
  if (spec.read_only === true || spec.readonly === true) return false;
  return shouldPersistControl(spec);
}

function areSnapshotsIdentical(
  a: UndoRedoSnapshot,
  b: UndoRedoSnapshot,
): boolean {
  return areValuesEqual(a.values, b.values) && areValuesEqual(a.state, b.state);
}

function cloneSnapshot(snap: UndoRedoSnapshot): UndoRedoSnapshot {
  return {
    values: cloneSnapshotValue(snap.values),
    state: { ...snap.state },
    timestamp: snap.timestamp,
  };
}

/**
 * Attaches a bounded Undo/Redo history stack to `win`, automatically tracking non-sensitive form controls
 * (via `shouldPersistControl`) and optional `stateKeys`, binding `ctrl+z` / `ctrl+shift+z` / `ctrl+y`,
 * and syncing Undo/Redo toolbar button states.
 */
export function attachUndoRedo(
  win: SimpleWindow,
  opts?: UndoRedoOptions,
): UndoRedoController {
  const maxHistory = Math.max(2, Math.trunc(opts?.maxHistory ?? 50));
  const stateKeys = opts?.stateKeys ? [...opts.stateKeys] : [];
  const excludeSet = new Set<string>(opts?.excludeIds ?? []);
  const explicitIncludeSet = new Set<string>(opts?.includeIds ?? []);
  const trackedControlIds = new Set<string>();
  const boundOnChangeIds = new Set<string>();

  let isRestoring = false;
  let history: UndoRedoSnapshot[] = [];
  let currentIndex = -1;

  const readControlSnapshotValue = (id: string): any => {
    const val = win.getValue(id);
    return cloneSnapshotValue(val);
  };

  const writeControlSnapshotValue = (id: string, val: any): void => {
    const cloned = cloneSnapshotValue(val);
    const spec = win.getControlSpec(id);
    if (spec) {
      const ctype = String(spec.control_type || spec.type || "").toLowerCase();
      if (ctype === "tag_input" && Array.isArray(cloned)) {
        spec.tags = [...cloned];
        spec.text = cloned.join(", ");
      }
    }
    win.setValue(id, cloned);
  };

  const captureCurrentSnapshot = (): UndoRedoSnapshot => {
    const values: Record<string, any> = {};
    for (const id of trackedControlIds) {
      if (excludeSet.has(id)) continue;
      values[id] = readControlSnapshotValue(id);
    }
    const state: Record<string, string> = {};
    for (const key of stateKeys) {
      state[key] = win.getState(key, "");
    }
    return {
      values,
      state,
      timestamp: Date.now(),
    };
  };

  const canUndo = (): boolean => currentIndex > 0;
  const canRedo = (): boolean =>
    currentIndex >= 0 && currentIndex < history.length - 1;

  const syncUiIndicators = (statusMessage?: string): void => {
    if (opts?.undoButtonId && win.getControlSpec(opts.undoButtonId)) {
      win.setControlEnabled(opts.undoButtonId, canUndo());
    }
    if (opts?.redoButtonId && win.getControlSpec(opts.redoButtonId)) {
      win.setControlEnabled(opts.redoButtonId, canRedo());
    }
    if (opts?.statusBarId && statusMessage) {
      win.setStatusBarText(opts.statusBarId, statusMessage);
    }
  };

  const attachControlListener = (id: string): void => {
    if (boundOnChangeIds.has(id)) return;
    boundOnChangeIds.add(id);
    win.bindControlEvent(id, "onChange", () => {
      record();
    });
  };

  // Discover initial controls on `win`
  for (const spec of collectWindowControls(win)) {
    const id = typeof spec.id === "string" ? spec.id : "";
    if (!id || excludeSet.has(id)) continue;
    if (explicitIncludeSet.has(id) || isAutoEligibleUndoControl(spec)) {
      trackedControlIds.add(id);
      attachControlListener(id);
    }
  }
  for (const id of explicitIncludeSet) {
    if (!id || excludeSet.has(id)) continue;
    trackedControlIds.add(id);
    attachControlListener(id);
  }

  // Capture initial baseline snapshot
  history = [captureCurrentSnapshot()];
  currentIndex = 0;

  const record = (): boolean => {
    if (isRestoring) return false;
    const nextSnap = captureCurrentSnapshot();
    const activeSnap = history[currentIndex];
    if (activeSnap && areSnapshotsIdentical(activeSnap, nextSnap)) {
      syncUiIndicators();
      return false;
    }

    // Truncate any forward redo branch before pushing new state
    if (currentIndex < history.length - 1) {
      history = history.slice(0, currentIndex + 1);
    }
    history.push(nextSnap);
    if (history.length > maxHistory) {
      const overflow = history.length - maxHistory;
      history.splice(0, overflow);
    }
    currentIndex = history.length - 1;
    syncUiIndicators();
    return true;
  };

  const trackControl = (id: string): void => {
    if (!id || excludeSet.has(id)) return;
    const alreadyTracked = trackedControlIds.has(id);
    trackedControlIds.add(id);
    attachControlListener(id);

    if (!alreadyTracked) {
      // Backfill the control's initial baseline value into existing snapshots that predate registration
      const initialVal = readControlSnapshotValue(id);
      for (const snap of history) {
        if (!Object.prototype.hasOwnProperty.call(snap.values, id)) {
          snap.values[id] = cloneSnapshotValue(initialVal);
        }
      }
    }
    syncUiIndicators();
  };

  const applySnapshot = (kind: "undo" | "redo"): boolean => {
    if (isRestoring) return false;
    if (kind === "undo") {
      if (!canUndo()) return false;
      currentIndex--;
    } else {
      if (!canRedo()) return false;
      currentIndex++;
    }

    const target = history[currentIndex];
    if (!target) return false;

    isRestoring = true;
    try {
      for (const [id, val] of Object.entries(target.values)) {
        if (excludeSet.has(id)) continue;
        writeControlSnapshotValue(id, val);
      }
      for (const key of stateKeys) {
        if (Object.prototype.hasOwnProperty.call(target.state, key)) {
          win.setState(key, target.state[key] ?? "");
        }
      }
      const label = kind === "undo" ? "Undo" : "Redo";
      syncUiIndicators(`${label} (${currentIndex + 1}/${history.length})`);
      if (opts?.onRestore) {
        opts.onRestore(win, cloneSnapshot(target), kind);
      }
    } finally {
      isRestoring = false;
    }
    return true;
  };

  const undo = (): boolean => applySnapshot("undo");
  const redo = (): boolean => applySnapshot("redo");

  const clear = (): void => {
    if (isRestoring) return;
    history = [captureCurrentSnapshot()];
    currentIndex = 0;
    syncUiIndicators("History cleared");
  };

  // Wire Undo/Redo buttons when present and unbound
  if (opts?.undoButtonId && win.getControlSpec(opts.undoButtonId)) {
    if (!win.eventHandlersMap.has(`${opts.undoButtonId}:onclick`)) {
      win.bindControlEvent(opts.undoButtonId, "onClick", () => {
        undo();
      });
    }
  }
  if (opts?.redoButtonId && win.getControlSpec(opts.redoButtonId)) {
    if (!win.eventHandlersMap.has(`${opts.redoButtonId}:onclick`)) {
      win.bindControlEvent(opts.redoButtonId, "onClick", () => {
        redo();
      });
    }
  }
  syncUiIndicators();

  // Wire keyboard shortcuts (`ctrl+z` and `ctrl+shift+z` + `ctrl+y`)
  const undoChord =
    opts?.undoShortcut === undefined ? "ctrl+z" : opts.undoShortcut;
  if (undoChord !== false && undoChord.trim().length > 0) {
    recordWindowShortcutMeta(
      win,
      undoChord,
      "Undo form/state change",
      "Editing",
    );
    win.onShortcut(undoChord, () => {
      undo();
    });
  }

  const redoChord =
    opts?.redoShortcut === undefined ? "ctrl+shift+z" : opts.redoShortcut;
  if (redoChord !== false && redoChord.trim().length > 0) {
    recordWindowShortcutMeta(
      win,
      redoChord,
      "Redo form/state change",
      "Editing",
    );
    win.onShortcut(redoChord, () => {
      redo();
    });
    if (canonicalizeShortcutChord(redoChord) !== "ctrl+y") {
      recordWindowShortcutMeta(
        win,
        "ctrl+y",
        "Redo form/state change",
        "Editing",
      );
      win.onShortcut("ctrl+y", () => {
        redo();
      });
    }
  }

  return {
    record,
    trackControl,
    undo,
    redo,
    canUndo,
    canRedo,
    clear,
    getHistorySize: () => history.length,
    getIndex: () => currentIndex,
  };
}

// ============================================================================
// 3. ShortcutHelp — Auto-Discovered Keyboard Shortcut Overlay
// ============================================================================

/** Single keyboard shortcut descriptor displayed inside `attachShortcutHelpModal`. */
export interface ShortcutEntry {
  /** Shortcut chord string (for example, `"ctrl+s"`, `"ctrl+shift+z"`, `"f1"`, or `"⌘K"`). */
  keys: string;
  /** Plain-text description of what the shortcut triggers. */
  description: string;
  /** Optional grouping section header (defaults to `"General"`). */
  category?: string;
}

/** Configuration options for `attachShortcutHelpModal`. */
export interface ShortcutHelpOptions {
  /** Modal dialog header title (defaults to `"Keyboard Shortcuts"`). */
  title?: string;
  /** Primary shortcut chord that opens the overlay, or `false` to disable shortcut binding (defaults to `"ctrl+/"`; also binds `"f1"`). */
  shortcut?: string | false;
  /** Additional custom shortcut descriptors merged with discovered shortcuts. */
  entries?: ShortcutEntry[];
  /** Whether to include SimpleGUI's built-in desktop window shortcuts (defaults to `true`). */
  includeBuiltins?: boolean;
  /** Target OS keycap convention (`"darwin"` uses `⌘`/`⌥`/`⇧`; `"win32"` and `"linux"` use `Ctrl`/`Alt`/`Shift`). */
  platform?: "darwin" | "win32" | "linux";
  /** Renders a clickable button in the current layout container that opens the shortcut modal when `true`. */
  showTriggerButton?: boolean;
  /** Label text for the optional trigger button (defaults to `"⌨ Shortcuts"`). */
  triggerButtonLabel?: string;
  /** Explicit control ID for the optional trigger button. */
  triggerButtonId?: string;
}

/** Programmatic controller returned by `attachShortcutHelpModal`. */
export interface ShortcutHelpController {
  /** Opens the styled keyboard shortcut overlay modal via `win.fire(...)`. */
  open: () => Promise<DialogResult>;
  /** Returns the deduplicated list of discovered, custom, and built-in shortcut entries. */
  getEntries: () => ShortcutEntry[];
  /** Compiles the categorized, HTML-escaped `<kbd>` keycap markup rendered inside the modal. */
  renderHtml: () => string;
  /** Registers or updates a shortcut entry dynamically after initialization. */
  registerEntry: (entry: ShortcutEntry) => void;
}

interface ParsedChord {
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  mod: boolean;
  key: string;
}

function parseShortcutChord(raw: string): ParsedChord {
  let text = String(raw || "").trim();
  const parsed: ParsedChord = {
    ctrl: false,
    alt: false,
    shift: false,
    meta: false,
    mod: false,
    key: "",
  };
  if (!text) return parsed;

  // Handle compact macOS glyph notation such as "⌃⌥⇧⌘F", "⌘⇧Z", "⌘N", "⌥/"
  const hasGlyphPrefix = /[⌘⌥⇧⌃]/.test(text) && !text.includes("+");
  if (hasGlyphPrefix) {
    if (text.includes("⌃")) parsed.ctrl = true;
    if (text.includes("⌥")) parsed.alt = true;
    if (text.includes("⇧")) parsed.shift = true;
    if (text.includes("⌘")) parsed.meta = true;
    text = text.replace(/[⌃⌥⇧⌘\s]/g, "");
    parsed.key = normalizeMainKeyToken(text);
    return parsed;
  }

  // Handle trailing "+" key such as "ctrl++" or "cmd++"
  let trailingPlus = false;
  if (text === "+") {
    parsed.key = "+";
    return parsed;
  }
  if (text.endsWith("++")) {
    trailingPlus = true;
    text = text.slice(0, -2);
  }

  const parts = text
    .split("+")
    .map((p) => p.trim())
    .filter((p) => p.length > 0);

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === "ctrl" || lower === "control" || part === "⌃") {
      parsed.ctrl = true;
    } else if (
      lower === "alt" ||
      lower === "opt" ||
      lower === "option" ||
      part === "⌥"
    ) {
      parsed.alt = true;
    } else if (lower === "shift" || part === "⇧") {
      parsed.shift = true;
    } else if (
      lower === "cmd" ||
      lower === "command" ||
      lower === "meta" ||
      lower === "super" ||
      lower === "win" ||
      part === "⌘"
    ) {
      parsed.meta = true;
    } else if (
      lower === "mod" ||
      lower === "cmdorctrl" ||
      lower === "commandorcontrol"
    ) {
      parsed.mod = true;
    } else {
      parsed.key = normalizeMainKeyToken(part);
    }
  }

  if (trailingPlus) {
    parsed.key = "+";
  }
  return parsed;
}

function normalizeMainKeyToken(token: string): string {
  const trimmed = String(token || "").trim();
  const lower = trimmed.toLowerCase();
  if (lower === "esc" || lower === "escape") return "escape";
  if (lower === "spacebar" || lower === "space" || trimmed === " ")
    return "space";
  if (lower === "return" || lower === "enter") return "enter";
  if (lower === "del" || lower === "delete") return "delete";
  if (lower === "bksp" || lower === "backspace") return "backspace";
  if (lower === "pgup" || lower === "pageup") return "pageup";
  if (lower === "pgdn" || lower === "pagedown") return "pagedown";
  if (lower === "up" || lower === "arrowup") return "arrowup";
  if (lower === "down" || lower === "arrowdown") return "arrowdown";
  if (lower === "left" || lower === "arrowleft") return "arrowleft";
  if (lower === "right" || lower === "arrowright") return "arrowright";
  // Preserve case/characters of unknown custom tokens if >1 char unless ASCII word
  return lower;
}

/** Normalizes equivalent chords (such as `"Cmd+S"`, `"Ctrl+S"`, `"Mod+S"`) to a canonical lookup key. */
function canonicalizeShortcutChord(raw: string): string {
  const p = parseShortcutChord(raw);
  const parts: string[] = [];
  // Treat single primary modifier (`ctrl`, `meta`, `mod`) equivalently for cross-platform deduplication
  // unless BOTH `ctrl` and `meta` were explicitly combined (e.g. `⌃⌘F`).
  if (p.ctrl && p.meta) {
    parts.push("ctrl", "meta");
  } else if (p.ctrl || p.meta || p.mod) {
    parts.push("mod");
  }
  if (p.alt) parts.push("alt");
  if (p.shift) parts.push("shift");
  if (p.key) parts.push(p.key);
  return (
    parts.join("+") ||
    String(raw || "")
      .trim()
      .toLowerCase()
  );
}

function formatDisplayKeyToken(key: string): string {
  const lower = key.toLowerCase();
  switch (lower) {
    case "escape":
      return "Esc";
    case "space":
      return "Space";
    case "enter":
      return "Enter";
    case "tab":
      return "Tab";
    case "backspace":
      return "Backspace";
    case "delete":
      return "Del";
    case "pageup":
      return "PgUp";
    case "pagedown":
      return "PgDn";
    case "arrowup":
      return "↑";
    case "arrowdown":
      return "↓";
    case "arrowleft":
      return "←";
    case "arrowright":
      return "→";
    default:
      if (/^f([1-9]|1[0-2])$/i.test(key)) {
        return key.toUpperCase();
      }
      if (key.length === 1) {
        return key.toUpperCase();
      }
      return key.charAt(0).toUpperCase() + key.slice(1);
  }
}

function formatKeycapsList(
  rawKeys: string,
  platform: "darwin" | "win32" | "linux",
): string[] {
  const p = parseShortcutChord(rawKeys);
  const caps: string[] = [];
  const isMac = platform === "darwin";

  if (isMac) {
    if (p.ctrl && p.meta) {
      caps.push("⌃");
      if (p.alt) caps.push("⌥");
      if (p.shift) caps.push("⇧");
      caps.push("⌘");
    } else {
      if (p.ctrl || p.meta || p.mod) caps.push("⌘");
      if (p.alt) caps.push("⌥");
      if (p.shift) caps.push("⇧");
    }
  } else {
    if (p.ctrl || p.meta || p.mod) caps.push("Ctrl");
    if (p.alt) caps.push("Alt");
    if (p.shift) caps.push("Shift");
  }

  if (p.key) {
    caps.push(formatDisplayKeyToken(p.key));
  } else if (caps.length === 0 && rawKeys.trim().length > 0) {
    caps.push(rawKeys.trim());
  }
  return caps;
}

const COMMON_SHORTCUT_LABELS: Record<
  string,
  { description: string; category: string }
> = {
  "mod+s": { description: "Save", category: "File" },
  "mod+shift+s": { description: "Save As", category: "File" },
  "mod+o": { description: "Open", category: "File" },
  "mod+n": { description: "New", category: "File" },
  "mod+w": { description: "Close tab / view", category: "File" },
  "mod+p": { description: "Print / Quick open", category: "File" },
  "mod+z": { description: "Undo", category: "Editing" },
  "mod+shift+z": { description: "Redo", category: "Editing" },
  "mod+y": { description: "Redo", category: "Editing" },
  "mod+f": { description: "Find", category: "Search" },
  "mod+k": { description: "Command palette", category: "Navigation" },
  "mod+r": { description: "Refresh", category: "View" },
  "mod+,": { description: "Preferences", category: "Application" },
};

function stripLeadingEmoji(label: string): string {
  return label
    .replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\s]+/u, "")
    .trim();
}

function parseMenuItemAccelerator(
  rawItem: unknown,
  menuCategory: string,
): ShortcutEntry | null {
  if (!rawItem) return null;
  if (typeof rawItem === "object") {
    const obj = rawItem as Record<string, unknown>;
    const label = stripLeadingEmoji(String(obj.label ?? obj.text ?? ""));
    const accel = String(
      obj.shortcut ?? obj.accelerator ?? obj.keys ?? "",
    ).trim();
    if (!label || !accel || label === "---") return null;
    return {
      keys: accel,
      description: label,
      category: menuCategory || "Menu",
    };
  }
  if (typeof rawItem !== "string") return null;
  const trimmed = rawItem.trim();
  if (!trimmed || /^-{2,}$/.test(trimmed)) return null;

  // Match tab-separated or multi-space-separated menu items, e.g. "💾 Save  ⌘S" or "Open...\tCtrl+O"
  const splitMatch = /^(.*?)(?:\t+|\s{2,})([^\s]+)$/.exec(trimmed);
  if (splitMatch) {
    const rawDesc = stripLeadingEmoji(splitMatch[1] ?? "");
    const rawAccel = (splitMatch[2] ?? "").trim();
    if (rawDesc && rawAccel) {
      return {
        keys: rawAccel,
        description: rawDesc,
        category: menuCategory || "Menu",
      };
    }
  }

  // Match parenthesized trailing shortcut hint, e.g. "Save File (Ctrl+S)"
  const parenMatch =
    /^(.*?)\s*\(((?:(?:ctrl|cmd|alt|opt|shift|mod|meta)\+|[⌘⌥⇧⌃])[^)]+)\)$/i.exec(
      trimmed,
    );
  if (parenMatch) {
    const rawDesc = stripLeadingEmoji(parenMatch[1] ?? "");
    const rawAccel = (parenMatch[2] ?? "").trim();
    if (rawDesc && rawAccel) {
      return {
        keys: rawAccel,
        description: rawDesc,
        category: menuCategory || "Menu",
      };
    }
  }

  return null;
}

function extractMenuBarShortcuts(win: SimpleWindow): ShortcutEntry[] {
  const entries: ShortcutEntry[] = [];
  const menuSources: unknown[] = [];

  for (const ctrl of collectWindowControls(win)) {
    const ctype = String(ctrl.control_type || ctrl.type || "").toLowerCase();
    if (ctype === "menu_bar") {
      if (Array.isArray(ctrl.menus)) menuSources.push(...ctrl.menus);
      else if (Array.isArray(ctrl.items)) menuSources.push(...ctrl.items);
    }
  }

  const rawMenuSpec = (win as unknown as { _menuBarSpec?: any })._menuBarSpec;
  if (Array.isArray(rawMenuSpec)) {
    menuSources.push(...rawMenuSpec);
  } else if (rawMenuSpec && Array.isArray(rawMenuSpec.menus)) {
    menuSources.push(...rawMenuSpec.menus);
  }

  for (const menuGroup of menuSources) {
    if (!menuGroup || typeof menuGroup !== "object") continue;
    const grp = menuGroup as Record<string, unknown>;
    const cat =
      stripLeadingEmoji(String(grp.label ?? grp.title ?? "Menu")) || "Menu";
    const items = Array.isArray(grp.items) ? grp.items : [];
    for (const item of items) {
      const parsed = parseMenuItemAccelerator(item, cat);
      if (parsed) entries.push(parsed);
    }
  }

  return entries;
}

function getBuiltinWindowShortcuts(
  platform: "darwin" | "win32" | "linux",
): ShortcutEntry[] {
  const quitKeys = platform === "darwin" ? "cmd+q" : "ctrl+q";
  return [
    {
      keys: "alt+/",
      description: "Toggle native fullscreen",
      category: "Window",
    },
    { keys: "alt+[", description: "Previous window theme", category: "Theme" },
    { keys: "alt+]", description: "Next window theme", category: "Theme" },
    { keys: "alt+t", description: "Focus theme selector", category: "Theme" },
    { keys: "ctrl+a", description: "Select all", category: "Editing" },
    { keys: "ctrl+c", description: "Copy selection", category: "Editing" },
    { keys: "ctrl+x", description: "Cut selection", category: "Editing" },
    {
      keys: "ctrl+v",
      description: "Paste from clipboard",
      category: "Editing",
    },
    {
      keys: "escape",
      description: "Dismiss active dialog",
      category: "Window",
    },
    { keys: quitKeys, description: "Quit window", category: "Window" },
  ];
}

/**
 * Attaches an auto-discovered keyboard shortcut overlay modal to `win`.
 *
 * Inspects registered `win.onShortcut(...)` handlers, menu bar accelerator hints, custom `entries`,
 * and optional built-in SimpleGUI desktop shortcuts, formatting platform-native HTML-escaped `<kbd>` keycaps
 * grouped by category and binding `"ctrl+/"` + `"f1"` to open the modal.
 */
export function attachShortcutHelpModal(
  win: SimpleWindow,
  opts?: ShortcutHelpOptions,
): ShortcutHelpController {
  const resolvedPlatform: "darwin" | "win32" | "linux" =
    opts?.platform ??
    (process.platform === "darwin"
      ? "darwin"
      : process.platform === "win32"
        ? "win32"
        : "linux");
  const modalTitle = opts?.title ?? "Keyboard Shortcuts";
  const includeBuiltins = opts?.includeBuiltins !== false;
  const customEntries: ShortcutEntry[] = (opts?.entries ?? []).map((e) => ({
    keys: e.keys,
    description: e.description,
    category: e.category,
  }));

  const primaryShortcut =
    opts?.shortcut === undefined ? "ctrl+/" : opts.shortcut;
  if (primaryShortcut !== false && primaryShortcut.trim().length > 0) {
    recordWindowShortcutMeta(
      win,
      primaryShortcut,
      "Show keyboard shortcuts",
      "Help",
    );
    win.onShortcut(primaryShortcut, async () => {
      await open();
    });
    if (canonicalizeShortcutChord(primaryShortcut) !== "f1") {
      recordWindowShortcutMeta(win, "f1", "Show keyboard shortcuts", "Help");
      win.onShortcut("f1", async () => {
        await open();
      });
    }
  }

  if (opts?.showTriggerButton) {
    const btnLabel = opts.triggerButtonLabel ?? "⌨ Shortcuts";
    const btnOpts = opts.triggerButtonId ? { id: opts.triggerButtonId } : {};
    win.addButton(
      btnLabel,
      async () => {
        await open();
      },
      btnOpts,
    );
  }

  const registerEntry = (entry: ShortcutEntry): void => {
    if (!entry || !entry.keys) return;
    const canon = canonicalizeShortcutChord(entry.keys);
    const existingIdx = customEntries.findIndex(
      (e) => canonicalizeShortcutChord(e.keys) === canon,
    );
    const cleanEntry: ShortcutEntry = {
      keys: entry.keys,
      description: entry.description,
      category: entry.category,
    };
    if (existingIdx >= 0) {
      customEntries[existingIdx] = cleanEntry;
    } else {
      customEntries.push(cleanEntry);
    }
  };

  const getEntries = (): ShortcutEntry[] => {
    // Priority order: explicit custom/registered entries > helper metadata > menu bar > raw window shortcut map > built-ins
    const mergedByChord = new Map<string, ShortcutEntry>();
    const metaMap = getWindowShortcutMetaMap(win);

    // 1. Discover shortcuts from `win.eventHandlersMap`
    const seenCallbacks = new Map<unknown, Set<string>>();
    for (const [mapKey, cb] of win.eventHandlersMap.entries()) {
      if (!mapKey.startsWith("shortcut_")) continue;
      const rawChord = mapKey.slice("shortcut_".length).trim();
      if (!rawChord) continue;
      const canon = canonicalizeShortcutChord(rawChord);
      if (!canon) continue;

      let cbSet = seenCallbacks.get(cb);
      if (!cbSet) {
        cbSet = new Set<string>();
        seenCallbacks.set(cb, cbSet);
      }
      if (cbSet.has(canon) || mergedByChord.has(canon)) continue;
      cbSet.add(canon);

      const helperMeta = metaMap.get(canon);
      const commonMeta = COMMON_SHORTCUT_LABELS[canon];
      const description =
        helperMeta?.description ??
        commonMeta?.description ??
        `Application shortcut (${formatKeycapsList(rawChord, resolvedPlatform).join(" + ")})`;
      const category =
        helperMeta?.category ?? commonMeta?.category ?? "Application";

      mergedByChord.set(canon, {
        keys: rawChord,
        description,
        category,
      });
    }

    // 2. Discover menu bar accelerator hints (enriching generic descriptions or adding menu shortcuts)
    for (const menuEntry of extractMenuBarShortcuts(win)) {
      const canon = canonicalizeShortcutChord(menuEntry.keys);
      if (!canon) continue;
      const existing = mergedByChord.get(canon);
      if (
        !existing ||
        existing.description.startsWith("Application shortcut (")
      ) {
        mergedByChord.set(canon, {
          keys: existing?.keys ?? menuEntry.keys,
          description: menuEntry.description,
          category: menuEntry.category ?? "Menu",
        });
      }
    }

    // 3. Built-in SimpleGUI window shortcuts
    if (includeBuiltins) {
      for (const builtin of getBuiltinWindowShortcuts(resolvedPlatform)) {
        const canon = canonicalizeShortcutChord(builtin.keys);
        if (!mergedByChord.has(canon)) {
          mergedByChord.set(canon, { ...builtin });
        }
      }
    }

    // 4. Custom `entries` + `registerEntry(...)` take highest priority for labels & categories
    for (const custom of customEntries) {
      const canon = canonicalizeShortcutChord(custom.keys);
      if (!canon) continue;
      mergedByChord.set(canon, {
        keys: custom.keys,
        description: custom.description,
        category: custom.category ?? "General",
      });
    }

    return Array.from(mergedByChord.values());
  };

  const renderHtml = (): string => {
    const entries = getEntries();
    const groups = new Map<string, ShortcutEntry[]>();
    for (const entry of entries) {
      const cat = (entry.category || "General").trim() || "General";
      let list = groups.get(cat);
      if (!list) {
        list = [];
        groups.set(cat, list);
      }
      list.push(entry);
    }

    const kbdStyle =
      "display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:22px;padding:0 6px;margin:0 2px;border-radius:5px;border:1px solid var(--card-border,rgba(148,163,184,0.35));background:var(--input-bg,rgba(148,163,184,0.14));color:var(--theme-fg,inherit);font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:11px;font-weight:600;line-height:1;box-shadow:0 1px 0 var(--card-border,rgba(148,163,184,0.28));";

    const sectionsHtml: string[] = [];
    for (const [category, items] of groups.entries()) {
      const rowsHtml = items
        .map((item) => {
          const caps = formatKeycapsList(item.keys, resolvedPlatform);
          const kbdHtml = caps
            .map((cap) => `<kbd style="${kbdStyle}">${escapeHtml(cap)}</kbd>`)
            .join(
              resolvedPlatform === "darwin"
                ? ""
                : '<span style="opacity:0.55;font-size:11px;margin:0 1px;">+</span>',
            );
          return (
            `<div class="sg-shortcut-row" style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:6px 8px;border-bottom:1px solid var(--sg-hairline,rgba(148,163,184,0.14));">` +
            `<span class="sg-shortcut-desc" style="font-size:13px;color:var(--theme-fg,inherit);">${escapeHtml(item.description)}</span>` +
            `<span class="sg-shortcut-keys" style="display:inline-flex;align-items:center;flex-shrink:0;white-space:nowrap;">${kbdHtml}</span>` +
            `</div>`
          );
        })
        .join("");

      sectionsHtml.push(
        `<section class="sg-shortcut-group" style="margin-bottom:14px;">` +
          `<div class="sg-shortcut-category" style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:var(--accent,#38bdf8);padding:4px 8px;opacity:0.92;">${escapeHtml(category)}</div>` +
          `<div style="border:1px solid var(--card-border,rgba(148,163,184,0.22));border-radius:8px;overflow:hidden;background:var(--card-bg,rgba(15,23,42,0.24));">${rowsHtml}</div>` +
          `</section>`,
      );
    }

    if (sectionsHtml.length === 0) {
      return `<div class="sg-shortcut-modal" style="padding:12px;color:var(--theme-muted,#94a3b8);font-size:13px;">No shortcuts registered.</div>`;
    }

    return `<div class="sg-shortcut-modal" style="max-height:420px;overflow-y:auto;padding-right:4px;">${sectionsHtml.join("")}</div>`;
  };

  const open = (): Promise<DialogResult> => {
    return win.fire({
      title: modalTitle,
      html: renderHtml(),
      width: 620,
      align: "left",
      confirmButtonText: "Close",
    });
  };

  return {
    open,
    getEntries,
    renderHtml,
    registerEntry,
  };
}

// ============================================================================
// 4. HealthPill — Background Service / DB / API Health Indicator
// ============================================================================

/** Discrete status states displayed by a `HealthPill` indicator. */
export type HealthStatus = "healthy" | "degraded" | "offline" | "checking";

/** Structured object optionally returned by a `HealthCheckFn`. */
export interface HealthCheckOutcome {
  /** Whether the service probe succeeded (`false` marks status as `"offline"`). */
  ok?: boolean;
  /** Explicit status override (`"healthy"`, `"degraded"`, or `"offline"`). */
  status?: HealthStatus;
  /** Optional human-readable diagnostic message attached to the result and pill tooltip. */
  message?: string;
  /** Alias for `message`: optional diagnostic detail string. */
  detail?: string;
  /** Optional explicit latency override in milliseconds (otherwise measured automatically). */
  latencyMs?: number;
  /** Optional diagnostic metadata payload preserved on `HealthPillResult`. */
  meta?: Record<string, any>;
}

/** Normalized health probe result recorded by `attachHealthPill`. */
export interface HealthPillResult {
  /** Resolved status (`"healthy"`, `"degraded"`, `"offline"`, or `"checking"`). */
  status: HealthStatus;
  /** `true` when the service is reachable (`"healthy"` or `"degraded"`). */
  ok: boolean;
  /** Measured or reported probe duration in milliseconds. */
  latencyMs: number;
  /** Epoch timestamp (`Date.now()`) when the probe finished. */
  checkedAt: number;
  /** Optional diagnostic or status detail message. */
  message?: string;
  /** Error message when the check threw an exception or timed out. */
  error?: string;
  /** Optional metadata returned by `HealthCheckFn`. */
  meta?: Record<string, any>;
}

export type { HealthPillResult as HealthCheckResult };

/** Synchronous or asynchronous probe callback invoked by `attachHealthPill`. */
export type HealthCheckFn = (
  win: SimpleWindow,
) => boolean | HealthCheckOutcome | Promise<boolean | HealthCheckOutcome>;

/** Configuration options for `attachHealthPill`. */
export interface HealthPillOptions {
  /** Optional explicit control ID for the rendered pill control. */
  id?: string;
  /** Periodic polling interval in milliseconds (`<= 0` disables background timer; defaults to `10000`). */
  intervalMs?: number;
  /** Per-probe timeout threshold in milliseconds (defaults to `5000`). */
  timeoutMs?: number;
  /** Latency threshold in milliseconds at or above which a healthy probe is marked `"degraded"` (defaults to `500`). */
  degradedLatencyMs?: number;
  /** Runs an initial background check automatically upon attachment (defaults to `true`). */
  autoCheckOnAttach?: boolean;
  /** Whether clicking the pill triggers an immediate health re-check (defaults to `true`). */
  clickable?: boolean;
  /** Callback fired whenever the resolved `HealthStatus` transitions. */
  onStatusChange?: (
    win: SimpleWindow,
    next: HealthPillResult,
    prev: HealthPillResult | null,
  ) => void;
}

/** Programmatic controller returned by `attachHealthPill`. */
export interface HealthPillController {
  /** Unique `SimpleWindow` control ID of the rendered health pill. */
  controlId: string;
  /** Fluent `SimpleControlRef` handle for positioning or styling the pill. */
  ref: SimpleControlRef;
  /** Executes an immediate health check (coalescing concurrent in-flight probes) and updates the pill UI. */
  checkNow: () => Promise<HealthPillResult>;
  /** Returns the most recent completed `HealthPillResult`, or `null` before the first probe finishes. */
  getLastResult: () => HealthPillResult | null;
  /** Pauses or resumes periodic background polling. */
  setPaused: (paused: boolean) => void;
  /** Returns `true` when periodic background polling is currently paused. */
  isPaused: () => boolean;
}

const HEALTH_PILL_COLORS: Record<HealthStatus, string> = {
  healthy: "#16a34a",
  degraded: "#d97706",
  offline: "#dc2626",
  checking: "#64748b",
};

function formatHealthPillCaption(
  label: string,
  status: HealthStatus,
  latencyMs?: number,
): string {
  const ms = Math.max(0, Math.round(latencyMs ?? 0));
  switch (status) {
    case "healthy":
      return `● ${label}: Healthy (${ms}ms)`;
    case "degraded":
      return `▲ ${label}: Degraded (${ms}ms)`;
    case "offline":
      return `✕ ${label}: Offline`;
    case "checking":
    default:
      return `● ${label}: Checking...`;
  }
}

/**
 * Renders a color-coded, clickable service health indicator pill on `win` with automatic latency timing,
 * timeout and exception containment, periodic `win.addTimer(...)` polling, and status transition hooks.
 */
export function attachHealthPill(
  win: SimpleWindow,
  label: string,
  checkFn: HealthCheckFn,
  opts?: HealthPillOptions,
): HealthPillController {
  const cleanLabel = String(label || "Service").trim() || "Service";
  const intervalMs = opts?.intervalMs !== undefined ? opts.intervalMs : 10000;
  const timeoutMs =
    opts?.timeoutMs !== undefined ? Math.max(1, opts.timeoutMs) : 5000;
  const degradedLatencyMs =
    opts?.degradedLatencyMs !== undefined
      ? Math.max(0, opts.degradedLatencyMs)
      : 500;
  const clickable = opts?.clickable !== false;
  const autoCheckOnAttach = opts?.autoCheckOnAttach !== false;
  const controlId = opts?.id || allocateHelperControlId(win, "health_pill");

  const initialText = formatHealthPillCaption(cleanLabel, "checking");
  const approxWidth = Math.max(185, Math.ceil((cleanLabel.length + 22) * 7.6));

  const ref = win.addButton(initialText, {
    id: controlId,
    width: approxWidth,
    height: 28,
    border_radius: 999,
    font_size: 12,
    cursor: clickable ? "pointer" : "default",
    tooltip: clickable
      ? `${cleanLabel} — click to re-check status`
      : `${cleanLabel} status`,
  });
  ref.bg(HEALTH_PILL_COLORS.checking).color("#ffffff");

  let lastResult: HealthPillResult | null = null;
  let paused = false;
  let inFlightCheck: Promise<HealthPillResult> | null = null;
  let pendingAutoMicrotask = false;
  let timerRef: SimpleControlRef | null = null;

  const applyPillVisuals = (res: HealthPillResult): void => {
    const caption = formatHealthPillCaption(
      cleanLabel,
      res.status,
      res.latencyMs,
    );
    const color = HEALTH_PILL_COLORS[res.status] ?? HEALTH_PILL_COLORS.offline;
    ref.setText(caption);
    ref.bg(color).color("#ffffff");

    const detail = res.message || res.error;
    const hintSuffix = clickable ? " (click to refresh)" : "";
    if (detail) {
      ref.tooltip(`${caption} — ${detail}${hintSuffix}`);
    } else {
      ref.tooltip(`${caption}${hintSuffix}`);
    }
  };

  const executeSingleProbe = async (): Promise<HealthPillResult> => {
    const startedAt = performance.now();
    let timerHandle: ReturnType<typeof setTimeout> | undefined;

    try {
      const probePromise = Promise.resolve().then(() => checkFn(win));
      // Prevent late unhandled rejections if the timeout wins the race
      probePromise.catch(() => {});

      const timeoutPromise = new Promise<never>((_, reject) => {
        timerHandle = setTimeout(() => {
          reject(new Error(`Health check timed out after ${timeoutMs}ms`));
        }, timeoutMs);
      });

      const outcome = await Promise.race([probePromise, timeoutPromise]);
      const measuredMs = Math.max(0, Math.round(performance.now() - startedAt));

      if (typeof outcome === "boolean") {
        if (!outcome) {
          return {
            status: "offline",
            ok: false,
            latencyMs: measuredMs,
            checkedAt: Date.now(),
          };
        }
        const status: HealthStatus =
          measuredMs >= degradedLatencyMs ? "degraded" : "healthy";
        return {
          status,
          ok: true,
          latencyMs: measuredMs,
          checkedAt: Date.now(),
        };
      }

      const obj: HealthCheckOutcome =
        outcome && typeof outcome === "object" ? outcome : {};
      const latencyMs =
        typeof obj.latencyMs === "number" && Number.isFinite(obj.latencyMs)
          ? Math.max(0, Math.round(obj.latencyMs))
          : measuredMs;

      let status: HealthStatus;
      let ok: boolean;
      if (obj.status && obj.status !== "checking") {
        status = obj.status;
        ok = obj.ok !== undefined ? Boolean(obj.ok) : status !== "offline";
      } else if (obj.ok === false) {
        status = "offline";
        ok = false;
      } else {
        ok = true;
        status = latencyMs >= degradedLatencyMs ? "degraded" : "healthy";
      }

      const resolvedMsg = obj.message !== undefined ? obj.message : obj.detail;
      return {
        status,
        ok,
        latencyMs,
        checkedAt: Date.now(),
        ...(resolvedMsg !== undefined ? { message: resolvedMsg } : {}),
        ...(obj.meta !== undefined ? { meta: obj.meta } : {}),
      };
    } catch (err: unknown) {
      const measuredMs = Math.max(0, Math.round(performance.now() - startedAt));
      const errMsg =
        err instanceof Error ? err.message : String(err ?? "Check failed");
      return {
        status: "offline",
        ok: false,
        latencyMs: measuredMs,
        checkedAt: Date.now(),
        message: errMsg,
        error: errMsg,
      };
    } finally {
      if (timerHandle !== undefined) {
        clearTimeout(timerHandle);
      }
    }
  };

  const runAndCommitCheck = (
    isAutoInitial: boolean,
  ): Promise<HealthPillResult> => {
    if (inFlightCheck && (!pendingAutoMicrotask || !isAutoInitial)) {
      pendingAutoMicrotask = false;
      return inFlightCheck;
    }

    const task = (async (): Promise<HealthPillResult> => {
      if (isAutoInitial) {
        // Yield a microtask so callers inspecting initial synchronous state see `null`
        // and immediate `await pill.checkNow()` coalesces cleanly into a single probe.
        await Promise.resolve();
        if (paused && pendingAutoMicrotask) {
          pendingAutoMicrotask = false;
          return (
            lastResult ?? {
              status: "checking",
              ok: false,
              latencyMs: 0,
              checkedAt: Date.now(),
            }
          );
        }
        pendingAutoMicrotask = false;
      }

      const prev = lastResult;
      const next = await executeSingleProbe();
      lastResult = next;
      applyPillVisuals(next);

      if (
        opts?.onStatusChange &&
        (prev === null || prev.status !== next.status)
      ) {
        try {
          opts.onStatusChange(win, next, prev);
        } catch (cbErr) {
          console.error("[SimpleGUI HealthPill onStatusChange error]:", cbErr);
        }
      }
      return next;
    })();

    inFlightCheck = task;
    task.finally(() => {
      if (inFlightCheck === task) {
        inFlightCheck = null;
      }
    });
    return task;
  };

  const checkNow = (): Promise<HealthPillResult> => {
    return runAndCommitCheck(false);
  };

  if (clickable) {
    ref.onClick(async () => {
      await checkNow();
    });
  }

  if (intervalMs > 0) {
    timerRef = win.addTimer(intervalMs, async () => {
      if (!paused) {
        await checkNow();
      }
    });
  }

  if (autoCheckOnAttach) {
    pendingAutoMicrotask = true;
    void runAndCommitCheck(true);
  }

  return {
    controlId,
    ref,
    checkNow,
    getLastResult: () => lastResult,
    setPaused: (flag: boolean) => {
      paused = Boolean(flag);
      if (timerRef) {
        timerRef.enabled(!paused);
      }
    },
    isPaused: () => paused,
  };
}
