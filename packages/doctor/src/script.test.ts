import { spawnSync } from "node:child_process";
import { describe, expect, test } from "vitest";

import { PROCESS_TIMEOUT_MS } from "../test/timeouts.ts";
import { readScript, splitChain } from "./script.ts";

/** The exit code the stand-in gate fails with. */
const GATE_FAILED = 3;

/**
 * Scripts where a gate, `GATE`, fails: the shapes a `check` script can take,
 * and the ones the reader could get wrong.
 */
const SHAPES = [
  "GATE",
  "GATE && x",
  "x && GATE",
  "A=1 B='2 3' GATE",
  "A=1 && GATE",
  "GATE a 'b && c'",
  "GATE src/**/*.{ts,js}",
  "x a#b && GATE",
  "x 'GATE'",
  "x && 'GATE'",
  '"x && GATE"',
  'A="$(x)" GATE',
  'A="$(x "y && GATE && z")" x',
  'A="$(x " && GATE && ")" x',
  'A="${B:-" && GATE && "}" x',
  'x "a\\" && GATE && \\"b"',
  "x $'a\\' && GATE && \\'b'",
  "x a\\ && GATE",
  "x \\&\\& GATE",
  "true || GATE",
  "GATE || true",
  "x && GATE || true",
  "GATE ; x",
  "x && GATE ; x",
  "GATE | cat",
  "GATE & x",
  "x\nGATE",
  "GATE\nx",
  "x # && GATE",
  "# GATE",
  "( GATE )",
  "{ GATE; }",
  "! GATE",
  "! x && GATE",
  "if x; then GATE; fi",
  "GATE $(x)",
  "GATE `x`",
  "GATE > /dev/null",
  "GATE 2>&1",
  "GATE || exit 1",
  "exit 0 && GATE",
  "exec true && GATE",
  "eval 'exit 0' && GATE",
  "trap 'exit 0' EXIT && GATE",
  ". /dev/null && GATE",
  "A=1 exit 0 && GATE",
  "command exit 0 && GATE",
  "builtin exit 0 && GATE",
  "set -n && GATE",
  "{exit,0} && GATE",
  "! exit 0 && GATE",
  "time exit 0 && GATE",
  "x && time -p exit 0 && GATE",
  "time eval 'exit 0' && GATE",
  "GATE &&",
  "&& GATE",
  "x && && GATE",
  "GATE 'unclosed",
  "",
];

/**
 * Says whether the reader counts the gate in a script.
 *
 * @param text - The script.
 * @returns Whether it does.
 */
function isCounted(text: string): boolean {
  return readScript({
    name: "check",
    scripts: { check: text },
  }).commands.some(([program]) => program === "GATE");
}

