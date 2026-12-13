/** How a `peer <Tool>` badge names and links a peer the kit knows. */
export type KnownPeer = {
  /** The tool's name, as its badge's label shows it. */
  label: string;

  /** The tool's site. */
  link: string;

  /** The Simple Icons slug, or none when Simple Icons lacks the tool. */
  logoSlug?: string;
};

/**
 * The peers the kit's packages declare, by npm name.
 *
 * - Simple Icons has no Changesets icon, so its badge has no logo.
 *
 * - Any other peer gets its npm name as the label and its npm page as the
 *   link, never a guessed logo.
 */
export const KNOWN_PEERS: ReadonlyMap<string, KnownPeer> = new Map([
  [
    "@changesets/cli",
    { label: "Changesets", link: "https://github.com/changesets/changesets" },
  ],
  [
    "eslint",
    { label: "ESLint", link: "https://eslint.org/", logoSlug: "eslint" },
  ],
  [
    "prettier",
    { label: "Prettier", link: "https://prettier.io/", logoSlug: "prettier" },
  ],
  [
    "typescript",
    {
      label: "TypeScript",
      link: "https://www.typescriptlang.org/",
      logoSlug: "typescript",
    },
  ],
  [
    "vitest",
    { label: "Vitest", link: "https://vitest.dev/", logoSlug: "vitest" },
  ],
]);

/**
 * Names and links a peer, from the table or its npm name.
 *
 * @param name - The peer's npm name.
 * @returns How its badge names and links it.
 */
export function describePeer(name: string): KnownPeer {
  return (
    KNOWN_PEERS.get(name) ?? {
      label: name,
      link: `https://www.npmjs.com/package/${name}`,
    }
  );
}
