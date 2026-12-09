import type { Grade } from '../game/round';

/** Tulosruudun arviot. Ensimmäinen kustakin ryhmästä on toimeksiannon esimerkkilause. */
/** Arviot, kun puomi katkesi liian rajusta ajosta. */
export const CRANE_EVALUATIONS: string[] = [
  'Puomi poikki. Nyt kannattaa oikeasti soittaa ammattilaiselle.',
  'Kone kesti paljon. Ei kuitenkaan tätä.',
  'Ei se paina kuin pari tonnia, mutta ei sitä silti riuhdota.',
  'Vuokrakone palautetaan kahdessa osassa.',
];

export const EVALUATIONS: Record<Grade, string[]> = {
  excellent: [
    'Kyllähän susta vielä kuski tehdään.',
    'Tuolla otteella pääsee jo oikeisiin töihin.',
    'Työnjohtaja nyökkäsi. Sen enempää kehuja ei tule.',
    'Kultakahvat kiiltää ja laskutus kulkee.',
  ],
  average: [
    'Ei voittoa paljon tullut, mutta tulipahan tehtyä.',
    'Homma hoitui. Tyylipisteistä ei puhuta.',
    'Ihan ok. Kahvitauko on silti ansaittu.',
    'Menihän se, kun vähän katsoi sormien läpi.',
  ],
  poor: [
    'Ehkä kannattaa soittaa ammattilaiselle.',
    'Onneksi tämä oli vain peli.',
    'Ei se nostaminen niin helppoa olekaan.',
    'Vakuutusyhtiö pyysi välittämään terveiset.',
  ],
};
