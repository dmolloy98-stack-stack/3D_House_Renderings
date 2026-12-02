// Plan data for 200 Avenida San Carlos, taken off the LL Design floor plan (sheet 001)
// Units: feet. Plan x runs east, plan y runs south (front of house). World: X = x, Z = y, Y = up.

// Wall boxes: [x1, y1, x2, y2, height, openings]
// Openings run along the wall's long axis: [from, to, sill, head, type, opts]
export const WALLS = [
  // ---- Great room shell (11'-0" ceilings, 11'-6" plate)
  [0, 0, 16.0, 0.47, 13.33, [[2.7, 12.7, 0, 7.5, 'slider']]],                // nook 10'-0"x7'-6" slider
  [0, 0.47, 0.47, 28.7, 13.33, []],                                            // kitchen west (range wall)
  [15.6, 0.47, 16.0, 8.6, 11.5, [[0.75, 8.4, 0, 10, 'pocket']]],             // 7'-8"x10'-0" pocket system to patio
  [15.3, 8.6, 16.3, 10.6, 11.5, []],                                          // pier
  [16.3, 9.5, 32.3, 10.2, 11.5, [[16.3, 32.3, 0, 10, 'pocket']]],            // 16'-0"x10'-0" 4-panel pocket system
  [32.3, 9.2, 36.9, 10.6, 13.33, []],                                          // pocket housing
  [34.2, 10.6, 34.6, 39.85, 13.33, []],                                        // living media wall / bedroom wing
  [0.47, 28.27, 18.93, 28.7, 11.5, []],                                       // kitchen / garage
  [18.93, 28.27, 34.2, 28.7, 11.5, [[18.93, 34.2, 0, 9, 'opening']]],        // ceiling step living -> gallery

  // ---- Garage
  [0, 28.7, 0.47, 48.2, 13.33, []],
  [0, 47.7, 18.45, 48.2, 13.33, [[1.2, 17.2, 0, 8, 'garage']]],                  // 16'-0"x8'-0" roll up
  [18.37, 28.7, 18.93, 47.7, 10, [[40.4, 43.2, 0, 8, 'door', { hinge: 'a', swing: -1 }]]],

  // ---- Laundry / entry front
  [18.45, 47.7, 18.95, 53.0, 11.5, []],
  [18.45, 52.55, 29.5, 53.0, 11.5, [[26.6, 28.6, 2.5, 8, 'window']]],          // 2'-0"x5'-6" casement
  [29.05, 50.0, 29.5, 52.55, 9.5, []],
  [29.05, 49.7, 34.6, 50.15, 9.5, [[29.95, 32.95, 0, 8, 'frontdoor', { hinge: 'a', swing: -1 }], [33.05, 33.9, 0, 8, 'sidelite']]],
  [34.15, 50.15, 34.6, 55.25, 11.5, []],
  [34.15, 54.8, 59.2, 55.25, 11.5, [[37.7, 41.7, 2.5, 8, 'window2'], [47.4, 49.4, 2.5, 8, 'window'], [56.3, 58.3, 2.5, 8, 'window']]],
  [58.8, 52.55, 59.25, 55.25, 11.5, []],
  [59.25, 52.55, 64.75, 53.0, 11.5, []],
  [64.3, 25.35, 64.75, 52.55, 11.5, [[33.4, 35.4, 5.5, 7.5, 'window'], [37.5, 41.5, 5.5, 7.5, 'window'], [46.5, 48.5, 5.5, 7.5, 'window']]],
  [49.65, 24.9, 64.75, 25.35, 11.5, [[52.75, 58.75, 3.6, 7.1, 'window']]],    // 6'-0"x3'-6" slider over tub
  [49.65, 18.4, 50.1, 24.9, 11.5, []],
  [34.2, 18.4, 50.1, 18.85, 11.5, [[37.3, 47.3, 0, 8, 'slider2']]],            // 10'-0"x8'-0" door system

  // ---- Interior
  [34.2, 39.85, 34.6, 43.25, 9.5, [[39.85, 43.25, 0, 8, 'opening']]],
  [34.2, 43.25, 34.6, 50.15, 9.5, []],
  [18.93, 33.5, 25.8, 33.85, 9.5, []],                                        // powder N
  [25.4, 33.85, 25.8, 39.65, 9.5, [[36.65, 39.45, 0, 8, 'door', { hinge: 'b', swing: -1 }]]],
  [18.93, 39.65, 25.8, 40.0, 9.5, []],                                        // powder S
  [18.93, 43.75, 25.8, 44.15, 9.5, [[22.3, 25.1, 0, 8, 'door', { hinge: 'b', swing: 1 }]]],
  [25.35, 44.15, 25.8, 52.55, 9.5, []],                                       // laundry E / entry bench wall
  [34.6, 32.0, 49.65, 32.3, 9.5, [[41.2, 43.75, 0, 8, 'opening'], [46.6, 49.4, 0, 8, 'door', { hinge: 'a', swing: -1 }]]],
  [34.6, 39.6, 46.4, 39.95, 9.5, []],
  [46.0, 32.3, 46.4, 39.6, 9.5, []],
  [49.65, 25.35, 50.1, 43.25, 9.5, [[28.4, 31.0, 0, 8, 'barn'], [36.5, 39.3, 0, 8, 'door', { hinge: 'a', swing: 1 }]]],
  [34.6, 43.25, 64.3, 43.65, 9.5, [[41.1, 43.9, 0, 8, 'door', { hinge: 'b', swing: 1 }], [47.0, 49.6, 0, 8, 'door', { hinge: 'a', swing: 1 }]]],
  [46.7, 43.65, 47.0, 49.0, 9.5, []],
  [44.2, 49.3, 44.5, 54.8, 9.5, []],
  [44.5, 49.0, 46.7, 49.3, 9.5, []],
  [58.8, 43.65, 59.2, 52.55, 9.5, [[43.9, 46.5, 0, 8, 'door', { hinge: 'a', swing: 1 }]]],
  [50.1, 35.85, 64.3, 36.15, 9.5, []],
  [57.1, 32.3, 57.5, 35.85, 9.5, []],
  [57.5, 32.25, 64.3, 32.6, 9.5, [[57.6, 60.2, 0, 8, 'door', { hinge: 'a', swing: 1 }]]],
];

