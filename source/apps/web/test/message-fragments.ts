// The literal parts of a message, shared by the checks that no text is written
// in a component (F-05 AC-029, F-06 AC-032, F-08 AC-020).

/**
 * The literal parts of a message: its text without the `{arguments}`, the
 * `<tags>` and the `#` of a plural, with the text of each plural or select
 * branch as parts of their own ("{photos, plural, one {# edited photo} …}"
 * gives "edited photo").
 */
export function fragmentsOf(message: string): string[] {
  const parts: string[] = [];
  let current = "";
  const cut = () => {
    if (current.trim() !== "") parts.push(current.trim());
    current = "";
  };
  // Skips to the next "{" or "}" of the same level.
  const header = (at: number) => {
    let index = at;
    while (index < message.length && !"{}".includes(message[index] ?? "")) {
      index++;
    }
    return index;
  };
  // An argument after its "{": a plain `{name}` or a plural or select with
  // its branches; returns the index after its "}".
  const argument = (at: number): number => {
    let index = header(at);
    while (message[index] === "{") {
      index = text(index + 1, true);
      cut();
      index = header(index);
    }
    return index + 1;
  };
  // Text up to the end, or up to the "}" closing a branch.
  const text = (at: number, branch: boolean): number => {
    let index = at;
    while (index < message.length) {
      const char = message[index] ?? "";
      if (char === "}" && branch) return index + 1;
      const tag = /^<\/?\w+>/.exec(message.slice(index))?.[0];
      if (char === "{") {
        cut();
        index = argument(index + 1);
      } else if (tag !== undefined) {
        cut();
        index += tag.length;
      } else if (char === "#" && branch) {
        cut();
        index++;
      } else {
        current += char;
        index++;
      }
    }
    return index;
  };
  text(0, false);
  cut();
  return parts;
}
