import { describe, expect, it } from 'vitest';
import { canSubjectWander, mix, subjectWanderProgress, subjectWanderSnapTarget, subjectWanderStep, KITO_SUBJECT_WANDER_MIN } from '../kito-subject-wander';

describe('kitomail: the subject wandering into the bar (r4q)', () => {
  it('measures how far along its way the subject is', () => {
    expect(subjectWanderProgress(0, 80)).toBe(0);
    expect(subjectWanderProgress(40, 80)).toBe(0.5);
    expect(subjectWanderProgress(80, 80)).toBe(1);
    expect(subjectWanderProgress(500, 80)).toBe(1);
    expect(subjectWanderProgress(-20, 80)).toBe(0);
    expect(subjectWanderProgress(40, 0)).toBe(0);
  });

  it('lets only a message long enough take the subject all the way (variant A)', () => {
    expect(canSubjectWander(300, 80)).toBe(true);
    expect(canSubjectWander(80, 80)).toBe(true);
    expect(canSubjectWander(79, 80)).toBe(false);
    expect(canSubjectWander(0, 80)).toBe(false);
    expect(canSubjectWander(300, KITO_SUBJECT_WANDER_MIN - 1)).toBe(false);
  });

  it('settles a scroll that stopped halfway at the nearer end (variant B)', () => {
    expect(subjectWanderSnapTarget(10, 80)).toBe(0);
    expect(subjectWanderSnapTarget(39, 80)).toBe(0);
    expect(subjectWanderSnapTarget(40, 80)).toBe(80);
    expect(subjectWanderSnapTarget(70, 80)).toBe(80);
  });

  it('leaves a scroll at an end or past the way alone', () => {
    expect(subjectWanderSnapTarget(0, 80)).toBeNull();
    expect(subjectWanderSnapTarget(80, 80)).toBeNull();
    expect(subjectWanderSnapTarget(400, 80)).toBeNull();
    expect(subjectWanderSnapTarget(10, 0)).toBeNull();
  });

  it('mixes start and end', () => {
    expect(mix(22, 17, 0)).toBe(22);
    expect(mix(22, 17, 1)).toBe(17);
    expect(mix(22, 17, 0.5)).toBe(19.5);
  });

  it('moves one text smoothly from the subject into the bar (r4r)', () => {
    expect(subjectWanderStep(0)).toEqual({ move: 0, rest: 1, arrived: false });
    expect(subjectWanderStep(0.5).move).toBe(0.5);
    expect(subjectWanderStep(0.25).move).toBeLessThan(0.25);
    expect(subjectWanderStep(0.75).move).toBeGreaterThan(0.75);
    expect(subjectWanderStep(1)).toEqual({ move: 1, rest: 0, arrived: true });
    expect(subjectWanderStep(2)).toEqual({ move: 1, rest: 0, arrived: true });
  });

  it('lets a second line fade on the way, gone before the bar', () => {
    expect(subjectWanderStep(0.25).rest).toBe(1);
    expect(subjectWanderStep(0.55).rest).toBeCloseTo(0.5, 5);
    expect(subjectWanderStep(0.85).rest).toBe(0);
    expect(subjectWanderStep(0.99).arrived).toBe(false);
  });
});
