import { format } from "prettier";
import { afterEach, describe, expect, test } from "vitest";

import { contextFor, removeRepos } from "../test/fixture.ts";
import { buildRow } from "./badges.ts";
import { checkCustom } from "./custom.ts";
import { BadgeError } from "./errors.ts";
import { placeRow } from "./markers.ts";
import { type Badge, renderBadge } from "./shields.ts";

/** A custom badge with nothing odd in it. */
const PLAIN: Badge = {
  alt: "Contributors",
  image: "https://img.shields.io/github/contributors/acme/widget_kit",
  label: "contributors",
  link: "https://github.com/acme/widget_kit/graphs/contributors",
};

/** What a custom badge's alt text must be, as the messages say it. */
const ALT_PROBLEM =
  "text with a letter or digit, no line breaks or control characters, no space at either end, and none of [ ] < ^ { \\ ` $$";

/** What a custom badge's image must be, as the messages say it. */
const IMAGE_PROBLEM =
  "a URL that starts with https://img.shields.io/ and holds only letters, digits and -._~:/?@!$&'()*+,=, with anything else percent-encoded and no %00";

/** What a custom badge's label must be, as the messages say it. */
const LABEL_PROBLEM =
  "text with a letter or digit, no line breaks or control characters, and no space at either end";

/** What a custom badge's link must be, as the messages say it. */
const LINK_PROBLEM =
  "a URL that starts with https:// and holds only letters, digits and -._~:/?@!$&'()*+,=#, with anything else percent-encoded";

afterEach(() => {
  removeRepos();
});

