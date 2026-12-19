"""Read UGS OFR-389 tables and digitize the vector gamma-ray traces on plates 14–16."""
import argparse
import json
import re
from pathlib import Path

from pypdf import PdfReader
from pypdf.generic import ContentStream


# Left/right GR axis, API range, and the top of the trace as shown on each plate.
# The vertical scale is 7.2 PDF points per foot on all three plates.
WELLS = {
    'ic3': (range(21, 27), 116, 366.245, 406.245, 0, 320, 1682.7, 258),
    'ic5a': (range(27, 34), 117, 348.806, 388.806, 0, 225, 1548.8, 167),
    'ic9a': (range(34, 38), 118, 322.311, 362.311, 40, 260, 1553.688, 150),
}


def tabulate_k(reader, pages):
    detections = {}
    for number in pages:
        for line in reader.pages[number - 1].extract_text(extraction_mode='layout').splitlines():
            if not re.fullmatch(r'\s*(?:\d+\.\d+\s+-?\d+\.\d+\s*)+', line):
                continue
            values = list(map(float, line.split()))
            for depth, value in zip(values[::2], values[1::2]):
                detections.setdefault(depth, set()).add(value)
    assert detections
    # Multiple readings are retained if the source gives different values at one depth.
    return [[depth, value if value != -99 else None] for depth, group in sorted(detections.items())
            for value in sorted(group) if value != -99 or len(group) == 1]


def digitize_gr(reader, plate, left, right, minimum, maximum, top_y, top_ft):
    current = []
    traces = []
    for operands, operator in ContentStream(reader.pages[plate - 1]['/Contents'], reader).operations:
        if operator in (b'm', b'l'):
            current.append(tuple(map(float, operands)))
        elif operator in (b'S', b'B', b'f', b'n', b's', b'h'):
            if operator == b'S' and len(current) >= 25 and all(left - 1 <= x <= right + 1 for x, _ in current):
                traces.extend(current)
            current = []
    assert len(traces) > 500
    return [
        [round(top_ft + (top_y - y) / 7.2, 2), round(minimum + (x - left) * (maximum - minimum) / (right - left))]
        for x, y in sorted(set(traces), key=lambda p: -p[1])
    ]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    reader = PdfReader(args.source)
    assert 'IVIE CREEK AREA' in reader.pages[3].extract_text()
    result = {}
    for key, (pages, *plate) in WELLS.items():
        result[key] = {'k': tabulate_k(reader, pages), 'gr': digitize_gr(reader, *plate)}
    assert [212.8, 718.2] in result['ic5a']['k']
    assert [321.85, 28.51] in result['ic3']['k']
    assert [252.5, 55.58] in result['ic9a']['k']
    out = Path(__file__).resolve().with_name('delta-well-series.json')
    out.write_text(json.dumps(result, separators=(',', ':')) + '\n', encoding='utf8')


if __name__ == '__main__':
    main()
