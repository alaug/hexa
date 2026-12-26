# **Business Requirements Document: Hexa (Web Edition)**

# **1\. Document Overview**

* **Project Name:** Hexa (Web Edition)  
* **Source Reference:** Mobile gameplay recording (`IMG_0865.MOV`)  
* **Document Purpose:** Define the business, functional, UI/UX, and technical requirements to produce a browser-playable version of the mobile puzzle game **Hexa**.  
* **Target Platform:** Desktop and mobile web browsers (zero-install, responsive web application).

# **2\. Executive Summary & Business Objectives**

Hexa is a fast-paced, minimalist color-matching hexagon puzzle game. Players race against a 20-second round timer to match a target hexagon position and color on a dynamic board whose tiles periodically morph colors. As players clear rounds consecutively, they build score multipliers and unlock a larger playfield.

**Primary Business Objectives:**

* **Cross-Platform Web Accessibility:** Deliver the full Hexa experience in modern desktop and mobile web browsers without app store downloads.  
* **Faithful Visual & Mechanical Parity:** Replicate the clean minimalist aesthetic, smooth diagonal color-wipe tile transitions, 7-to-19 hexagon board expansion, and power-up mechanics observed in `IMG_0865.MOV`.  
* **High Replayability & Engagement:** Support fast, low-friction 20-second round loops, combo multipliers, and persistent local player statistics.

# **3\. Project Scope**

## **In Scope (Phase 1 — MVP Web Release)**

* Home screen with branding and navigation (`Play`, `Stats`, `Tutorial`, `More`).  
* Core gameplay loop: 7-hexagon starting grid expanding to a 19-hexagon grid, 5-color palette, diagonal color-wipe transitions, and target-indicator mini-grid.  
* 20-second per-round countdown timer, score tracking, and combo multipliers (`x2`, `x3`, etc.).  
* Three interactive power-ups in the bottom bar: `+Time`, `Skips`, and `Thaws`.  
* Supporting screens: `Stats`, `Tutorial`, and `More` (settings/about).  
* Responsive layout and dual input support (touch gestures for mobile browsers, mouse/pointer clicks for desktop browsers).  
* Client-side persistence (`localStorage` / IndexedDB) for high scores, stats, and power-up inventory.
* Installable Progressive Web App (PWA) with offline gameplay after the first successful online visit.

## **Out of Scope (Phase 1\)**

* Native iOS/Android app store packaging.  
* Real-money in-app purchases (IAP) or ad-network integration (can be scoped in a future monetization phase).  
* Server-side user accounts, global leaderboards, or real-time multiplayer.

# **4\. Functional Requirements**

## **FR-1: Home & Navigation Screen**

* **Visual Identity:** Light off-white background (`#F5F5F5` / `#FAFAFA`) accented with subtle decorative clusters of small mint/teal (`#A8D5CE`) hexagons in the corners/margins.  
* **Logo & Title:** Minimalist hexagon icon (thin dark outline with subtle geometric shading) paired with the title **Hexa** in a clean, thin sans-serif typeface.  
* **Main Menu:** Centered honeycomb of rounded, pointy-top hexagonal buttons with icons above their labels. `Play` sits at the top in solid dark teal with white content; `Stats` and `Tutorial` sit side by side beneath it; `More` sits centered at the bottom. Secondary buttons use pale mint fills, subtle teal borders/shadows, and dark teal content. All four buttons support touch, pointer, and visible keyboard focus:
  1. `Play` — Launches a new game session immediately.  
  2. `Stats` — Opens player performance history.  
  3. `Tutorial` — Opens instructions on game rules and power-ups.  
  4. `More` — Opens settings (audio, accessibility) and app info.

## **FR-2: Game Board, Grid Progression & Visual Palette**

