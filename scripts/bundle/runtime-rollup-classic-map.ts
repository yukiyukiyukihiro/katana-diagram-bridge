import path from "node:path";
import type { ClassicGenerationMappedSource } from "./runtime-bundle-types";

export async function classicGenerationInputPath(root: string, name: string) {
  if (
    !path.isAbsolute(root) ||
    path.resolve(root) !== root ||
    path.isAbsolute(name) ||
    path.win32.isAbsolute(name) ||
    name.includes("\\") ||
    path.posix.normalize(name) !== name ||
    name.split("/").includes("..")
  )
    throw new Error("classic generation input path is not canonical within root");
  const file = path.join(root, name);
  if (!file.startsWith(`${root}${path.sep}`))
    throw new Error("classic generation input escapes root");
  const { canonicalRegularFile } = await import("katana-render-validation/native-build/file-records");
  return canonicalRegularFile(file, "classic generation input");
}

export async function classicPhysicalMap(
  source: ClassicGenerationMappedSource,
  header: string,
  file: string,
) {
  const { parsedClassicGenerationMap } = await import("./runtime-classic-generation");
  const { SourceMapConsumer, SourceMapGenerator } = await import("source-map-js");
  const { Lines } = await import("./runtime-unused-source-map");
  const value = parsedClassicGenerationMap(source);
  const consumer = new SourceMapConsumer(value as unknown as import("source-map-js").RawSourceMap);
  const generator = new SourceMapGenerator({ file });
  const body = source.code.replace(/\r\n/g, "\n").trimEnd();
  const lines = new Lines(body);
  const offset = header.split("\n").length;
  for (const [index, name] of value.sources.entries()) {
    generator.setSourceContent(name, value.sourcesContent[index] ?? "");
  }
  consumer.eachMapping((item) => {
    try {
      lines.offset(item.generatedLine, item.generatedColumn);
    } catch {
      return;
    }
    if (item.source === null || item.originalLine === null || item.originalColumn === null) return;
    generator.addMapping({
      generated: { line: item.generatedLine + offset, column: item.generatedColumn },
      original: { line: item.originalLine, column: item.originalColumn },
      source: item.source,
      ...(item.name === null ? {} : { name: item.name }),
    });
  });
  return generator.toString();
}