describe("checkCustom", () => {
  test("takes an empty list", () => {
    // Given - a list with no badges

    // When - it's checked

    // Then - nothing is wrong with it
    expect(() => {
      checkCustom({ badges: [], file: "package.json" });
    }).not.toThrow();
  });

  test.each<{ badge: Partial<Badge>; description: string }>([
    { badge: {}, description: "nothing odd" },
    {
      badge: { alt: '100% *done* (Q&A), "v1" > $5 | it\'s_ok!' },
      description: "punctuation in its alt text",
    },
    {
      badge: { alt: "決定 📚", label: "📚 決定" },
      description: "text outside Latin",
    },
    {
      badge: {
        image: "https://img.shields.io/badge/a-(b)-blue?label=c&copy=d",
      },
      description: "parentheses in its image",
    },
    {
      badge: { link: "https://example.com/wiki/Badge_(scouting)#top" },
      description: "parentheses and a fragment in its link",
    },
    {
      badge: { image: "https://img.shields.io/badge/a%2500b-c-blue" },
      description: "an encoded %00 in its image",
    },
    {
      badge: { link: "https://example.com/a%00b" },
      description: "%00 in its link",
    },
    {
      badge: { image: "https://img.shields.io/x", link: "https://a.b" },
      description: "URLs as short as they get",
    },
  ])(
    "takes a badge with $description, whose line the first run and Prettier both read",
    async ({ badge }) => {
      // Given - two of a badge, the second one sharing a line if it fits
      const custom = [
        { ...PLAIN, ...badge },
        { ...PLAIN, ...badge },
      ];

      checkCustom({ badges: custom, file: "package.json" });

      // When - their lines are written, placed and formatted
      const lines = buildRow({
        context: contextFor({ config: { custom } }),
        set: "repo",
      })
        .slice(-custom.length)
        .map((built) => renderBadge(built));

      const text = `# a\n\n${lines.join("\n")}\n`;

      const formatted = await format(text, {
        parser: "markdown",
        proseWrap: "always",
      });

      // Then - the first run replaces them, and Prettier leaves them alone
      expect({
        formatted,
        replaced: placeRow(text).render([]).includes("[!["),
      }).toEqual({ formatted: text, replaced: false });
    }
  );

  test.each<{ badge: unknown; description: string; message: string }>([
    {
      badge: "stars",
      description: "an entry that isn't an object",
      message: '[1]" must be an object with alt, image, label, link',
    },
    {
      badge: { ...PLAIN, color: "red" },
      description: "a field a badge doesn't have",
      message: "[1].color\" isn't a field; use alt, image, label, link",
    },
    {
      badge: { alt: PLAIN.alt, image: PLAIN.image, label: PLAIN.label },
      description: "a missing link",
      message: `[1].link" must be ${LINK_PROBLEM}`,
    },
    {
      badge: { ...PLAIN, label: " contributors" },
      description: "a label that opens with a space",
      message: `[1].label" must be ${LABEL_PROBLEM}`,
    },
  ])("fails on $description, naming it", ({ badge, message }) => {
    // Given - a good badge, then a wrong one

    // When - they're checked

    // Then - it fails naming the second entry and what's wrong
    expect(() => {
      checkCustom({ badges: [PLAIN, badge], file: "package.json" });
    }).toThrow(new BadgeError(`package.json: "jj-kit.badges.custom${message}`));
  });

  test.each<{ alt: unknown; description: string }>([
    { alt: 1, description: "isn't text" },
    { alt: "", description: "is empty" },
    { alt: "a ] b", description: "holds a closing bracket" },
    { alt: "a ![b", description: "holds an opening bracket" },
    { alt: "a `b", description: "holds a backtick" },
    { alt: "a <b", description: "holds a <" },
    { alt: "a \\", description: "ends in a backslash" },
    { alt: "^1", description: "reads as a footnote" },
    { alt: "a\nb", description: "holds a line break" },
    { alt: "$$ a", description: "opens a math block" },
    { alt: "{{ a", description: "opens a Liquid value" },
    { alt: "{% a", description: "opens a Liquid tag" },
  ])("fails on alt text that $description", ({ alt }) => {
    // Given - alt text that would break the row

    // When - it's checked

    // Then - it fails saying what alt text needs
    expect(() => {
      checkCustom({ badges: [{ ...PLAIN, alt }], file: "package.json" });
    }).toThrow(
      new BadgeError(
        `package.json: "jj-kit.badges.custom[0].alt" must be ${ALT_PROBLEM}`
      )
    );
  });

  test.each<{ description: string; image: unknown }>([
    { description: "isn't text", image: 1 },
    { description: "is a path", image: "github/stars/acme/widget_kit" },
    { description: "is http", image: "http://img.shields.io/x" },
    { description: "is another host's", image: "https://example.com/x.svg" },
    {
      description: "hides another host after a user name",
      image: "https://img.shields.io@example.com/x",
    },
    {
      description: "is on a longer host",
      image: "https://img.shields.io.example.com/x",
    },
    {
      description: "names the host in capitals",
      image: "https://IMG.shields.io/x",
    },
    { description: "has no path", image: "https://img.shields.io/" },
    { description: "has a fragment", image: "https://img.shields.io/x#y" },
    { description: "holds a space", image: "https://img.shields.io/a b" },
    { description: "holds a line break", image: "https://img.shields.io/a\n" },
    { description: "holds a bracket", image: "https://img.shields.io/[a]" },
    { description: "holds a <", image: "https://img.shields.io/<a>" },
    { description: "holds an entity", image: "https://img.shields.io/?a&lt;b" },
    {
      description: "holds a bare %",
      image: "https://img.shields.io/badge/9%-a",
    },
    {
      description: "holds %00 in its path",
      image: "https://img.shields.io/badge/a%00b-c-blue",
    },
    {
      description: "holds %00 in its query",
      image: "https://img.shields.io/badge/a-b-blue?label=c%00",
    },
    {
      description: "holds an emoji",
      image: "https://img.shields.io/?label=📚",
    },
  ])("fails on an image that $description", ({ image }) => {
    // Given - an image that isn't a plain shields.io URL

    // When - it's checked

    // Then - it fails saying what an image needs
    expect(() => {
      checkCustom({ badges: [{ ...PLAIN, image }], file: "package.json" });
    }).toThrow(
      new BadgeError(
        `package.json: "jj-kit.badges.custom[0].image" must be ${IMAGE_PROBLEM}`
      )
    );
  });

  test.each<{ description: string; link: unknown }>([
    { description: "isn't text", link: null },
    { description: "is http", link: "http://example.com/" },
    { description: "is a script", link: "javascript:alert(1)" },
    { description: "is relative", link: "LICENSE" },
    { description: "has no host", link: "https://?a" },
    { description: "holds a space", link: "https://example.com/a b" },
    { description: "holds a title", link: 'https://example.com/ "b"' },
    { description: "holds a bare %", link: "https://example.com/9%" },
  ])("fails on a link that $description", ({ link }) => {
    // Given - a link that isn't a plain https:// URL

    // When - it's checked

    // Then - it fails saying what a link needs
    expect(() => {
      checkCustom({ badges: [{ ...PLAIN, link }], file: "package.json" });
    }).toThrow(
      new BadgeError(
        `package.json: "jj-kit.badges.custom[0].link" must be ${LINK_PROBLEM}`
      )
    );
  });
});