* **Tile Geometry:** Pointy-top hexagons arranged in a symmetric hexagonal cluster.  
* **Grid Progression:**  
  * **Tier 1 (Standard Board):** 7 hexagons arranged in a 2–3–2 row layout (radius 1).  
  * **Tier 2 (Expanded Board):** Expands to 19 hexagons arranged in a 3–4–5–4–3 row layout (radius 2\) upon reaching the progression threshold (observed at Score 55 in `IMG_0865.MOV`).  
* **Color Palette:** Five distinct, high-contrast flat colors:  
  1. Orange / Amber  
  2. Sky Blue / Cyan  
  3. Periwinkle / Lavender Blue  
  4. Lime Green  
  5. Magenta / Hot Pink  
* **Dynamic Color Transitions:** Individual hexagon tiles periodically transition from one color to another via a smooth diagonal wipe animation, requiring players to time their taps or adapt to shifting board states.

## **FR-3: Core Gameplay Loop & Target Matching**

* **Top-Center Target Indicator:** A miniature wireframe replica of the active board (7-hex or 19-hex) highlighting one or more target hexagon positions and required colors for the current round.  
* **Tap-to-Freeze Mechanic:** Tapping (mobile) or clicking (desktop) a hexagon tile temporarily **freezes** it (indicated by a distinct blue/gray outer border), locking its current color and pausing its diagonal color-wipe transitions.  
* **Automatic Thawing:** Frozen hexagons remain locked for a limited duration before automatically **thawing** (losing their outer border and resuming regular diagonal color-wipe transitions).  
* **Target Matching & Round Resolution:** Players must freeze (and re-freeze as needed) the corresponding main-board hexagons when their colors match the miniature target(s) simultaneously. Achieving this simultaneous match completes the round, increments the score, resets the round timer to `20` seconds, and updates the indicator with the next target set without rebuilding the board, except when expanding it.

## **FR-4: Timer, Scoring & Combo Multipliers**

* **Round Timer (`Time`):** Positioned top-left. Starts at `20` seconds at the beginning of each round and counts down in 1-second increments. Completing a round resets the timer to `20`. Reaching `0` ends the session (unless extended with `+Time`).  
* **Score, Streak & Multipliers (`Score`):** Positioned top-right in a fixed HUD column throughout play, game over, and restart, even when the target indicator is hidden. Score starts at `0`; the streak and multiplier are always displayed beneath it, starting at `Streak 0 · 1×`. Inspired by Cirque, three consecutive mistake-free round clears earn `2×` points and six earn `3×` (the maximum), including the clear that reaches each threshold. No speed requirement applies. A wrong freeze, skip, or timeout resets the streak to `0` and multiplier to `1×`. A round containing a wrong freeze earns base points and does not build a streak. Natural thawing, `+Time`, and `Thaws` do not reset it.

## **FR-5: Power-Ups / Boosters (Bottom Action Bar)**

A fixed 3-column bar at the bottom of the gameplay screen separated by thin vertical dividers, each displaying its label and current inventory count:

Each new game, including replay, resets all three power-up counts to `5`. Counts are persisted during play.

Selecting a power-up does not show a selection highlight or select its text; keyboard focus remains visible.

* **`+Time`**: Adds bonus seconds to the active round timer.
* **`Skips`**: Skips the current target/round and advances to a new target without ending the run.
* **`Thaws`**: Unfreezes/unlocks frozen hexagon tiles.

## **FR-6: Supporting Screens**

