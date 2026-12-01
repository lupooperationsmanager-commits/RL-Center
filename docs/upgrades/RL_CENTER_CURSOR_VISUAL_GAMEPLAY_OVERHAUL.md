# RL CENTER - VISUAL + GAMEPLAY OVERHAUL DIRECTIVE FOR CURSOR

Date: December 1, 2026
Status: A NEW IMPLEMENTATION DIRECTIVE, not a claim that features are finished.

## 0. READ THIS FIRST: PURPOSE AND SOURCE OF TRUTH

This directive is for the existing **RL center** repository and its current milestone branch, NOT for the original **RL Career Hub** installation. Do not start a different project, erase working code, reset Git history, replace the user-supplied brand images, or overwrite previous saves. The current build has passed 10 tests and TypeScript checks, but is still an early foundation, not a finished game. Preserve the functioning welcome-to-career flow, existing data separation, save logic, CEO restriction, and balanced initial bank entry, and evolve them.

Read and reconcile these documents before coding: `50_COMPLETE_BUILD_STEPS.md`, `PASTE_INTO_CURSOR.md`, `GITHUB_AND_CURSOR_SETUP.md`, `TEAMS_PLAYERS_2026_2027.md`, `RL_CENTER_ROSTERS_2026_2027.xlsx`, `IMPLEMENTATION_PROGRESS.md`, and `reference/original_rl_career_hub/DESIGN_NOTES.md`. Inspect the 17 earlier Hub screenshots and the five recent RL center screenshots (see below). When a new requirement here is more specific about presentation or the next sprint, implement that detail without silently dropping a feature from the 50-step specification. Record any genuine conflict rather than guessing. The old Hub phase-one brief is a behavior reference for ratings/chemistry/playstyles, not a scope cap on RL center.

The user wants a highly polished, immersive Rocket League career game, not basic CRUD forms. Every screen should look intentional and substantial, and every displayed action must lead to real behavior or be clearly marked not yet available. Finish a working vertical slice now, then continue subsequent milestones, reporting tests honestly.

## 1. SPECIFIC REVIEW OF THE FIVE SCREENSHOTS - WHAT TO FIX

### Screenshot 01 - welcome (`01-welcome.png`)
The RL center logo and color palette look good, but the page is mostly empty. Keep this exact logo and central focus. Make `PRESS ANYTHING TO START` more legible, with a restrained cyan pulse and optional animated background light particles. Support keyboard, mouse, and gamepad activation; honor sound preferences, provide mute, and do not require a network video to load. Scale correctly at 1280x900, 1920x1080, and laptop resolutions. A copyrighted background video or song must be used only if properly authorized; the screen should work without it.

### Screenshot 02 - menu (`02-main-menu.png`)
The three-card menu follows the Hub, but has undersized artwork and an enormous unfilled lower half. Keep three equal, clearly selectable cards: Create a New Career / Join Saved Career / Career Editor. Add stronger visual hierarchy, detailed card descriptions, larger images, tasteful depth/hover states, better spacing, accessible focus outlines, and responsive centering. Show save count and most recent save metadata only from real data. Keep Setup and Exit as secondary controls. Do not turn this into a completely unrelated layout.

### Screenshot 03 - career role selection (`03-create-career.png`)
Keep the two initial modes, but replace sparse text-only cards with premium career choice panels, correct logos, small pictograms, concise perks and restrictions. For Management Career, next choose GM / Head Coach / GM + Player. For Road to Champion, next choose a player. CEO remains AI-only and never selectable. Add a real step-based flow for season (2026 RLCS, 2026 CRL, 2027 RLCS, 2027 CRL where sufficiently populated), club, character profile, ratings, optional profile image, then review and create. Display clearly when a historical dataset or future field is incomplete; never fabricate 2027 CRL participants.

### Screenshot 04 - career desktop (`04-career-desktop.png`)
The supplied corporate office wallpaper is the right asset. The seven dock icons are FAR too small and widely spaced, with tiny labels. Build a deliberate desktop UI: a professional identity/status strip, responsive centered or left-anchored dock with 72-96px icons and 14-16px labels, hover/focus/selected states, and optional semi-transparent widgets for next fixture, current objective, messages, and team form without covering the wallpaper. Clicking each icon opens a real application window or panel with Back to Desktop, breadcrumb, Esc, and keyboard support. Top bar shows character portrait, name, role, club badge, league/season/day, save status; do not show GM financial controls as actionable to a player-only career. Save and autosave must still work.

