import { parseLines, encodeLines, decodeLines, parseQuantity, totalQuantity, MAX_LINE_QUANTITY } from "../src/lib/cart";
const A = "a".repeat(24), B = "b".repeat(24);
let bad = 0;
const t = (n: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${n.padEnd(44)} ${JSON.stringify(got)}${ok ? "" : ` want ${JSON.stringify(want)}`}`);
};

t("legacy id array still parses", parseLines([A, B]), [{id:A,quantity:1},{id:B,quantity:1}]);
t("new shape parses", parseLines([{id:A,quantity:3}]), [{id:A,quantity:3}]);
t("duplicate ids merge into one line", parseLines([{id:A,quantity:2},{id:A,quantity:3}]), [{id:A,quantity:5}]);
t("merge is capped", parseLines([{id:A,quantity:8},{id:A,quantity:8}]), [{id:A,quantity:MAX_LINE_QUANTITY}]);
t("junk id dropped", parseLines([{id:"nope",quantity:2},{id:A,quantity:1}]), [{id:A,quantity:1}]);
t("zero quantity -> 1", parseLines([{id:A,quantity:0}]), [{id:A,quantity:1}]);
t("negative -> 1", parseLines([{id:A,quantity:-5}]), [{id:A,quantity:1}]);
t("fractional rejected -> 1", parseLines([{id:A,quantity:2.5}]), [{id:A,quantity:1}]);
t("over cap clamped", parseQuantity(99), MAX_LINE_QUANTITY);
t("non-numeric rejected", parseQuantity("many"), null);

const lines = [{id:A,quantity:3},{id:B,quantity:1}];
t("encode", encodeLines(lines), `${A}:3,${B}:1`);
t("round trip", decodeLines(encodeLines(lines)), lines);
t("decode tolerates bare ids", decodeLines(`${A},${B}:2`), [{id:A,quantity:1},{id:B,quantity:2}]);
t("decode of junk is empty", decodeLines("garbage"), []);
t("total counts items not lines", totalQuantity(lines), 4);
t("17 lines fit Stripe's 500 chars", encodeLines(Array.from({length:17},()=>({id:A,quantity:10}))).length <= 500, true);

console.log(bad ? `\n${bad} failed` : "\nall cart checks pass");
process.exit(bad ? 1 : 0);
