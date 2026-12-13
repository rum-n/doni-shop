import { validateDraft, MAX_MESSAGE_LENGTH, postageFor, parseCardSettings,
         readCardSettings, DEFAULT_CARD_SETTINGS, CARD_COUNTRIES } from "../src/lib/greeting-cards";
const A = "a".repeat(24);
let bad = 0;
const t = (n: string, got: unknown, want: unknown) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (!ok) bad++;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${n.padEnd(46)} ${JSON.stringify(got)}${ok?"":` want ${JSON.stringify(want)}`}`);
};
const good = { artworkId: A, message: "Happy birthday!", recipientName: "Ivan",
               line1: "Vasil Levski 65", city: "Sofia", postalCode: "1142", country: "bg" };
const problem = (o: object) => { const r = validateDraft(o); return r.ok ? "ok" : r.problem; };

t("a complete draft validates", validateDraft(good).ok, true);
t("country is upper-cased", (validateDraft(good) as {value:{country:string}}).value.country, "BG");
t("missing message", problem({ ...good, message: "   " }), "message");
t("over-long message", problem({ ...good, message: "x".repeat(MAX_MESSAGE_LENGTH + 1) }), "messageLength");
t("exactly at the cap is fine", problem({ ...good, message: "x".repeat(MAX_MESSAGE_LENGTH) }), "ok");
t("bad artwork id", problem({ ...good, artworkId: "nope" }), "artwork");
t("missing recipient", problem({ ...good, recipientName: "" }), "recipientName");
t("missing street", problem({ ...good, line1: "" }), "line1");
t("missing postcode", problem({ ...good, postalCode: "" }), "postalCode");
t("country outside the service area", problem({ ...good, country: "US" }), "country");
t("junk input", problem({}), "artwork");
t("sendToBuyer still needs an address", problem({ ...good, sendToBuyer: true, line1: "" }), "line1");
t("sendToBuyer must be a real true", (validateDraft({...good, sendToBuyer:"yes"}) as {value:{sendToBuyer:boolean}}).value.sendToBuyer, false);

t("BG postage", postageFor("BG", DEFAULT_CARD_SETTINGS), DEFAULT_CARD_SETTINGS.postageBg);
t("lowercase bg still BG", postageFor("bg", DEFAULT_CARD_SETTINGS), DEFAULT_CARD_SETTINGS.postageBg);
t("DE gets EU postage", postageFor("DE", DEFAULT_CARD_SETTINGS), DEFAULT_CARD_SETTINGS.postageEu);

t("free is allowed", parseCardSettings({serviceFee:0,postageBg:0,postageEu:0}), {serviceFee:0,postageBg:0,postageEu:0});
t("negative rejected", parseCardSettings({serviceFee:-1,postageBg:2,postageEu:4}), null);
t("missing field rejected", parseCardSettings({serviceFee:4}), null);
t("partial stored row falls back", readCardSettings({serviceFee:6}), {...DEFAULT_CARD_SETTINGS, serviceFee:6});
t("27 EU countries served", CARD_COUNTRIES.length, 27);
t("no duplicate countries", CARD_COUNTRIES.length, new Set(CARD_COUNTRIES).size);

console.log(bad ? `\n${bad} failed` : "\nall greeting-card checks pass");
process.exit(bad ? 1 : 0);
