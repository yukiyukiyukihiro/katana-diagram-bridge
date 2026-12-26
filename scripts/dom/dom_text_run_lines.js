function katanaOrderedTextLines(node) {
  const context = katanaTextFontContext(node);
  const presence = new WeakMap();
  katanaTextRunPresence(node, presence);
  const state = { lines: [], current: null, pending: null, x: 0, y: 0, css: context.css, presence };
  katanaVisitTextRuns(node, state, context.inherited);
  katanaFlushOrderedTextRun(state);
  return state.lines.filter((line) => line.text);
}

function katanaTextRunChild(child) {
  return (
    child.nodeType === 3 ||
    (child.nodeType === 1 && !KATANA_HIDDEN_LAYOUT_TAGS.has(child.localName))
  );
}

function katanaTextRunPresence(node, presence) {
  let rendered = katanaOwnText(node).length > 0;
  for (const child of node.childNodes ?? []) {
    if (katanaTextRunChild(child)) rendered = katanaTextRunPresence(child, presence) || rendered;
  }
  presence.set(node, rendered);
  return rendered;
}

function katanaVisitTextRuns(node, state, inherited) {
  if (!state.presence.get(node)) return;
  const font = katanaResolveTextFont(node, inherited, state.css);
  if (["text", "tspan"].includes(node.localName)) katanaPositionTextRuns(node, state, font);
  const own = katanaOwnText(node);
  if (own) katanaAppendOrderedTextRun(node, own, font, state);
  for (const child of node.childNodes ?? []) {
    if (katanaTextRunChild(child)) katanaVisitTextRuns(child, state, font);
  }
}

function katanaPositionTextRuns(node, state, font) {
  const x = katanaRunTextPosition(node, "x", font);
  const y = katanaRunTextPosition(node, "y", font);
  const dx = katanaRunTextPosition(node, "dx", font);
  const dy = katanaRunTextPosition(node, "dy", font);
  if ([x, y, dx, dy].some((value) => value !== null)) katanaFlushOrderedTextRun(state);
  const nextX = Math.fround((x ?? state.x) + (dx ?? 0));
  const nextY = Math.fround((y ?? state.y) + (dy ?? 0));
  if (!Number.isFinite(nextX) || !Number.isFinite(nextY))
    throw new RangeError("SVG text position overflow");
  state.x = nextX;
  state.y = nextY;
  if (!state.current || x !== null || y !== null || (dy ?? 0) !== 0) {
    state.current = { node, text: "", parts: [], x: state.x, y: state.y, anchor: font.anchor };
    state.lines.push(state.current);
  }
}

function katanaRunTextPosition(node, name, font) {
  const value = String(node.getAttribute?.(name) ?? "").trim();
  const match = value.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?)(px|em)?$/i);
  if (!match) return null;
  const valueInUnits = Math.fround(Number(match[1]));
  const scale = match[2]?.toLowerCase() === "em" ? Math.fround(font.size) : 1;
  const pixels = Math.fround(valueInUnits * scale);
  return Number.isFinite(pixels) ? pixels : null;
}

function katanaSameTextRunFont(left, right) {
  const keys = ["family", "size", "weight", "italic", "dominantBaseline"];
  if (katanaMermaidNativeAdvanceRuntime()) {
    keys.push(
      "letterSpacing",
      "fontFeatureSettings",
      "fontVariationSettings",
      "nativeAdvanceEligible",
    );
  }
  return keys.every((key) => left[key] === right[key]);
}

function katanaAppendOrderedTextRun(node, text, font, state) {
  const owner = node.nodeType === 3 ? node.parentNode : node;
  const c4Row = katanaC4FragmentRow(owner, font, state);
  const lastFragment = state.pending?.fragments.at(-1);
  let nativeWordBoundary = false;
  if (
    state.pending &&
    lastFragment?.node !== owner &&
    katanaIsMermaidClassDiagram() &&
    state.pending.svgNativeEligible &&
    font.nativeAdvanceEligible === true &&
    katanaCanMergeNativeTextOwners(state.pending) &&
    katanaCanMergeNativeTextOwners(owner) &&
    (/^\s/u.test(text) || /\s$/u.test(lastFragment.texts.join("")))
  )
    nativeWordBoundary = true;
  if (nativeWordBoundary) katanaFlushOrderedTextRun(state);
  if (
    state.pending &&
    (!katanaSameTextRunFont(state.pending.font, font) ||
      ((!katanaCanMergeNativeTextOwners(state.pending.node) ||
        !katanaCanMergeNativeTextOwners(owner)) &&
        state.pending.node !== owner &&
        !(c4Row && state.pending.c4Row === c4Row)))
  )
    katanaFlushOrderedTextRun(state);
  state.pending ??= { node: owner, texts: [], fragments: [], font, svgNativeEligible: true, c4Row };
  state.pending.svgNativeEligible &&= font.nativeAdvanceEligible === true;
  state.pending.texts.push(text);
  const last = state.pending.fragments.at(-1);
  if (last?.node === owner) last.texts.push(text);
  else state.pending.fragments.push({ node: owner, texts: [text] });
}

/* WHY: 同じfontと位置chunkの文字を一度に測り、DOM境界だけでkerningを失わせない。 */
function katanaFlushOrderedTextRun(state) {
  const pending = state.pending;
  if (!pending) return;
  const text = pending.texts.join("");
  const runs = katanaMeasuredPendingTextRuns(pending, text);
  for (const run of runs) katanaAppendMeasuredTextRun(run, pending.font, state);
  state.pending = null;
}
