# QuestBoard: Sample Campaign Session & Quick-Play Guide

This guide walks through a complete **Theatre of the Mind** sample session for the seeded campaign **Ashes of Palm Bay**, with **3 scenes**, an **interactive NPC** resolved using QuestBoard's dice roller, and short play instructions for both the **Game Master (GM)** and **Players**.

---

## 1. Quick Start: How to Play

### As the Game Master (GM)
1. **Log in** at `http://localhost:4200/login` using `gm@questboard.local` / `QuestBoard123!`.
2. Open **GM Studio** (`GM Studio` in the top bar):
   - **Campaigns (`/gm/campaigns`):** Publish your campaign, open/close recruitment, and manage chapters.
   - **Players (`/gm/players`):** Approve or reject applicants and review player character sheets.
   - **Story & Scenes (`/gm/story`):** Create **Scenes** (title, location, narration text), add **NPCs** (public summary vs. GM-only secrets), and keep **Private GM Notes**.
   - **Quests (`/gm/quests`):** Draft quests, add ordered objectives & XP/gold rewards, assign to the party, and publish to the **Quest Board**.
   - **Sessions (`/gm/sessions`):** Schedule a session, click **Start session**, and click **Enter room**.
3. **In the Game Room (`/room/:sessionId`):**
   - Use the **Switch active scene** dropdown on the Stage to push a new scene live to all players.
   - Narrate in chat, respond to player actions, and ask for dice checks (e.g. `1d20+4` or `2d20kh1+4`).
   - Check **GM only** in the dice tray when rolling secret NPC or trap checks so players never see the result.
   - Remove disruptive messages if needed, and **End** the session when done.

### As a Player
1. **Log in** at `http://localhost:4200/login` using `player@questboard.local` / `QuestBoard123!` (or register your own account).
2. **Build a Character (`/characters`):** Set your class/role, background, and attributes (saved in `Spline Sans Mono`).
3. **Discover & Apply (`/discover`):** Filter campaigns, open a campaign detail page, pick a character, and click **Apply to campaign**.
4. **Track Quests (`/campaigns/:id/quests`):** View the **Quest Board** columns (`Available`, `Active`, `Completed`, `Failed`) and click any notched quest ticket to inspect objectives and rewards.
5. **Confirm & Join (`/schedule`):** Click **Confirm** on an upcoming session, then click **Enter game room** when it goes live.
6. **In the Game Room (`/room/:sessionId`):**
   - Read the **Scene Stage** narration.
   - Switch between **In-character** (spoken as your character) and **Out-of-character** chat.
   - Click a die SVG (`d4`–`d100`) or enter a formula (e.g. `1d20+6`, `2d20kh1+3`) and click **Roll**.
   - Click **Sheet** anytime to open your character sheet drawer without leaving the room.

---

## 2. Sample Quests (Quest Board)

These two quests match the seeded **Ashes of Palm Bay** campaign and tie directly into the 3 scenes below.

### Quest 1: *Trace the Pier 9 Manifest* (Main Quest)
- **Category:** `main` · **Difficulty:** `moderate` (3/5 pips) · **Availability:** `board`
- **Status Lifecycle:** `draft` → `available` → `active` → `completed`
- **Assigned To:** Whole party (`Lyra Mercer`)
- **Ordered Objectives:**
  1. `[ ]` Question the dockmaster at Pier 9 *(completed in Scene 1)*
  2. `[ ]` Recover the wax-sealed shipping ledger *(completed in Scene 2)*
- **Rewards:** `300 XP` · `150 Gold`
- **GM Actions:** In **GM Studio → Quests**, check off each objective as players succeed, then click **Complete** at the end of Scene 2/3 to record status history and award `300 XP` to assigned characters.

### Quest 2: *Bounty: The Flamingo Courier* (Follow-up Bounty)
- **Category:** `bounty` · **Difficulty:** `hard` (4/5 pips) · **Availability:** `board`
- **Status Lifecycle:** `available` → `active` (picked up after Scene 3)
- **Assigned To:** Whole party
- **Ordered Objectives:**
  1. `[ ]` Stake out the Midnight Arcade
- **Rewards:** `250 Gold`
- **Player View:** Appears under the **Available** column on the **Quest Board** (`/campaigns/:id/quests`) with a notched ticket, difficulty pips, amber reward chip, and segmented objective progress bar.

