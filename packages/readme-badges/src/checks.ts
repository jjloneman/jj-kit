/**
 * A letter or digit, but not the digit a keycap emoji such as `1️⃣` opens with.
 */
const LETTER_OR_DIGIT = String.raw`[\p{L}\p{N}](?!\u{FE0F}?\u{20E3})`;

/** Any character but a line break, a control character or a lone surrogate. */
const LABEL_CHARACTER = String.raw`[^\p{Cc}\p{Cs}\p{Zl}\p{Zp}]`;

/** A badge label: a letter or digit somewhere, and no space at either end. */
const LABEL = new RegExp(
  `^(?=${LABEL_CHARACTER}*${LETTER_OR_DIGIT})` +
    String.raw`(?!\s)${LABEL_CHARACTER}+(?<!\s)$`,
  "u"
);

/**
 * Checks an on-or-off setting.
 *
 * @param value - The setting's value.
 * @returns The problem, or nothing for a boolean.
 */
export function checkBoolean(value: unknown): string | undefined {
  return typeof value === "boolean" ? undefined : "a boolean";
}

/**
 * Checks a badge's label.
 *
 * @param value - The label.
 * @returns The problem, or nothing for text a badge can show.
 */
export function checkLabel(value: unknown): string | undefined {
  return typeof value === "string" && LABEL.test(value)
    ? undefined
    : "text with a letter or digit, no line breaks or control characters, " +
        "and no space at either end";
}

/**
 * Tells whether a value is a plain JSON object.
 *
 * @param value - The value.
 * @returns Whether it's a non-null, non-array object.
 */
export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
