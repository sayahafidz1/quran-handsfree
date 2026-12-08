import { getSurahInfo } from "../validator.ts";
import type {
  AyahReference,
  JuzMetadata,
  QuranAyah,
  QuranContentAsset,
  QuranContentProvider,
  QuranSurah,
  QuranWord
} from "./types.ts";

const JUZ_STARTS: AyahReference[] = [
  { surah: 1, ayah: 1 }, { surah: 2, ayah: 142 }, { surah: 2, ayah: 253 },
  { surah: 3, ayah: 93 }, { surah: 4, ayah: 24 }, { surah: 4, ayah: 148 },
  { surah: 5, ayah: 82 }, { surah: 6, ayah: 111 }, { surah: 7, ayah: 88 },
  { surah: 8, ayah: 41 }, { surah: 9, ayah: 93 }, { surah: 11, ayah: 6 },
  { surah: 12, ayah: 53 }, { surah: 15, ayah: 1 }, { surah: 17, ayah: 1 },
  { surah: 18, ayah: 75 }, { surah: 21, ayah: 1 }, { surah: 23, ayah: 1 },
  { surah: 25, ayah: 21 }, { surah: 27, ayah: 56 }, { surah: 29, ayah: 46 },
  { surah: 33, ayah: 31 }, { surah: 36, ayah: 28 }, { surah: 39, ayah: 32 },
  { surah: 41, ayah: 47 }, { surah: 46, ayah: 1 }, { surah: 51, ayah: 31 },
  { surah: 58, ayah: 1 }, { surah: 67, ayah: 1 }, { surah: 78, ayah: 1 }
];

function compareReferences(a: AyahReference, b: AyahReference): number {
  return a.surah - b.surah || a.ayah - b.ayah;
}

const HAS_LETTER = /\p{L}/u;

/** Ayah 1 of every surah except 1 (the basmalah is the ayah itself) and 9 (none) starts with these tokens. */
const BASMALAH_TOKENS = 4;

/**
 * Shown tokens that the engine counts as two words ("ba'da ma" written together). Key: surah:ayah, value: position of
 * the token among all shown tokens (signs included). Found by comparing every ayah with the engine's ref-v3.
 */
const DOUBLE_WORDS: Record<string, number> = { "2:181": 2, "8:6": 3, "13:37": 8 };

/**
 * Splits an ayah into the tokens that are shown, numbered the way the recognition engine counts words, so its word
 * numbers (cursor, matched words) line up with `index`, not with the position in this array. Not counted (index -1,
 * `sign`): tokens without letters (the hizb mark, a waqf sign) and, when `reference` is ayah 1 of a surah other than
 * 1 and 9, the basmalah written in front of it. A token the engine counts as two words gets `span: 2`.
 */
export function toWords(text: string, reference?: AyahReference): QuranWord[] {
  const tokens = text.trim() ? text.trim().split(/\s+/) : [];
  const basmalah = reference && reference.ayah === 1 && reference.surah !== 1 && reference.surah !== 9 ? BASMALAH_TOKENS : 0;
  const double = reference ? DOUBLE_WORDS[`${reference.surah}:${reference.ayah}`] : undefined;
  let next = 0;
  return tokens.map((token, position): QuranWord => {
    if (position < basmalah || !HAS_LETTER.test(token)) return { index: -1, text: token, sign: true };
    const word: QuranWord = { index: next, text: token };
    if (position === double) word.span = 2;
    next += word.span ?? 1;
    return word;
  });
}

export class OfflineQuranContentProvider implements QuranContentProvider {
  private readonly surahs: QuranSurah[];
  private readonly byReference = new Map<string, QuranAyah>();
  private readonly juz: JuzMetadata[];

  public constructor(asset: QuranContentAsset) {
    this.surahs = asset.surahs
      .map((source) => {
        const metadata = getSurahInfo(source.number);
        if (!metadata) return undefined;
        const ayahs = source.ayahs
          .filter((ayah) => Number.isInteger(ayah.ayah) && typeof ayah.text === "string")
          .map((ayah) => ({
            surah: source.number,
            ayah: ayah.ayah,
            text: ayah.text.replace(/^\uFEFF/, ""),
            words: toWords(ayah.text.replace(/^\uFEFF/, ""), { surah: source.number, ayah: ayah.ayah })
          }));
        return {
          number: source.number,
          name: source.name ?? metadata.name,
          arabicName: source.arabicName ?? metadata.arabicName,
          ayahs
        };
      })
      .filter((surah): surah is QuranSurah => surah !== undefined)
      .sort((a, b) => a.number - b.number);

    for (const surah of this.surahs) {
      for (const ayah of surah.ayahs) this.byReference.set(this.key(ayah), ayah);
    }

    this.juz = JUZ_STARTS.map((start, index) => ({
      number: index + 1,
      start,
      end: this.findEnd(index)
    }));
  }

  public getSurahs(): readonly QuranSurah[] { return this.surahs; }
  public getSurah(number: number): QuranSurah | undefined {
    return this.surahs.find((surah) => surah.number === number);
  }
  public getJuz(number: number): JuzMetadata | undefined {
    return Number.isInteger(number) && number >= 1 && number <= this.juz.length ? this.juz[number - 1] : undefined;
  }
  public getAyah(reference: AyahReference): QuranAyah | undefined {
    return this.byReference.get(this.key(reference));
  }
  public getAyahs(surah: number): readonly QuranAyah[] {
    return this.getSurah(surah)?.ayahs ?? [];
  }
  public getWords(reference: AyahReference): readonly QuranWord[] {
    return this.getAyah(reference)?.words ?? [];
  }
  public getJuzAyahs(number: number): QuranAyah[] {
    const range = this.getJuz(number);
    if (!range) return [];
    return this.surahs.flatMap((surah) => surah.ayahs.filter((ayah) => {
      const ref = { surah: ayah.surah, ayah: ayah.ayah };
      return compareReferences(ref, range.start) >= 0 && compareReferences(ref, range.end) <= 0;
    }));
  }

  private findEnd(index: number): AyahReference {
    const next = JUZ_STARTS[index + 1];
    if (next) {
      if (next.ayah > 1) return { surah: next.surah, ayah: next.ayah - 1 };
      const prior = this.surahs.filter((surah) => surah.number < next.surah).at(-1);
      return { surah: prior?.number ?? next.surah, ayah: prior?.ayahs.at(-1)?.ayah ?? 0 };
    }
    const last = this.surahs.at(-1);
    return { surah: last?.number ?? 114, ayah: last?.ayahs.at(-1)?.ayah ?? 0 };
  }

  private key(reference: AyahReference): string {
    return `${reference.surah}:${reference.ayah}`;
  }
}

export async function loadOfflineQuranContent(url = "/quran/content.json"): Promise<OfflineQuranContentProvider> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Unable to load Quran content (${response.status})`);
  return new OfflineQuranContentProvider(await response.json() as QuranContentAsset);
}
