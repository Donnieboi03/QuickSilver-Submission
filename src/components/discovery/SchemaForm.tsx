// Shared schema-driven form for x402 agent inputs. Used by both:
//   • HireDialog (manual marketplace flow)
//   • SemanticGateway (when the SLM yields RENDER_FORM for complex/multi-field gaps)
//
// Source of truth for an agent's input contract = its `input_schema` JSON Schema.

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export type FieldKind = "string" | "longString" | "number" | "boolean" | "enum";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  required: boolean;
  description?: string;
  enumValues?: string[];
  default?: unknown;
  maxLength?: number;
}

export interface ParsedSchema {
  fields: FieldDef[];
  /** True when the agent published no usable schema; we render a single "prompt" textarea. */
  isFallback: boolean;
}

const STRING_MAX = 4000;
const NUMBER_MIN = -1e12;
const NUMBER_MAX = 1e12;

function titleCase(s: string): string {
  return s
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function parseInputSchema(schema: unknown, fallbackLabel: string): ParsedSchema {
  if (!schema || typeof schema !== "object") {
    return {
      isFallback: true,
      fields: [
        {
          key: "prompt",
          label: fallbackLabel || "Prompt",
          kind: "longString",
          required: true,
          maxLength: STRING_MAX,
          description: "What should this agent do? Be specific.",
        },
      ],
    };
  }
  const s = schema as { properties?: Record<string, unknown>; required?: string[] };
  const props = s.properties && typeof s.properties === "object" ? s.properties : null;
  if (!props) return parseInputSchema(null, fallbackLabel);
  const required = new Set(Array.isArray(s.required) ? s.required : []);
  const fields: FieldDef[] = [];
  for (const [key, raw] of Object.entries(props)) {
    if (!raw || typeof raw !== "object") continue;
    const p = raw as Record<string, unknown>;
    const description = typeof p.description === "string" ? p.description : undefined;
    const title = typeof p.title === "string" ? p.title : titleCase(key);
    const enumVals = Array.isArray(p.enum) ? p.enum.filter((v): v is string => typeof v === "string") : null;
    let kind: FieldKind = "string";
    if (enumVals && enumVals.length) kind = "enum";
    else if (p.type === "number" || p.type === "integer") kind = "number";
    else if (p.type === "boolean") kind = "boolean";
    else if (p.type === "string") {
      const fmt = typeof p.format === "string" ? p.format : "";
      const maxLen = typeof p.maxLength === "number" ? p.maxLength : undefined;
      kind = fmt === "textarea" || (maxLen != null && maxLen > 200) ? "longString" : "string";
    }
    fields.push({
      key,
      label: title,
      kind,
      required: required.has(key),
      description,
      enumValues: enumVals ?? undefined,
      default: p.default,
      maxLength: typeof p.maxLength === "number" ? Math.min(p.maxLength, STRING_MAX) : STRING_MAX,
    });
  }
  if (!fields.length) return parseInputSchema(null, fallbackLabel);
  return { isFallback: false, fields };
}

export function buildZodSchema(fields: FieldDef[]) {
  const shape: Record<string, z.ZodTypeAny> = {};
  for (const f of fields) {
    let s: z.ZodTypeAny;
    switch (f.kind) {
      case "number":
        s = z
          .number({ invalid_type_error: `${f.label} must be a number` })
          .min(NUMBER_MIN)
          .max(NUMBER_MAX);
        if (!f.required) s = (s as z.ZodNumber).optional();
        break;
      case "boolean":
        s = z.boolean();
        if (!f.required) s = (s as z.ZodBoolean).optional();
        break;
      case "enum":
        s = z.string();
        if (f.enumValues && f.enumValues.length) {
          s = z.enum(f.enumValues as [string, ...string[]]);
        }
        if (!f.required) s = (s as z.ZodString).optional();
        break;
      case "string":
      case "longString":
      default: {
        let str = z.string().trim().max(f.maxLength ?? STRING_MAX, {
          message: `${f.label} must be ≤ ${f.maxLength ?? STRING_MAX} characters`,
        });
        if (f.required) str = str.min(1, { message: `${f.label} is required` });
        s = f.required ? str : str.optional();
        break;
      }
    }
    shape[f.key] = s;
  }
  return z.object(shape);
}

/** Coerce raw input values (strings from <input type=number>) before validation. */
export function coerceValues(fields: FieldDef[], values: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (f.kind === "number" && typeof v === "string") {
      out[f.key] = v === "" ? undefined : Number(v);
    } else {
      out[f.key] = v;
    }
  }
  return out;
}

interface SchemaFormProps {
  parsed: ParsedSchema;
  values: Record<string, unknown>;
  errors: Record<string, string>;
  onChange: (key: string, value: unknown) => void;
  disabled?: boolean;
  /** Optional subset of field keys to render; defaults to all. Used by the gateway when only a few fields are missing. */
  visibleKeys?: string[];
  /** Compact spacing for embedding inside chat bubbles. */
  dense?: boolean;
}