### Screenshot 05 - squad (`05-squad.png`)
This requires the most work. The flat green rectangle and plain text labels are only placeholders. Build an attractive tactical Rocket League arena/pitch representation, actual starter layout for 3v3, bench/reserves, card-based player lineup tiles with portrait, display name, RL center OVR, playstyle, status, and chemistry visual. Next to it, a searchable/sortable roster with portrait thumbnails, team badge, nationality when known, role, OVR, form, contract, and availability. Clicking a player opens a detailed Player Profile. The user-created player must appear on roster without silently replacing a real imported player; clarify whether they start, sit on bench, or are unassigned. Support squad management permissions based on career role. The blank `No official OVR` row is truthful as a data warning but is NOT the final game UX: calculate or seed explicitly nonofficial, editor-adjustable `RL center` ratings when justified, or show `Unrated` with a visible setup path. Never suggest that a custom rating is an officially licensed stat.

## 2. ART DIRECTION AND INTERACTION QUALITY

Maintain the supplied blue, silver, white, black, and navy brand. Create shared UI tokens and components for spacing, typography, cards, modals, tables, field/pitch positions, tabs, player ribbons, badges, status chips, charts, and skeleton loading. Use legible type (body >=14px on desktop, primary actions larger). Target crisp layout in both 1280x900 and 1920x1080. Use gradients, layered glass/dark navy panels, cyan highlights, metallic trims, modest animated glows, and match-day atmosphere sparingly. No neon overload, no unreadable text over wallpaper, no generic colored rectangles, no broken images, no hardcoded static text where live data exists.

Build a reusable screen shell: page heading, breadcrumbs, context-specific actions, meaningful content, keyboard shortcuts, loading/empty/error states, proper hover/focus/accessibility, and navigation animations under 200-300ms. Reduce dead space through richer content, not by filling every pixel with decoration. Preserve the recognizable Hub structure. Reuse current image assets exactly; do not regenerate or recolor the supplied RL center main logo, corporate wallpaper, seven desktop icons, RLCS mark, or CRL mark. If some aren't checked into the current branch, identify exactly which paths are missing and keep asset references configurable.

## 3. PLAYER PORTRAITS AND IMAGE PIPELINE - HIGH PRIORITY

The user specifically wants player profile pictures. Implement this now, not as a decorative future bullet. Each real player and coach record may reference a portrait asset, with `portraitAssetId`, `portraitStatus`, `portraitSourceUrl`, `credit`, `licenseOrPermission`, `verifiedAt`, and optional `cropFocus`. Use an image manifest plus local assets/cache with graceful fallback silhouette/initials when verified imagery is not available. Do not scrape arbitrary copyrighted photos, synthesize a fake real person's headshot and call it authentic, or silently hotlink unstable image URLs. Prioritize available permitted photos for the roster in the selected league and season; track missing portraits in an import report. Images of custom-created characters can come from a user-uploaded PNG/JPG/WEBP or a clearly fictional custom avatar with user consent. Support crop, reposition, file size checks, and safe local paths. Team and league logos follow the same asset-manifest pattern, preserving source and rights information.

Photographs need to render at multiple sizes: roster thumb 40-56px, tactical card 64-80px, profile hero 180-280px, media/contract cards when appropriate. Keep image aspect ratio, safe crop, transparent backgrounds where possible, and preloading/fallback behavior. A player must never disappear from the lineup when their portrait is missing. Provide an editor import to replace a portrait without changing player identity or season history. Use profiles to create star-player stories and recognizable faces.

## 4. FULL PLAYER PROFILE SCREEN - BUILD THE REAL EXPERIENCE

Clicking a player from squad, scouting, match report, transfers, news, or the roster should open the same profile by stable player ID. The hero panel displays portrait, display name, real/source name if separate, club crest, nationality where verified, role, RL center OVR and potential, preferred seven-style playstyle, jersey number if tracked, age if known or fictional, status, salary/contract summary for authorized roles, and season context. Never invent biographical details that are absent from the source data.

Use meaningful tabs: Overview; Attributes (all 24 canonical attributes in their existing groupings, with bars, tooltips, and RL center rating provenance); Season Stats; Career History; Trophies/Achievements; Chemistry & Partnerships; Contract & Transfers (permission-gated); and Car Presets. For each season show competition, team, games, wins/losses, goals, assists, saves, shooting/other supported stats, results, titles, prize earnings if reliable, and generated in-career achievements. Distinguish sourced real-world history from simulations. Add recent form, progression chart, strengths/weaknesses, fatigue/morale if modeled, skill growth and potential trajectory. Interactive buttons must work: Compare, Scout, Open Contract, Offer Transfer, Add to Lineup, View Replay, etc. Hide or disable actions with clear reasons when role-restricted or not implemented. The created player's profile must be just as polished as real players and must support a custom portrait.

