/* The garage. ev: electric (instant launch, quiet, boosts last 20% longer). Gas carts pull harder at the top end.
   acc, top, grip, steer follow the same scale as ClassicTruckRace. rough / sand: how much of the off-path penalty the cart shrugs off (0..1).
   mass: who wins a bump.  cup: number of cups to finish before it unlocks.  st: bars shown in the garage (launch, top speed, handling, off-path). */
export const CARTS = [
  { id: 'fairway', name: 'Fairway Classic', ev: 1, cup: 0, body: 'classic', c1: 0xf7f4ea, c2: 0x2f8f4e, seat: 0xd9b98a, roof: 0xf7f4ea, acc: 15, top: 29.4, grip: 3.9, steer: 2.7, rough: 0.1, sand: 0, mass: 1, st: [6, 4, 7, 3], blurb: 'The one every club has forty of. Honest, quiet, easy to place.' },
  { id: 'putter', name: 'Putter 440', ev: 0, cup: 0, body: 'classic', c1: 0xd8352a, c2: 0xf4ead2, seat: 0x3a3230, roof: 0xf4ead2, acc: 13.2, top: 30.4, grip: 3.6, steer: 2.55, rough: 0.15, sand: 0, mass: 1.05, st: [4, 5, 6, 4], blurb: 'Two-stroke rattle and a heart of gold. Slow off the tee, quick on the straights.' },
  { id: 'links', name: 'Links Lounger', ev: 1, cup: 1, body: 'woody', c1: 0x1f8f94, c2: 0xb87a42, seat: 0xf2e6c8, roof: 0xf2e6c8, acc: 15.8, top: 30, grip: 4.1, steer: 2.6, rough: 0.1, sand: 0.1, mass: 1.1, st: [7, 5, 7, 3], blurb: 'Timber sides, surfboard manners. Glued to the path.' },
  { id: 'mudhopper', name: 'Mudhopper', ev: 0, cup: 2, body: 'lifted', c1: 0x5f7a35, c2: 0x23262a, seat: 0x2b2a28, roof: 0x2b2a28, acc: 15, top: 30.2, grip: 4, steer: 2.6, rough: 0.8, sand: 0.45, mass: 1.25, st: [6, 5, 6, 9], blurb: 'Lifted, knobbly and uninvited. Rough is just more road.' },
  { id: 'volt', name: 'Volt Caddy GT', ev: 1, cup: 3, body: 'sport', c1: 0x2f6df0, c2: 0xf3f6fa, seat: 0xf3f6fa, roof: 0x1c2430, acc: 18, top: 30.8, grip: 4.1, steer: 2.8, rough: 0.1, sand: 0, mass: 0.95, st: [9, 6, 8, 2], blurb: 'Silent, then gone. The best launch in the clubhouse.' },
  { id: 'fifty7', name: "Fairlane '57", ev: 0, cup: 4, body: 'retro', c1: 0x6fc9c0, c2: 0xfdf7ea, seat: 0xc8322b, roof: 0xfdf7ea, acc: 15.2, top: 32.4, grip: 3.8, steer: 2.5, rough: 0.2, sand: 0.1, mass: 1.2, st: [6, 8, 6, 4], blurb: 'Fins, chrome and whitewalls. Loves a long straight.' },
  { id: 'dune', name: 'Dune Wedge', ev: 0, cup: 5, body: 'buggy', c1: 0xff8a1f, c2: 0x23262a, seat: 0x23262a, roof: 0x23262a, acc: 16.8, top: 31.6, grip: 4.2, steer: 2.8, rough: 0.7, sand: 0.95, mass: 1, st: [7, 7, 8, 10], blurb: 'Bunkers are shortcuts now.' },
  { id: 'limo', name: 'Country Club Six', ev: 1, cup: 6, body: 'limo', c1: 0x2a1f3d, c2: 0xd9b440, seat: 0xf4ead2, roof: 0x2a1f3d, acc: 17.4, top: 32.6, grip: 4, steer: 2.45, rough: 0.3, sand: 0.2, mass: 1.6, st: [8, 8, 5, 5], blurb: 'Six seats, one driver, zero patience. Nobody bumps this.' },
  { id: 'hotrod', name: 'Nine-Iron Hot Rod', ev: 0, cup: 7, body: 'hotrod', c1: 0x1b1b20, c2: 0xff5a1e, seat: 0xc8322b, roof: 0x1b1b20, acc: 18.2, top: 34, grip: 4, steer: 2.7, rough: 0.25, sand: 0.1, mass: 1.15, st: [9, 10, 7, 4], blurb: 'Someone put a truck engine in a golf cart. That someone was right.' },
  { id: 'eagle', name: 'Golden Eagle', ev: 1, cup: 8, body: 'future', c1: 0xe8b93a, c2: 0x15171c, seat: 0x15171c, roof: 0x15171c, acc: 20, top: 34.2, grip: 4.5, steer: 2.9, rough: 0.5, sand: 0.5, mass: 1.2, st: [10, 10, 10, 7], blurb: 'Champions only. It hums the national anthem.' },
];
export const BOOSTS = {
  tee: { name: 'Turbo Tee', t: 1.6, k: 0.36, c: 0xff5a3c },
  drink: { name: 'Sports Drink', t: 3, k: 0.22, c: 0x35c8ff },
  driver: { name: 'Big Driver', t: 1.1, k: 0.58, c: 0xa35bff },
  gold: { name: 'Golden Ball', t: 3, k: 0.32, c: 0xffc933, ghost: 1 },
};
