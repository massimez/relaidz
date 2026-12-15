import w01 from "./01.json" with { type: "json" };
import w02 from "./02.json" with { type: "json" };
import w03 from "./03.json" with { type: "json" };
import w04 from "./04.json" with { type: "json" };
import w05 from "./05.json" with { type: "json" };
import w06 from "./06.json" with { type: "json" };
import w07 from "./07.json" with { type: "json" };
import w08 from "./08.json" with { type: "json" };
import w09 from "./09.json" with { type: "json" };
import w10 from "./10.json" with { type: "json" };
import w11 from "./11.json" with { type: "json" };
import w12 from "./12.json" with { type: "json" };
import w13 from "./13.json" with { type: "json" };
import w14 from "./14.json" with { type: "json" };
import w15 from "./15.json" with { type: "json" };
import w16 from "./16.json" with { type: "json" };
import w17 from "./17.json" with { type: "json" };
import w18 from "./18.json" with { type: "json" };
import w19 from "./19.json" with { type: "json" };
import w20 from "./20.json" with { type: "json" };
import w21 from "./21.json" with { type: "json" };
import w22 from "./22.json" with { type: "json" };
import w23 from "./23.json" with { type: "json" };
import w24 from "./24.json" with { type: "json" };
import w25 from "./25.json" with { type: "json" };
import w26 from "./26.json" with { type: "json" };
import w27 from "./27.json" with { type: "json" };
import w28 from "./28.json" with { type: "json" };
import w29 from "./29.json" with { type: "json" };
import w30 from "./30.json" with { type: "json" };
import w31 from "./31.json" with { type: "json" };
import w32 from "./32.json" with { type: "json" };
import w33 from "./33.json" with { type: "json" };
import w34 from "./34.json" with { type: "json" };
import w35 from "./35.json" with { type: "json" };
import w36 from "./36.json" with { type: "json" };
import w37 from "./37.json" with { type: "json" };
import w38 from "./38.json" with { type: "json" };
import w39 from "./39.json" with { type: "json" };
import w40 from "./40.json" with { type: "json" };
import w41 from "./41.json" with { type: "json" };
import w42 from "./42.json" with { type: "json" };
import w43 from "./43.json" with { type: "json" };
import w44 from "./44.json" with { type: "json" };
import w45 from "./45.json" with { type: "json" };
import w46 from "./46.json" with { type: "json" };
import w47 from "./47.json" with { type: "json" };
import w48 from "./48.json" with { type: "json" };
import w49 from "./49.json" with { type: "json" };
import w50 from "./50.json" with { type: "json" };
import w51 from "./51.json" with { type: "json" };
import w52 from "./52.json" with { type: "json" };
import w53 from "./53.json" with { type: "json" };
import w54 from "./54.json" with { type: "json" };
import w55 from "./55.json" with { type: "json" };
import w56 from "./56.json" with { type: "json" };
import w57 from "./57.json" with { type: "json" };
import w58 from "./58.json" with { type: "json" };
import w59 from "./59.json" with { type: "json" };
import w60 from "./60.json" with { type: "json" };
import w61 from "./61.json" with { type: "json" };
import w62 from "./62.json" with { type: "json" };
import w63 from "./63.json" with { type: "json" };
import w64 from "./64.json" with { type: "json" };
import w65 from "./65.json" with { type: "json" };
import w66 from "./66.json" with { type: "json" };
import w67 from "./67.json" with { type: "json" };
import w68 from "./68.json" with { type: "json" };
import w69 from "./69.json" with { type: "json" };

export interface RawCommuneEntry {
  arName: string;
  latitude?: number;
  longitude?: number;
  name: string;
  postCode?: string;
  wilayaCode58?: number;
}

export const RAW_COMMUNES_BY_WILAYA: Readonly<
  Record<number, readonly RawCommuneEntry[]>
> = {
  1: w01,
  2: w02,
  3: w03,
  4: w04,
  5: w05,
  6: w06,
  7: w07,
  8: w08,
  9: w09,
  10: w10,
  11: w11,
  12: w12,
  13: w13,
  14: w14,
  15: w15,
  16: w16,
  17: w17,
  18: w18,
  19: w19,
  20: w20,
  21: w21,
  22: w22,
  23: w23,
  24: w24,
  25: w25,
  26: w26,
  27: w27,
  28: w28,
  29: w29,
  30: w30,
  31: w31,
  32: w32,
  33: w33,
  34: w34,
  35: w35,
  36: w36,
  37: w37,
  38: w38,
  39: w39,
  40: w40,
  41: w41,
  42: w42,
  43: w43,
  44: w44,
  45: w45,
  46: w46,
  47: w47,
  48: w48,
  49: w49,
  50: w50,
  51: w51,
  52: w52,
  53: w53,
  54: w54,
  55: w55,
  56: w56,
  57: w57,
  58: w58,
  59: w59,
  60: w60,
  61: w61,
  62: w62,
  63: w63,
  64: w64,
  65: w65,
  66: w66,
  67: w67,
  68: w68,
  69: w69,
};
