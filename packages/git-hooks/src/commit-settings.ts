/*
 * Reads what a repo's commit messages may hold, from `jj-kit.commits` in its
 * root `package.json`.
 *
 * - The `pr-title` action runs this file from the kit's source, with no
 *   install, so it and what it imports use only Node's built-ins.
 */

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import {
  type CommitSettings,
  DEFAULT_TYPES,
  isGitmoji,
  isScope,
} from "./commit-message.ts";
import { describeError } from "./errors.ts";

/** The settings' place in `package.json`, as a message names it. */
const KEY = "jj-kit.commits";

/** A type: one lowercase word, which the changelog formatter reads too. */
const TYPE = /^[a-z][\da-z]*$/u;

/**
 * Reads a repo's settings.
 *
 * @param root - the repo's root folder.
 * @returns its settings, or the defaults when it has no `package.json` or
 *   that file has no `jj-kit.commits`.
 * @throws when the file isn't valid JSON or a setting has the wrong shape,
 *   naming the setting.
 */
export function readCommitSettings(root: string): CommitSettings {
  const file = path.join(root, "package.json");
  const manifest = existsSync(file) ? parseManifest(file) : {};
  const kit = manifest["jj-kit"] ?? {};

  if (!isObject(kit)) {
    throw new Error("package.json: jj-kit must be an object");
  }

  const commits = kit.commits ?? {};

  if (!isObject(commits)) {
    throw new Error(`package.json: ${KEY} must be an object`);
  }

  const { scopes, types, ...others } = commits;
  const [unknown] = Object.keys(others);

  if (unknown !== undefined) {
    throw new Error(
      `package.json: ${KEY}.${unknown} isn't a setting; use scopes or types`
    );
  }

  return { scopes: readScopes(scopes), types: readTypes(types) };
}

/**
 * Tells whether a value is a plain object, so its keys can be read.
 *
 * @param value - the value.
 * @returns whether it is.
 */
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Parses `package.json`.
 *
 * @param file - its path.
 * @returns its keys.
 * @throws when it can't be read, or isn't a JSON object.
 */
function parseManifest(file: string): Record<string, unknown> {
  let manifest: unknown;

  try {
    manifest = JSON.parse(readFileSync(file, "utf8"));
  } catch (error: unknown) {
    throw new Error(`couldn't read ${file}: ${describeError(error)}`, {
      cause: error,
    });
  }

  if (!isObject(manifest)) {
    throw new Error(`${file} must hold a JSON object`);
  }

  return manifest;
}

/**
 * Checks the `scopes` setting.
 *
 * @param value - the setting, if any.
 * @returns the scopes, or `undefined` when it's unset.
 * @throws when it isn't a list of at least one scope.
 */
function readScopes(value: unknown): string[] | undefined {
  if (value === undefined) {
    return undefined;
  }

  const scopes = readStrings({ isItem: isScope, value });

  if (scopes === undefined || scopes.length === 0) {
    throw new Error(
      `package.json: ${KEY}.scopes must list one or more lowercase scopes, ` +
        'such as ["api", "repo"]'
    );
  }

  return scopes;
}

/**
 * Reads a list of strings that each pass a check.
 *
 * @returns the strings, or `undefined` when the value isn't such a list.
 */
function readStrings({
  isItem,
  value,
}: {
  /** The check each string must pass. */
  isItem: (item: string) => boolean;

  /** The value. */
  value: unknown;
}): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }

  const items = value.filter(
    (item): item is string => typeof item === "string" && isItem(item)
  );

  return items.length === value.length ? items : undefined;
}

/**
 * Lays the `types` setting over the default types.
 *
 * @param value - the setting, if any: a list of emojis for each type to
 *   change or add, empty to drop the type.
 * @returns every type with its emojis.
 * @throws when a type or an emoji can't be used.
 */
function readTypes(value: unknown): ReadonlyMap<string, readonly string[]> {
  if (value === undefined) {
    return DEFAULT_TYPES;
  }

  if (!isObject(value)) {
    throw new Error(
      `package.json: ${KEY}.types must be an object, such as ` +
        '{ "config": ["🔧"] }'
    );
  }

  const types = new Map(DEFAULT_TYPES);

  for (const [type, list] of Object.entries(value)) {
    if (!TYPE.test(type)) {
      throw new Error(
        `package.json: ${KEY}.types: "${type}" must be one lowercase word`
      );
    }

    const emojis = readStrings({ isItem: isGitmoji, value: list });

    if (emojis === undefined) {
      throw new Error(
        `package.json: ${KEY}.types.${type} must be a list of emojis, each ` +
          "one emoji that shows in color"
      );
    }

    if (emojis.length === 0) {
      types.delete(type);
    } else {
      types.set(type, emojis);
    }
  }

  return new Map([...types].toSorted(([a], [b]) => (a < b ? -1 : 1)));
}
