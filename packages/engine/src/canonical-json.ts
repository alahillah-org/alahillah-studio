// Canonical JSON: object keys sorted recursively, arrays kept in order (they carry meaning: page
// order, section order). The snapshot builder and the writer use it, so the same data always
// gives the same bytes whatever order its keys arrived in.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A copy of `value` with every object's keys sorted. `undefined` properties are dropped. */
export function canonicalize(value: unknown): Json {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (isPlainObject(value)) {
    const result: Record<string, Json> = {};
    for (const key of Object.keys(value).sort()) {
      const item = value[key];
      if (item !== undefined) result[key] = canonicalize(item);
    }
    return result;
  }
  if (value === null || typeof value === "boolean" || typeof value === "string") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`Cannot serialize the number ${value}`);
    return value;
  }
  throw new Error(`Cannot serialize a value of type ${typeof value}`);
}

/** Canonical JSON text with 2-space indentation and a final newline. */
export function canonicalJson(value: unknown): string {
  return `${JSON.stringify(canonicalize(value), null, 2)}\n`;
}
