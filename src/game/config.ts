export const LANE_WIDTH = 2.4;
export const laneX = (lane: number): number => (lane - 1) * LANE_WIDTH;

export interface Tuning {
  /** Sideways speed in m/s. */
  laneSpeed: number;
  startSpeed: number;
  maxSpeed: number;
  /** Seconds of clear track between obstacle rows at the start / at full difficulty. */
  reactionStart: number;
  reactionEnd: number;
  jumpDuration: number;
  jumpHeight: number;
  slideDuration: number;
  /** Shrinks hit boxes to forgive camera latency. */
  forgiveness: number;
}

export const TUNING: Record<'manual' | 'camera', Tuning> = {
  manual: {
    laneSpeed: 15,
    startSpeed: 12,
    maxSpeed: 27,
    reactionStart: 1.15,
    reactionEnd: 0.72,
    jumpDuration: 0.72,
    jumpHeight: 1.7,
    slideDuration: 0.75,
    forgiveness: 0.05,
  },
  camera: {
    laneSpeed: 22,
    startSpeed: 9,
    maxSpeed: 17,
    reactionStart: 1.9,
    reactionEnd: 1.35,
    jumpDuration: 0.98,
    jumpHeight: 1.8,
    slideDuration: 1.15,
    forgiveness: 0.18,
  },
};

/** Height of a train roof, and the ramp that leads up onto some of them. */
export const ROOF_HEIGHT = 3.25;
export const RAMP_LENGTH = 7;
export const FLY_HEIGHT = 3.9;
export const SPRING_JUMP_HEIGHT = 4;
