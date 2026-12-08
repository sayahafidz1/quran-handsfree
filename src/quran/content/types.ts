export interface AyahReference {
  surah: number;
  ayah: number;
}

export interface QuranWord {
  /**
   * Position among the recited words of the ayah, zero-based. This is the numbering of the recognition engine, which
   * does not count signs. A sign has index -1 (see `sign`).
   */
  index: number;
  text: string;
  /**
   * True for a token that is shown but not counted by the engine: the hizb mark, a waqf sign, or the basmalah written
   * in front of ayah 1.
   */
  sign?: true;
  /** Number of engine words this token covers when it is more than one (`index` is the first of them). */
  span?: number;
}

export interface QuranAyah extends AyahReference {
  text: string;
  words: QuranWord[];
}

export interface QuranSurah {
  number: number;
  name: string;
  arabicName: string;
  ayahs: QuranAyah[];
}

export interface JuzMetadata {
  number: number;
  start: AyahReference;
  end: AyahReference;
}

export interface QuranContentAsset {
  surahs: Array<{
    number: number;
    name?: string;
    arabicName?: string;
    ayahs: Array<{ ayah: number; text: string }>;
  }>;
}

export interface QuranContentProvider {
  getSurahs(): readonly QuranSurah[];
  getSurah(number: number): QuranSurah | undefined;
  getJuz(number: number): JuzMetadata | undefined;
  getAyah(reference: AyahReference): QuranAyah | undefined;
  getAyahs(surah: number): readonly QuranAyah[];
  getWords(reference: AyahReference): readonly QuranWord[];
  getJuzAyahs(number: number): QuranAyah[];
}
