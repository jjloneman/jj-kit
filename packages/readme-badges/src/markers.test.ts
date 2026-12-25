import { describe, expect, test } from "vitest";

import { BadgeError } from "./errors.ts";
import { END_MARKER, placeRow, START_MARKER } from "./markers.ts";

/** A byte order mark, which some editors put before the first line. */
const BOM = "\uFEFF";

/** A two-badge row. */
const ROW = ["[![a](x)](y)", "[![b](x)](y)"];

/** A hand badge line on shields.io, which a first run replaces. */
const HAND_BADGE = "[![old](https://img.shields.io/badge/a-b-red)](y)";

/** The block the row is written as, between its markers. */
const BLOCK = [START_MARKER, "", ...ROW, "", END_MARKER].join("\n");

describe("placeRow", () => {
  test.each([
    {
      description: "under a title with no row",
      expected: `# T\n\n${BLOCK}\n\n- intro\n`,
      text: "# T\n\n- intro\n",
    },
    {
      description: "over a hand row under the title",
      expected: `# T\n\n${BLOCK}\n\n- intro\n`,
      text: `# T\n\n${HAND_BADGE}\n${HAND_BADGE}\n\n- intro\n`,
    },
    {
      description: "replacing several badges on one line, a titled one too",
      expected: `# T\n\n${BLOCK}\n\n- intro\n`,
      text: `# T\n\n${HAND_BADGE} ${HAND_BADGE.replace("(y)", '(y "t")')}\n${HAND_BADGE}\n\n- intro\n`,
    },
    {
      description: "above a logo with no badges",
      expected: `# T\n\n${BLOCK}\n\n[![logo](logo.png)](y)\n\n- intro\n`,
      text: "# T\n\n[![logo](logo.png)](y)\n\n- intro\n",
    },
    {
      description: "under a title with no line ending",
      expected: `# T\n\n${BLOCK}\n`,
      text: "# T",
    },
    {
      description: "keeping each kept line's own line ending",
      expected: `# T\n\n${BLOCK}\n\nbody one\r\nbody two\n`,
      text: "# T\n\nbody one\r\nbody two\n",
    },
    {
      description: "under a title that ends the file",
      expected: `# T\n\n${BLOCK}\n`,
      text: "# T\n",
    },
    {
      description: "under a title after a byte order mark",
      expected: `${BOM}# T\n\n${BLOCK}\n\n- intro\n`,
      text: `${BOM}# T\n- intro\n`,
    },
    {
      description: "keeping CRLF line endings",
      expected: `# T\r\n\r\n${BLOCK.replaceAll("\n", "\r\n")}\r\n\r\n- intro\r\n`,
      text: "# T\r\n\r\n- intro\r\n",
    },
  ])("writes a first row $description", ({ expected, text }) => {
    // Given - a README with no markers

    // When - the row is placed
    const placement = placeRow(text);

    // Then - the markers and row sit under the title
    expect({
      current: placement.current,
      written: placement.render(ROW),
    }).toEqual({ current: undefined, written: expected });
  });

  test("replaces the row between markers and touches nothing else", () => {
    // Given - a row between markers with trailing spaces, and text around it
    const text = `# T\n\n${START_MARKER}  \n\n[![old](x)](y)\n\n${END_MARKER} \n\n- intro\n`;

    // When - the row is placed
    const placement = placeRow(text);

    // Then - only the lines between the markers change
    expect({
      current: placement.current,
      written: placement.render(ROW),
    }).toEqual({
      current: ["[![old](x)](y)"],
      written: `# T\n\n${START_MARKER}  \n\n${ROW.join("\n")}\n\n${END_MARKER} \n\n- intro\n`,
    });
  });

  test("writes an empty row as one blank line", () => {
    // Given - a README with markers
    const placement = placeRow(`# T\n\n${BLOCK}\n`);

    // When - an empty row is written
    const written = placement.render([]);

    // Then - one blank line sits between the markers, as Prettier keeps it
    expect(written).toBe(`# T\n\n${START_MARKER}\n\n${END_MARKER}\n`);
  });

  test("skips markers and titles inside code fences", () => {
    // Given - fenced markers and a fenced title before the real ones
    const text = [
      "``not a fence``",
      "```npm i x``` isn't a fence either",
      "~~~~md",
      "# Fenced",
      START_MARKER,
      "~~~",
      "````",
      "~~~~",
      "```sh",
      END_MARKER,
      "``` not a close",
      "```",
      "# T",
      "",
      BLOCK,
      "",
      "    ```",
      "",
    ].join("\n");

    // When - the row is placed
    const placement = placeRow(text);

    // Then - the real markers' row is read
    expect(placement.current).toEqual(ROW);
  });

  test.each([
    {
      description: "no title",
      message: 'has no "# " title to put the row under',
      text: "Intro\n\n## Section\n",
    },
    {
      description: "a badge row holding a GitHub badge",
      message: `has an image link among the badges under its title that isn't one whole shields.io badge; put the ${START_MARKER} and ${END_MARKER} lines where the row goes`,
      text: `# T\n\n${HAND_BADGE}\n[![CI](https://github.com/o/r/actions/workflows/ci.yml/badge.svg)](z)\n`,
    },
    {
      description: "a logo on a badge's line",
      message: `has an image link among the badges under its title that isn't one whole shields.io badge; put the ${START_MARKER} and ${END_MARKER} lines where the row goes`,
      text: `# T\n\n${HAND_BADGE}\n${HAND_BADGE} [![logo](logo.png)](y)\n`,
    },
    {
      description: "a start marker alone",
      message: `needs one ${START_MARKER} line and then one ${END_MARKER} line, outside code fences`,
      text: `# T\n\n${START_MARKER}\n`,
    },
    {
      description: "an end marker alone",
      message: `needs one ${START_MARKER} line and then one ${END_MARKER} line, outside code fences`,
      text: `# T\n\n${END_MARKER}\n`,
    },
    {
      description: "markers in the wrong order",
      message: `needs one ${START_MARKER} line and then one ${END_MARKER} line, outside code fences`,
      text: `# T\n\n${END_MARKER}\n${START_MARKER}\n`,
    },
    {
      description: "two pairs",
      message: `needs one ${START_MARKER} line and then one ${END_MARKER} line, outside code fences`,
      text: `# T\n\n${BLOCK}\n${BLOCK}\n`,
    },
    {
      description: "a second end marker",
      message: `needs one ${START_MARKER} line and then one ${END_MARKER} line, outside code fences`,
      text: `# T\n\n${BLOCK}\n${END_MARKER}\n`,
    },
  ])("fails on $description", ({ message, text }) => {
    // Given - a README the row can't be placed in

    // When - the row is placed

    // Then - it fails saying why
    expect(() => placeRow(text)).toThrow(new BadgeError(message));
  });
});
