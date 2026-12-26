function katanaTextNodeWidth(node, text, font) {
  const svgMetrics = katanaNativeSvgRunMetrics(node, text, font);
  if (svgMetrics !== null) return svgMetrics.advance;
  const nativeWidth = katanaNativeTextWidth(node, text, font);
  if (nativeWidth !== null) {
    return nativeWidth;
  }
  if (katanaIsC4Diagram()) {
    return katanaC4TextWidth(node, text);
  }
  return katanaTextWidth(text) * katanaTextWidthScale(node);
}

function katanaNativeTextWidth(node, text, font) {
  if (
    typeof globalThis.__katanaMeasureText !== "function" ||
    !katanaDiagramNativeTextWidthRuntime()
  ) {
    return null;
  }
  const resolved = font ?? katanaResolvedNodeTextFont(node);
  if (!katanaIsMermaidClassDiagram() && !resolved.nativeAdvanceEligible) {
    return null;
  }
  const measured = Number(
    globalThis.__katanaMeasureText(
      String(text),
      resolved.family,
      resolved.size,
      resolved.weight,
      resolved.italic,
    ),
  );
  return Number.isFinite(measured) && measured >= 0 ? measured : null;
}

function katanaMermaidNativeAdvanceRuntime() {
  const type = globalThis.__katanaMermaidDiagramType;
  return (
    typeof type === "string" &&
    type.length > 0 &&
    globalThis.__katanaDrawioRequest === undefined &&
    type !== "zenuml"
  );
}

function katanaDiagramNativeTextWidthRuntime() {
  return katanaMermaidNativeAdvanceRuntime() || globalThis.__katanaDrawioRequest !== undefined;
}

function katanaC4TextWidth(node, text) {
  const chars = Array.from(katanaMeasuredTextValue(text));
  const bold = katanaHasBoldTextWeight(node);
  const asciiScale = bold ? KATANA_C4_BOLD_ASCII_WIDTH_SCALE : KATANA_C4_NORMAL_ASCII_WIDTH_SCALE;
  const width = chars.reduce(
    (total, char) =>
      total + katanaC4CharacterWidth(char) * (katanaIsWideTextChar(char) ? 1 : asciiScale),
    0,
  );
  return (width + katanaC4TextKerningWidth(chars)) * katanaTextWidthScale(node);
}

function katanaC4CharacterWidth(char) {
  if (katanaIsWideTextChar(char)) {
    return katanaCharacterWidth(char);
  }
  if (char.charCodeAt(0) === 160) {
    return KATANA_CANVAS_ASCII_TEXT_WIDTHS[" "];
  }
  return (
    KATANA_CANVAS_ASCII_TEXT_WIDTHS[char] ??
    KATANA_C4_CANVAS_EXTRA_ASCII_TEXT_WIDTHS[char] ??
    katanaAsciiCharacterWidth(char)
  );
}

function katanaC4TextKerningWidth(chars) {
  return chars
    .slice(0, -1)
    .map((char, index) => katanaC4KerningPairWidth(char, chars[index + 1]))
    .reduce((width, pairWidth) => width + pairWidth, 0);
}

function katanaC4KerningPairWidth(left, right) {
  if ([left, right].every(katanaIsWideTextChar)) {
    return KATANA_C4_WIDE_KERNING_PAIRS[`${left}${right}`] ?? 0;
  }
  return 0;
}

const KATANA_C4_WIDE_KERNING_PAIRS = {
  ナル: -0.796875,
  タベ: -0.46875,
  ベー: -0.625,
  ース: -1.783482142857143,
  スキ: -0.46875,
};

const KATANA_C4_NORMAL_ASCII_WIDTH_SCALE = 1;
const KATANA_C4_BOLD_ASCII_WIDTH_SCALE = 1.0848594580154938;

function katanaTextWidthScale(node) {
  const fontSize =
    katanaFiniteFontSize(Number(String(katanaLineHeightFontSize(node)).replace("px", ""))) / 16;
  return fontSize * katanaTextWeightScale(node);
}

function katanaTextBoxBaselineRatio() {
  if (katanaIsC4Diagram()) {
    return 0.8125;
  }
  return KATANA_TEXT_BOX_BASELINE_RATIOS[Number(katanaIsRequirementDiagram())]();
}

function katanaTextWeightScale(node) {
  return KATANA_TEXT_WEIGHT_SCALES[
    Number([katanaIsRequirementDiagram(), katanaHasBoldTextWeight(node)].every(Boolean))
  ]();
}

function katanaHasBoldTextWeight(node) {
  const descendantValue = katanaDescendantExplicitTextWeight(node);
  const inheritedValue = katanaTextWeightValues(node).find(katanaHasTextWeightValue);
  return katanaIsBoldTextWeight(descendantValue ?? inheritedValue);
}

function katanaDescendantExplicitTextWeight(node) {
  return (node?.children ?? [])
    .map((child) => katanaExplicitTextWeight(child) ?? katanaDescendantExplicitTextWeight(child))
    .find(katanaHasTextWeightValue);
}

function katanaExplicitTextWeight(node) {
  return [node?.style?.getPropertyValue?.("font-weight"), node?.getAttribute?.("font-weight")].find(
    katanaHasTextWeightValue,
  );
}

function katanaHasTextWeightValue(value) {
  return String(value ?? "").trim() !== "";
}

function katanaTextWeightValues(node) {
  if (!node) {
    return [];
  }
  return [
    node.style?.getPropertyValue?.("font-weight"),
    katanaCssComputedStyleValue(node, "font-weight"),
    node.getAttribute?.("font-weight"),
  ].concat(katanaTextWeightValues(node.parentNode));
}

function katanaIsBoldTextWeight(value) {
  const normalized = String(value ?? "")
    .trim()
    .toLowerCase();
  return normalized === "bold" || normalized === "bolder" || Number(normalized) >= 600;
}