/** Headless field renderer — the parent owns submission. */
export function SchemaForm({ parsed, values, errors, onChange, disabled, visibleKeys, dense }: SchemaFormProps) {
  const visible = visibleKeys
    ? parsed.fields.filter((f) => visibleKeys.includes(f.key))
    : parsed.fields;
  return (
    <div className={dense ? "space-y-2.5" : "space-y-4 py-2"}>
      {visible.map((f) => {
        const err = errors[f.key];
        const value = values[f.key];
        return (
          <div key={f.key} className="space-y-1.5">
            <Label htmlFor={`sf-${f.key}`} className="text-xs">
              {f.label}
              {f.required && <span className="text-destructive ml-0.5">*</span>}
            </Label>
            {f.kind === "longString" && (
              <Textarea
                id={`sf-${f.key}`}
                value={(value as string) ?? ""}
                onChange={(e) => onChange(f.key, e.target.value)}
                maxLength={f.maxLength}
                rows={dense ? 3 : 4}
                placeholder={f.description}
                disabled={disabled}
              />
            )}
            {f.kind === "string" && (
              <Input
                id={`sf-${f.key}`}
                value={(value as string) ?? ""}
                onChange={(e) => onChange(f.key, e.target.value)}
                maxLength={f.maxLength}
                placeholder={f.description}
                disabled={disabled}
              />
            )}
            {f.kind === "number" && (
              <Input
                id={`sf-${f.key}`}
                type="number"
                value={value === undefined || value === null ? "" : String(value)}
                onChange={(e) => onChange(f.key, e.target.value)}
                placeholder={f.description}
                disabled={disabled}
              />
            )}
            {f.kind === "boolean" && (
              <div className="flex items-center gap-2 h-9">
                <Switch
                  id={`sf-${f.key}`}
                  checked={!!value}
                  onCheckedChange={(v) => onChange(f.key, v)}
                  disabled={disabled}
                />
                {f.description && (
                  <span className="text-[11px] text-muted-foreground">{f.description}</span>
                )}
              </div>
            )}
            {f.kind === "enum" && f.enumValues && (
              <Select
                value={(value as string) ?? ""}
                onValueChange={(v) => onChange(f.key, v)}
                disabled={disabled}
              >
                <SelectTrigger id={`sf-${f.key}`}>
                  <SelectValue placeholder={f.description ?? "Select…"} />
                </SelectTrigger>
                <SelectContent>
                  {f.enumValues.map((opt) => (
                    <SelectItem key={opt} value={opt}>{opt}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            {f.kind !== "boolean" && f.description && !err && (
              <p className="text-[10px] text-muted-foreground">{f.description}</p>
            )}
            {err && <p className="text-[10px] text-destructive">{err}</p>}
          </div>
        );
      })}
    </div>
  );
}

/** Hook that hydrates default values from the schema and any prior cached input. */
export function useSchemaFormState(parsed: ParsedSchema | null, agentId: string | null, prefill?: Record<string, unknown>) {
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!parsed) return;
    const initial: Record<string, unknown> = {};
    for (const f of parsed.fields) {
      if (f.default !== undefined) initial[f.key] = f.default;
      else if (f.kind === "boolean") initial[f.key] = false;
      else initial[f.key] = "";
    }
    if (agentId) {
      try {
        const raw = localStorage.getItem(`qs.hire.lastInput.${agentId}`);
        if (raw) Object.assign(initial, JSON.parse(raw));
      } catch {
        /* ignore */
      }
    }
    if (prefill) Object.assign(initial, prefill);
    setValues(initial);
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsed, agentId]);

  const setField = (key: string, value: unknown) => {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) {
      setErrors(({ [key]: _drop, ...rest }) => rest);
    }
  };

  return { values, setValues, errors, setErrors, setField };
}

/** Identify which required fields are missing in the current values. */
export function missingRequired(parsed: ParsedSchema, values: Record<string, unknown>): FieldDef[] {
  return parsed.fields.filter((f) => {
    if (!f.required) return false;
    const v = values[f.key];
    if (f.kind === "boolean") return v === undefined || v === null;
    return v === undefined || v === null || v === "";
  });
}

/** Decide between conversational ASK vs inline FORM based on missing-field shape. */
export function gatherStrategy(missing: FieldDef[]): "ask" | "form" {
  if (missing.length === 0) return "ask";
  if (missing.length >= 3) return "form";
  // Long-form / nested-feeling fields → form.
  if (missing.some((f) => f.kind === "longString")) return "form";
  return "ask";
}

/** Best-effort parse a user's free-text answer into a single field's typed value. */
export function parseAnswerForField(field: FieldDef, raw: string): unknown {
  const s = raw.trim();
  if (!s) return s;
  switch (field.kind) {
    case "number": {
      const n = Number(s);
      return Number.isFinite(n) ? n : s;
    }
    case "boolean": {
      const lo = s.toLowerCase();
      if (["yes", "y", "true", "1", "on"].includes(lo)) return true;
      if (["no", "n", "false", "0", "off"].includes(lo)) return false;
      return s;
    }
    case "enum": {
      const match = field.enumValues?.find((e) => e.toLowerCase() === s.toLowerCase());
      return match ?? s;
    }
    default:
      return s;
  }
}
