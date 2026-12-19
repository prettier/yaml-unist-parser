import * as YAML from "yaml";
import { testSyntaxError } from "../helpers.ts";
import type { YamlUnistNode } from "../types.ts";
import Context from "./context.ts";
import { transformDocuments } from "./documents.ts";

testSyntaxError("{");
testSyntaxError("{]");
testSyntaxError("{ : : }");
testSyntaxError("{ : ? }");
testSyntaxError("{ ? ? }");

describe("unclosed flow collections that yaml recovers", () => {
  test.each<[string, string[], [string, string][]]>([
    ["a: [1, 2\nb: 3\n", ["BAD_INDENT"], [["flowSequence", "[1, 2\n"]]],
    ["a: 1\n---\nb: [\n", ["BAD_INDENT"], [["flowSequence", "[\n"]]],
    ["{a: 1, b", ["MISSING_CHAR"], [["flowMapping", "{a: 1, b"]]],
    ["a: {b: 1\nc: 2\n", ["BAD_INDENT"], [["flowMapping", "{b: 1\n"]]],
    [
      "[{a: 1",
      ["BAD_INDENT", "MISSING_CHAR"],
      [
        ["flowSequence", "[{a: 1"],
        ["flowMapping", "{a: 1"],
      ],
    ],
    [
      "- [\n- {\n",
      ["BAD_INDENT", "BAD_INDENT"],
      [
        ["flowSequence", "[\n"],
        ["flowMapping", "{\n"],
      ],
    ],
  ])("%j", (text, expectedErrors, expectedFlowCollections) => {
    const lineCounter = new YAML.LineCounter();
    const context = new Context(text, lineCounter);
    const cstTokens = [...new YAML.Parser(lineCounter.addNewLine).parse(text)];
    const parsedDocuments = [
      ...new YAML.Composer({
        keepSourceTokens: true,
        lineCounter,
      }).compose(cstTokens, true, text.length),
    ];

    const documents = transformDocuments(parsedDocuments, cstTokens, context);

    const flowCollections: [string, string][] = [];
    const visit = (node: YamlUnistNode) => {
      if (!node) return;
      if (node.type === "flowSequence" || node.type === "flowMapping") {
        const { start, end } = node.position;
        flowCollections.push([node.type, text.slice(start.offset, end.offset)]);
      }
      if ("children" in node) node.children.forEach(visit);
    };
    documents.forEach(visit);

    expect(
      parsedDocuments.flatMap(document =>
        document.errors.map(error => error.code),
      ),
    ).toEqual(expectedErrors);
    expect(flowCollections).toEqual(expectedFlowCollections);
  });
});
