import { Linter, type Rule } from "eslint";
import { describe, expect, test, vi } from "vitest";

/*
 * Stands in for a stylistic release whose reports change shape: its rule
 * reports every comment's missing line by a `loc` or a plain `message`, not by
 * the comment's node and the `before` ID.
 */
vi.mock(import("node:module"), () => ({
  createRequire: () =>
    Object.assign(
      (): unknown => ({
        rules: {
          "lines-around-comment": {
            create: (context: Rule.RuleContext): Rule.RuleListener => ({
              Program(): void {
                for (const comment of context.sourceCode.getAllComments()) {
                  context.report({
                    loc: context.sourceCode.getLoc(comment),
                    messageId: "before",
                  });

                  context.report({
                    loc: context.sourceCode.getLoc(comment),
                    message: "Changed.",
                  });
                }
              },
            }),
            meta: { messages: {}, schema: [] },
          },
        },
      }),
      { cache: {}, extensions: {}, main: undefined, resolve: () => "" }
    ) as unknown as NodeJS.Require,
}));

const { LINES_AROUND_COMMENT } = await import("./lines-around-comment.ts");

describe("lines-around-comment on reports of another shape", () => {
  test("passes them through, as stylistic made them", () => {
    // Given - a comment right under an =, which a `before` on its node drops
    const linter = new Linter({ configType: "flat" });

    const config: Linter.Config[] = [
      {
        plugins: {
          rule: { rules: { "lines-around-comment": LINES_AROUND_COMMENT } },
        },
        rules: { "rule/lines-around-comment": "error" },
      },
    ];

    // When - the inner rule reports it by a `loc`, and by a plain message
    const messages = linter.verify("const x =\n  // A.\n  1;\n", config);

    // Then - both reach ESLint
    expect(messages.map(({ message }) => message)).toStrictEqual([
      "Expected line before comment.",
      "Changed.",
    ]);
  });
});
