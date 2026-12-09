/**
 * Huumorimoottori: lyhyet repliikit, jotka laukeavat pelitapahtumista.
 * Hahmot ovat kuvitteellisia työmaan tyyppejä; vitsit kohdistuvat pelaajan
 * mokiin ja työmaan sattumuksiin.
 */
export type Speaker = 'tj' | 'raksa' | 'asiakas' | 'paku' | 'naapuri' | 'pukki';

export const SPEAKER_NAMES: Record<Speaker, string> = {
  tj: 'Työnjohtaja',
  raksa: 'Raksamies',
  asiakas: 'Asiakas',
  paku: 'Pakukuski',
  pukki: 'Joulupukki',
  naapuri: 'Naapuri',
};

export type HumorEvent =
  | 'start' | 'firstSuccess' | 'perfect' | 'good' | 'nearMiss' | 'misplaced' | 'drop'
  | 'break' | 'breakGlass' | 'propDamage' | 'vanHit' | 'coffeeHit' | 'newMachine'
  | 'machine2' | 'machine3' | 'machine4' | 'pinkPraise' | 'machine5' | 'machine6'
  | 'overload' | 'record' | 'timeLow' | 'wind' | 'rain' | 'snow' | 'combo' | 'combo5'
  | 'idle' | 'van' | 'customerMove' | 'lastLift' | 'oneMore' | 'slot' | 'roof' | 'stack'
  | 'clutter' | 'absurd' | 'lehma' | 'kuusi' | 'ankka' | 'vene' | 'sauna' | 'vessa'
  | 'kuppi' | 'tonttu' | 'hirvi' | 'kioski' | 'iv' | 'recover' | 'lost' | 'lastChance'
  | 'swing' | 'gameOver' | 'timeUp' | 'craneStrain' | 'craneLow' | 'craneBreak' | 'scrape'
  | 'bonusStart' | 'tickle' | 'bonusMiss' | 'workerHit' | 'workerDodge' | 'droneHit'
  | 'santaStart' | 'santaHappy' | 'santaMiss';

export interface Line {
  who: Speaker;
  text: string;
}

const L = (who: Speaker, text: string): Line => ({ who, text });