---

## 3. Sample Campaign Session: *Ashes of Palm Bay — Session 1: Rain on Pier 9*

- **Campaign:** Ashes of Palm Bay (D&D 5e · Mystery)
- **Active Quest:** *Trace the Pier 9 Manifest*
- **Sample Character:** Lyra Mercer (Arcane Detective, Lv 3 — `Investigation +6`, `Persuasion +4`)

---

### Scene 1: The Docks at Midnight *(Interactive NPC + Dice)*
- **Location:** Pier 9, Palm Bay
- **Environment:** Rain-slicked boards, salt air, distant neon
- **GM Narration (published to Stage):**
  > Warm sodium lamps flicker above slick timber planks. Across the bay, the boulevard glows pink and cyan through sea mist, while a single ferry horn echoes in the dark. Near the locked boathouse, **Harbormaster Thorne** hunches under a waxed coat, tapping ash from his pipe as he eyes your lantern.

#### NPC Interaction: Harbormaster Thorne
- **Public Summary:** *Weathered dock official with a sharp memory for late ships.*
- **GM Secret (in GM Notes / NPC background):** *Thorne owes money to the Velvet Syndicate and was paid to look away when the midnight crate arrived.*

**How the scene plays out:**
1. **Player (In-character chat):** *"Harbormaster, we're looking into the midnight crate from last Tuesday. Who signed the manifest?"*
2. **GM (In-character / Narration):** *"Thorne pulls his collar up and avoids your eyes. 'Lots of crates pass Pier 9. Why should I risk my pension talking to you?' Roll Persuasion (DC 13) to win him over, or Intimidation (DC 15) to press him."*
3. **Player (Dice Tray):** Types `1d20+4` (label: `Persuasion`) and clicks **Roll**.
   - **On 13+ (Success):** Thorne sighs, glances down the empty pier, and slides a damp stub of paper across the railing. *"A courier in a flamingo-pink coat signed it. Headed toward the Midnight Arcade."*
   - **On 12 or less (Fail):** Thorne clams up. *"Ask the night watchman—if you can find him before the syndicate does."*
4. **GM Secret Roll (optional, `GM only` checked):** GM rolls `1d20+2` to see if Thorne notices anyone tailing the party from the shadows.

---

### Scene 2: The Locked Boathouse *(Investigation + Dice)*
- **Location:** Pier 9 Boathouse, Palm Bay
- **Environment:** Smell of wet cedar, flickering neon reflection on black water
- **GM Narration (published to Stage):**
  > Inside the boathouse, a rusted padlock hangs snapped on the floor. Half-burned shipping manifests float in a puddle beside a heavy iron trunk stamped with a jagged sun emblem.

**How the scene plays out:**
1. **Player (In-character chat):** *"Lyra kneels by the puddle with her Brass Lantern and examines the charred ledger fragments."*
2. **GM:** *"Roll Investigation (DC 14) to piece together the burned dock number before the ink washes away."*
3. **Player (Dice Tray):**
   - Standard roll: `1d20+6`
   - Or with Advantage (using the Brass Lantern): `2d20kh1+6`
   - **On 14+ (Success):** Lyra deciphers **"WAREHOUSE 4 — VELVET ARCADE"** and spots a wax seal matching the syndicate.
4. **GM Update:** In **GM Studio → Quests**, the GM checks off Objective 1 (*Question the dockmaster at Pier 9*) and Objective 2 (*Recover the wax-sealed shipping ledger*), updating the Quest Board progress bar to `100%`.

---

### Scene 3: The Velvet Arcade *(Cliffhanger & Session Wrap)*
- **Location:** Boulevard District, Palm Bay
- **Environment:** Humming cyan tube lights, synth bass muffled behind rain-streaked glass
- **GM Narration (published to Stage):**
  > Rain hisses against the neon sign of the Velvet Arcade. Through the frosted window, two silhouettes stand beside a brass-bound crate—and one of them is wearing a flamingo-pink coat.

**Session Wrap (GM):**
1. Click **End** in the Game Room top bar.
2. In **GM Studio → Quests**, mark *Trace the Pier 9 Manifest* **Completed** (automatically awards `300 XP` to assigned characters) and publish the next quest (*Bounty: The Flamingo Courier*).
3. In **GM Studio → Sessions**, record attendance and save a short session summary for next week's recap.
