const CODE39_MAP: Record<string, string> = {
  "0": "000110100", "1": "100100001", "2": "001100001", "3": "101100000",
  "4": "000110001", "5": "100110000", "6": "001110000", "7": "000100101",
  "8": "100100100", "9": "001100100", "A": "100001001", "B": "001001001",
  "C": "101001000", "D": "000011001", "E": "100011000", "F": "001011000",
  "G": "000001101", "H": "100001100", "I": "001001100", "J": "000011100",
  "K": "100000011", "L": "001000011", "M": "101000010", "N": "000010011",
  "O": "100010010", "P": "001010010", "Q": "000000111", "R": "100000110",
  "S": "001000110", "T": "000010110", "U": "110000001", "V": "011000001",
  "W": "111000000", "X": "010010001", "Y": "110010000", "Z": "011010000",
  "-": "010000101", ".": "110000100", " ": "011000100", "$": "010101000",
  "/": "010100010", "+": "010001010", "%": "000101010", "*": "010010100",
};

export default function Code39Barcode({
  value,
  height = 42,
}: {
  value: string;
  height?: number;
}) {
  const clean = value.toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, "-");
  const full = `*${clean}*`;

  const bars: Array<{ x: number; w: number }> = [];
  let cursor = 10; // Left quiet zone
  const narrow = 1.6;
  const wide = 4.2;

  for (let cIdx = 0; cIdx < full.length; cIdx++) {
    const pattern = CODE39_MAP[full[cIdx]] ?? CODE39_MAP["-"];
    for (let i = 0; i < 9; i++) {
      const width = pattern[i] === "1" ? wide : narrow;
      if (i % 2 === 0) {
        bars.push({ x: cursor, w: width });
      }
      cursor += width;
    }
    cursor += narrow; // Inter-character gap
  }

  const totalWidth = cursor + 10; // Right quiet zone

  return (
    <svg
      viewBox={`0 0 ${totalWidth} ${height + 18}`}
      style={{ width: "100%", maxWidth: 240, height: "auto", background: "#fff" }}
      role="img"
      aria-label={`Barcode ${clean}`}
    >
      {bars.map((b, idx) => (
        <rect key={idx} x={b.x} y={2} width={b.w} height={height} fill="#000" />
      ))}
      <text
        x={totalWidth / 2}
        y={height + 14}
        textAnchor="middle"
        fontSize="11"
        fontFamily="monospace"
        fill="#000"
      >
        {clean}
      </text>
    </svg>
  );
}