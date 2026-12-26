function katanaAnchoredTextNodeBox(node, text, x, y, parts) {
  const isSvgText = node?.namespaceURI === "http://www.w3.org/2000/svg";
  const font = isSvgText ? katanaResolvedNodeTextFont(node) : null;
  if (
    !parts?.length &&
    isSvgText &&
    katanaDiagramNativeTextWidthRuntime() &&
    typeof globalThis.__katanaMeasureSvgTextMetrics === "function"
  ) {
    const metrics = katanaNativeSvgRunMetrics(node, text, font);
    if (metrics !== null) {
      return katanaSvgRawMetricCell(metrics, x, y, katanaTextAnchor(node), font);
    }
  }
  const width = Math.max(1, katanaTextLineWidth(node, text, parts));
  const height = katanaLineHeight(node);
  const baselineOffset = font ? katanaSvgDominantBaselineOffset(font) : 0;
  return katanaBox(
    katanaAnchoredTextLeft(katanaTextAnchor(node), x, width),
    y + baselineOffset - height * katanaTextBoxBaselineRatio(),
    width,
    height,
  );
}

function katanaTextLineWidth(node, text, parts) {
  const runs = parts?.length ? parts : [{ node, text }];
  return runs
    .map((run) => {
      const width = run.width ?? katanaTextNodeWidth(run.node ?? node, run.text, run.font);
      return katanaRunLayoutAdvance(run, width);
    })
    .reduce((sum, width) => sum + width, 0);
}

function katanaAnchoredTextLeft(anchor, x, width) {
  return (KATANA_TEXT_ANCHORS[anchor] ?? KATANA_TEXT_ANCHORS.start)(x, width);
}

const KATANA_TEXT_ANCHORS = {
  end: (x, width) => x - width,
  middle: (x, width) => x - width / 2,
  start: (x) => x,
};

function katanaTextAnchor(node) {
  return String(katanaTextAnchorValues(node).find(Boolean) ?? "start");
}

function katanaTextAnchorValues(node) {
  return [
    node.getAttribute?.("text-anchor"),
    node.style?.getPropertyValue?.("text-anchor"),
    katanaCssComputedStyleValue(node, "text-anchor"),
    node.parentNode?.getAttribute?.("text-anchor"),
    katanaCssComputedStyleValue(node.parentNode, "text-anchor"),
  ];
}

function katanaLineHeight(node) {
  const fontSize = Number(String(katanaLineHeightFontSize(node)).replace("px", ""));
  const resolvedFontSize = katanaFiniteFontSize(fontSize);
  return (
    katanaExplicitHtmlLineHeight(node, resolvedFontSize) ??
    katanaDrawioInheritedHtmlLineHeight(node, resolvedFontSize) ??
    katanaBrowserTextBoxHeight(resolvedFontSize)
  );
}

function katanaExplicitHtmlLineHeight(node, fontSize) {
  if (node?.namespaceURI !== KATANA_HTML_NAMESPACE) {
    return null;
  }
  const raw = String(node.style?.getPropertyValue?.("line-height") ?? "").trim();
  const match = raw.match(/^(-?\d+(?:\.\d+)?)(px)?$/);
  if (!match) {
    return null;
  }
  const value = Number(match[1]);
  return match[2] === "px" ? value : value * fontSize;
}

function katanaDrawioInheritedHtmlLineHeight(node, fontSize) {
  if (globalThis.__katanaDrawioRequest === undefined || !katanaDrawioLabelInForeignObject(node))
    return null;
  for (
    let current = node.parentNode;
    current?.namespaceURI === KATANA_HTML_NAMESPACE;
    current = current.parentNode
  ) {
    const raw = String(current.style?.getPropertyValue?.("line-height") ?? "").trim();
    if (!raw || raw === "inherit" || raw === "unset") continue;
    return katanaExplicitHtmlLineHeight(current, fontSize);
  }
  return null;
}

function katanaBrowserTextBoxHeight(fontSize) {
  const measured = KATANA_TEXT_BOX_HEIGHTS[String(fontSize)];
  if (measured) {
    return measured;
  }
  return Math.max(12, Math.ceil(fontSize * 1.15));
}

const KATANA_TEXT_BOX_HEIGHTS = {
  10: 11,
  10.5: 12.250732421875,
  11: 12.25,
  12: 14,
  14: 16,
  16: 19,
  18: 21,
  20: 23,
};

function katanaLineHeightFontSize(node) {
  return String(katanaInheritedFontSize(node));
}

function katanaInheritedFontSize(node) {
  return katanaResolvedNodeTextFontSize(node);
}

function katanaFiniteFontSize(fontSize) {
  if (Number.isFinite(fontSize)) {
    return fontSize;
  }
  return 16;
}