export const LINES: Record<HumorEvent, readonly Line[]> = {
  start: [
    L('tj', 'Ei tässä kauaa mee.'),
    L('tj', 'Viiden minuutin homma.'),
    L('tj', 'Aamukahvit juotu? Sit hommiin.'),
    L('tj', 'Ei se paina kuin pari tonnia.'),
  ],
  firstSuccess: [
    L('raksa', 'Sehän nousi! Kyllä se nousee.'),
    L('tj', 'Noin. Enää pari sataa nostoa jäljellä.'),
  ],
  perfect: [
    L('tj', 'Kerrankin kerrasta oikein.'),
    L('raksa', 'Kato perkele, sehän osaa.'),
    L('raksa', 'Millilleen. Ei tarvii edes mitata.'),
    L('tj', 'Sentilleen. Vatupassi jäi työttömäks.'),
    L('tj', 'Noin se pitää tehdä. Ottakaa muut mallia.'),
    L('asiakas', 'Tolla tarkkuudella vois vaikka leikata hiuksia.'),
    L('raksa', 'Nyt oli kuin ammattilaisen käsistä.'),
  ],
  good: [
    L('tj', 'Kyllä se siitä.'),
    L('raksa', 'Sentti sinne tänne.'),
    L('raksa', 'Hyvä siitä tulee, kun maalaa.'),
    L('tj', 'Suunnitelmat on suuntaa antavia.'),
    L('raksa', 'Kelpaa. Listalla peitetään loput.'),
    L('tj', 'Menee tarkastuksesta läpi, jos tarkastajalla on kiire.'),
    L('raksa', 'Ei se oo vinossa. Maailma on.'),
  ],
  nearMiss: [
    L('tj', 'Paperilla se kyllä mahtu.'),
    L('raksa', 'Melkein. Melkein ei oo vielä laskutettava.'),
    L('tj', 'Vähän vielä. Ei siis sinne.'),
    L('raksa', 'Ihan hyvä paikka. Väärä, mutta hyvä.'),
    L('raksa', 'Ota uusiks, kukaan ei nähny.'),
    L('tj', 'Lähellä. Niinku lottovoitto.'),
  ],
  misplaced: [
    L('tj', 'Se merkitty alue on se, missä on ne merkit.'),
    L('raksa', 'Mielenkiintoinen ratkaisu. Kokeillaan silti sitä oikeeta paikkaa.'),
    L('tj', 'Laskutetaan tuntitöinä.'),
    L('asiakas', 'Tilasin sen kyllä tuonne toiseen paikkaan.'),
  ],
  drop: [
    L('raksa', 'Oliko se särkyvää?'),
    L('tj', 'Painovoima toimii. Testattu.'),
    L('raksa', 'Ei menny niinku Strömsössä.'),
    L('tj', 'Tuli vähän reippaammin alas.'),
    L('raksa', 'Hups, sano insinööri.'),
  ],
  break: [
    L('raksa', 'Se oli jo valmiiks rikki.'),
    L('raksa', 'Ei kerrota tästä työnjohdolle.'),
    L('raksa', 'Joku muu sen kuitenkin korjaa.'),
    L('tj', 'Asiakas maksaa.'),
    L('tj', 'Ootko harkinnut toimistotöitä?'),
    L('raksa', 'No nyt se on ainakin helpompi kantaa.'),
    L('tj', 'Reklamaatiolomake löytyy kopista.'),
    L('tj', 'Tilataan uus. Toimitusaika kuus viikkoa.'),
    L('raksa', 'En mä tätä piirtänyt.'),
  ],
  breakGlass: [
    L('raksa', 'Seitsemän vuoden huono onni. Per ruutu.'),
    L('tj', 'Lasi oli. Mennyt aikamuoto.'),
    L('raksa', 'Tuuletusikkuna tuli vähän etuajassa.'),
  ],
  propDamage: [
    L('raksa', 'Ei se siinä eilen ollut.'),
    L('tj', 'Vakuutusyhtiö kiittää.'),
    L('raksa', 'Se oli muutenkin väärässä paikassa.'),
    L('naapuri', 'Hei! Toi oli mun!'),
    L('tj', 'Kirjataan lisätyöksi.'),
    L('raksa', 'Sitä ei sit nähty, eihän?'),
    L('tj', 'Purkutyöt ei kuulunu urakkaan.'),
  ],
  vanHit: [
    L('paku', 'Hei, se on liisattu!'),
    L('raksa', 'Pakun omistaja on muuten se iso kaveri.'),
    L('paku', 'Mä sanoin, että tässä ei kauaa mee. En, että pakua saa lyhentää.'),
  ],
  coffeeHit: [
    L('raksa', 'Kahvitauko? No nyt on.'),
    L('raksa', 'Kahviin ei kosketa. Se on työmaan ainoa sääntö.'),
  ],
  newMachine: [
    L('tj', 'Nyt saatiin kunnon kone alle.'),
    L('raksa', 'Isompi kone, isommat nostot.'),
    L('tj', 'Uotilalta tuli lisää puomia.'),
    L('raksa', 'Nyt ei lopu ulottuvuus kesken.'),
  ],
  machine2: [
    L('asiakas', 'Onpa pitkä puomi. Yltääkö se saareen asti?'),
    L('tj', 'Panoramic paikalla. Nyt nähdään pidemmälle.'),
  ],
  machine3: [
    L('tj', 'Roto pyörähti pihaan. Nyt kääntyy muukin kuin päät.'),
    L('raksa', 'Tukijalat maahan ja menoks.'),
  ],
  machine4: [
    L('raksa', 'Pinkki kone? Onks tää joku vitsi?'),
    L('raksa', 'Kuka tän värin valitsi? Onks se varmasti työkone?'),
  ],
  pinkPraise: [
    L('raksa', 'No perkele, sehän nostaa.'),
    L('raksa', 'Otan sanani takas. Pinkki on uus musta.'),
  ],
  machine5: [
    L('tj', 'Halvalla saatiin. Nyt pitäis saada valmiiks.'),
    L('tj', 'Tavarat on vähän missä sattuu. Halvin tarjous voitti.'),
  ],
  machine6: [
    L('tj', 'Nyt loppu köyhäily.'),
    L('raksa', 'Uusin kone: kultakahvat ja jouluvalot. Nyt näyttää joululta!'),
    L('tj', 'Firman uusin kone. Älä naarmuta kultauksia.'),
  ],
  overload: [
    L('tj', 'Ylikuormavahti huutaa. Kuuntele sitä.'),
    L('raksa', 'Ei se kone oo laiska. Se on viisas.'),
    L('tj', 'Tuo kuorma lähemmäs, niin jaksaa.'),
    L('raksa', 'Fysiikan lakeja ei oo vielä kumottu.'),
    L('tj', 'Kone sanoo ei. Kone on oikeessa.'),
  ],
  record: [
    L('tj', 'Uus ennätys! Kirjataan kopin seinään.'),
    L('raksa', 'Parempi kuin viimeks. Palkankorotusta ei silti tuu.'),
    L('tj', 'Ennätys meni rikki. Kerrankin vaan ennätys.'),
  ],
  timeLow: [
    L('tj', 'Kello käy. Urakka ei odota.'),
    L('raksa', 'Kohta on ruokatunti. Vauhtia.'),
    L('tj', 'Aikataulu paukkuu. Niinku aina.'),
    L('raksa', 'Perjantai ja kello 14:55.'),
  ],
  wind: [
    L('raksa', 'Tuulee vähän. Pidä kypärästä kiinni.'),
    L('tj', 'Tuuli kääntyy. Niin kääntyy kuormakin.'),
    L('raksa', 'Tää tuuli ei ollu sääennusteessa.'),
    L('tj', 'Anna heilunnan rauhottua ennen ku lasket.'),
  ],
  rain: [
    L('raksa', 'Sataa. Suomen kesä on lyhyt mutta vähäluminen.'),
    L('tj', 'Vettä tulee. Työt ei lopu.'),
    L('raksa', 'Ei oo huonoa säätä, on vaan huonoja sadetakkeja.'),
  ],
  snow: [
    L('raksa', 'Lunta tulee. Lapiomies on lomalla.'),
    L('tj', 'Pakkasta vähän. Sormet ei kuulu urakkaan.'),
    L('raksa', 'Talvi yllätti rakentajat. Taas.'),
  ],
  combo: [
    L('raksa', 'Nythän tää sujuu!'),
    L('tj', 'Putki päällä. Älä vaan sano sitä ääneen.'),
    L('tj', 'Tätä menoa ollaan valmiita etuajassa. Ei oo ennen tapahtunu.'),
    L('raksa', 'Hyvä tahti. Kahvitauko on ansaittu, mutta ei vielä.'),
    L('raksa', 'Kuski on liekeissä. Kuvaannollisesti, toivottavasti.'),
  ],
  combo5: [
    L('tj', 'Viis putkeen! Kuka sä oot ja mitä teit harjoittelijalle?'),
    L('raksa', 'Tää menee jo liian hyvin. Mä alan epäillä.'),
  ],
  idle: [
    L('raksa', 'Kahvitauko?'),
    L('tj', 'Ei se kuorma itekseen nouse.'),
    L('tj', 'Tuntiveloitus juoksee.'),
    L('raksa', 'Mietitääks vielä vai nostetaanko?'),
  ],
  van: [
    L('paku', 'Mä jätän tän tähän hetkeks. Ei tässä kauaa mee.'),
    L('paku', 'Käyn vaan nopeesti. Eihän haittaa?'),
    L('raksa', 'LVI-mies tuli. Parkkeeras tietty just siihen.'),
  ],
  customerMove: [
    L('asiakas', 'Vähän vasemmalle. Eiku oikealle.'),
    L('asiakas', 'Mä mietin vielä. Jos se oiskin tuolla?'),
    L('asiakas', 'Appiukon mielestä se kuuluu tuohon.'),
    L('asiakas', 'Siirretääs vielä metri. Tai kaks.'),
  ],
  lastLift: [L('tj', 'Tää on ihan oikeesti viimeinen nosto.')],
  oneMore: [L('tj', 'Niin joo, yks olis vielä.')],
  slot: [
    L('tj', 'Aukko on mitattu. Kerran. Silmämääräisesti.'),
    L('raksa', 'Mahtuu se, kun ei heiluta.'),
    L('tj', 'Väliin vaan. Varaa on ruhtinaallisesti, melkein sentti.'),
  ],
  roof: [
    L('tj', 'Katolle vaan. Säästyy portaat.'),
    L('raksa', 'Ylös se menee helposti. Alas vielä helpommin.'),
  ],
  stack: [
    L('raksa', 'Pinoon vaan. Ei se kaadu, jos ei kaada.'),
    L('tj', 'Päällekkäin, ei vierekkäin. Tontti on kallis.'),
  ],
  clutter: [
    L('raksa', 'Kuka nää on tähän purkanu? Ai me.'),
    L('tj', 'Järjestys on vähän luova. Nosta siitä välistä.'),
  ],
  absurd: [
    L('tj', 'Älä kysy. Asiakas tilas.'),
    L('raksa', 'Arkkitehdin visio. Meidän ongelma.'),
    L('tj', 'Taidetta se on. Nosta varovasti.'),
  ],
  lehma: [L('raksa', 'Lehmä lentää tänään. Kirjaimellisesti.')],
  kuusi: [L('tj', 'Kuusi on iso. Pikkujoulut on isommat.')],
  ankka: [L('raksa', 'Kumiankka. Kyllä. Älä kysy.')],
  vene: [L('asiakas', 'Varovasti! Se on juuri vahattu.')],
  sauna: [L('asiakas', 'Kiuas on jo lämpimänä. Älä heiluta.')],
  vessa: [L('raksa', 'Toivottavasti siellä ei oo ketään.')],
  kuppi: [L('raksa', 'Vihdoin kunnon kokoinen kahvikuppi.')],
  tonttu: [L('asiakas', 'Se tulee pääoven viereen. Hillitysti.')],
  hirvi: [L('raksa', 'Hirvivaara. Tällä kertaa ylhäältä.')],
  kioski: [L('raksa', 'Jos makkarat säilyy ehjinä, mä tarjoon.')],
  iv: [L('tj', 'IV-kone katolle. Putkimies odottaa jo, ainakin omasta mielestään.')],
  recover: [
    L('raksa', 'Uus yritys. Harjoitus tekee mestarin.'),
    L('tj', 'Ei se oo virhe, jos sen ehtii korjata.'),
  ],
  lost: [
    L('raksa', 'Se meni nyt sinne, mistä ei haeta.'),
    L('tj', 'Tonne ei yllä enää millään puomilla.'),
  ],
  lastChance: [
    L('tj', 'Yks kypärä jäljellä. Nyt tarkkana.'),
    L('raksa', 'Vielä yks moka, niin soitetaan Uotilalle.'),
  ],
  swing: [
    L('raksa', 'Ei se oo keinu.'),
    L('tj', 'Rauhassa. Kuorma ei oo karuselli.'),
    L('raksa', 'Hitaasti hyvä tulee. Nopeesti tulee lasku.'),
  ],
  gameOver: [
    L('tj', 'Nyt olis ammattilaiselle töitä.'),
    L('raksa', 'Tää oli tässä. Kuka soittaa Uotilalle?'),
  ],
  timeUp: [
    L('tj', 'Työaika loppu. Lapio maahan.'),
    L('raksa', 'Kello löi. Loput huomenna, tai joku muu.'),
  ],
  craneStrain: [
    L('tj', 'Hiljempaa! Kone natisee.'),
    L('raksa', 'Kuulitko tuon? Puomi valittaa.'),
    L('tj', 'Ei tämä ole ralli. Rauhallisesti.'),
    L('naapuri', 'Tuo ääni ei kuulostanut hyvältä.'),
    L('tj', 'Pehmeästi! Rauta väsyy.'),
  ],
  craneLow: [
    L('tj', 'Vielä yksi tuollainen niin puomi on poikki.'),
    L('raksa', 'Nivelestä nousee jo savua.'),
    L('tj', 'Vuokrakone, muista se.'),
  ],
  craneBreak: [
    L('tj', 'No nyt se meni. Puomi poikki.'),
    L('raksa', 'Kyllä se nousi... ja sitten se ei enää noussut.'),
    L('tj', 'Soitetaanko vakuutusyhtiöön vai Uotilalle?'),
    L('naapuri', 'Minä kuvasin kaiken.'),
    L('asiakas', 'Laskutatteko tästäkin?'),
  ],
  bonusStart: [
    L('tj', 'Brr, kylmä! Tuokaa se villapaita tänne.'),
    L('raksa', 'Työnjohtaja palelee. Nosta sille villapaita päälle!'),
    L('tj', 'Ei mulla oo kylmä... no on vähän. Paita päälle!'),
  ],
  tickle: [
    L('tj', 'Hihi, kutittaa!'),
    L('tj', 'Lämmin on, mutta kutittaa!'),
    L('tj', 'Ai ai ai, kutittaa! Kiitos.'),
    L('tj', 'Kutittaa! Kuka tämän neuloi?'),
  ],
  workerHit: [
    L('raksa', 'Au! Kypärä on tätä varten, mutta silti!'),
    L('raksa', 'Hei! Mä seisoin tässä!'),
    L('tj', 'Työmaalla katsotaan minne ajetaan!'),
    L('raksa', 'Mun kahvit! Kuka ajaa?!'),
    L('tj', 'Ihmiset ei oo keiloja!'),
  ],
  workerDodge: [
    L('raksa', 'Hups, väistän!'),
    L('raksa', 'Varo vähän!'),
    L('raksa', 'Mä meen tästä ohi.'),
  ],
  droneHit: [
    L('tj', 'Drooni puomiin! Kuka täällä kuvaa?'),
    L('raksa', 'Se drooni ei väistänyt.'),
    L('tj', 'Drooneille on lentokielto työmaalla. Kerro sille.'),
    L('raksa', 'Kops! Siinä meni joku somevideo.'),
  ],
  santaStart: [
    L('pukki', 'Hohoo! Porot lakkoilee. Nostatko minut reineni katolle?'),
    L('pukki', 'Hyvää joulua! Reki katolle, niin pääsen savupiippuun.'),
  ],
  santaHappy: [
    L('pukki', 'Hohohoo! Kiitos kyydistä, hyvää joulua!'),
    L('pukki', 'Hohoo! Pehmeä lasku. Lahja kuljettajalle!'),
    L('pukki', 'Hohohoo! Parempi kuin porot!'),
  ],
  santaMiss: [
    L('pukki', 'Hoo-hoo... no, kävellään sitten.'),
    L('pukki', 'Ei se mitään. Ensi jouluna uudestaan!'),
  ],
  bonusMiss: [
    L('tj', 'No ei sitten. Hytisen hiljaa ja jatketaan.'),
    L('tj', 'Jäädyn tähän. Takaisin töihin.'),
  ],
  scrape: [
    L('raksa', 'Seinä tuli vastaan.'),
    L('tj', 'Älä hinkkaa sitä seinään!'),
    L('asiakas', 'Toi jätti jäljen.'),
    L('raksa', 'Kolahti. Kuorma ei tykännyt.'),
  ],
};

