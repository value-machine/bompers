/** Public seam of the way-finding feature: where a blob's moves end, and the ways about a level. */
export type { ForecastWorld } from "@/features/way-finding/services/forecastRun";
export {
  CLIMB_BELOW_RISE,
  TOUCH_DISTANCE,
  forecastMove,
} from "@/features/way-finding/services/moveForecast";
export {
  FULL_JUMP_HOLD,
  STILL,
  airDivePlans,
  airPlans,
  climbOnPlans,
  diveDirection,
  groundDivePlans,
  jumpPlans,
  wallJumpPlans,
  type PlanChoice,
} from "@/features/way-finding/services/movePlans";
export { partsNear } from "@/features/way-finding/services/partForecast";
export { routeMapOf } from "@/features/way-finding/services/routeMap";
export {
  footingAt,
  groundPlaces,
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
} from "@/features/way-finding/types/wayFinding.types";
