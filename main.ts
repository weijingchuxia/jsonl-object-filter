// JSONL object filter — keep only lines that parse as JSON objects.
//
// Reads the only *.in file in MAKEFUN_INPUT_DIR (or /input) and writes
// the original bytes of each line whose whole text parses, per RFC 8259,
// as a single JSON value that is an object, followed by one LF, to
// <id>.out in MAKEFUN_OUTPUT_DIR (or /output). Arrays, null and every
// other top-level value are dropped, as is any malformed line. Lines are
// split on LF only; a CR is part of its line, and JSON.parse treats it
// as white space, so a line ending in CR still passes and is written
// with its CR. JSON.parse is the RFC judge: it takes 1e400, duplicate
// keys and escaped surrogate halves, and refuses 01, +1, NaN, trailing
// commas, single quotes and anything after the one value. The check is
// typeof object, not null, not an array — never .constructor, so an
// object with a __proto__ or constructor key still passes.

import * as fs from "node:fs";

const inputDir = process.env.MAKEFUN_INPUT_DIR || "/input";
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const names = fs
  .readdirSync(inputDir)
  .filter((name) => name.endsWith(".in"));
if (names.length !== 1) {
  // The brief guarantees exactly one .in file; fail loudly instead of
  // silently guessing, so a bad setup is diagnosable from stderr.
  console.error(
    `expected exactly one .in file in ${inputDir}, found ${names.length}`,
  );
  process.exit(1);
}
const id = names[0].slice(0, -".in".length);
const buf = fs.readFileSync(`${inputDir}/${names[0]}`);
const kept = [];
const LF = Buffer.from([0x0a]);
let start = 0;
for (let i = 0; i <= buf.length; i++) {
  if (i === buf.length || buf[i] === 0x0a) {
    const line = buf.subarray(start, i);
    // Fast path: only a line whose first non-white-space byte is "{"
    // can be an object, so anything else is dropped without parsing.
    let j = 0;
    while (
      j < line.length &&
      (line[j] === 0x20 || line[j] === 0x09 || line[j] === 0x0d)
    ) {
      j++;
    }
    if (j < line.length && line[j] === 0x7b) {
      try {
        const value = JSON.parse(line.toString("utf8"));
        if (
          value !== null &&
          typeof value === "object" &&
          !Array.isArray(value)
        ) {
          kept.push(line, LF);
        }
      } catch {
        // Malformed JSON, or not an object: dropped.
      }
    }
    start = i + 1;
  }
}
fs.mkdirSync(outputDir, { recursive: true });
fs.writeFileSync(`${outputDir}/${id}.out`, Buffer.concat(kept));
