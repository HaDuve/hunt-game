// Every recording the game plays, where it comes from and what is cut out of it. All of them are CC0 (public domain): checked
// on each sound's own page. To add a sound: one line here, then `npm run sound`. The credits and the index are written from it.
export type Source = { id: number; by: string; title: string; file: string };
/** Freesound previews (320 kbit/s-class MP3): `file` is the path under cdn.freesound.org/previews. */
export const SOURCES = {
  boots: { id: 521590, by: 'Fission9', title: 'Hiking Boot Footsteps on Stone', file: '521/521590_9395330-hq.mp3' },
  grass: { id: 521587, by: 'Fission9', title: 'Hiking Boot Footsteps on Grass', file: '521/521587_9395330-hq.mp3' },
  shoes: { id: 459964, by: 'florianreichelt', title: 'Footsteps on concrete', file: '459/459964_6253486-hq.mp3' },
  tile: { id: 834027, by: 'IENBA', title: 'Footsteps On Tile', file: '834/834027_9616576-hq.mp3' },
  keys: { id: 138043, by: 'daboy291', title: 'Keys_Jingling_from_beltloop.wav', file: '138/138043_1839281-hq.mp3' },
  lid: { id: 637510, by: 'kyles', title: 'dumpster garbage bin lid heavy open thud2.flac', file: '637/637510_612689-hq.mp3' },
  radio: { id: 524205, by: 'JovianSounds', title: 'Radio Sign Off / Squelch', file: '524/524205_9561949-hq.mp3' },
  breath: { id: 554907, by: 'Nox_Sound', title: 'Male_Breath_Fast_Loop_Stereo.wav', file: '554/554907_9250976-hq.mp3' },
  cloth: { id: 493505, by: 'Joao_Janz', title: 'Clothes Rustling Movement 13_22', file: '493/493505_9961300-hq.mp3' },
  car: { id: 832395, by: 'Sadiquecat', title: 'Closing car door from the other side of the street', file: '832/832395_5287430-hq.mp3' },
  // From FSD50K, the research set of 51,197 Freesound clips with a licence for each: these are its CC0 ones.
  electric: { id: 170421, by: 'Eelke', title: 'nissan-leaf', file: 'fsd50k/dev/170421.wav' },
  golf: { id: 39120, by: 'Uganda', title: 'CAR PASS, Volkswagen Golf,  Medium speed, left to right, on gritty country road.wav', file: 'fsd50k/dev/39120.wav' },
  citycar: { id: 411841, by: 'SamuelGremaud', title: 'CAR PASSAGE - 1', file: 'fsd50k/dev/411841.wav' },
  pickup: { id: 406498, by: 'kyles', title: 'pickup truck or minivan shuttle throaty drive by pass dirt road goes offmic after pass.wav', file: 'fsd50k/dev/406498.wav' },
  motorbike: { id: 432804, by: 'JanIsAGuy', title: 'Passing motorcycle.wav', file: 'fsd50k/dev/432804.wav' },
  motorbike2: { id: 3188, by: 'Pingel', title: 'PassingMotorCycle03.wav', file: 'fsd50k/dev/3188.wav' },
  horn: { id: 164626, by: 'Adam_N', title: 'Car_horn_mid.wav', file: 'fsd50k/dev/164626.wav' },
  horn2: { id: 349922, by: 'bigmanjoe', title: 'Car Horn Honk.wav', file: 'fsd50k/eval/349922.wav' },
  skid: { id: 104026, by: 'RutgerMuller', title: 'Tires Squeaking.aif', file: 'fsd50k/dev/104026.wav' },
  tube: { id: 341275, by: 'bass-95', title: 'Inside Jubilee Line Tube Train, London', file: 'fsd50k/dev/341275.wav' },
  platform: { id: 418498, by: 'derjuli', title: 'subway door sounds and train leaving (outside)', file: 'fsd50k/dev/418498.wav' },
  gateBeep: { id: 364877, by: 'RutgerMuller', title: 'Japan_Tokyo_Train_Station_Check_In_Out_Card_2.wav', file: 'fsd50k/dev/364877.wav' },
  cardBeep: { id: 364876, by: 'RutgerMuller', title: 'Japan_Tokyo_Train_Station_Check_In_Out_Card_3.wav', file: 'fsd50k/dev/364876.wav' },
  shopDoor: { id: 399092, by: 'plasterbrain', title: '7\'11 Sliding Door', file: 'fsd50k/eval/399092.wav' },
  truckDoor: { id: 379916, by: 'theneedle.tv', title: 'Open & Close Car Door in Large Shed.wav', file: 'fsd50k/dev/379916.wav' },
  steelDoor: { id: 406197, by: 'kyles', title: 'door metal big heavy close kinda slam thud echo offmic.wav', file: 'fsd50k/dev/406197.wav' },
  fence: { id: 189223, by: 'Starvolt', title: 'Fence Rattle 2 Rear.wav', file: 'fsd50k/dev/189223.wav' },
  bag: { id: 123012, by: 'j1987', title: 'plasticbag.wav', file: 'fsd50k/dev/123012.wav' },
  coins: { id: 391951, by: 'ssierra1202', title: 'coins dropped on wood', file: 'fsd50k/dev/391951.wav' },
  nickel: { id: 181760, by: 'keweldog', title: 'nickle falling.wav', file: 'fsd50k/dev/181760.wav' },
  water: { id: 369293, by: 'georgisound', title: 'Drinking_Water.wav', file: 'fsd50k/eval/369293.wav' },
  tap: { id: 419990, by: '14G_Panska_Kaminkova_A', title: 'Running water - short', file: 'fsd50k/dev/419990.wav' },
  croissant: { id: 320674, by: 'inbeeld', title: 'eating a croissant 02.wav', file: 'fsd50k/dev/320674.wav' },
  crisps: { id: 334209, by: 'Sethroph', title: 'Eating Crisps', file: 'fsd50k/dev/334209.wav' },
  zip: { id: 388479, by: 'bbrocer', title: 'Unzip Zip with metal zipper sound.wav', file: 'fsd50k/dev/388479.wav' },
  zip2: { id: 388478, by: 'bbrocer', title: 'Zip Unzip bigger bag.wav', file: 'fsd50k/dev/388478.wav' },
  paper: { id: 367682, by: 'FunWithSound', title: 'Paper Crumble Throw Away 2.MP3', file: 'fsd50k/dev/367682.wav' },
  wings: { id: 153277, by: 'gerardcatala', title: 'Beating wings of a pigeon', file: 'fsd50k/dev/153277.wav' },
  wings2: { id: 330963, by: 'Adam_N', title: 'Bird Flap B 04.wav', file: 'fsd50k/dev/330963.wav' },
  doves: { id: 271038, by: 'FairhavenCollection', title: 'Cooing Doves', file: 'fsd50k/dev/271038.wav' },
  swoosh: { id: 402245, by: 's-cheremisinov', title: 'Simple Swoosh_06.wav', file: 'fsd50k/dev/402245.wav' },
  swoosh2: { id: 402238, by: 's-cheremisinov', title: 'Simple Swoosh_04.wav', file: 'fsd50k/dev/402238.wav' },
  swoosh3: { id: 425704, by: 'moogy73', title: 'Woosh_Low_Short_01.wav', file: 'fsd50k/dev/425704.wav' },
  impact: { id: 430977, by: 'AudioPapkin', title: 'Big impact.wav', file: 'fsd50k/dev/430977.wav' },
  carAlarm: { id: 150981, by: 'soundingoffagain', title: 'caralarm.wav', file: 'fsd50k/dev/150981.wav' },
  key: { id: 157766, by: 'Enok123', title: 'Keyboard click', file: 'fsd50k/dev/157766.wav' },
  click: { id: 414763, by: 'michorvath', title: 'Click', file: 'fsd50k/dev/414763.wav' },
} satisfies Record<string, Source>;

