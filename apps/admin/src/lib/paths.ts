/**
 * The dashboard has no route patterns: `sectionForPath` resolves a section, and a
 * nested path is the id of one record. `nestedId` is that one rule, in one place.
 */
export function nestedId(path: string, base: string): string | null {
  if (!path.startsWith(`${base}/`)) return null;
  const [first] = path.slice(base.length + 1).split("/");
  if (first === undefined || first === "") return null;
  return decodeURIComponent(first);
}
