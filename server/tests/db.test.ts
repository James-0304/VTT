import { describe, expect, it } from 'vitest';
import { convertPlaceholders } from '../src/config/db';

describe('convertPlaceholders', () => {
  it('converts positional ? placeholders to $1..$n', () => {
    const sql = 'SELECT * FROM campaigns WHERE owner_id = ? AND status = ? LIMIT ? OFFSET ?';
    expect(convertPlaceholders(sql)).toBe(
      'SELECT * FROM campaigns WHERE owner_id = $1 AND status = $2 LIMIT $3 OFFSET $4'
    );
  });

  it('ignores ? inside single-quoted string literals and comments', () => {
    const sql = `
      -- Why? Ignore comment question marks
      /* Also ignore ? inside block comments */
      SELECT 'What''s up?' AS greeting, title
      FROM quests
      WHERE campaign_id = ? AND status <> '?' AND title ILIKE ?
    `;
    const converted = convertPlaceholders(sql);
    expect(converted).toContain('-- Why? Ignore comment question marks');
    expect(converted).toContain('/* Also ignore ? inside block comments */');
    expect(converted).toContain("'What''s up?'");
    expect(converted).toContain("AND status <> '?'");
    expect(converted).toContain('WHERE campaign_id = $1');
    expect(converted).toContain('AND title ILIKE $2');
  });
});
