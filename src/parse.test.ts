import { parse, parseWithErrors, YAMLSyntaxError } from "./index.ts";

const summarize = (errors: YAMLSyntaxError[]) =>
  errors.map(({ code, position: { start, end } }) => ({
    code,
    start: [start.line, start.column, start.offset],
    end: [end.line, end.column, end.offset],
  }));

test("parseWithErrors returns every error from every document with the recovered tree", () => {
  const text = "a: 1\na: 2\n---\nb: 1\n]\nc: 2\n";
  const { root, errors, warnings } = parseWithErrors(text);

  expect(errors.every(error => error instanceof YAMLSyntaxError)).toBe(true);
  expect(summarize(errors)).toEqual([
    { code: "DUPLICATE_KEY", start: [2, 1, 5], end: [2, 2, 6] },
    { code: "UNEXPECTED_TOKEN", start: [5, 1, 19], end: [5, 2, 20] },
    { code: "UNEXPECTED_TOKEN", start: [6, 1, 21], end: [6, 2, 22] },
    { code: "UNEXPECTED_TOKEN", start: [6, 2, 22], end: [6, 3, 23] },
    { code: "UNEXPECTED_TOKEN", start: [6, 4, 24], end: [6, 5, 25] },
  ]);
  expect(warnings).toEqual([]);

  expect(root?.type).toBe("root");
  expect(root?.children).toHaveLength(2);
  expect(root?.children[0].children[1].children[0]?.type).toBe("mapping");

  expect(() => parse(text)).toThrowError(errors[0].message);
});

test("parseWithErrors returns warnings", () => {
  const { root, errors, warnings } = parseWithErrors("%FOO bar\n---\na\n");

  expect(errors).toEqual([]);
  expect(summarize(warnings)).toEqual([
    { code: "BAD_DIRECTIVE", start: [1, 1, 0], end: [1, 9, 8] },
  ]);
  expect(root?.children).toHaveLength(1);
});

test("parseWithErrors returns the same tree as parse for valid input", () => {
  const text = "# comment\na: [1, 2]\n---\n- b\n";
  expect(parseWithErrors(text)).toEqual({
    root: parse(text),
    errors: [],
    warnings: [],
  });
});

test("parseWithErrors passes options through", () => {
  expect(parseWithErrors("a: 1\na: 2", { uniqueKeys: false }).errors).toEqual(
    [],
  );
});

test.each([
  { text: "a: [1, 2\nb: 3\n", documents: 1 },
  { text: "a: 1\n---\nb: [\n", documents: 2 },
])(
  "parseWithErrors recovers unclosed flow collections: $text",
  ({ text, documents }) => {
    const { root, errors } = parseWithErrors(text);
    expect(errors.map(error => error.code)).toEqual(["BAD_INDENT"]);
    expect(root?.children).toHaveLength(documents);
    expect(() => parse(text)).toThrowError(YAMLSyntaxError);
  },
);
