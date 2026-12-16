import { LM, type BodyFeatures, type Landmark } from './types';

export const MIN_VISIBILITY = 0.5;

const seen = (p: Landmark | undefined): p is Landmark =>
  !!p && (p.visibility ?? 1) >= MIN_VISIBILITY && p.y > -0.05 && p.y < 1.05 && p.x > -0.05 && p.x < 1.05;

export type FeatureResult =
  | { kind: 'ok'; features: BodyFeatures }
  | { kind: 'partial' } // a person is there, but shoulders or hips are not usable
  | { kind: 'none' };

export function extractFeatures(lm: Landmark[] | null, aspect: number): FeatureResult {
  if (!lm || lm.length < 33) return { kind: 'none' };
  const ls = lm[LM.leftShoulder];
  const rs = lm[LM.rightShoulder];
  const lh = lm[LM.leftHip];
  const rh = lm[LM.rightHip];
  if (!seen(ls) || !seen(rs) || !seen(lh) || !seen(rh)) return { kind: 'partial' };

  const shoulderX = ((ls.x + rs.x) / 2) * aspect;
  const shoulderY = (ls.y + rs.y) / 2;
  const hipX = ((lh.x + rh.x) / 2) * aspect;
  const hipY = (lh.y + rh.y) / 2;
  const torso = Math.hypot(shoulderX - hipX, shoulderY - hipY);
  if (torso < 0.05) return { kind: 'partial' }; // too far away to measure reliably

  const wrist = (i: number) => {
    const p = lm[i];
    return { x: (p?.x ?? 0) * aspect, y: p?.y ?? 1, visible: seen(p) };
  };

  // Raised hands often leave the top of the frame, so accept a high elbow too
  // and don't insist on full visibility.
  const above = (i: number, line: number) => {
    const p = lm[i];
    return !!p && (p.visibility ?? 1) >= 0.3 && p.y < line;
  };
  const armUp = (w: number, e: number) => above(w, shoulderY - torso * 0.3) || above(e, shoulderY - torso * 0.12);

  return {
    kind: 'ok',
    features: {
      // Weighting shoulders higher makes a lean register, not only a side step.
      centerX: shoulderX * 0.6 + hipX * 0.4,
      shoulderY,
      hipY,
      torso,
      armsUp: [armUp(LM.leftWrist, LM.leftElbow), armUp(LM.rightWrist, LM.rightElbow)],
      noseY: lm[LM.nose]?.y ?? shoulderY - torso * 0.5,
      leftWrist: wrist(LM.leftWrist),
      rightWrist: wrist(LM.rightWrist),
      shoulderWidth: Math.hypot((ls.x - rs.x) * aspect, ls.y - rs.y),
    },
  };
}
