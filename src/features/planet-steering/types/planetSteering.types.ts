/**
 * What the move stick means on a round planet. `stick`: a blob goes to the side it is pushed, as
 * seen on the screen (owner, planet-stick-steering). `ground`: right is always clockwise.
 * Keyboards go along the ground in both.
 */
export type PlanetSteering = "stick" | "ground";