// Rooms: rects [x1,y1,x2,y2]. Order matters for lookup (first match wins).
// zones: sub-rects with their own wall finish; variant zones swap with the option toggles.
export const ROOMS = [
  { id: 'nook', name: 'Dining Nook', rects: [[0.47, 0.47, 15.6, 9.0]], clg: 11, floor: 'oakFloor', walls: 'paint',
    notes: ['Paint grade glass uppers, white oak lowers', '4x4 Casablanca zellige splash', 'Taj Mahal slab, beverage fridge', 'Chandelier over dining table'] },
  { id: 'kitchen', name: 'Kitchen', rects: [[0.47, 9.0, 16.0, 28.27]], clg: 11, floor: 'oakFloor', walls: 'paint',
    notes: ['White oak micro shaker island & range wall', 'Taj Mahal slab with full selfsplash', 'Squared plaster hood', 'Reeded apron sink, brass semi-flush mounts'] },
  { id: 'living', name: 'Living Room', rects: [[16.0, 10.2, 34.2, 28.27]], clg: 11, floor: 'oakFloor', walls: 'paint',
    notes: ['Paint grade micro shaker media built-in', 'Shiplap back, white oak top & floating shelves', 'Sconces over built-in, 65" TV', '16\'-0" x 10\'-0" pocket doors to patio'] },
  { id: 'patio', name: 'Covered Patio', rects: [[16.0, 0.0, 34.5, 9.45]], clg: 11, floor: 'paver', walls: 'stucco', outdoor: true,
    notes: ['11\'-0" covered ceiling', 'Pocket doors open the great room fully'] },
  { id: 'gallery', name: 'Gallery', rects: [[18.93, 28.7, 34.2, 33.5], [25.8, 33.5, 34.2, 40.0]], clg: 9, floor: 'oakFloor', walls: 'paint',
    notes: ['White oak lowers with floating shelves', 'Taj Mahal top at drop area', '4040 skylight'] },
  { id: 'entry', name: 'Entry', rects: [[25.8, 40.0, 34.2, 49.7], [25.8, 49.7, 29.05, 52.55]], clg: 9, floor: 'oakFloor', walls: 'entryBB',
    notes: ['10" horizontal board & batten wraps the walls', 'White oak bench & drop zone, Taj Mahal top', 'White oak front door with sidelite', 'Woven chandelier hung flush'] },
  { id: 'mud', name: 'Garage Hall', rects: [[18.93, 40.0, 25.8, 43.75]], clg: 9, floor: 'oakFloor', walls: 'paint', notes: ['Door to garage'] },
  { id: 'powder', name: 'Powder Bath', rects: [[18.93, 33.85, 25.4, 39.65]], clg: 9, floor: 'oakFloor', walls: 'romanClay',
    notes: ['Roman clay plaster on all walls', 'Salvatori dolomite floating slab sink', 'White oak floating shelf', 'Brass 32" x 48" mirror, woven pendant'] },
  { id: 'laundry', name: 'Laundry', rects: [[18.95, 44.15, 25.35, 52.55]], clg: 9, floor: 'porcelain', walls: 'paint',
    notes: ['Quartz slab over side-by-side units', 'White oak floating shelves', 'Porcelain flooring'] },
  { id: 'garage', name: 'Garage', rects: [[0.47, 28.7, 18.37, 47.7]], clg: 10, floor: 'epoxy', walls: 'paintGarage',
    notes: ['18\'-0" x 19\'-0" two-car', 'EV charger, 200A service', 'Shaker roll-up door with windows'] },
  { id: 'primary', name: 'Primary Bedroom', rects: [[34.6, 18.85, 49.65, 32.0]], clg: 9, floor: 'oakFloor', walls: 'plaster',
    notes: ['Plaster walls, Creative White', '18" board & batten headboard wall', 'Paint grade wardrobe built-in with TV', '10\'-0" x 8\'-0" door system'] },
  { id: 'closet', name: 'Primary Closet', rects: [[34.6, 32.3, 46.0, 39.6]], clg: 9, floor: 'oakFloor', walls: 'paint',
    notes: ['Walk-in with double hang & shelving'] },
  { id: 'pbath', name: 'Primary Bath', rects: [[50.1, 25.35, 64.3, 31.8], [50.1, 31.8, 57.1, 35.85]], clg: 9, floor: 'limestone', walls: 'paint',
    zones: [{ rect: [50.1, 31.8, 57.1, 35.85], variant: 'pshower', A: 'calacatta', B: 'zellige26' },
            { rect: [52.0, 25.35, 59.5, 27.3], wall: 'calacatta' }],
    notes: ['White oak micro shaker vanity', 'Limestone 12x24 brickset floor', 'Slab tub & shower walls', 'White oak plank barn door'] },
  { id: 'wc', name: 'Primary Water Closet', rects: [[57.5, 32.6, 64.3, 35.85]], clg: 9, floor: 'limestone', walls: 'paint', notes: ['Private water closet'] },
  { id: 'hall', name: 'Bedroom Hall', rects: [[34.6, 39.95, 49.65, 43.25], [46.4, 32.3, 49.65, 39.95]], clg: 8, floor: 'oakFloor', walls: 'paint',
    notes: ['8\'-0" ceiling'] },
  { id: 'hbath', name: 'Hall Bath', rects: [[50.1, 36.15, 64.3, 43.25]], clg: 9, floor: 'mosaic', walls: 'paint',
    zones: [{ rect: [60.75, 36.15, 64.3, 43.25], wall: 'zelligeCream' }],
    notes: ['White oak micro shaker double vanity', 'Quarzo Bianco porcelain top', 'Handmade tile stacked straight', 'Marble mosaic floor & shower pan'] },
  { id: 'bed1', name: 'Bedroom 1', rects: [[34.6, 43.65, 44.5, 54.8]], clg: 9, floor: 'oakFloor', walls: 'paint',
    zones: [{ rect: [34.6, 43.65, 35.2, 54.8], wall: 'headboardPaint' }],
    notes: ['Irregular board & batten headboard wall', 'Painted headboard wall color', 'White oak built-in wardrobe', 'Woven pendant'] },
  { id: 'bed2', name: 'Bedroom 2', rects: [[46.7, 43.65, 58.8, 54.8]], clg: 9, floor: 'oakFloor', walls: 'paint',
    notes: ['Painted built-in wardrobe, Felted Wool', 'Two-panel shaker doors', 'Ceiling fan'] },
  { id: 'bath2', name: 'Bath 2', rects: [[59.2, 43.65, 64.3, 52.55]], clg: 9, floor: 'b2floor', walls: 'paint',
    zones: [{ rect: [59.2, 49.4, 64.3, 52.55], variant: 'b2', A: 'zelligeWhite', B: 'b2Tile' }],
    notes: ['Plank style paint grade vanity', 'Shower niche', 'Two design boards: toggle in Options'] },
  { id: 'porch', name: 'Front Porch', rects: [[29.5, 50.15, 34.15, 55.0]], clg: 9.5, floor: 'paver', walls: 'stucco', outdoor: true, notes: ['White oak front door'] },
  { id: 'deck', name: 'Primary Terrace', rects: [[35.6, 15.0, 47.6, 18.4]], clg: 0, floor: 'paver', walls: 'stucco', outdoor: true, notes: [] },
];

export const SKYLIGHT = [27.9, 34.6, 31.9, 38.6];

// Spots for the room list (walk camera position and yaw in radians, 0 = facing north/-Z)
export const SPOTS = {
  porch: [31.5, 60, Math.PI], // start on the front walk looking at the door (yaw PI = facing -Z? see app)
};

// Footprint rectangles used for the slab and ground height (house floor = 0)
export const FOOTPRINT = [
  [0, 0, 16.3, 28.7], [16.0, 9.2, 34.6, 50.15], [0, 28.7, 18.95, 48.2], [18.45, 28.3, 29.5, 53.0],
  [29.05, 40, 34.6, 50.15], [34.15, 18.4, 64.75, 55.25], [49.65, 24.9, 64.75, 53.0], [32.3, 9.2, 36.9, 10.6],
];
export const FLAT_OUTDOOR = [[16.0, 0.0, 34.5, 9.5], [29.5, 50.0, 34.6, 55.0], [35.6, 15.0, 47.6, 18.4]];

export function roomAt(x, y) {
  for (const r of ROOMS) for (const q of r.rects) if (x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]) return r;
  return null;
}
