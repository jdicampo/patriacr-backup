/**
 * Subheadings and bold text inside a note's body.
 *
 * The editor asked for a way to break a long story with bold subheadings, and
 * named the notation: put what should be bold between asterisks.
 *
 * There is a wrinkle worth stating, because it decides the whole module. In
 * markdown a *single* pair of asterisks is italic, not bold — bold needs two.
 * Taking the instruction literally would have produced italics, which is not what
 * was asked for. So `*text*` on a line of its own is treated as a subheading and
 * promoted to a real `<h2>`; `*text*` inside a sentence becomes bold rather than
 * italic, because that is what the editor means when they type it. Two asterisks
 * keep working as bold everywhere, so nothing an editor already knows breaks.
 *
 * Promoting a standalone marked line to `##` rather than leaving it as inline
 * bold matters beyond looks: a heading is a document landmark, so screen readers
 * can jump between sections and search engines can see the story's structure. A
 * bold paragraph looks identical and conveys none of that.
 */

/** A line that is nothing but `*...*` or `**...**`, optionally ending in a colon. */
const STANDALONE_MARKED = /^\s*(\*{1,3})([^*][^\n]*?)\1\s*:?\s*$/;

/** A line already written as a markdown heading. */
const EXISTING_HEADING = /^\s{0,3}#{1,6}\s+\S/;

/**
 * A subheading is short. The length guard is what keeps an emphasised full
 * sentence — a pull quote, say — from being turned into a heading.
 */
const MAX_SUBHEADING_CHARS = 90;

/**
 * Turns the editor's asterisks into the markup the page renders.
 *
 * Idempotent: running it on already-normalised text changes nothing, which
 * matters because the body passes through several cleanup steps.
 */
export const normalizeSubheadings = (body: string): string => {
  const source = body ?? "";
  if (!source) return source;

  const lines = source.split("\n");
  const out: string[] = [];

  for (const line of lines) {
    if (EXISTING_HEADING.test(line)) {
      out.push(line.trimEnd());
      continue;
    }

    const match = STANDALONE_MARKED.exec(line);
    if (match) {
      const text = match[2].trim().replace(/:$/, "").trim();
      // Emphasis around a whole paragraph is emphasis, not a section label.
      if (text && text.length <= MAX_SUBHEADING_CHARS) {
        out.push(`## ${text}`);
        continue;
      }
      // Too long for a heading: keep it as bold copy instead of dropping the
      // editor's intent entirely.
      out.push(`**${text}**`);
      continue;
    }

    out.push(promoteInlineEmphasis(line));
  }

  return (
    out
      .join("\n")
      // A heading needs a blank line before it, or markdown folds it into the
      // preceding paragraph and it renders as literal "## text".
      .replace(/([^\n])\n(##\s)/g, "$1\n\n$2")
      // And one after, so the following paragraph is a paragraph.
      .replace(/(^|\n)(##\s[^\n]+)\n(?!\n)/g, "$1$2\n\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  );
};

/**
 * Inside a sentence, `*text*` means bold to the editor, so it is upgraded to
 * `**text**`. Pairs that are already double (or triple) are left alone.
 */
const promoteInlineEmphasis = (line: string): string =>
  line.replace(
    // A single asterisk not adjacent to another, some content, then the same.
    /(^|[^*])\*([^*\n]+?)\*(?!\*)/g,
    (_match, before: string, text: string) => `${before}**${text.trim()}**`
  );

/**
 * Whether a body already carries subheadings. Used to decide if a long note went
 * out as an undivided wall of text.
 */
export const hasSubheadings = (body: string): boolean =>
  /(^|\n)\s{0,3}#{2,3}\s+\S/.test(body ?? "");