/** The short sounds, all on one sheet. `at`: where each take starts in its source and how long it is (seconds). `peak`: how loud
 *  its loudest take is made (dBFS); the others keep some of their own difference, so no two steps are the same. `low`: rumble
 *  below this many Hz is cut. `high`: and what is sharp above this many. */
export const CUTS: Record<string, { from: keyof typeof SOURCES; at: [number, number][]; peak: number; low: number; high?: number }> = {
  boots: { from: 'boots', at: [[0.085, 0.34], [0.685, 0.34], [1.245, 0.34], [1.795, 0.34], [2.385, 0.34], [3.005, 0.34]], peak: -3, low: 45 },
  grass: { from: 'grass', at: [[0.085, 0.42], [0.795, 0.42], [1.475, 0.42], [2.265, 0.42], [3.045, 0.42], [3.785, 0.42]], peak: -5, low: 60, high: 7000 },
  shoes: { from: 'shoes', at: [[0.325, 0.24], [1.205, 0.24], [2.565, 0.24], [3.295, 0.26], [5.095, 0.28], [5.645, 0.24], [7.865, 0.24], [8.335, 0.24], [11.765, 0.26], [15.565, 0.24]], peak: -5, low: 60 },
  tile: { from: 'tile', at: [[0.005, 0.3], [0.895, 0.32], [1.815, 0.32], [2.735, 0.32], [3.655, 0.3], [4.575, 0.3], [5.495, 0.32]], peak: -5, low: 60 },
  keys: { from: 'keys', at: [[1.18, 0.5], [3.0, 0.42], [5.1, 0.36], [7.03, 0.42], [9.16, 0.36], [11.23, 0.36]], peak: -8, low: 900, high: 7000 },
  lidUp: { from: 'lid', at: [[0.07, 0.75]], peak: -4, low: 40 },
  lidDown: { from: 'lid', at: [[1.96, 1.0]], peak: -3, low: 40 },
  radio: { from: 'radio', at: [[0, 0.24]], peak: -5, low: 200 },
  breathIn: { from: 'breath', at: [[0.05, 0.42], [1.06, 0.42], [2.05, 0.44], [3.06, 0.44]], peak: -9, low: 120 },
  breathOut: { from: 'breath', at: [[0.52, 0.5], [1.52, 0.5], [2.53, 0.5], [3.57, 0.5]], peak: -6, low: 120 },
  cloth: { from: 'cloth', at: [[0.07, 0.55]], peak: -8, low: 100, high: 5000 },
  car: { from: 'car', at: [[0.05, 1.1]], peak: -6, low: 60, high: 3000 },
};
/** Where the click stands that opens a sheet (seconds): decoders shift an MP3 by a few hundredths, the click says by how much. */
export const SYNC_AT = 0.2;
