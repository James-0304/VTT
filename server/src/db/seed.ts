import bcrypt from 'bcryptjs';
import { getPool, closeDb } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export async function runSeed(): Promise<void> {
  const pool = getPool();

  const systems = [
    ['Dungeons & Dragons 5e', 'dnd-5e'],
    ['Pathfinder 2e', 'pathfinder-2e'],
    ['Call of Cthulhu', 'call-of-cthulhu'],
    ['Cyberpunk RED', 'cyberpunk-red'],
    ['Vampire: The Masquerade', 'vtm'],
    ['Shadowrun', 'shadowrun'],
    ['Other / homebrew', 'other'],
  ];

  for (const [name, slug] of systems) {
    await pool.execute(
      'INSERT IGNORE INTO rpg_systems (name, slug) VALUES (?, ?)',
      [name, slug]
    );
  }

  const genres = [
    ['High fantasy', 'high-fantasy'],
    ['Dark fantasy', 'dark-fantasy'],
    ['Horror', 'horror'],
    ['Sci-fi', 'sci-fi'],
    ['Cyberpunk', 'cyberpunk'],
    ['Mystery', 'mystery'],
    ['Post-apocalyptic', 'post-apoc'],
    ['Comedy', 'comedy'],
  ];

  for (const [name, slug] of genres) {
    await pool.execute(
      'INSERT IGNORE INTO genres (name, slug) VALUES (?, ?)',
      [name, slug]
    );
  }

  // Seed demo accounts if not present (password: QuestBoard123!)
  const [existingUsers] = await pool.execute<RowDataPacket[]>(
    'SELECT id, email FROM users WHERE email IN (?, ?)',
    ['gm@questboard.local', 'player@questboard.local']
  );

  let gmId: number | null = null;
  let playerId: number | null = null;

  for (const u of existingUsers) {
    if (u.email === 'gm@questboard.local') gmId = Number(u.id);
    if (u.email === 'player@questboard.local') playerId = Number(u.id);
  }

  const demoPasswordHash = await bcrypt.hash('QuestBoard123!', 12);

  if (!gmId) {
    const [res] = await pool.execute<ResultSetHeader>(
      `INSERT INTO users (email, username, password_hash, platform_role, time_zone)
       VALUES (?, ?, ?, 'user', 'Asia/Manila')`,
      ['gm@questboard.local', 'velvet_gm', demoPasswordHash]
    );
    gmId = res.insertId;
    await pool.execute(
      `INSERT INTO profiles (user_id, display_name, bio, experience, playstyle, gm_experience_notes, visibility)
       VALUES (?, 'Director Vance', 'Neo-noir storyteller running atmospheric theatre-of-the-mind mysteries.', 'veteran', 'Roleplay-heavy, investigation, moral dilemmas', '6 years running D&D 5e and Call of Cthulhu campaigns.', 'public')`,
      [gmId]
    );
  }

  if (!playerId) {
    const [res] = await pool.execute<ResultSetHeader>(
      `INSERT INTO users (email, username, password_hash, platform_role, time_zone)
       VALUES (?, ?, ?, 'user', 'Asia/Manila')`,
      ['player@questboard.local', 'mara_vale', demoPasswordHash]
    );
    playerId = res.insertId;
    await pool.execute(
      `INSERT INTO profiles (user_id, display_name, bio, experience, playstyle, visibility)
       VALUES (?, 'Mara Vale', 'Tactician and investigator who loves character-driven arcs.', 'experienced', 'Story-first, collaborative clues', 'public')`,
      [playerId]
    );
  }

  // Seed sample campaign "Ashes of Palm Bay" if none exists
  const [existingCamp] = await pool.execute<RowDataPacket[]>(
    'SELECT id FROM campaigns WHERE title = ? AND deleted_at IS NULL',
    ['Ashes of Palm Bay']
  );

  if (existingCamp.length === 0) {
    const [[dndRow]] = await pool.execute<RowDataPacket[]>(
      'SELECT id FROM rpg_systems WHERE slug = ?',
      ['dnd-5e']
    );
    const [[mysteryRow]] = await pool.execute<RowDataPacket[]>(
      'SELECT id FROM genres WHERE slug = ?',
      ['mystery']
    );
    const systemId = Number(dndRow.id);
    const genreId = Number(mysteryRow.id);

    const [campRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO campaigns
       (owner_id, title, description, story_background, system_id, genre_id, difficulty, max_players, requirements, preferred_experience, visibility, status, recruitment_open, is_featured, published_at)
       VALUES (?, ?, ?, ?, ?, ?, 'standard', 5, 'Level 3 starting character; microphone optional since play is text-first.', 'any', 'public', 'recruiting', 1, 1, UTC_TIMESTAMP())`,
      [
        gmId,
        'Ashes of Palm Bay',
        'A coastal city bathed in neon rain hides an ancient pact beneath its boardwalks. Investigate disappearances along Pier 9.',
        'Ten years after the harbor fire, old ledgers are surfacing in pawn shops across the boulevard.',
        systemId,
        genreId,
      ]
    );
    const campaignId = campRes.insertId;

    const [chRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO chapters (campaign_id, title, summary, position, status)
       VALUES (?, 'Chapter I: Neon Tide', 'Uncover who bought the burned warehouse deeds.', 1, 'active')`,
      [campaignId]
    );
    const chapterId = chRes.insertId;

    // Seed character for player
    const [charRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO characters (user_id, system_id, name, class_role, background, level, experience)
       VALUES (?, ?, 'Lyra Mercer', 'Arcane Detective', 'Former harbor clerk who reads ledgers by candlelight.', 3, 900)`,
      [playerId, systemId]
    );
    const characterId = charRes.insertId;

    await pool.execute(
      `INSERT INTO character_attributes (character_id, attr_key, attr_value) VALUES
       (?, 'STR', 10), (?, 'DEX', 14), (?, 'CON', 12), (?, 'INT', 17), (?, 'WIS', 15), (?, 'CHA', 13)`,
      [characterId, characterId, characterId, characterId, characterId, characterId]
    );
    await pool.execute(
      `INSERT INTO character_skills (character_id, name, kind, rank_value, description) VALUES
       (?, 'Investigation', 'skill', 6, 'Expert at piecing together torn manifests.'),
       (?, 'Detect Magic', 'spell', 1, '1st-level ritual.')`,
      [characterId, characterId]
    );
    await pool.execute(
      `INSERT INTO character_items (character_id, name, quantity, description) VALUES
       (?, 'Brass Lantern', 1, 'Casts steady cyan-tinted light.'),
       (?, 'Harbor Ledger Fragment', 1, 'Charred manifest from Pier 9.')`,
      [characterId, characterId]
    );

    const [memberRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO campaign_members (campaign_id, user_id, role, character_id, status)
       VALUES (?, ?, 'player', ?, 'active')`,
      [campaignId, playerId, characterId]
    );
    const memberId = memberRes.insertId;

    await pool.execute(
      `INSERT INTO character_reviews (campaign_id, character_id, reviewer_id, status, comment, reviewed_at)
       VALUES (?, ?, ?, 'approved', 'Fits the Palm Bay tone cleanly.', UTC_TIMESTAMP())`,
      [campaignId, characterId, gmId]
    );

    // Seed quests
    const [q1Res] = await pool.execute<ResultSetHeader>(
      `INSERT INTO quests (campaign_id, chapter_id, title, description, category, difficulty, availability, status, published_at)
       VALUES (?, ?, 'Trace the Pier 9 Manifest', 'Track down the night watchman who signed off on the midnight crate.', 'main', 'moderate', 'board', 'active', UTC_TIMESTAMP())`,
      [campaignId, chapterId]
    );
    const q1Id = q1Res.insertId;

    const [obj1] = await pool.execute<ResultSetHeader>(
      `INSERT INTO quest_objectives (quest_id, description, position, is_optional) VALUES (?, 'Question the dockmaster at Pier 9', 1, 0)`,
      [q1Id]
    );
    await pool.execute(
      `INSERT INTO quest_objectives (quest_id, description, position, is_optional) VALUES (?, 'Recover the wax-sealed shipping ledger', 2, 0)`,
      [q1Id]
    );
    await pool.execute(
      `INSERT INTO quest_rewards (quest_id, type, amount, label) VALUES (?, 'xp', 300, '300 XP'), (?, 'gold', 150, '150 Gold')`,
      [q1Id, q1Id]
    );
    const [assignRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO quest_assignments (quest_id, member_id, status) VALUES (?, ?, 'accepted')`,
      [q1Id, memberId]
    );
    await pool.execute(
      `INSERT INTO objective_progress (objective_id, assignment_id, completed_at, marked_by) VALUES (?, ?, UTC_TIMESTAMP(), ?)`,
      [obj1.insertId, assignRes.insertId, gmId]
    );
    await pool.execute(
      `INSERT INTO quest_status_history (quest_id, from_status, to_status, changed_by) VALUES (?, 'draft', 'available', ?), (?, 'available', 'active', ?)`,
      [q1Id, gmId, q1Id, gmId]
    );

    const [q2Res] = await pool.execute<ResultSetHeader>(
      `INSERT INTO quests (campaign_id, chapter_id, title, description, category, difficulty, availability, status, published_at)
       VALUES (?, ?, 'Bounty: The Flamingo Courier', 'Intercept the messenger carrying counterfeit harbor passes.', 'bounty', 'hard', 'board', 'available', UTC_TIMESTAMP())`,
      [campaignId, chapterId]
    );
    await pool.execute(
      `INSERT INTO quest_objectives (quest_id, description, position, is_optional) VALUES (?, 'Stake out the Midnight Arcade', 1, 0)`,
      [q2Res.insertId]
    );
    await pool.execute(
      `INSERT INTO quest_rewards (quest_id, type, amount, label) VALUES (?, 'gold', 250, '250 Gold')`,
      [q2Res.insertId]
    );
    await pool.execute(
      `INSERT INTO quest_assignments (quest_id, member_id, status) VALUES (?, ?, 'assigned')`,
      [q2Res.insertId, memberId]
    );

    // Seed scene, NPC, game room, session
    const [sceneRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO scenes (campaign_id, chapter_id, title, description, location_text, environment_text, status, position)
       VALUES (?, ?, 'The Docks at Midnight', 'Warm sodium lamps flicker above slick timber planks. Across the bay, the boulevard glows pink and cyan through sea mist, while a single ferry horn echoes in the dark.', 'Pier 9, Palm Bay', 'Rain-slicked boards, salt air, distant neon', 'published', 1)`,
      [campaignId, chapterId]
    );
    const sceneId = sceneRes.insertId;

    await pool.execute(
      `INSERT INTO npcs (campaign_id, name, summary, background, relationships, is_revealed)
       VALUES (?, 'Harbormaster Thorne', 'Weathered dock official with a sharp memory for late ships.', 'Owes money to the Velvet Syndicate.', 'Informant for Director Vance.', 1)`,
      [campaignId]
    );

    const [roomRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO game_rooms (campaign_id, name, invite_code, active_scene_id)
       VALUES (?, 'Palm Bay Table', 'PALMBAY00001', ?)`,
      [campaignId, sceneId]
    );

    const startDate = new Date(Date.now() + 48 * 3600 * 1000);
    const endDate = new Date(startDate.getTime() + 3 * 3600 * 1000);
    await pool.execute(
      `INSERT INTO sessions (campaign_id, room_id, title, description, starts_at, ends_at, status, created_by)
       VALUES (?, ?, 'Session 1: Rain on Pier 9', 'Opening investigation at the docks.', ?, ?, 'scheduled', ?)`,
      [campaignId, roomRes.insertId, startDate, endDate, gmId]
    );
  }
}

if (require.main === module) {
  runSeed()
    .then(async () => {
      console.log('Seed completed successfully.');
      await closeDb();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('Seed failed:', err);
      await closeDb();
      process.exit(1);
    });
}
