import { UsageError } from "./errors.ts";

/** What kind of repo to start. */
export type Answers = {
  /** Whether it holds code, rather than only documents. */
  hasCode: boolean;

  /** Whether anyone can read it on GitHub. */
  isPublic: boolean;

  /** Whether it's a package published to npm. */
  isPublished: boolean;
};

/** Asks a yes or no question, and gives the answer. */
export type Ask = (question: string) => Promise<boolean>;

/** One answer: how to ask for it, and the flags that give it. */
type Question = {
  /** The flags, for the message when there's no one to ask. */
  flags: string;

  /** The question. */
  text: string;
};

/** Every answer's question. */
const QUESTIONS: Record<keyof Answers, Question> = {
  hasCode: { flags: "--code or --no-code", text: "Does it hold code?" },
  isPublic: { flags: "--public or --private", text: "Is the repo public?" },
  isPublished: {
    flags: "--npm or --no-npm",
    text: "Is it published to npm?",
  },
};

/**
 * Fills in the answers the flags left out.
 *
 * - A repo with no code isn't asked about npm, since there's nothing to
 *   publish.
 *
 * @returns Every answer.
 * @throws {@link UsageError} When one is missing with no one to ask, or a repo
 *   with no code is to be published.
 */
export async function completeAnswers({
  ask,
  given,
}: {
  /** Asks the person running the command, or nothing with no terminal. */
  ask: Ask | undefined;

  /** The answers the flags gave. */
  given: Partial<Answers>;
}): Promise<Answers> {
  if (ask === undefined) {
    const missing = listMissing(given);

    if (missing.length > 0) {
      throw new UsageError(
        `there's no terminal to ask in, so add ${missing.join(", and ")}`
      );
    }
  }

  const isPublic = given.isPublic ?? (await ask?.(QUESTIONS.isPublic.text));
  const hasCode = given.hasCode ?? (await ask?.(QUESTIONS.hasCode.text));

  const isPublished =
    given.isPublished ??
    (hasCode === true && (await ask?.(QUESTIONS.isPublished.text)));

  if (hasCode !== true && isPublished === true) {
    throw new UsageError("--npm needs --code: there's nothing to publish");
  }

  return {
    hasCode: hasCode === true,
    isPublic: isPublic === true,
    isPublished: isPublished === true,
  };
}

/**
 * Lists the flags still needed.
 *
 * @param given - The answers the flags gave.
 * @returns Each missing answer's two flags.
 */
function listMissing(given: Partial<Answers>): string[] {
  const needed: (keyof Answers)[] =
    given.hasCode === false
      ? ["isPublic", "hasCode"]
      : ["isPublic", "hasCode", "isPublished"];

  return needed
    .filter((name) => given[name] === undefined)
    .map((name) => QUESTIONS[name].flags);
}