## 5. SQUAD MANAGEMENT - MAKE IT FEEL LIKE A GAME

The squad screen should resemble an esports coaching console. Render a visually rich 3v3 pitch/tactical board with player cards (three starters, substitutes and reserves, selected playstyle) over an illustrated surface with purposeful field lines and goal elements. Show team chemistry as a live value derived from documented, editable rules; pair chemistry with links or detail on selection. Click a card to view the player; drag or click-to-swap lineup if authorized; prevent invalid duplicate lineup positions. Role-gate tactical and personnel controls: player-only Road to Champion can view but not unilaterally sign/trade/finance the club; GM can manage roster and cannot play in match-only GM role; Head Coach controls tactics/training as authorized; GM+Player has explicitly scoped combined permissions. Support sorting by OVR/potential/age/form/contract, league/team filters, search by name, and sourced portrait thumbnails. Use role-safe tooltips and empty states.

Include nearby panels for current tactics, chemistry combinations, coaching notes, upcoming fixture, injured/absent status if supported, squad needs and transfer targets. Add player compare overlay with portrait and attribute charts. Avoid 3D claims: a well-executed SVG/CSS 2D pitch is fine if fast and visually compelling.

## 6. GAME LOOP: ROCKET LEAGUE CAREER, NOT A STATIC DATABASE

Build an actual loop: start a career -> view inbox/objective -> select or manage team -> inspect squad/player -> review match calendar -> prepare tactics/lineup -> launch verified Rocket League integration or use an honestly labeled SIMULATE match fallback -> record results and stats -> update standings/finances/morale/chemistry -> pay scheduled items on day advance -> progress toward trophies and next season. No action should leave the user at a dead-end mock screen. Add career timeline, board reactions, events and storylines, negotiating responses, promotion/demotion where rule-supported, retirements/comebacks, and offseason transition. Build deterministic simulated AI fixtures when real Rocket League connection is unavailable; do not describe simulation as a live Rocket League match.

Create a rich Home application with next match, calendar, form, league table position, objectives, unread chats, recent results, role-specific money, top scorers, career milestones, and dynamic news. The seven in-career apps should operate on one saved world and database, with notifications linking directly to their records. Keep save/load reliable through app restarts, version upgrades, and incomplete imports.

## 7. CAREER ROLES AND THEIR REAL PERMISSIONS

- AI CEO: no user-selectable CEO career. Approves transfer budget requests and explicitly separate cash injections; never silently creates cash.
- GM: recruit/sign/trade/terminate players and staff, negotiate with the CEO, run club budget and contracts, but no manual match play in GM-only career.
- Head Coach: training, tactics, starters/bench, chemistry, development, match preparation, coach career history and ratings; financial and contract privileges only if explicitly granted.
- Road to Champion: create player, choose starting on-field OVR/rating, pick style/club, upload portrait, progress through matches and contracts, view team state but not operate team bank or management controls.
- GM + Player: user deliberately opts into combined permissions with a player identity and on-field rating plus separate GM reputation/management rating; actions trace to the correct role. A GM reputation score is NOT a playing OVR.

Enforce all permissions in backend/IPC functions, not just hidden buttons. Include tests for every denied path.

## 8. ROSTER, LEAGUE, LOGO, AND CAR DATA

Use the shipped workbook and source CSVs as dated import snapshots for 2026 RLCS, 2026 CRL Spring/Fall, 2027 RLCS, and 2027 CRL pending. Import with stable player/team IDs and a separate season-membership table, never overwriting earlier roster histories. The workbook may have unresolved future 2027 CRL slots; leave them pending, allow a clearly labeled in-game simulated season, and provide update/import tools once confirmed. Track when an entry was verified, the source URL, and whether a result is official/historical or game-generated. Do not invent professional player ratings, player photos, world results, coaching accomplishments or car presets to fill missing data. Allow users to edit their game's nonofficial ratings, team logos and photos without confusing these with real records.

