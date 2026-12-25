import { parse, YAMLSyntaxError } from "./index.ts";

const summarize = (errors: YAMLSyntaxError[] = []) =>
  errors.map(({ code, position: { start, end } }) => ({
    code,
    start: [start.line, start.column, start.offset],
    end: [end.line, end.column, end.offset],
  }));

test("throwOnParseErrors: false collects every error from every document with the tree", () => {
  const text = "a: 1\na: 2\n---\nb: 1\n]\nc: 2\n";
  const root = parse(text, { throwOnParseErrors: false });
  const [firstError] = root.errors ?? [];

  expect(firstError).toBeInstanceOf(YAMLSyntaxError);
  expect(summarize(root.errors)).toEqual([
    { code: "DUPLICATE_KEY", start: [2, 1, 5], end: [2, 2, 6] },
    { code: "UNEXPECTED_TOKEN", start: [5, 1, 19], end: [5, 2, 20] },
    { code: "UNEXPECTED_TOKEN", start: [6, 1, 21], end: [6, 2, 22] },
    { code: "UNEXPECTED_TOKEN", start: [6, 2, 22], end: [6, 3, 23] },
    { code: "UNEXPECTED_TOKEN", start: [6, 4, 24], end: [6, 5, 25] },
  ]);
  expect(root.children).toHaveLength(2);
  expect(root.children[0].children[1].children[0]?.type).toBe("mapping");

  expect(() => parse(text)).toThrowError(firstError.message);
  expect(() => parse(text, { throwOnParseErrors: true })).toThrowError(
    firstError.message,
  );
});

test("throwOnParseErrors: false builds the same tree as parse for valid input", () => {
  const text = "# comment\na: [1, 2] # trailing\n---\n- b\n";
  const root = parse(text);
  expect(root).not.toHaveProperty("errors");
  expect(parse(text, { throwOnParseErrors: false })).toEqual({
    ...root,
    errors: [],
  });
});

test("throwOnParseErrors: false returns errors without documents when the tree cannot be built", () => {
  const text = "a: 1 # one\n---\nb: [\n";
  const root = parse(text, { throwOnParseErrors: false });

  expect(summarize(root.errors)).toEqual([
    { code: "BAD_INDENT", start: [4, 1, 20], end: [4, 2, 21] },
  ]);
  expect(root.children).toEqual([]);
  expect(root.comments).toEqual([]);
  expect(root.position.end.offset).toBe(text.length);

  expect(() => parse(text)).toThrowError(YAMLSyntaxError);
});