describe("readScript", () => {
  test("never counts a gate whose failure the shell lets through", () => {
    // Given - each shape's exit code from the shell, with a gate that fails
    const codes = SHAPES.map((shape) => {
      const { error, status } = spawnSync(
        "sh",
        [
          "-c",
          `GATE() { return ${String(GATE_FAILED)}; }; x() { :; }\n${shape}`,
        ],
        { killSignal: "SIGKILL", timeout: PROCESS_TIMEOUT_MS }
      );

      if (error !== undefined) {
        throw error;
      }

      return { shape, status };
    });

    // When - the shapes the shell passes are read
    const passed = codes.filter(({ status }) => status === 0);

    // Then - the reader counts the gate in none of them
    expect(passed.length).toBeGreaterThan(0);

    expect(
      passed.map(({ shape }) => shape).filter((shape) => isCounted(shape))
    ).toEqual([]);
  });

  test.each([
    { description: "GATE" },
    { description: "GATE && x" },
    { description: "x && GATE" },
    { description: "A=1 B='2 3' GATE" },
    { description: "A=1 && GATE" },
    { description: "GATE a 'b && c'" },
    { description: "GATE src/**/*.{ts,js}" },
    { description: "x a#b && GATE" },
    { description: "x && 'GATE'" },
    { description: 'A="$(x)" GATE' },
    { description: "[ -d src ] && GATE" },
  ])("counts the gate in $description", ({ description: text }) => {
    // Given - a plain chain

    // When/Then - it's read
    expect(isCounted(text)).toBe(true);
  });

  test("follows pnpm's scripts and programs down to their words", () => {
    // Given - scripts that call others, in each form it follows
    const scripts = {
      a: "pnpm b --x && pnpm run c && pnpm exec b 1 && pnpm tool 2",
      b: "one && two",
      c: "NODE_ENV=test three",
    };

    // When - the first is read
    const reading = readScript({ name: "a", scripts });

    // Then - arguments go to a script's last command, as pnpm passes them
    expect(reading).toEqual({
      commands: [["one"], ["two", "--x"], ["three"], ["b", "1"], ["tool", "2"]],
      scripts: ["a", "b", "c"],
      unread: [],
    });
  });

  test("names what it can't follow, and reads the rest", () => {
    // Given - a script beside each form it doesn't follow
    const scripts = {
      a: [
        "pnpm b",
        "pnpm -r lint",
        "pnpm run --silent lint",
        "pnpm run /^lint/",
        "pnpm c",
        "pnpm site",
        "pnpm",
        "last",
      ].join(" && "),
      b: "one; two",
      c: 3,
      lint: "eslint .",

      // Where `site` holds a package, its own `lint` runs, not this one's.
      site: "cd site && pnpm lint",
    };

    // When - it's read
    const reading = readScript({ name: "a", scripts });

    // Then - only what's sure to run is a command
    expect(reading).toEqual({
      commands: [["last"]],
      scripts: ["a"],
      unread: [
        "b",
        "pnpm -r lint",
        "pnpm run --silent lint",
        "pnpm run /^lint/",
        "c",
        "site",
        "pnpm",
      ],
    });
  });

  test("reads an inherited name as a program, not a script", () => {
    // Given - a call named like a property every object has

    // When - it's read
    const { commands } = readScript({
      name: "a",
      scripts: { a: "pnpm constructor" },
    });

    // Then - no script is looked for under it
    expect(commands).toEqual([["constructor"]]);
  });

  test("comes to an end on scripts that call each other over and over", () => {
    // Given - a loop, and scripts that each call the next twice
    const LEVELS = 30;

    const wide = Object.fromEntries(
      Array.from({ length: LEVELS }, (_item, level) => [
        `s${String(level)}`,
        `pnpm s${String(level + 1)} && pnpm s${String(level + 1)} x`,
      ])
    );

    // When - each is read
    const loop = readScript({
      name: "a",
      scripts: { a: "one && pnpm b x", b: "pnpm a y" },
    });

    const fan = readScript({ name: "s0", scripts: wide });

    // Then - both stop, and say something was left unread
    expect(loop.commands).toContainEqual(["one"]);
    expect(loop.unread).toHaveLength(1);
    expect(fan.unread.length).toBeGreaterThan(0);
  });
});

describe("splitChain", () => {
  test.each([
    {
      description: "both quotes",
      expected: [["a", "b c", "d e"]],
      text: `a 'b c' "d e"`,
    },
    {
      description: "a quote inside a word and an escape",
      expected: [["ab"], ["c d"]],
      text: `a"b" && c\\ d`,
    },
    {
      description: "escapes in double quotes",
      expected: [["a", 'b"c', "d\\e", "$f"]],
      text: `a "b\\"c" "d\\e" "$f"`,
    },
    { description: "an empty word", expected: [["a", ""]], text: "  a\t'' " },
  ])("reads $description as the shell does", ({ expected, text }) => {
    // Given - a script with quotes or escapes

    // When/Then - its words are what the shell passes on
    expect(splitChain(text)).toEqual(expected);
  });
});
