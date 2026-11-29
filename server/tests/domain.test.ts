import { describe, it, expect } from 'vitest';
import { ALLOWED_QUEST_TRANSITIONS } from '../src/modules/quests/quests.service';
import { calculateLevelFromXp } from '../src/modules/characters/characters.service';

describe('Quest and Character domain rules', () => {
  it('enforces valid quest status transitions', () => {
    expect(ALLOWED_QUEST_TRANSITIONS.draft).toContain('available');
    expect(ALLOWED_QUEST_TRANSITIONS.available).toContain('active');
    expect(ALLOWED_QUEST_TRANSITIONS.active).toContain('completed');
    expect(ALLOWED_QUEST_TRANSITIONS.completed).toEqual([]);
  });

  it('calculates character level from XP thresholds', () => {
    expect(calculateLevelFromXp(0)).toBe(1);
    expect(calculateLevelFromXp(300)).toBe(2);
    expect(calculateLevelFromXp(900)).toBe(3);
    expect(calculateLevelFromXp(2700)).toBe(4);
  });
});