* **`Stats`:** Displays persisted metrics including High Score, Games Played, Rounds Cleared, Highest Multiplier Achieved, Longest Streak, Power-Ups Used, Games Without Extras, Days Since Last Game, and Most Hexagons in a Match. Longest Streak records the all-time largest number of consecutive mistake-free round clears in Play, without the multiplier's cap. It is saved on each record-breaking clear, survives streak breaks and new games, excludes tutorial practice, starts at 0 for new or older saves, and is cleared by Reset Stats. Games Without Extras counts starts that never use a booster, including abandoned runs; using a booster removes that run from the count. Days Since Last Game uses local calendar days since the latest Play start and shows a dash until a game is started. Most Hexagons in a Match is the largest number of distinct hexagons still selected (frozen) when a player successfully matches a pattern; unsuccessful matches and tutorial practice do not count. It starts at 0.
* **`More`:** Houses colorblind-friendly mode (optional symbol/pattern overlays on the 5 colors), reset stats option, version/credits, and the Games tab. The Show color symbols checkbox and Reset stats button are hidden by default; enable them independently with `?symbols=true` and `?resetStats=true` (or combine them as `?symbols=true&resetStats=true`). A bare flag or value `1` also enables a control; `false` and `0` do not. `showSymbols`/`showColorSymbols` (also hyphenated) are aliases for `symbols`; `showResetStats` (also hyphenated), `reset-stats`, and `reset` are aliases for `resetStats`. Hiding the checkbox does not disable a saved symbol preference, and resetting stats preserves settings and boosters. The Games tab links to Squared and Cirque in new tabs. Selecting a Games tile does not leave a selection highlight; keyboard focus remains visible.

### **FR-6.1: Interactive Tutorial Experience**

Observed in `IMG_0864.MOV`, the tutorial is a guided, low-friction interactive mode on a 7-hexagon board without timer pressure:

* **Header & Navigation:** Top navigation bar containing a `<` back button on the top-left (returning to the Home screen) and centered **Tutorial** title.  
* **Interactive 6-Step Progression (7-Hexagon Board, No Timer):**  
  1. **Step 1 — Basic Freezing:** Displays prompt `"Tap and freeze three hexagons."` Player taps any 3 hexagons on the 7-hex board to practice the freeze mechanic.  
  2. **Step 2 — Thawing Behavior:** Displays prompt `"Freeze some hexagons and let them thaw."` Player freezes tiles and observes them automatically thawing after a short duration.  
  3. **Step 3 — Static Target Matching:** Displays prompt `"Freeze the hexagon that matches the small hexagon."` The miniature 7-hex target indicator appears above the board highlighting 1 hexagon position and color; player freezes the matching position/color on the main board.  
  4. **Step 4 — Timed Color Matching:** Displays prompt `"Freeze the hexagon when it matches the small hexagon."` Player waits for the target tile's diagonal color-wipe transition to reach the specified color, then freezes it.  
  5. **Step 5 — Multi-Hexagon Freeze & Re-Freeze:** Displays prompt `"Freeze and re-freeze hexagons until you match the small hexagons."` The miniature indicator highlights multiple target hexagons (e.g., 2 hexagons); player must freeze and re-freeze tiles before they thaw so that all targets match simultaneously.  
  6. **Step 6 — Completion & Replay:** Main board tiles fade out and centered text `"Again?"` appears beneath the header. Tapping `"Again?"` restarts the tutorial from Step 1; tapping the `<` back button returns to the Home screen.  
* **Web Browser Adaptation:** Seamless support for touch taps and mouse clicks across all tutorial steps, with clear hover and active focus states on `"Again?"` and the `<` button.

# **5\. Non-Functional Requirements (Web Browser Target)**

| Category | Requirement |
| :---- | :---- |
| **Browser Support** | Latest 2 major versions of Google Chrome, Apple Safari (macOS & iOS), Mozilla Firefox, and Microsoft Edge. |
| **Deployment Consistency** | Keep the `v` query parameter on the stylesheet and all scripts in `index.html` synchronized with `VERSION` in `sw.js`; increment it whenever the app shell (HTML, CSS, JavaScript, manifest, or icons) changes. Deploy these files together so cached assets cannot break initialization. |
| **PWA & Offline Support** | Serve over HTTPS (localhost works for development). Browsers that support installation can install Hexa from their browser menu; on iOS, use Share > Add to Home Screen. After a successful online visit and service-worker activation, reopen or reload to play offline, including Play, Stats, Tutorial, and More. External Games links still require a connection. Updates are downloaded in the background and activate after all existing Hexa windows close, preserving active games. Browsers without service-worker support retain normal online gameplay. |
| **Responsiveness & Input** | Fluidly adapts from mobile portrait viewports (`320px–430px` wide) to desktop screens (centered mobile-style playfield with clean whitespace). All screens fit the visible viewport without page or screen scrolling, including on short landscape displays. Supports unified Pointer Events (touch and mouse) with `touch-action: manipulation` to prevent accidental double-tap zoom or text selection. |
| **Performance** | Smooth 60 FPS rendering for diagonal color-wipe animations and board expansion using HTML5 Canvas, SVG, or WebGL. Initial page load under 2 seconds (\< 2 MB total bundle). |
| **State Persistence** | Save high scores, stats, settings, and power-up balances locally via `localStorage` or IndexedDB. |
| **Accessibility** | Optional colorblind/pattern-overlay mode for the 5 tile colors, keyboard navigation for menus, and clear visual feedback for timer urgency and frozen tiles. |

