/** Public seam of the way-finding feature: where a blob's moves end, and the ways about a level. */
export type { ForecastWorld } from "@/features/way-finding/services/forecastRun";
export {
  CLIMB_BELOW_RISE,
  TOUCH_DISTANCE,
  forecastMove,
} from "@/features/way-finding/services/moveForecast";
export {
  FULL_JUMP_HOLD,
  NEAR_MISS_COST,
  STILL,
  aimedOn,
  airDivePlans,
  airPlans,
  climbOnPlans,
  diveDirection,
  groundDivePlans,
  jumpPlans,
  sinkPlans,
  wallJumpPlans,
} from "@/features/way-finding/services/movePlans";
export { alongGround, hasPlanets, pullAt } from "@/features/way-finding/services/planetGround";
export { partsNear } from "@/features/way-finding/services/partForecast";
export { noteThinking, routeMapOf } from "@/features/way-finding/services/routeMap";
export {
  footingAt,
  staticTerrain,
  type RouteMap,
} from "@/features/way-finding/services/routePlaces";
export {
  landingBelow,
  routeTo,
  travelSeconds,
  type Route,
} from "@/features/way-finding/services/routeSearch";
export type {
  Forecast,
  ForecastStart,
  MovePlan,
  PlanChoice,
} from "@/features/way-finding/types/wayFinding.types";
