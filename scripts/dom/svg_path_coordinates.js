function katanaReadPathMoves(parser, relative) {
  let firstMove = true;
  while (katanaCanReadPathNumbers(parser, 2)) {
    katanaSetPathPoint(parser, katanaReadPathPoint(parser, relative));
    if (firstMove) {
      parser.startX = parser.x;
      parser.startY = parser.y;
      parser.command = relative ? "l" : "L";
      firstMove = false;
    }
  }
}

function katanaReadPathCoordinateGroups(parser, relative, pointCount) {
  const numberCount = pointCount * 2;
  KATANA_PATH_COORDINATE_GROUP_READERS[Number(katanaCanReadPathNumbers(parser, numberCount))](
    parser,
    relative,
    pointCount,
    numberCount,
  );
}

function katanaReadPathPointGroup(parser, relative, pointCount) {
  const origin = { x: parser.x, y: parser.y };
  Array.from({ length: pointCount })
    .map(() => katanaReadPathPointFromOrigin(parser, relative, origin))
    .forEach((point) => {
      katanaSetPathPoint(parser, point);
    });
}

function katanaReadPathPointFromOrigin(parser, relative, origin) {
  const x = katanaReadPathNumber(parser);
  const y = katanaReadPathNumber(parser);
  return relative ? [origin.x + x, origin.y + y] : [x, y];
}

const KATANA_PATH_COORDINATE_GROUP_READERS = [
  () => {},
  (parser, relative, pointCount, numberCount) => {
    katanaReadPathPointGroup(parser, relative, pointCount);
    katanaReadPathCoordinateGroups(parser, relative, numberCount / 2);
  },
];

function katanaReadPathHorizontalLines(parser, relative) {
  while (katanaCanReadPathNumbers(parser, 1)) {
    katanaSetPathPoint(parser, [
      katanaPathCoordinate(parser, katanaReadPathNumber(parser), relative, "x"),
      parser.y,
    ]);
  }
}

function katanaReadPathVerticalLines(parser, relative) {
  while (katanaCanReadPathNumbers(parser, 1)) {
    katanaSetPathPoint(parser, [
      parser.x,
      katanaPathCoordinate(parser, katanaReadPathNumber(parser), relative, "y"),
    ]);
  }
}

function katanaReadPathArcs(parser, relative) {
  while (katanaCanReadPathNumbers(parser, 7)) {
    const start = [parser.x, parser.y];
    const radius = [Math.abs(katanaReadPathNumber(parser)), Math.abs(katanaReadPathNumber(parser))];
    const rotation = katanaReadPathNumber(parser);
    katanaReadPathNumber(parser);
    const sweep = katanaReadPathNumber(parser);
    const end = katanaReadPathPoint(parser, relative);
    katanaSetPathPoint(parser, end);
    katanaAddAxisAlignedArcExtremum(parser, start, end, radius, rotation, sweep);
  }
}

function katanaAddAxisAlignedArcExtremum(parser, start, end, radius, rotation, sweep) {
  const deltaX = end[0] - start[0];
  const deltaY = end[1] - start[1];
  if (rotation === 0 && deltaY === 0 && Math.abs(deltaX) === radius[0] * 2) {
    const direction = Math.sign(deltaX) * (sweep === 0 ? 1 : -1);
    parser.points.push((start[0] + end[0]) / 2, start[1] + direction * radius[1]);
    return;
  }
  if (rotation === 0 && deltaX === 0 && Math.abs(deltaY) === radius[1] * 2) {
    const direction = Math.sign(deltaY) * (sweep === 0 ? -1 : 1);
    parser.points.push(start[0] + direction * radius[0], (start[1] + end[1]) / 2);
  }
}

function katanaClosePath(parser) {
  katanaSetPathPoint(parser, [parser.startX, parser.startY]);
}

function katanaReadPathPoint(parser, relative) {
  return [
    katanaPathCoordinate(parser, katanaReadPathNumber(parser), relative, "x"),
    katanaPathCoordinate(parser, katanaReadPathNumber(parser), relative, "y"),
  ];
}

function katanaPathCoordinate(parser, value, relative, axis) {
  return relative ? parser[axis] + value : value;
}

function katanaSetPathPoint(parser, point) {
  parser.x = point[0];
  parser.y = point[1];
  parser.points.push(point[0], point[1]);
  parser.curveType = null;
  parser.curveControl = null;
}

function katanaCanReadPathNumbers(parser, count) {
  const nextTokens = parser.tokens.slice(parser.index, parser.index + count);
  return nextTokens.length === count && nextTokens.every((token) => !katanaIsPathCommand(token));
}

function katanaReadPathNumber(parser) {
  return Number(parser.tokens[parser.index++]);
}

function katanaSerializedSvgNumberList(value) {
  return Array.from(String(value).matchAll(/-?(?:\d*\.)?\d+(?:e-?\d+)?/gi)).map((it) =>
    Number(it[0]),
  );
}

function katanaNumberPairsBox(numbers) {
  if (numbers.length < 2) {
    return null;
  }
  const xValues = numbers.filter((_value, index) => index % 2 === 0);
  const yValues = numbers.filter((_value, index) => index % 2 === 1);
  return [Math.min(...xValues), Math.min(...yValues), Math.max(...xValues), Math.max(...yValues)];
}
