import type { RuntimeDefinitionProvenance, RuntimeFragmentInput } from "./runtime-source-provenance";
import type { RawUnusedSource } from "./runtime-unused-origin";

export interface OriginFrame {
  input: RuntimeFragmentInput;
  start: number;
  end: number;
}

export interface NormalizedFrame {
  start: number;
  end: number;
  assembledStart: number;
}

export function transformedSource(input: RuntimeFragmentInput, raw: string): string {
  let end = 0;
  const parts: string[] = [];
  for (const removed of input.transformRemovals) {
    if (removed.start < end || removed.end < removed.start || removed.end > raw.length)
      throw new Error("invalid transform removal");
    parts.push(raw.slice(end, removed.start));
    end = removed.end;
  }
  parts.push(raw.slice(end));
  return parts.join("");
}

export function buildInputFrames(
  provenance: RuntimeDefinitionProvenance,
  raw: ReadonlyMap<string, RawUnusedSource>,
  assembled: string,
): OriginFrame[] {
  const labels = provenance.generatedSpans.filter((span) => span.kind === "label");
  if (labels.length !== provenance.rawInputs.length) throw new Error("missing input frame");
  let previousEnd = 0;
  return provenance.rawInputs.map((input, index) => {
    const label = labels[index];
    const source = raw.get(input.sourcePath);
    if (
      !label ||
      !source ||
      input.occurrence !== index ||
      source.sha256 !== input.sourceSha256 ||
      source.code.length !== input.rawLength
    )
      throw new Error("missing/changed physical source");
    const prefix = `/* ${input.label} */\n`;
    if (assembled.slice(label.start, label.end) !== prefix)
      throw new Error("changed input label");
    const content = transformedSource(input, source.code);
    const end = label.end + content.length;
    if (label.start < previousEnd || label.end < label.start)
      throw new Error("ambiguous input frames");
    previousEnd = end;
    if (assembled.slice(label.end, end) !== content)
      throw new Error("changed assembled input");
    return { input, start: label.end, end };
  });
}

export function buildNormalizedFrames(
  provenance: RuntimeDefinitionProvenance,
  assembled: string,
  code: string,
): NormalizedFrame[] {
  const frames: NormalizedFrame[] = [];
  const parts: string[] = [];
  let assembledOffset = 0;
  let normalizedOffset = 0;
  for (const removed of [...provenance.duplicateRemovals].sort(
    (a, b) => a.start - b.start,
  )) {
    if (
      !Number.isInteger(removed.start) ||
      !Number.isInteger(removed.end) ||
      removed.start < assembledOffset ||
      removed.end < removed.start ||
      removed.end > assembled.length
    )
      throw new Error("invalid normalization removal");
    const retained = assembled.slice(assembledOffset, removed.start);
    frames.push({
      start: normalizedOffset,
      end: normalizedOffset + retained.length,
      assembledStart: assembledOffset,
    });
    parts.push(retained, "\n");
    normalizedOffset += retained.length + 1;
    assembledOffset = removed.end;
  }
  const retained = assembled.slice(assembledOffset);
  frames.push({
    start: normalizedOffset,
    end: normalizedOffset + retained.length,
    assembledStart: assembledOffset,
  });
  parts.push(retained);
  if (parts.join("") !== code) throw new Error("changed normalization code/ranges");
  return frames;
}
