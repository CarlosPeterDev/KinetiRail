export interface Landmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

/** One camera frame's pose result. `landmarks` is null when nobody was found. */
export interface PoseFrame {
  landmarks: Landmark[] | null;
  time: number; // ms
  aspect: number; // video width / height
}

export type TrackingStatus = 'searching' | 'tracking' | 'partial' | 'lost';

/** Body measurements in pixel-proportional units (x already multiplied by aspect). */
export interface BodyFeatures {
  centerX: number;
  shoulderY: number;
  hipY: number;
  torso: number;
  noseY: number;
  /** Which arms are raised (wrist or elbow high), even if partly out of frame. */
  armsUp: [boolean, boolean];
  leftWrist: { x: number; y: number; visible: boolean };
  rightWrist: { x: number; y: number; visible: boolean };
  shoulderWidth: number;
}

export interface Neutral {
  centerX: number;
  shoulderY: number;
  hipY: number;
  torso: number;
}

export const LM = {
  nose: 0,
  leftShoulder: 11,
  rightShoulder: 12,
  leftElbow: 13,
  rightElbow: 14,
  leftWrist: 15,
  rightWrist: 16,
  leftHip: 23,
  rightHip: 24,
} as const;
