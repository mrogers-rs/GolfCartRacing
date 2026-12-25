/* The eight cups, their look, and all 32 courses.
   pts:   route control points in tens of metres. loop: closed circuit with laps; otherwise a one-way run.
   hills: height of the rolling terrain in metres.  fall: total drop from start to finish on one-way runs.
   kicks / leaps / bridges / crests / pads / items: how many of each the course builder places.
   folk:  golfers on and around the path.   ai: rival pace (1 is a very quick lap).   w: half the path width. */
export const THEMES = {
  meadow: { sky: [0x2f86e0, 0xbfe4f7], cloud: 0.5, sun: [-0.5, 0.75, 0.35], sunC: 0xfff1d6, sunI: 3.0, hemi: [0xcfe8ff, 0x6f9440, 1.15], fog: [0xc4e2f0, 240, 900],
    rough: [0x4d8f2c, 0x66a637], fair: [0x74bd3f, 0x86cc4a], green: 0x97dd5c, sand: 0xf4e3b8, path: 0xd3cbbd, trees: { oak: 5, birch: 2, pine: 1 }, leaf: [0x3f8a2b, 0x5ba534, 0x2f7527], house: 'cottage', far: [0x6f9f78, 60], water: [0x1c7fa8, 0x5fd0d8] },
  lake: { sky: [0x2a7fd8, 0xcdeaf6], cloud: 0.42, sun: [0.55, 0.7, 0.4], sunC: 0xfff4e0, sunI: 3.1, hemi: [0xd4ecff, 0x64904a, 1.1], fog: [0xc6e4ee, 240, 900],
    rough: [0x3f8a34, 0x58a040], fair: [0x68b946, 0x7ac852], green: 0x8fdb62, sand: 0xf7ecd0, path: 0xcfc9bf, trees: { willow: 3, oak: 3, birch: 2 }, leaf: [0x4a9438, 0x6cab42, 0x357a35], house: 'lake', far: [0x5f8f88, 70], water: [0x11709f, 0x4fc6d6] },
  pine: { sky: [0x3f8fd6, 0xd6e9ee], cloud: 0.55, sun: [-0.65, 0.55, -0.3], sunC: 0xffecc8, sunI: 3.0, hemi: [0xc9e2f0, 0x55713c, 1.05], fog: [0xc2d9dc, 170, 760],
    rough: [0x3a7430, 0x4f8a3a], fair: [0x5fae41, 0x70bd4c], green: 0x86d35a, sand: 0xefe2c2, path: 0xb9aa94, trees: { pine: 8, spruce: 3 }, leaf: [0x2b6a35, 0x3a7c3c, 0x22582f], house: 'lodge', far: [0x4d7566, 110], water: [0x135f80, 0x3fa9b4] },
  desert: { sky: [0x2178d2, 0xf2dcb6], cloud: 0.15, sun: [-0.45, 0.8, 0.25], sunC: 0xfff0cf, sunI: 3.4, hemi: [0xe3ecff, 0xb98a55, 1.05], fog: [0xeed7b2, 260, 1000],
    rough: [0xcf9f63, 0xddb277], fair: [0x6dba3f, 0x80c94b], green: 0x95dc5c, sand: 0xfbeccb, path: 0xb98a66, trees: { cactus: 5, palm: 2, bush: 3 }, leaf: [0x5b8f45, 0x6da050, 0x4a7c3c], house: 'adobe', far: [0xc07a4c, 100, 'mesa'], water: [0x138aa0, 0x5fd8cf], dry: 1 },
  links: { sky: [0x3b8ddb, 0xdcebf0], cloud: 0.62, sun: [0.5, 0.6, -0.5], sunC: 0xfff2dc, sunI: 2.9, hemi: [0xd6e8f5, 0x7d8a4a, 1.15], fog: [0xd0e3ea, 240, 1000],
    rough: [0x8f9a45, 0xa9a854], fair: [0x6fb04a, 0x80bd55], green: 0x8fd061, sand: 0xf0dfb4, path: 0xc9bfa9, trees: { gorse: 7, pine: 1 }, leaf: [0x5b7a38, 0x72893f, 0x4c6a33], house: 'stone', far: [0x7d9a80, 40], water: [0x0f5f93, 0x3fb3c6], sea: 1 },
  autumn: { sky: [0x4d8fd0, 0xffe0b4], cloud: 0.4, sun: [-0.8, 0.36, 0.3], sunC: 0xffd49a, sunI: 3.4, hemi: [0xdfe2ee, 0x8a7440, 1.0], fog: [0xf0d9b4, 190, 820],
    rough: [0x7d8f38, 0x979c42], fair: [0x77b043, 0x89bd4d], green: 0x99cf5a, sand: 0xf3e2bb, path: 0xb8aa98, trees: { maple: 8, birch: 2, pine: 1 }, leaf: [0xd9622b, 0xe89a2c, 0xc23c2a], house: 'stone', far: [0xa8885c, 90], water: [0x245f7c, 0x6fb0b4] },
  alpine: { sky: [0x1f6fcf, 0xd2e8f8], cloud: 0.35, sun: [0.5, 0.72, 0.35], sunC: 0xfffaf0, sunI: 3.2, hemi: [0xdcecff, 0x6b8a58, 1.15], fog: [0xcfe2f0, 230, 1100],
    rough: [0x4a8a3a, 0x63a048], fair: [0x69b84a, 0x7cc855], green: 0x91da62, sand: 0xf5efe2, path: 0xb4b0a8, trees: { spruce: 8, pine: 2 }, leaf: [0x24603a, 0x2f7040, 0x1d5232], house: 'chalet', far: [0x7f93ad, 260, 'snow'], water: [0x0f7fa8, 0x58d6da], rocks: 1 },
  tropic: { sky: [0x2f6fc8, 0xffc48c], cloud: 0.45, sun: [0.8, 0.3, 0.35], sunC: 0xffc081, sunI: 3.5, hemi: [0xe6d9f0, 0x7a8a48, 1.05], fog: [0xffd0a4, 230, 1000],
    rough: [0x3f8c3c, 0x57a144], fair: [0x5fba48, 0x72c953], green: 0x86dd62, sand: 0xfdf0d4, path: 0xd6c3a6, trees: { palm: 7, bush: 3, blossom: 2 }, leaf: [0x3a9040, 0x57a83e, 0x2b7a3a], house: 'villa', far: [0xb08078, 120], water: [0x0f86a8, 0x4fdccf], sea: 2 },
  night: { sky: [0x0a1238, 0x3a3f7c], cloud: 0.3, sun: [-0.4, 0.6, 0.45], sunC: 0xb7c8ff, sunI: 1.5, hemi: [0x8fa0e6, 0x34523a, 1.15], fog: [0x333a70, 170, 800],
    rough: [0x3f7a40, 0x4f8c49], fair: [0x57a650, 0x66b65a], green: 0x7fd36c, sand: 0xe6dcc4, path: 0xa9a7b4, trees: { blossom: 5, oak: 3, spruce: 2 }, leaf: [0x3a7a3f, 0x4a8c45, 0x2f6a3a], house: 'villa', far: [0x2b2f63, 110], water: [0x142a66, 0x3f62b0], night: 1 },
};