# **6\. Open Design Questions (To Be Finalized in Functional Spec)**

The following mechanics require confirmation and design tuning during implementation:

2. **Thaw Duration & Power-Up Interaction:** What is the exact automatic thaw timer (in seconds/milliseconds), and what is the exact function of the `Thaws` power-up relative to automatic thawing (e.g., instant thaw override or unfreezing specific hazard tiles)?  
4. **Grid Expansion Thresholds:** Does the 7-to-19 hexagon expansion trigger strictly at Score 55 or after a fixed number of rounds, and is there a third expansion tier (e.g., 37 hexagons)?  
5. **Power-Up Replenishment:** How do players earn additional `+Time`, `Skips`, and `Thaws` (e.g., milestone rewards, daily bonuses, or starting grants)?

## Web implementation tuning defaults

* Unfrozen tiles change every 1.8 seconds to a randomly selected different color from the five-color palette, with staggered starts. Matching a pattern preserves each tile's independent change schedule. A tap locks the incoming color during a wipe. A freeze lasts 3.5 seconds; tapping again renews it.
* Each board tile and home-screen hexagon color wipe independently chooses one of six edge-to-edge paths aligned with the three pairs of parallel hexagon edges.
* On game entrance and board expansion, each main-board hexagon wipes from white to its color using the gameplay color-change animation, in staggered order. The miniature target indicator fades in. Color cycles and the countdown begin after the initial main-board entrance finishes.
* Home-screen SVG wipes animate a clip path relative to each polygon's fill box instead of a CSS gradient mask, keeping the diagonal transition smooth on mobile browsers. Wipes last 330 ms and respect reduced-motion preferences.
* The first two clears require one target each; subsequent rounds on the 7-tile board require two simultaneous matches. At scores of 55 or more, a new round uses the 19-tile board and randomly requires two to five simultaneous matches. There is no third tier.
* A clear earns 5 points times the streak-dependent multiplier: x1 for streaks 0–2, x2 for 3–5, and x3 for 6 or more. Each mistake-free clear increments the streak before points are awarded, regardless of elapsed round time. A wrong freeze, skip, or timeout breaks the streak; a round with a wrong freeze does not start a new streak. Natural thawing, +Time, and Thaws preserve it. Wrong freezes do not subtract time.
* First-time inventory is 0 +Time, 3 Skips, and 14 Thaws. +Time adds 10 seconds; Skip starts a new 20-second round without points; Thaw releases all frozen tiles and is not spent on an empty board. Every fifth clear in one run grants one of each booster. Balances carry over between runs.
* Games Played counts starts (including abandoned runs). Clears, score records, and booster usage are saved as they happen. Tutorial practice never spends inventory or changes stats. Games Without Extras is updated immediately when a run first spends a booster; subsequent boosters in that run do not change it again. For older saved stats, prior games are counted as booster-free only if the old stats show that no booster was ever used; otherwise their booster-free status is unknown and starts at zero for new games. The date of older games is unavailable and is shown as a dash until a new game starts. Older Most Hexagons in a Match values based on board size are discarded because historical selections were not recorded.
