import * as THREE from 'three'

// Where things live in the world.
export const HAND = new THREE.Vector3(0.35, 1.35, -3.6)
export const SHELF_X = -2.55
export const SHELF_Y = 1.12
export const shelfPos = i => new THREE.Vector3(SHELF_X, SHELF_Y, -2.2 - i * 0.92)
export const PEARL_PERCH = shelfPos(4).add(new THREE.Vector3(0.15, 0.25, 0))
export const EXIT = new THREE.Vector3(0.8, 0, -9)

// What Euclid points at when he talks about something.
export const TARGETS = {
  door: new THREE.Vector3(0, 1.6, 0),
  shelf: shelfPos(3),
  orange: HAND,
  turquoise: HAND,
  one: HAND.clone().add(new THREE.Vector3(0.85, -0.55, 0.4)),
  pearl: HAND.clone().add(new THREE.Vector3(0, 0.9, 0.1)),
  key: EXIT.clone().setY(1.4),
}

// Where Euclid stands at each beat.
export const MARKS = {
  door: new THREE.Vector3(-1.55, 0, 1.3),
  shelf: new THREE.Vector3(1.55, 0, -3.15),
  one: new THREE.Vector3(1.55, 0, -3.15),
  test: new THREE.Vector3(1.55, 0, -3.15),
  pearl: new THREE.Vector3(1.55, 0, -3.15),
  escape: new THREE.Vector3(1.9, 0, -7.6),
  done: new THREE.Vector3(1.05, 0, -2.3),
}
// The way through the door, so he doesn't walk through the wall.
export const DOORWAY = [new THREE.Vector3(0, 0, 0.9), new THREE.Vector3(0, 0, -1.2)]
