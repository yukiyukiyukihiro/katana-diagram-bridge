function katanaVisibleChildBoxes(node) {
  const children = node.children ?? [];
  return children.flatMap((child) => {
    if (KATANA_HIDDEN_LAYOUT_TAGS.has(child.localName) || katanaIsDisplayNone(child)) {
      return [];
    }
    const box = child.getBBox();
    if (!katanaHasArea(box) && !katanaHasDegenerateGeometry(child)) {
      return [];
    }
    return [katanaTransformChildBox(child, box)];
  });
}

function katanaIsDisplayNone(node) {
  const inlineDisplay = node?.style?.getPropertyValue?.("display") ?? node?.style?.display ?? "";
  const display = String(inlineDisplay || node?.getAttribute?.("display") || "")
    .trim()
    .toLowerCase();
  return display === "none";
}

function katanaHasDegenerateGeometry(node, positionedTextGroupDepth = 0) {
  if (!node || KATANA_HIDDEN_LAYOUT_TAGS.has(node.localName) || katanaIsDisplayNone(node)) {
    return false;
  }
  if (["text", "tspan"].includes(node.localName)) {
    // Chromeの空文字点は自身または1段のg経由まで親bboxへ伝播する。
    return (
      katanaLayoutTextContent(node).trim().length > 0 ||
      (positionedTextGroupDepth <= 1 && katanaHasPositionedSvgText(node))
    );
  }
  if (node.localName === "line") {
    return true;
  }
  if (node.localName === "path" && String(node.getAttribute?.("d") ?? "").trim()) {
    return true;
  }
  const nextPositionedTextGroupDepth =
    node.localName === "g" ? positionedTextGroupDepth + 1 : positionedTextGroupDepth;
  return (node.children ?? []).some((child) =>
    katanaHasDegenerateGeometry(child, nextPositionedTextGroupDepth),
  );
}

function katanaMeasuredBox(node) {
  if (KATANA_HIDDEN_LAYOUT_TAGS.has(node.localName)) {
    return katanaBox(0, 0, 0, 0);
  }
  return katanaVisibleMeasuredBox(node);
}

function katanaVisibleMeasuredBox(node) {
  return (
    katanaExplicitMeasuredBox(node) ??
    katanaDirectShapeBox(node) ??
    katanaChildTextMeasuredBox(node)
  );
}

function katanaExplicitMeasuredBox(node) {
  if (katanaIsRoundSvgShape(node)) {
    return null;
  }
  const attrs = katanaBoxAttributes(node);
  if ([attrs.width > 0, attrs.height > 0].includes(true)) {
    return katanaBox(attrs.x, attrs.y, attrs.width, attrs.height);
  }
  return null;
}

function katanaBoxAttributes(node) {
  return {
    x: katanaNumberAttrOrDefault(node, "x", 0),
    y: katanaNumberAttrOrDefault(node, "y", 0),
    width: katanaNumberAttrOrDefault(node, "width", 0),
    height: katanaNumberAttrOrDefault(node, "height", 0),
  };
}

function katanaDirectShapeBox(node) {
  return katanaLineBox(node) ?? katanaCircleBox(node);
}

function katanaChildTextMeasuredBox(node) {
  const childBox = katanaUnionBox(katanaVisibleChildBoxes(node));
  const text = katanaMeasuredNodeText(node, childBox);
  return katanaBox(
    0,
    0,
    katanaMeasuredTextWidth(text, childBox),
    katanaMeasuredTextHeight(text, childBox),
  );
}

function katanaMeasuredNodeText(node, childBox) {
  return katanaOwnText(node) || katanaFallbackLayoutText(node, childBox);
}

function katanaFallbackLayoutText(node, childBox) {
  return childBox.width === 0 ? katanaLayoutTextContent(node) : "";
}

function katanaMeasuredTextWidth(text, childBox) {
  return Math.max(16, katanaTextWidthFallback(text), childBox.width);
}

function katanaMeasuredTextHeight(text, childBox) {
  return Math.max(24, katanaTextHeightFallback(text), childBox.height);
}

function katanaTextWidthFallback(text) {
  return text.length === 0 ? 0 : Math.max(16, katanaTextWidth(text));
}

function katanaTextHeightFallback(text) {
  return text.length === 0 ? 0 : 24;
}