Team pages require team crest, name, league/season, roster, coach, GM if known, transfer budget, actual cash if view authorized, team worth, trophies, past seasons, reputation, matches and upcoming fixtures. Allow create/edit/replace clubs; creating must never delete existing clubs; replacing archives old identity and asks confirmation. Keep approved team crests as real assets where available, and temporary custom badges clearly labeled placeholders. Car preset records can show body, decal, wheels, boost and other details only when available; do not force a team decal (`forceTeamDecal=false`).

## 9. FEATURES MISSING FROM THE CURRENT PROTOTYPE - IMPLEMENT IN PHASES

1. New Career wizard and Join Saved Career with searchable save cards, backups and recovery.
2. Career Editor: create, edit, replace/archive teams; players; portrait and logo import; league and ratings editor.
3. Squad Management and full profiles as defined above; head coach pages and staff histories.
4. Ratings 0-100, potential, the 24 canonical attributes, seven styles: Striker, Playmaker, Mechanical, Defensive Anchor, Support, Balanced, Aggressive Challenger; pair and team chemistry; progression; editor controls.
5. Scout/search active, inactive, retired, returning, custom, and free-agent RLCS/CRL players and coaches; profile history and achievements.
6. Contracts, negotiation and transfer workflows: months, salary, signing fees, installment plans, contingent bonuses, release terms, cap/affordability checks and CEO requests.
7. RL center Bank: team/player/staff accounts, double-entry integer USD cents, idempotent event keys, reconciled statements, automatic Day 1 -> 36 settlement test, scheduled versus completed, payroll, cash vs budget separation, budget-only approval versus cash injection.
8. RLCS and CRL competitions: fixture generation only where rules support, standings, brackets, playoffs, trophies, rankings, season rollovers, retirements/comebacks and history. Separate official snapshots from in-game simulated seasons.
9. Twitter/News Feed: authentic sourced real headlines when licensed/available, clearly tagged fictional in-game social posts, trades, results, rumors, champions, GMs, team updates, comments and notifications. Do not label simulated messages as real accounts.
10. Team Chats: contextual message threads with GM, teammates, coach, players, staff and board; prompts/replies have consequences saved to career.
11. Board of Executives: goals, performance review, CEO budget requests, cash-injection approvals, milestones, club valuation and reactions; clear permission gates.
12. Head Coach training, player development, playstyles, substitutions, lineups, morale, chemistry and accomplishments.
13. Career PC login using the player character's name, seven-icon corporate desktop, save/sync indicators, display preferences, sound settings.
14. Steam/Epic setup detection, Rocket League executable paths, launching/diagnostics, replay import, BakkesMod DLL plugin-install/repair checks, authenticated localhost WebSocket handshake where specified (`127.0.0.1:27401`), event idempotency, RLBot NPC configuration and difficulty/presets. Real tests must be done on Windows; never fake a successful live connection.
15. LAN host/join, reconnection, validated local-network address/discovery, match command queue, two participant sessions and conflict resolution; sharing a public IP alone does not prove LAN connectivity.
16. Windows NSIS installer and uninstall, proper name `RL center`, app identity `com.rlcenter.app`, icons, Start/Desktop shortcuts, isolated `%APPDATA%/RL center` userData, versioned migrations, backup/restore and separate old Hub data.

## 10. DATA INTEGRITY REQUIREMENTS

Use SQLite schema migrations and typed app/domain models, not hardcoded UI arrays. Suggested stable entities: `Career`, `CareerCharacter`, `League`, `Season`, `Team`, `TeamSeason`, `Player`, `PlayerSeason`, `PlayerAttributeSet`, `PlayerPortrait`, `PlayerTeamMembership`, `Staff`, `StaffSeason`, `Match`, `MatchEvent`, `Contract`, `ContractInstallment`, `Account`, `JournalEntry`, `JournalLine`, `ScheduledPayment`, `Notification`, `ChatThread`, `ChatMessage`, `NewsPost`, `GameConnection`, `Asset`, and `CareerEditorAudit`. Keep imported-source IDs, origin/provenance fields and user-edited overrides separate. Do not use team display names as primary keys. Ensure role permissions in Electron IPC and services.

Money must store integer cents in signed 64-bit units, balanced double-entry lines and idempotency keys. Commit day runs scheduled settlements exactly once and moves entries to completed. Career saves are transactional and versioned, with safe failure handling; no silently dropped stats. Migrate previous RL center saves when schema expands. Do not merge into or modify original RL Career Hub user data.

## 11. THE FIRST NEXT BUILD SPRINT - CODE THESE DELIVERABLES NOW

