KatanaNode.prototype.getComputedTextLength = function getComputedTextLength() {
  let width;
  if (
    this.localName === "text" ||
    (this.localName === "tspan" &&
      !katanaIsMermaidClassDiagram() &&
      katanaMermaidNativeAdvanceRuntime() &&
      (!katanaIsBlockDiagram() || katanaCanMergeNativeTextOwners(this)))
  ) {
    const lines = katanaTextLines(this);
    width = Math.max(1, ...lines.map((line) => katanaTextLineWidth(this, line.text, line.parts)));
  } else {
    width = Math.max(1, katanaTextNodeWidth(this, katanaTextContent(this)));
  }
  return katanaNativeSvgComputedLength(this, width);
};

function katanaNativeSvgComputedLength(node, width) {
  if (node?.namespaceURI !== "http://www.w3.org/2000/svg" || !katanaMermaidNativeAdvanceRuntime()) {
    return width;
  }
  const resolved = katanaResolvedNodeTextFont(node);
  return resolved.nativeAdvanceEligible && resolved.size !== 0 ? katanaSvgAdvance(width) : width;
}

function katanaNativeSvgRunMetrics(node, text, font) {
  if (
    node?.namespaceURI !== "http://www.w3.org/2000/svg" ||
    !katanaDiagramNativeTextWidthRuntime() ||
    typeof globalThis.__katanaMeasureSvgTextMetrics !== "function"
  )
    return null;
  const resolved = font ?? katanaResolvedNodeTextFont(node);
  if (!resolved.nativeAdvanceEligible || resolved.size === 0) return null;
  const measured = globalThis.__katanaMeasureSvgTextMetrics(
    String(text),
    resolved.family,
    resolved.size,
    resolved.weight,
    resolved.italic,
  );
  const valid =
    measured &&
    [measured.advance, measured.ascent, measured.descent].every(Number.isFinite) &&
    (!Object.hasOwn(measured, "layoutAscent") ||
      (Number.isFinite(measured.layoutAscent) && measured.layoutAscent >= 0)) &&
    measured.advance >= 0 &&
    measured.ascent + measured.descent >= 0 &&
    (String(text).length === 0 || measured.ascent + measured.descent > 0);
  if (!valid) throw new Error("native SVG font metrics are invalid");
  const ink = [measured.inkLeft, measured.inkTop, measured.inkRight, measured.inkBottom];
  if (
    ink.some((value) => value !== undefined) &&
    (!ink.every(Number.isFinite) || ink[0] > ink[2] || ink[1] > ink[3])
  )
    throw new Error("native SVG glyph bounds are invalid");
  return measured;
}

function katanaSvgRawMetricCell(metrics, x, y, anchor, font) {
  // 字形が行領域や送り幅からはみ出す部分も、同じshape結果の境界として含める。
  const advance = katanaSvgAdvance(metrics.advance);
  const left = Math.min(0, metrics.inkLeft ?? 0);
  const right = Math.max(advance, metrics.inkRight ?? 0);
  const baselineOffset = katanaSvgDominantBaselineOffset(font);
  const hasLayoutAscent = Object.hasOwn(metrics, "layoutAscent");
  const layoutAscent = hasLayoutAscent ? metrics.layoutAscent : Math.round(metrics.ascent);
  if (!Number.isFinite(layoutAscent) || layoutAscent < 0) {
    throw new Error("native SVG layout ascent is invalid");
  }
  const top = Math.min(-layoutAscent, metrics.inkTop ?? 0);
  const bottom = Math.max(Math.round(metrics.descent), metrics.inkBottom ?? 0);
  return katanaBox(
    katanaAnchoredTextLeft(anchor, x, advance) + left,
    y + baselineOffset + top,
    right - left,
    bottom - top,
  );
}

function katanaSvgDominantBaselineOffset(font) {
  if (font?.dominantBaseline !== "middle" || font.size === 0) return 0;
  /* WHY: SVG 1.1のmiddle baselineをx-height中央へ置き、他の値には補正しない。
   * 仕様: https://www.w3.org/TR/SVG11/text.html#DominantBaselineProperty
   */
  const measure = globalThis.__katanaMeasureSvgFontXHeight;
  if (typeof measure !== "function") throw new Error("SVG font x-height bridge unavailable");
  const xHeight = measure(font.family, font.size, font.weight, font.italic);
  if (xHeight === undefined) return font.size * 0.25;
  if (!Number.isFinite(xHeight) || xHeight <= 0) {
    throw new Error("SVG font x-height metric is invalid");
  }
  return xHeight / 2;
}

function katanaSvgAdvance(value) {
  return Math.ceil(value * 64) / 64;
}

function katanaRunLayoutAdvance(run, width = run.width) {
  return run.svgMetrics ? katanaSvgAdvance(width) : width;
}

function katanaSvgRawPositionedRunCell(run, anchorOffset) {
  return katanaSvgRawMetricCell(run.svgMetrics, run.x + anchorOffset, run.y, "start", run.font);
}
