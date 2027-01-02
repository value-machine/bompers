/**
 * What the move stick means on a round planet. `stick`: a blob goes to the side it is pushed, as
 * seen on the screen (owner, planet-stick-steering). `ground`: right is always clockwise.
 * Controllers and keyboards alike.
 */
export type PlanetSteering = "stick" | "ground";