export const ALL_EVENTS = Object.keys(LINES) as HumorEvent[];
export const TOTAL_LINES = ALL_EVENTS.reduce((n, e) => n + LINES[e].length, 0);

/** Tapahtumakohtainen vähimmäisväli sekunteina. */
const COOLDOWN: Partial<Record<HumorEvent, number>> = {
  overload: 14, swing: 16, idle: 18, wind: 25, rain: 40, snow: 40, good: 0, perfect: 0,
  propDamage: 3, drop: 4, nearMiss: 3, misplaced: 3, recover: 12, timeLow: 30,
  craneStrain: 8, craneLow: 20, scrape: 6,
};

/** Tärkeät repliikit ohittavat yleisen hiljaisen hetken. */
const PRIORITY: Partial<Record<HumorEvent, number>> = {
  santaStart: 4, santaHappy: 6, santaMiss: 4, workerHit: 3, droneHit: 3, workerDodge: 1, break: 3, breakGlass: 3, gameOver: 5, timeUp: 5, craneBreak: 6, tickle: 6, bonusStart: 4, bonusMiss: 4, craneLow: 4, craneStrain: 3, record: 4, newMachine: 3, machine2: 3,
  machine3: 3, machine4: 3, machine5: 3, machine6: 3, pinkPraise: 4, oneMore: 4, lastLift: 3,
  van: 3, customerMove: 3, vanHit: 3, coffeeHit: 3, lost: 3, lastChance: 4, perfect: 2,
  firstSuccess: 3, propDamage: 2, combo5: 3,
};

