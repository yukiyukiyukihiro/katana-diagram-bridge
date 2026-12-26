import type { RuntimeDefinitionProvenance } from "./runtime-source-provenance";
import type { Lines, Link } from "./runtime-unused-source-map";
import type { NormalizedFrame, OriginFrame } from "./runtime-unused-origin-frames";
import type {
  RawUnusedSource,
  UnusedDiagnostic,
  UnusedRawOrigin,
  UnusedStage,
} from "./runtime-unused-origin";

export function indexAssemblyOrigins(
  assembly: ReadonlyMap<number, Link | null>,
  generatedSpans: RuntimeDefinitionProvenance["generatedSpans"],
  frames: readonly OriginFrame[],
  raw: ReadonlyMap<string, RawUnusedSource>,
  assembled: string,
): Map<number, Link & { occurrence: number }> {
  const result = new Map<number, Link & { occurrence: number }>();
  let frameIndex = 0;
  let generatedIndex = 0;
  const generated = [...generatedSpans].sort((a, b) => a.start - b.start);
  for (const [at, link] of assembly) {
    while (generated[generatedIndex] && at >= (generated[generatedIndex]?.end ?? 0))
      generatedIndex++;
    const span = generated[generatedIndex];
    if (span && at >= span.start && at < span.end) continue;
    while (frames[frameIndex] && at >= (frames[frameIndex]?.end ?? 0)) frameIndex++;
    const frame = frames[frameIndex];
    const point = retainedAssemblyPoint(at, link, frame, raw, assembled);
    if (point) result.set(at, point);
  }
  return result;
}

function retainedAssemblyPoint(
  at: number,
  link: Link | null,
  frame: OriginFrame | undefined,
  raw: ReadonlyMap<string, RawUnusedSource>,
  assembled: string,
): (Link & { occurrence: number }) | null {
  if (!frame || !link || at < frame.start || frame.input.sourcePath !== link.source) return null;
  if (
    frame.input.transformRemovals.some(
      (range) => link.offset >= range.start && link.offset < range.end,
    )
  )
    return null;
  let expectedRaw = at - frame.start;
  for (const removed of frame.input.transformRemovals)
    if (expectedRaw >= removed.start) expectedRaw += removed.end - removed.start;
  if (link.offset !== expectedRaw) return null;
  if (raw.get(link.source)?.code[link.offset] !== assembled[at]) return null;
  return { ...link, occurrence: frame.input.occurrence };
}

export function mapPoint(
  offset: number,
  stage: UnusedStage,
  normalization: ReadonlyMap<number, Link | null>,
  assemblyOrigins: ReadonlyMap<number, Link & { occurrence: number }>,
  normalizedFrames: readonly NormalizedFrame[],
  provenance: RuntimeDefinitionProvenance,
  lines: Record<UnusedStage, Lines>,
  raw: ReadonlyMap<string, RawUnusedSource>,
): Link & { occurrence: number } {
  let assembled = offset;
  if (stage === "normalized") {
    const link = normalization.get(offset);
    if (link?.source !== "@runtime/assembled") throw new Error("unmapped normalization position");
    const frame = normalizedFrames.find((part) => offset >= part.start && offset < part.end);
    if (!frame || link.offset !== frame.assembledStart + offset - frame.start)
      throw new Error("changed/virtual normalization mapping");
    assembled = link.offset;
    if (
      provenance.duplicateRemovals.some(
        (range) => assembled >= range.start && assembled < range.end,
      )
    )
      throw new Error("normalizer removed/virtual replacement");
  }
  const point = assemblyOrigins.get(assembled);
  if (!point) throw new Error("generated/virtual/transformed-out/unmapped position");
  if (raw.get(point.source)?.code[point.offset] !== lines[stage].code[offset])
    throw new Error("map/raw character mismatch");
  return point;
}

export function resolveUnusedSpan(
  lines: Lines,
  diagnostic: UnusedDiagnostic,
  point: (offset: number) => Link & { occurrence: number },
  raw: ReadonlyMap<string, RawUnusedSource>,
): UnusedRawOrigin {
  const start = lines.biome(diagnostic.location.start.line, diagnostic.location.start.column);
  const end = lines.biome(diagnostic.location.end.line, diagnostic.location.end.column);
  if (end <= start) throw new Error("invalid diagnostic span");
  const first = point(start);
  for (let offset = start; offset < end; offset++) {
    const current = point(offset);
    if (
      current.source !== first.source ||
      current.occurrence !== first.occurrence ||
      current.offset !== first.offset + offset - start
    )
      throw new Error("discontinuous/ambiguous diagnostic span");
  }
  const source = raw.get(first.source);
  if (!source) throw new Error("missing raw source");
  return {
    sourcePath: first.source,
    sourceSha256: source.sha256,
    occurrence: first.occurrence,
    start: first.offset,
    end: first.offset + end - start,
  };
}
