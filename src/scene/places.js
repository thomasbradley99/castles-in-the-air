import * as THREE from 'three'

// Where things live in the world.
export const HAND = new THREE.Vector3(0.35, 1.35, -3.6)
export const SHELF_X = -2.55
export const SHELF_Y = 1.12
export const shelfPos = i => new THREE.Vector3(SHELF_X, SHELF_Y, -2.85 - i * 0.92)
export const PEARL_PERCH = shelfPos(4).add(new THREE.Vector3(0.15, 0.25, 0))
export const EXIT = new THREE.Vector3(0.8, 0, -9)
// The courtyard: gems on the flagstones in front of Euclid, and the first
// hundred numbers hung in the air beside him.
export const GEM_Z = 1.7
export const GEM_Y = 0.95 // resting on a stone table, clear of the subtitles
export const gemPos = i => new THREE.Vector3(-1.25 + i * 0.52, GEM_Y, GEM_Z)
export const GRID = new THREE.Vector3(-0.55, 2.4, -0.6)
export const TALLY = new THREE.Vector3(1.85, 1.15, -0.6)

// What Euclid points at when he talks about something.
export const TARGETS = {
  castle: new THREE.Vector3(0, 7, -40),
  gems: new THREE.Vector3(0.57, GEM_Y, GEM_Z),
  beads: new THREE.Vector3(0.41, GEM_Y + 0.2, GEM_Z),
  numbers: GRID,
  door: new THREE.Vector3(0, 1.6, 0),
  shelf: shelfPos(3),
  orange: HAND,
  turquoise: HAND,
  one: HAND.clone().add(new THREE.Vector3(-0.95, -0.45, 0.55)),
  pearl: HAND.clone().add(new THREE.Vector3(0, 0.9, 0.1)),
  key: EXIT.clone().setY(1.4),
}

// Where Euclid stands at each beat.
export const MARKS = {
  courtyard: new THREE.Vector3(-2.3, 0, 1.4),
  line: new THREE.Vector3(-2.95, 0, 1.5),
  trial: new THREE.Vector3(-2.75, 0, 1.45),
  door: new THREE.Vector3(-1.55, 0, 1.3),
  shelf: new THREE.Vector3(1.9, 0, -3.0),
  one: new THREE.Vector3(1.9, 0, -3.0),
  test: new THREE.Vector3(1.9, 0, -3.0),
  pearl: new THREE.Vector3(1.9, 0, -3.0),
  escape: new THREE.Vector3(1.9, 0, -7.6),
  done: new THREE.Vector3(2.15, 0, -8.6),
}
// The way through the door, so he doesn't walk through the wall.
export const DOORWAY = [new THREE.Vector3(0, 0, 0.9), new THREE.Vector3(0, 0, -1.2)]