export interface Spoken extends Line {
  event: HumorEvent;
  priority: number;
}

export class Humor {
  private lastAt = new Map<HumorEvent, number>();
  private recent: string[] = [];
  private lastSpokeAt = -999;
  private lastPriority = 0;
  private rand: () => number;

  constructor(rand: () => number = Math.random) {
    this.rand = rand;
  }

  reset(): void {
    this.lastAt.clear();
    this.lastSpokeAt = -999;
    this.lastPriority = 0;
  }

  /**
   * Valitsee repliikin tapahtumalle tai palauttaa null, jos on liian aikaista
   * puhua. `now` on sekunteja; `chance` harventaa arkisia kommentteja.
   */
  say(event: HumorEvent, now: number, chance = 1): Spoken | null {
    const lines = LINES[event];
    if (!lines || lines.length === 0) return null;
    const priority = PRIORITY[event] ?? 1;
    const cd = COOLDOWN[event] ?? 6;
    const last = this.lastAt.get(event);
    if (last !== undefined && now - last < cd) return null;
    const quiet = now - this.lastSpokeAt;
    if (quiet < 2.6 && priority <= this.lastPriority) return null;
    if (quiet < 0.9 && priority < 4) return null;
    if (chance < 1 && this.rand() > chance) return null;

    let pool = lines.filter((l) => !this.recent.includes(l.text));
    if (pool.length === 0) pool = lines.filter((l) => l.text !== this.recent[this.recent.length - 1]);
    if (pool.length === 0) pool = [...lines];
    const line = pool[Math.floor(this.rand() * pool.length) % pool.length];

    this.recent.push(line.text);
    if (this.recent.length > 28) this.recent.shift();
    this.lastAt.set(event, now);
    this.lastSpokeAt = now;
    this.lastPriority = priority;
    return { ...line, event, priority };
  }
}