A. Inspect the current branch and existing code, note its actual status, run baseline tests, and read screenshots. Do not reset or replace the repo.

B. Add the visual design system, component library and responsive shells. Upgrade 01 welcome, 02 main menu and 03 new career screens, preserving their navigation and working handlers. Show screenshot comparisons.

C. Build the portrait asset model, fallback component and editor upload support. Populate image references only when a real licensed/approved local file exists. Provide a `missing_portraits.csv` report for the selected starting roster and a safe fallback so no screen is blocked.

D. Build a **working** premium squad screen replacing the green rectangle and text-only player list. The pitch uses starters, bench, search, player image cards, game OVR, chemistry, and click-to-open profiles from the saved roster.

E. Build a **working** full Player Profile screen with tabs, real game attributes, per-season rows where data exists, achievements/history, contract-view permissions and portrait handling. Custom player portraits must persist after closing and reopening the app.

F. Upgrade the career computer dock/status bar and add a functional Home dashboard with dynamic next-match/calendar/objective/news previews from real save data. Avoid fake numbers.

G. Implement/extend routes, SQLite migrations, types and tests for the new data. Run available unit/integration/E2E tests. Show actual screenshots of at least the five current screens plus player profile. Update `IMPLEMENTATION_PROGRESS.md` and commit the working sprint branch. Provide a list of features NOT built or NOT tested.

Only after A-G are functional, continue the remaining 50-step roadmap. It is acceptable to make a smaller tested commit for each subtask; do NOT mark all items complete based on visuals alone.

## 12. ACCEPTANCE CHECKLIST AND PROOF

- Welcome screen, menu and role choice are visually polished and still work with mouse/keyboard; Escape and Enter work as appropriate.
- 1280x900 and 1920x1080 screenshots have legible type, no clipped elements, no huge accidental blank areas, no broken images and consistent branding.
- Opening a saved career shows user name, club, role, league, day, autosave status and the original corporate wallpaper with seven comfortably clickable icons.
- Squad shows three starter cards with large portrait/fallback images and readable game ratings, a real tactical pitch, bench/reserves, and working search/sort.
- Clicking any player shows one full profile view (with actual ID), and at least one tab each for overview, 24 attributes, source-aware stats/history, chemistry, and contracts/presets when present.
- User-created player uploads a photo and it remains visible on squad/profile after save-reload; player not overwritten into an imported record.
- Real-player portraits that lack approved images display a good placeholder without inventing a likeness; track missing assets.
- Real-life achievements and source data are not invented; custom/internal game OVR is clearly marked as such and editable.
- GM-only cannot manually play, Player-only cannot sign players or transfer club funds, CEO cannot be selected, Head Coach access is scoped, GM+Player combined role functions as specified. Test on backend.
- Bank remains balanced after career creation and after save-reload; a budget-only increase cannot fabricate cash.
- All navigational controls have working handlers; no dead-end buttons pretending success.
- Compare new screenshots with 17 old Hub design references AND five current RL center screenshots; annotate improvements. Visual QA in actual Electron build, not just browser mockup.
- `npm test`, TypeScript type checking, and local smoke tests pass. If Windows-only Rocket League/BakkesMod/RLBot/LAN checks cannot be run in current environment, report as NOT VERIFIED rather than PASSED.
- Changes are committed to a named Git branch. An unsuccessful PR attempt is not a merge; provide owner with actionable comparison branch/URL and ask them to merge when approved.

## 13. WHAT TO RETURN AFTER THE FIRST SPRINT

Respond with: (1) code files changed, (2) before/after screenshots, (3) demo click path from starting a career to opening a portrait-backed player profile and returning to desktop, (4) database migrations and images imported, (5) exact tests and their results, (6) work not yet implemented, (7) branch and PR/merge status, and (8) the next milestone in the existing 50-step plan. If the repository has an inaccessible asset, say which file is missing rather than inventing it. Build first and give proof; no more planning-only iteration.

## 14. EXACT FIRST COMMAND TO THE CURSOR AGENT

'Continue the existing RL center repository from its current tested branch. Read this directive and the original 50-step specification. Keep the Hub-inspired navigation and the supplied artwork, but take the five screenshot prototypes to a polished game-quality experience. Begin immediately with the portrait asset system, premium 3v3 squad view, full player profiles, and the upgraded computer/menu design. Preserve working saves and role/bank permissions, write migrations/tests, run tests, capture updated screenshots, and commit the changes. Do not just summarize or redesign without writing and verifying code.'