export const CUPS = [
  { name: 'Meadow Cup', theme: 'meadow', tag: 'Gentle parkland to learn the ropes' },
  { name: 'Lakeside Cup', theme: 'lake', tag: 'Ponds, creeks and wooden bridges' },
  { name: 'Pine Ridge Cup', theme: 'pine', tag: 'Tall timber and proper hills' },
  { name: 'Desert Cup', theme: 'desert', tag: 'Sand on every side' },
  { name: 'Links Cup', theme: 'links', tag: 'Sea cliffs, gorse and pot bunkers' },
  { name: 'Autumn Cup', theme: 'autumn', tag: 'Fast lanes under falling leaves' },
  { name: 'Alpine Cup', theme: 'alpine', tag: 'Long drops and very big air' },
  { name: 'Champions Cup', theme: 'tropic', tag: 'Sunset islands and a midnight finale' },
];

const c = (name, desc, pts, o) => Object.assign({ name, desc, pts, loop: true, laps: 2, w: 6, hills: 6, scale: 130, kicks: 1, crests: 1, leaps: 0, bridges: 0, ponds: 2, pads: 2, items: 4, folk: 8, ai: 0.8 }, o);

export const COURSES = [
  /* ---------- 1 Meadow Cup ---------- */
  c('First Tee', 'Two easy laps around the front nine. Mind the members.', [[0, 0], [0, 16], [8, 25], [19, 21], [21, 8], [14, -5], [5, -9]], { ai: 0.7, hills: 5, folk: 7, w: 6.6 }),
  c('Buttercup Bend', 'Sweeping bends past the duck pond, with one good hop.', [[0, 0], [2, 18], [13, 24], [16, 13], [26, 10], [33, 20], [41, 10], [34, -5], [16, -9]], { ai: 0.72, hills: 7, folk: 8, w: 6.4 }),
  c('Clubhouse Loop', 'Past the terrace, round the practice green and back for lunch.', [[0, 0], [0, 20], [-9, 30], [2, 38], [16, 33], [15, 19], [27, 13], [27, -3], [13, -10]], { ai: 0.74, hills: 8, bridges: 1, folk: 10 }),
  c('Rolling Acres', 'One long run over every hill in the county.', [[0, 0], [2, 20], [16, 34], [12, 52], [26, 64], [44, 58], [54, 72], [48, 92], [62, 104]], { loop: false, ai: 0.76, hills: 12, fall: 14, kicks: 3, crests: 4, pads: 4, items: 6, folk: 14 }),
  /* ---------- 2 Lakeside Cup ---------- */
  c('Mallard Pond', 'Water left, water right, and a bridge in the middle.', [[0, 0], [-4, 16], [6, 28], [20, 26], [26, 14], [38, 12], [40, -2], [26, -10], [10, -10]], { ai: 0.765, bridges: 1, ponds: 4, hills: 6, folk: 9 }),
  c('Lily Pad Leap', 'The bridge is out. Keep your foot down.', [[0, 0], [0, 24], [12, 32], [22, 22], [18, 8], [28, -2], [22, -16], [6, -14]], { ai: 0.775, bridges: 1, leaps: 1, ponds: 4, hills: 7, folk: 10 }),
  c('Boathouse Bridges', 'Three bridges, three chances to get wet.', [[0, 0], [6, 18], [-4, 32], [8, 44], [24, 38], [24, 24], [36, 14], [32, -4], [14, -10]], { ai: 0.785, bridges: 3, ponds: 4, hills: 8, folk: 11 }),
  c('Creekside Dash', 'Follow the creek downhill to the old mill.', [[0, 0], [-6, 18], [6, 34], [24, 36], [34, 50], [26, 68], [38, 84], [58, 84], [68, 100], [64, 118]], { loop: false, ai: 0.795, hills: 10, fall: 26, bridges: 2, leaps: 1, kicks: 2, crests: 3, pads: 4, items: 6, folk: 15, ponds: 4 }),
  /* ---------- 3 Pine Ridge Cup ---------- */
  c('Timber Trail', 'A quick path through very solid trees.', [[0, 0], [4, 20], [18, 24], [22, 38], [38, 36], [40, 20], [28, 10], [30, -6], [12, -12]], { ai: 0.8, hills: 13, kicks: 2, folk: 10, w: 5.8 }),
  c('Woodpecker Way', 'Tight switchbacks with squirrels for spectators.', [[0, 0], [-2, 22], [8, 32], [16, 20], [26, 20], [28, 38], [42, 36], [42, 14], [34, -4], [16, -8]], { ai: 0.81, hills: 15, folk: 11, w: 5.8, crests: 2 }),
  c('Lumberjack Loop', 'Up the ridge, over the top, hold on.', [[0, 0], [6, 24], [0, 42], [14, 54], [30, 46], [28, 30], [40, 18], [36, 0], [18, -10]], { ai: 0.82, hills: 20, kicks: 2, crests: 2, bridges: 1, folk: 12, w: 5.8 }),
  c('Ridge Runner', 'From the lookout to the lodge, mostly downhill.', [[0, 0], [10, 16], [4, 34], [18, 46], [36, 40], [48, 54], [40, 72], [54, 86], [74, 80], [86, 94], [80, 112]], { loop: false, ai: 0.83, hills: 16, fall: 46, kicks: 3, crests: 4, leaps: 1, pads: 4, items: 6, folk: 16, w: 5.8 }),
  /* ---------- 4 Desert Cup ---------- */
  c('Cactus Flats', 'Fast, flat and prickly.', [[0, 0], [0, 28], [14, 38], [32, 34], [38, 18], [30, 6], [34, -10], [16, -16]], { ai: 0.835, hills: 7, kicks: 2, folk: 10, pads: 3, ponds: 1 }),
  c('Mirage Greens', 'That water is real. Probably.', [[0, 0], [-6, 20], [6, 34], [22, 28], [34, 38], [48, 28], [44, 10], [30, 6], [24, -10], [8, -14]], { ai: 0.845, hills: 10, leaps: 1, kicks: 2, folk: 11, ponds: 3 }),
  c('Rattlesnake Run', 'It winds, it hisses, it bites.', [[0, 0], [4, 20], [-6, 34], [6, 46], [20, 38], [18, 20], [32, 14], [42, 28], [54, 18], [48, -2], [30, -8], [14, -14]], { ai: 0.855, hills: 12, kicks: 2, crests: 2, folk: 13, ponds: 1, w: 5.8 }),
  c('Mesa Drop', 'Off the mesa and down through the canyon.', [[0, 0], [-8, 20], [4, 38], [22, 36], [30, 54], [20, 72], [34, 88], [54, 80], [66, 96], [62, 116], [76, 130]], { loop: false, ai: 0.865, hills: 16, fall: 60, kicks: 4, crests: 3, leaps: 2, pads: 5, items: 7, folk: 16, ponds: 1 }),
  /* ---------- 5 Links Cup ---------- */
  c('Lighthouse Links', 'Out along the cliffs, home on the wind.', [[0, 0], [2, 26], [-6, 42], [8, 54], [24, 46], [26, 28], [40, 18], [38, 0], [20, -10]], { ai: 0.865, hills: 12, kicks: 2, crests: 2, folk: 12 }),
  c('Pot Bunker Alley', 'Fifty bunkers. All of them hungry.', [[0, 0], [-4, 22], [10, 32], [24, 24], [36, 34], [52, 30], [54, 12], [42, 4], [28, 4], [20, -12], [6, -14]], { ai: 0.875, hills: 10, kicks: 2, folk: 13, bunk: 2.2, w: 5.6 }),
  c('Gull Rock', 'Up to the rock and straight off the other side.', [[0, 0], [8, 22], [0, 40], [16, 50], [30, 38], [44, 46], [58, 34], [50, 16], [56, -2], [38, -12], [18, -12]], { ai: 0.885, hills: 18, kicks: 3, crests: 2, leaps: 1, folk: 14, w: 5.6 }),
  c('Gale Force Nine', 'Nine holes of coastline, one way, no refunds.', [[0, 0], [10, 18], [28, 18], [38, 34], [28, 50], [38, 68], [58, 66], [70, 80], [64, 98], [78, 112], [96, 108], [108, 122]], { loop: false, ai: 0.895, hills: 18, fall: 30, kicks: 4, crests: 4, leaps: 2, pads: 5, items: 7, folk: 18, w: 5.6 }),
  /* ---------- 6 Autumn Cup ---------- */
  c('Maple Hollow', 'Leaves on the path, bridges in the mist.', [[0, 0], [-2, 24], [12, 34], [20, 48], [36, 44], [38, 28], [28, 16], [42, 4], [34, -12], [14, -12]], { ai: 0.895, hills: 16, bridges: 2, kicks: 2, folk: 13, w: 5.6 }),
  c('Cider Mill', 'Round the mill pond twice, then once more for luck.', [[0, 0], [4, 22], [-8, 34], [-2, 50], [16, 52], [24, 36], [40, 38], [48, 22], [36, 8], [40, -10], [20, -14]], { ai: 0.905, laps: 3, hills: 14, bridges: 1, leaps: 1, kicks: 2, folk: 14, ponds: 4, w: 5.6 }),
  c('Harvest Hairpins', 'Bring brakes.', [[0, 0], [0, 26], [9, 32], [16, 24], [15, 10], [25, 5], [32, 14], [30, 34], [41, 39], [49, 29], [47, 4], [35, -12], [14, -13]], { ai: 0.915, hills: 14, kicks: 2, folk: 14, w: 5.4 }),
  c('Goldleaf Gorge', 'Down the gorge at last light.', [[0, 0], [12, 16], [6, 36], [22, 48], [42, 42], [54, 56], [46, 76], [58, 92], [80, 90], [90, 108], [82, 126], [96, 140]], { loop: false, ai: 0.925, hills: 20, fall: 64, kicks: 4, crests: 4, leaps: 3, bridges: 1, pads: 5, items: 7, folk: 19, w: 5.4 }),
  /* ---------- 7 Alpine Cup ---------- */
  c('Edelweiss Express', 'Mountain air, mostly under your wheels.', [[0, 0], [6, 26], [-4, 44], [12, 56], [30, 48], [46, 54], [54, 36], [40, 22], [44, 2], [24, -10]], { ai: 0.925, hills: 26, kicks: 3, crests: 3, folk: 13, w: 5.6 }),
  c('Glacier Greens', 'Turquoise water, white peaks, blind crests.', [[0, 0], [-8, 22], [4, 38], [22, 34], [28, 50], [46, 52], [54, 34], [42, 20], [52, 4], [38, -12], [14, -14]], { ai: 0.935, hills: 26, kicks: 2, crests: 3, leaps: 2, bridges: 1, ponds: 4, folk: 14, w: 5.4 }),
  c('Summit Swing', 'Climb to the flag and swing back down.', [[0, 0], [4, 28], [16, 36], [12, 54], [28, 64], [44, 54], [40, 36], [54, 26], [58, 6], [40, -4], [24, -16], [8, -14]], { ai: 0.945, hills: 34, scale: 170, kicks: 3, crests: 3, leaps: 1, folk: 15, w: 5.4 }),
  c('The Big Slice', 'Summit to valley. A hundred metres of down.', [[0, 0], [-10, 20], [4, 38], [24, 32], [38, 46], [30, 68], [46, 82], [68, 74], [82, 90], [74, 112], [90, 126], [112, 120], [122, 138]], { loop: false, ai: 0.955, hills: 22, fall: 105, kicks: 5, crests: 4, leaps: 3, pads: 6, items: 8, folk: 20, w: 5.6 }),
  /* ---------- 8 Champions Cup ---------- */
  c('Coconut Cove', 'Island golf at sunset with very little beach to spare.', [[0, 0], [8, 22], [-2, 40], [12, 54], [32, 50], [36, 32], [52, 28], [60, 12], [46, -4], [22, -10]], { ai: 0.95, hills: 14, bridges: 2, kicks: 3, leaps: 1, folk: 15, w: 5.4 }),
  c('Volcano Fairways', 'The hill is warm and the greens are quick.', [[0, 0], [-6, 24], [8, 38], [2, 56], [20, 66], [36, 54], [30, 36], [46, 26], [60, 34], [70, 16], [54, 0], [32, 4], [18, -12]], { ai: 0.96, hills: 32, scale: 160, kicks: 3, crests: 3, leaps: 2, folk: 16, w: 5.4 }),
  c('Blossom at Midnight', 'Lanterns, cherry trees and fast company.', [[0, 0], [2, 26], [-8, 40], [4, 54], [20, 46], [20, 28], [32, 18], [44, 30], [40, 48], [56, 56], [66, 40], [58, 18], [64, 0], [44, -12], [18, -14]], { theme: 'night', ai: 0.97, hills: 18, bridges: 3, kicks: 3, leaps: 1, folk: 17, w: 5.2 }),
  c('The Nineteenth Hole', 'Three laps under the lights. Winner buys nothing.', [[0, 0], [-4, 28], [10, 40], [4, 58], [20, 70], [38, 62], [34, 44], [48, 34], [62, 44], [76, 32], [70, 12], [54, 10], [52, -8], [32, -16], [12, -14]], { theme: 'night', ai: 0.985, laps: 3, hills: 24, bridges: 2, kicks: 4, crests: 3, leaps: 2, pads: 4, items: 6, folk: 20, w: 5.2 }),
].map((o, i) => Object.assign(o, {
  twist: [3, 5, 6, 9, 7, 8, 9, 12][i % 8] * (i === 31 ? 0.55 : 1) + (i >> 3) * 2.2, size: o.loop ? (o.laps === 3 ? (i === 31 ? 0.6 : 0.58) : i < 8 ? 1 : i === 30 ? 0.66 : i === 29 ? 0.7 : 0.8) : 0.9, id: i + 1, cup: Math.floor(i / 4), slot: i % 4, theme: o.theme || CUPS[Math.floor(i / 4)].theme, seed: 1000 + i * 77,
}));

export const RIVALS = [
  { name: 'Birdie Malone', shirt: 0xf26ca7, skin: 0xe8b48c }, { name: 'Chip Shotwell', shirt: 0x2f7de1, skin: 0xf0c8a0 },
  { name: 'Sandy Trapp', shirt: 0xf5b82e, skin: 0x9a6440 }, { name: 'Bogey Barnes', shirt: 0x6b4fc9, skin: 0xc98d62 },
  { name: 'Eagle Eye Ed', shirt: 0xe2432b, skin: 0xf0c8a0 }, { name: 'Mulligan Mae', shirt: 0x1fa37a, skin: 0x7a4b2e },
  { name: 'Putts McGee', shirt: 0xff8a34, skin: 0xe8b48c },
];
