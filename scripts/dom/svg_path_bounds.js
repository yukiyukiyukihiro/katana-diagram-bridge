function katanaSerializedSvgPathBox(tag, offset) {
  return katanaOffsetBox(katanaSerializedPathDataBox(katanaAttrText(tag, "d")), offset);
}

function katanaSerializedPathDataBox(pathData) {
  return pathData ? katanaNonEmptySerializedPathDataBox(pathData) : null;
}

function katanaNonEmptySerializedPathDataBox(pathData) {
  return (
    katanaCurvedSerializedPathDataBox(pathData) ??
    katanaParsedSerializedPathDataBox(pathData) ??
    katanaNumberPairsBox(katanaSerializedSvgNumberList(pathData))
  );
}

function katanaCurvedSerializedPathDataBox(pathData) {
  return katanaIshikawaHeadPathBox(pathData);
}

function katanaIshikawaHeadPathBox(pathData) {
  const match = pathData.match(/^M 0 -?([\d.]+) L 0 ([\d.]+) Q ([\d.]+) 0 0 -?[\d.]+ Z$/);
  if (!match) {
    return null;
  }
  const halfHeight = Math.max(Number(match[1]), Number(match[2]));
  return [0, -halfHeight, Number(match[3]) / 2, halfHeight];
}

function katanaOffsetNumberListBox(value, offset) {
  return katanaOffsetBox(katanaNumberPairsBox(katanaSerializedSvgNumberList(value)), offset);
}

function katanaParsedSerializedPathDataBox(pathData) {
  const parser = katanaPathParser(pathData);
  while (parser.index < parser.tokens.length) {
    katanaReadPathCommand(parser);
  }
  return katanaNumberPairsBox(parser.points);
}

function katanaPathParser(pathData) {
  return {
    tokens: Array.from(String(pathData).matchAll(/[a-zA-Z]|-?(?:\d*\.)?\d+(?:e-?\d+)?/gi)).map(
      (it) => it[0],
    ),
    index: 0,
    command: "",
    x: 0,
    y: 0,
    startX: 0,
    startY: 0,
    curveType: null,
    curveControl: null,
    points: [],
  };
}

function katanaReadPathCommand(parser) {
  parser.command = katanaNextPathCommand(parser);
  const command = parser.command.toUpperCase();
  const relative = parser.command !== command;
  const reader = KATANA_PATH_COMMAND_READERS[command];
  if (reader) {
    reader(parser, relative);
    return;
  }
  parser.index += 1;
}

function katanaNextPathCommand(parser) {
  if (katanaIsPathCommand(parser.tokens[parser.index])) {
    return parser.tokens[parser.index++];
  }
  return parser.command;
}

function katanaIsPathCommand(token) {
  return /^[a-zA-Z]$/.test(String(token ?? ""));
}

const KATANA_PATH_COMMAND_READERS = {
  A: (parser, relative) => katanaReadPathArcs(parser, relative),
  C: (parser, relative) => katanaReadPathCubics(parser, relative, false),
  H: (parser, relative) => katanaReadPathHorizontalLines(parser, relative),
  L: (parser, relative) => katanaReadPathCoordinateGroups(parser, relative, 1),
  M: (parser, relative) => katanaReadPathMoves(parser, relative),
  Q: (parser, relative) => katanaReadPathQuadratics(parser, relative, false),
  S: (parser, relative) => katanaReadPathCubics(parser, relative, true),
  T: (parser, relative) => katanaReadPathQuadratics(parser, relative, true),
  V: (parser, relative) => katanaReadPathVerticalLines(parser, relative),
  Z: (parser) => katanaClosePath(parser),
};

function katanaReadPathQuadratics(parser, relative, smooth) {
  const numberCount = smooth ? 2 : 4;
  while (katanaCanReadPathNumbers(parser, numberCount)) {
    katanaReadPathQuadraticSegment(parser, relative, smooth);
  }
}

function katanaReadPathQuadraticSegment(parser, relative, smooth) {
  const origin = { x: parser.x, y: parser.y };
  const start = [origin.x, origin.y];
  const control = smooth
    ? katanaReflectedPathCurveControl(parser, start, "quadratic")
    : katanaReadPathPointFromOrigin(parser, relative, origin);
  const end = katanaReadPathPointFromOrigin(parser, relative, origin);
  katanaAddQuadraticBezierExtrema(parser.points, start, control, end);
  katanaSetPathPoint(parser, end);
  parser.curveType = "quadratic";
  parser.curveControl = control;
}

function katanaReadPathCubics(parser, relative, smooth) {
  const numberCount = smooth ? 4 : 6;
  while (katanaCanReadPathNumbers(parser, numberCount)) {
    katanaReadPathCubicSegment(parser, relative, smooth);
  }
}

function katanaReadPathCubicSegment(parser, relative, smooth) {
  const origin = { x: parser.x, y: parser.y };
  const start = [origin.x, origin.y];
  const first = smooth
    ? katanaReflectedPathCurveControl(parser, start, "cubic")
    : katanaReadPathPointFromOrigin(parser, relative, origin);
  const second = katanaReadPathPointFromOrigin(parser, relative, origin);
  const end = katanaReadPathPointFromOrigin(parser, relative, origin);
  katanaAddCubicBezierExtrema(parser.points, start, first, second, end);
  katanaSetPathPoint(parser, end);
  parser.curveType = "cubic";
  parser.curveControl = second;
}

function katanaReflectedPathCurveControl(parser, start, curveType) {
  if (parser.curveType !== curveType || !parser.curveControl) {
    return start;
  }
  return start.map((coordinate, axis) => 2 * coordinate - parser.curveControl[axis]);
}
