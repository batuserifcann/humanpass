# HumanPass Premium Frontend Redesign

## TL;DR
> **Summary**: Redesign the entire HumanPass frontend into a restrained, premium, light-theme Turkish product experience for a 2-minute hackathon demo while preserving every web3/API/business flow unchanged.
> **Deliverables**:
> - Premium light design system and global shell
> - Sparse Turkish header with `Developers` visible and `Vote`/`Rewards` grouped
> - Turkish, emoji-free UI across all existing frontend routes
> - Polished primary demo journey and secondary utility pages
> - Tests-after Playwright/Vitest updates plus full route QA evidence
> **Effort**: Large
> **Parallel**: YES - 4 waves
> **Critical Path**: Task 1 → Task 2 → Tasks 3-9 → Task 10 → Final Verification Wave

## Context
### Original Request
The user asked to fix the frontend because it currently feels like AI slop, make it feel premium, choose a light theme, stay close to black/white if needed, remove emojis, fix the header, group duplicate ideas like vote/reward into a dropdown, remove or better de-emphasize demo-unnecessary areas like humans, optimize for a 2-minute presentation/demo, use https://factory.ai/ as inspiration, redesign the whole site, and make all frontend content Turkish. User chose to keep Developers visible and keep README out of scope.

### Interview Summary
- Whole frontend redesign is in scope, not only landing/demo.
- Visible app-owned frontend copy must be Turkish.
- README changes are out of scope.
- Test strategy is tests-after.
- `Developers` must remain visible/important.
- `Vote` and `Rewards` must be grouped under one dropdown.
- `/humans` must not be primary navigation; it may remain accessible as a secondary proof/audit surface.

### Metis Review (gaps addressed)
- Added guardrail that third-party wallet modal text is exempt from Turkish-only if not safely configurable.
- Added no-new-dependency default to avoid scope creep and demo fragility.
- Added explicit route preservation: do not delete or rename routes.
- Added visible-copy inventory requirement including loading, error, empty, aria, metadata, buttons, and labels.
- Added desktop and mobile Playwright route sweep with evidence.
- Added concrete nav assertions: `Developers` visible, `Vote`/`Rewards` in one dropdown, `/humans` not primary nav.

### Oracle Review (guardrails incorporated)
- Treat as design-system-first, not route-by-route repainting.
- Preserve wallet, network, voting, verification, rewards, contract calls, API shapes, and route paths.
- Prioritize `/`, `/demo`, `/verify`, `/status`, `/vote`, `/rewards`, `/developers`; then polish `/humans`, `/activity`, `/simulator`, `/health`.
- Use Factory.ai as restrained inspiration: sparse navigation, white/black dominance, strong hero, generous whitespace, subtle texture.

## Work Objectives
### Core Objective
Make HumanPass feel like a premium Turkish product demo without changing the protocol, API, contract, wallet, network, voting, rewards, or route behavior.

### Deliverables
- Light theme tokens and shared component classes.
- Root document updated for Turkish/light mode.
- RainbowKit light theme configuration.
- Simplified responsive nav with dropdown grouping.
- Turkish copy and no emoji-led UI across app-owned pages/components.
- Route-by-route premium layout pass for all existing frontend pages.
- Tests-after updates for changed selectors/copy and all-route route sweep.

### Definition of Done (verifiable conditions with commands)
- `npm run lint` passes.
- `npm run typecheck` passes.
- `npm run test` passes.
- `npm run test:e2e` passes and writes screenshots under `.sisyphus/evidence/`.
- `npm run build` passes.
- Playwright route sweep covers `/`, `/demo`, `/verify`, `/vote`, `/rewards`, `/status`, `/humans`, `/activity`, `/simulator`, `/developers`, `/health` at desktop `1440x900` and mobile `390x844`.
- No app-owned rendered text contains emoji characters.
- App-owned visible text is Turkish except third-party wallet modal copy and technical code snippets.
- Header shows sparse primary nav, `Developers` visible, `Vote`/`Rewards` accessible from one dropdown, and `/humans` not primary nav.

### Must Have
- Premium light theme with restrained monochrome base, accessible contrast, subtle texture, precise spacing, and no purple-gradient AI-slop aesthetic.
- All existing routes remain reachable and functional.
- Turkish product tone: concise, polished, demo-friendly, not overly casual.
- Existing `href` paths remain unchanged.
- Existing API request/response shapes remain unchanged.
- Existing wagmi hooks, contract ABI calls, chain IDs, and env variable names remain unchanged.

### Must NOT Have (guardrails, AI slop patterns, scope boundaries)
- Must not edit README, backend route behavior, smart contracts, deployment scripts, `.env`, or environment configuration.
- Must not add new runtime/UI dependencies unless a compile-blocking existing dependency issue demands it.
- Must not delete routes.
- Must not hide wallet, wrong-network, loading, error, empty, expired, duplicate-vote, duplicate-reward, or RPC-unavailable states.
- Must not use emoji as UI labels, icons, bullets, empty-state art, button text, or card markers.
- Must not leave `<html lang="en" className="dark">` as-is.
- Must not require human visual confirmation for acceptance.

## Verification Strategy
> ZERO HUMAN INTERVENTION - all verification is agent-executed.
- Test decision: tests-after using existing Vitest + Playwright + lint/typecheck/build scripts.
- QA policy: Every task has agent-executed scenarios.
- Evidence: `.sisyphus/evidence/task-{N}-{slug}.{ext}`

## Execution Strategy
### Parallel Execution Waves
> Target: 5-8 tasks per wave. <3 per wave (except final) = under-splitting.
> Extract shared dependencies as Wave-1 tasks for max parallelism.

Wave 1: Task 1 design system/copy inventory, Task 2 shell/nav/provider.
Wave 2: Task 3 shared components, Task 4 landing/demo, Task 5 verify/challenges.
Wave 3: Task 6 status/humans/activity, Task 7 vote/rewards, Task 8 developers, Task 9 simulator/health.
Wave 4: Task 10 tests-after and route sweep.

### Dependency Matrix (full, all tasks)
- Task 1 blocks Tasks 2-10.
- Task 2 blocks Tasks 3-10.
- Task 3 blocks Tasks 4-10.
- Tasks 4-9 block Task 10.
- Task 10 blocks Final Verification Wave.

### Agent Dispatch Summary (wave → task count → categories)
- Wave 1 → 2 tasks → visual-engineering, quick.
- Wave 2 → 3 tasks → visual-engineering.
- Wave 3 → 4 tasks → visual-engineering, writing.
- Wave 4 → 1 task → unspecified-high.

## TODOs
> Implementation + Test = ONE task. Never separate.
> EVERY task MUST have: Agent Profile + Parallelization + QA Scenarios.

- [x] 1. Define Premium Light Design System and Visible-Copy Inventory

  **What to do**: Replace the dark/neon visual foundation with a restrained light design language in `app/globals.css` and `tailwind.config.ts`. Set concrete tokens: off-white background, white cards, near-black text, muted gray, hairline borders, emerald success, amber warning, red error, one restrained Monad accent used sparingly. Keep existing utility class names (`card-base`, `btn-primary`, `btn-secondary`, `glow-text`) so route edits stay low-risk, but redefine them to light/premium styles. Create an implementation-side copy inventory before editing routes: page headings, nav, buttons, loading states, error states, empty states, aria labels, titles, placeholders, status labels. Apply Turkish tone rule: concise premium product Turkish; technical code snippets may stay in English where they are actual code.
  **Must NOT do**: Do not add new UI dependencies. Do not introduce purple/cyan/pink gradient AI-slop as the main look. Do not change route paths, API calls, env names, chain IDs, or business logic.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Establishes design language, spacing, theme tokens, and visual quality.
  - Skills: [`frontend-ui-ux`] - Needed for premium aesthetic discipline and anti-slop design decisions.
  - Omitted: [`git-master`] - No git operation required.

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 2,3,4,5,6,7,8,9,10 | Blocked By: none

  **References** (executor has NO interview context - be exhaustive):
  - Pattern: `app/globals.css:5-52` - Current dark CSS variables and shared classes to redefine, not remove blindly.
  - Pattern: `tailwind.config.ts:12-52` - Current dark colors, gradient images, shadows, and token names to convert to light palette.
  - Pattern: `app/page.tsx:27-57` - Emoji-led arrays showing what the copy inventory must catch and replace.
  - Pattern: `components/status-badge.tsx:5-21` - Shared status colors/labels requiring light-theme contrast and Turkish defaults.
  - External: `https://factory.ai/` - Inspiration only: sparse, restrained, high-contrast, light premium SaaS feel; do not clone.

  **Acceptance Criteria** (agent-executable only):
  - [ ] `app/globals.css` has `color-scheme: light` and no dark-primary background as default body.
  - [ ] `tailwind.config.ts` no longer defines the app's primary surfaces as `#0a0a12`, `#12121f`, `#161628`.
  - [ ] Shared classes `card-base`, `btn-primary`, `btn-secondary`, and `glow-text` still exist.
  - [ ] A scriptable search over `app/**/*.{tsx,ts}` and `components/**/*.{tsx,ts}` finds no app-owned emoji characters in rendered string literals after all tasks complete.
  - [ ] `npm run lint` passes after this task's edits.

  **QA Scenarios** (MANDATORY - task incomplete without these):
  ```
  Scenario: Light token smoke check
    Tool: Bash
    Steps: Run `npm run lint` and inspect `app/globals.css` plus `tailwind.config.ts` for light `surface` and `text` tokens.
    Expected: Lint exits 0; body/default surface is light; text primary is near-black; shared classes still compile.
    Evidence: .sisyphus/evidence/task-1-design-system.txt

  Scenario: Anti-slop token regression
    Tool: Bash
    Steps: Search `app/globals.css` and `tailwind.config.ts` for old default dark surface values and broad purple/cyan/pink glow tokens.
    Expected: Old dark primary values are not used as default surfaces; accent gradients are optional/subtle, not the primary UI identity.
    Evidence: .sisyphus/evidence/task-1-design-system-regression.txt
  ```

  **Commit**: NO | Message: `style(theme): define premium light system` | Files: `app/globals.css`, `tailwind.config.ts`

- [x] 2. Rebuild Root Shell, RainbowKit Theme, and Header Navigation

  **What to do**: Update root document and provider shell for Turkish/light UI. Change `app/layout.tsx` to `lang="tr"` and remove the forced `dark` class. Update metadata description to Turkish. Replace RainbowKit `darkTheme` with light-theme configuration while preserving provider structure and wallet behavior. Redesign `components/nav.tsx` into a sparse header: brand `HumanPass`, primary links `Demo`, `Doğrula`, `Durum`, visible `Developers`, and one dropdown named `Kullanım Alanları` containing `/vote` and `/rewards`. Move `/humans`, `/activity`, `/simulator`, `/health` out of primary desktop nav; keep them reachable in mobile/secondary `Daha Fazla` or footer-style menu only if needed. Use text labels, not emoji. Keep `WalletConnect` in desktop and mobile menus. Ensure dropdown is keyboard-accessible with button `aria-expanded`, `aria-controls`, Escape/click-close behavior if implemented, and mobile equivalent.
  **Must NOT do**: Do not remove existing routes. Do not hide `Developers`. Do not change `WalletConnect` API or provider hierarchy. Do not leave English nav labels.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Header/nav is visual and interaction-heavy.
  - Skills: [`frontend-ui-ux`] - Needed for sparse premium layout and responsive nav quality.
  - Omitted: [`playwright`] - Implementation task can use browser QA later; no standalone browser skill needed here.

  **Parallelization**: Can Parallel: NO | Wave 1 | Blocks: 3,4,5,6,7,8,9,10 | Blocked By: 1

  **References**:
  - Pattern: `app/layout.tsx:9-30` - Metadata, html language/class, body shell, Providers/Nav placement.
  - Pattern: `app/providers.tsx:32-46` - RainbowKit provider theme must change without changing wagmi/query structure.
  - Pattern: `components/nav.tsx:10-22` - Current crowded nav list to replace.
  - Pattern: `components/nav.tsx:28-106` - Sticky header, desktop nav, mobile menu, WalletConnect placement.
  - Pattern: `components/wallet-connect.tsx:23-110` - Wallet button must continue to render inside nav.

  **Acceptance Criteria**:
  - [ ] `<html lang="tr">` is used and no root forced `dark` class remains.
  - [ ] Desktop nav shows `HumanPass`, `Demo`, `Doğrula`, `Durum`, `Developers`, and `Kullanım Alanları` dropdown.
  - [ ] `/vote` and `/rewards` are accessible through one dropdown; they are not separate top-level desktop links.
  - [ ] `/humans` is not a primary desktop nav link.
  - [ ] Wallet connect UI still renders with `data-testid="wallet-connect"`.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Desktop nav contract
    Tool: Playwright
    Steps: Set viewport 1440x900, open `/`, assert global navigation visible, assert `Developers` link visible, click `Kullanım Alanları`, assert links to `/vote` and `/rewards` visible, assert no top-level `Live Humans`/`Humans` link.
    Expected: Header is sparse, dropdown works, wallet connect remains visible, no emoji glyphs appear in nav text.
    Evidence: .sisyphus/evidence/task-2-nav-desktop.png

  Scenario: Mobile nav contract
    Tool: Playwright
    Steps: Set viewport 390x844, open `/`, open mobile menu, verify Turkish nav labels, dropdown or grouped use-case links are reachable, wallet connect renders.
    Expected: No nav overflow; all required routes reachable; menu controls have accessible names in Turkish.
    Evidence: .sisyphus/evidence/task-2-nav-mobile.png
  ```

  **Commit**: NO | Message: `style(nav): simplify Turkish header` | Files: `app/layout.tsx`, `app/providers.tsx`, `components/nav.tsx`

- [x] 3. Polish Shared UI Components and Turkish State Language

  **What to do**: Convert shared components to premium light styling and Turkish app-owned copy. Update `WalletConnect` app-owned button/error strings, `WrongNetworkBanner`, `ErrorCallout`, `StatusBadge`, `HumanPassCard`, and challenge components. Remove emoji symbols from shared UI; replace with text, small CSS dots, checkmark-free/emoji-free badges, or minimal geometric marks. Preserve props, exported types, and behavior. Turkish status labels: `Doğrulandı`, `Doğrulanmadı`, `Süresi Doldu`, `Kontrol Ediliyor`. Turkish proof card labels: `Cüzdan`, `Ağ`, `Kontrat`, `İşlem`, `Geçerlilik`, `Durumu Gör`, `Oy Demo`, `Kanıtı Kopyala`, `Explorer'da Aç`. Keep technical hashes/addresses unchanged.
  **Must NOT do**: Do not remove alert roles, status semantics, copy-to-clipboard behavior, external explorer links, or wallet connect behavior. Do not translate actual code snippets.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Shared component styling and microcopy quality.
  - Skills: [`frontend-ui-ux`] - Needed for component-level polish.
  - Omitted: [`librarian`] - No external docs required.

  **Parallelization**: Can Parallel: NO | Wave 2 | Blocks: 4,5,6,7,8,9,10 | Blocked By: 1,2

  **References**:
  - Pattern: `components/wallet-connect.tsx:44-59` - Connect/wrong-network copy to translate while preserving RainbowKit actions.
  - Pattern: `components/error-callout.tsx:10-20` - Variant styles and icon glyphs to restyle/remove.
  - Pattern: `components/status-badge.tsx:5-21` - Variant styles and default labels to translate.
  - Pattern: `components/humanpass-card.tsx:97-133` - Demo banner, proof headings, status copy, emoji icons to replace.
  - Pattern: `components/humanpass-card.tsx:140-231` - Proof fields/actions requiring Turkish labels.
  - Pattern: `app/verify/page.tsx:513-555` - Challenge components are embedded here and must keep callbacks unchanged.

  **Acceptance Criteria**:
  - [ ] Shared component exported prop names/types are unchanged.
  - [ ] `StatusBadge` default labels are Turkish.
  - [ ] `ErrorCallout` has no emoji/symbol-as-emoji icon dependency; alert role remains.
  - [ ] `HumanPassCard` actions still link to `/status`, `/vote`, and explorer when applicable.
  - [ ] `WalletConnect` app-owned unsupported-network message is Turkish; vendor modal copy is exempt.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Shared verified proof card
    Tool: Playwright
    Steps: Use existing e2e mocked wallet flow to reach `/verify` success or render route state that shows `HumanPassCard`; inspect labels and actions.
    Expected: Card is light-themed, Turkish, emoji-free, and links/actions still exist.
    Evidence: .sisyphus/evidence/task-3-proof-card.png

  Scenario: Shared error/wrong-network states
    Tool: Playwright
    Steps: Use mocked wrong-network state or existing network hook test setup to render `/verify` or `/vote` with wrong chain; capture banner/callout.
    Expected: Wrong-network/error UI remains visible, Turkish, accessible, and not hidden for aesthetics.
    Evidence: .sisyphus/evidence/task-3-error-states.png
  ```

  **Commit**: NO | Message: `style(components): polish shared Turkish UI` | Files: `components/wallet-connect.tsx`, `components/wrong-network-banner.tsx`, `components/error-callout.tsx`, `components/status-badge.tsx`, `components/humanpass-card.tsx`, `components/challenges/*.tsx`

- [x] 4. Redesign Landing Page and Guided Demo for a Two-Minute Turkish Story

  **What to do**: Rewrite and redesign `/` and `/demo` as the primary presentation story. Landing page should communicate in Turkish: problem, HumanPass proof, Monad, short-lived proof, privacy, and two CTAs (`Demo'yu Başlat`, `Doğrulamaya Git`). Remove use-case emoji cards; use clean text modules, numbered steps, compact product proof panels, and subtle monochrome texture. `/demo` should become the main 2-minute demo view with Turkish steps: `Problem`, `Bot Engellendi`, `İnsan Doğrulandı`, `Kanıt Zincirde`, `Geliştirici Entegrasyonu`. Keep existing auto-guide behavior, timer logic, and demo logs but translate/reframe all visible app-owned content. Use concise steps suitable for spoken demo; avoid long paragraphs. Route CTAs should prioritize `/verify`, `/status`, `/vote`, `/rewards`, `/developers`; `/simulator` may be secondary.
  **Must NOT do**: Do not remove `startGuide`, timer, scroll, or log behavior. Do not alter API/backend. Do not make `/demo` depend on real wallet state.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Primary product storytelling and visual hierarchy.
  - Skills: [`frontend-ui-ux`] - Needed for premium hero/demo composition.
  - Omitted: [`writing`] - Copy is included but tightly coupled with UI implementation.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 10 | Blocked By: 1,2,3

  **References**:
  - Pattern: `app/page.tsx:4-57` - Current English arrays and emoji-heavy content to translate/rewrite.
  - Pattern: `app/page.tsx:61-85` - Hero and CTA structure to preserve at route level while redesigning.
  - Pattern: `app/page.tsx:103-239` - Current sections: how it works, use cases, privacy, Monad, CTAs, developer CTA.
  - Pattern: `app/demo/page.tsx:6-47` - Demo step data; translate and remove icons.
  - Pattern: `app/demo/page.tsx:95-151` - Guide state/timer logic to preserve.
  - Pattern: `app/demo/page.tsx:153-197` - Demo header/buttons/timer UI to redesign.
  - Pattern: `app/demo/page.tsx:232-370` - Step-specific logs, proof card, developer snippet, CTAs, positioning disclaimer.

  **Acceptance Criteria**:
  - [ ] `/` renders Turkish hero, Turkish CTAs, and no emoji characters.
  - [ ] `/demo` renders Turkish step labels and controls, no emoji characters, and guide start/stop still works.
  - [ ] Demo duration remains based on existing timer constants unless intentionally reduced in code comments for the 2-minute story; do not exceed current 60-second auto guide.
  - [ ] All `/demo` CTAs point to existing routes only.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Landing premium story
    Tool: Playwright
    Steps: Open `/` at 1440x900, assert Turkish heading and CTA texts, assert `Demo'yu Başlat` and `Doğrulamaya Git` route links, capture screenshot.
    Expected: Page is light, premium, Turkish, emoji-free, and CTA hierarchy is clear.
    Evidence: .sisyphus/evidence/task-4-landing.png

  Scenario: Guided demo timer
    Tool: Playwright
    Steps: Open `/demo`, click the Turkish start-demo button, wait for step progress, assert active step changes and stop button appears.
    Expected: Existing guided demo behavior works; visible labels are Turkish and emoji-free.
    Evidence: .sisyphus/evidence/task-4-demo-guide.png
  ```

  **Commit**: NO | Message: `style(demo): create Turkish premium story` | Files: `app/page.tsx`, `app/demo/page.tsx`

- [x] 5. Redesign Verification Flow and Challenge Screens Without Logic Changes

  **What to do**: Polish `/verify` as the core product proof journey. Translate all app-owned headings, labels, status text, button text, error copy, loading states, success states, and challenge type labels into Turkish. Remove emoji empty-state markers and replace with clean typographic panels or geometric indicators. Keep `handleStartChallenge`, `handleSignAndVerify`, `handleChallengePass`, `handleChallengeFail`, EIP-712 message building, fetch payloads, attempts logic, expiry logic, demo mode fallback, wagmi reads, and network checks unchanged. Challenge components must receive the same props and callbacks. Copy should make the flow presentation-friendly: connect wallet, solve human signal, sign typed data, receive proof.
  **Must NOT do**: Do not change validation semantics, request bodies, error codes, attempt limits, challenge timing, contract read args, or demo-mode conditions.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Complex interactive route with stateful UI and visual polish.
  - Skills: [`frontend-ui-ux`] - Needed for premium interaction states.
  - Omitted: [`ultrabrain`] - Logic is not being redesigned.

  **Parallelization**: Can Parallel: YES | Wave 2 | Blocks: 10 | Blocked By: 1,2,3

  **References**:
  - Pattern: `app/verify/page.tsx:71-84` - Challenge labels and expiry formatter requiring Turkish strings.
  - Pattern: `app/verify/page.tsx:161-299` - Start/sign/verify logic to preserve exactly in behavior.
  - Pattern: `app/verify/page.tsx:330-361` - Already-verified state to translate/polish.
  - Pattern: `app/verify/page.tsx:364-432` - Main header, status, network/read error states.
  - Pattern: `app/verify/page.tsx:458-610` - Error, idle, loading, challenge, signing, verifying, success states.
  - Pattern: `components/challenges/number-sequence-challenge.tsx` - Number challenge UI must retain callback contract.
  - Pattern: `components/challenges/reaction-challenge.tsx` - Reaction challenge UI must retain timing behavior.
  - Pattern: `components/challenges/typing-phrase-challenge.tsx` - Typing/camera local preview copy must be Turkish and privacy-safe.
  - Pattern: `components/challenges/funny-question-challenge.tsx` - MCQ challenge UI must be Turkish.
  - API/Type: `lib/eip712.ts:4-91` - EIP-712 helpers must not change.

  **Acceptance Criteria**:
  - [ ] `/verify` disconnected, wrong-network, idle, challenge, signing, verifying, success, already-verified, and error states are Turkish and emoji-free.
  - [ ] API calls still target `/api/challenge/start` and `/api/challenge/verify` with same payload fields.
  - [ ] Contract reads still call `isHuman` and `getHumanUntil` with same args.
  - [ ] Existing e2e mocked verification flow can still complete.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Verification happy path
    Tool: Playwright
    Steps: Use existing e2e mocked wallet setup, open `/verify`, click Turkish start challenge button, complete number sequence [4,2,9,1,7], assert Turkish success proof card.
    Expected: Challenge flow completes; proof card appears; no English app-owned labels remain in the core flow.
    Evidence: .sisyphus/evidence/task-5-verify-success.png

  Scenario: Verification blocked/edge states
    Tool: Playwright
    Steps: Open `/verify` with no wallet, then with wrong-network mock if available; capture disconnected and wrong-network UI.
    Expected: User sees polished Turkish instructions; wrong-network action remains available; no emoji empty-state marker.
    Evidence: .sisyphus/evidence/task-5-verify-edge.png
  ```

  **Commit**: NO | Message: `style(verify): polish Turkish proof flow` | Files: `app/verify/page.tsx`, `components/challenges/*.tsx`

- [x] 6. Redesign Proof Status, Humans, and Activity as Secondary Audit Surfaces

  **What to do**: Polish `/status`, `/humans`, and `/activity` with Turkish copy, premium light visual system, and reduced demo prominence. `/status` should be the primary lookup surface for the 2-minute story: Turkish heading, input label, status card, transaction link, recent activity, invalid-address/RPC errors. `/humans` should remain accessible but be reframed as a secondary `Canlı Kanıt Akışı` or similar audit/support page, not a primary product promise. `/activity` should become `Zincir Aktivitesi`/audit trail with concise Turkish explanation. Remove all emojis and English app-owned status terms. Preserve refresh intervals, endpoint URLs, event rendering, explorer links, and wallet auto-fill behavior.
  **Must NOT do**: Do not delete `/humans`; do not remove `/activity` links from status where useful; do not change fetch endpoints, refresh intervals, or explorer URL behavior.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Data pages require visual hierarchy and clear states.
  - Skills: [`frontend-ui-ux`] - Needed for premium tables/cards.
  - Omitted: [`writing`] - Copy changes are UI-bound and concise.

  **Parallelization**: Can Parallel: YES | Wave 3 | Blocks: 10 | Blocked By: 1,2,3

  **References**:
  - Pattern: `app/status/page.tsx:63-125` - Fetch and auto-refresh logic to preserve.
  - Pattern: `app/status/page.tsx:127-159` - Lookup form/header requiring Turkish labels and premium styling.
  - Pattern: `app/status/page.tsx:163-226` - Error and status result cards requiring Turkish copy.
  - Pattern: `app/status/page.tsx:229-266` - Recent activity list and `/activity` link to preserve.
  - Pattern: `app/humans/page.tsx:39-74` - Live humans fetch/refresh logic to preserve.
  - Pattern: `app/humans/page.tsx:76-153` - Live humans UI, empty state, explorer link requiring Turkish/secondary styling.
  - Pattern: `app/activity/page.tsx:64-89` - Activity fetch/refresh logic to preserve.
  - Pattern: `app/activity/page.tsx:94-217` - Activity header, audit note, errors, event list, CTAs requiring Turkish copy.

  **Acceptance Criteria**:
  - [ ] `/status`, `/humans`, and `/activity` render Turkish app-owned text and no emoji characters.
  - [ ] `/status` address lookup form keeps `id="address"`, submit behavior, and proof/activity fetches.
  - [ ] `/humans` remains reachable but is not represented as primary navigation.
  - [ ] `/activity` still refreshes and links to Monad explorer transactions.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Status lookup page
    Tool: Playwright
    Steps: Open `/status`, fill `0x1111111111111111111111111111111111111111`, submit, assert Turkish status labels and capture screenshot.
    Expected: Lookup form and result state are polished, Turkish, and functional.
    Evidence: .sisyphus/evidence/task-6-status.png

  Scenario: Secondary audit pages
    Tool: Playwright
    Steps: Open `/humans` and `/activity`, wait for loading states to settle or mock responses, assert Turkish headings and no emoji text.
    Expected: Both pages remain reachable, light-themed, and clearly secondary/audit-oriented.
    Evidence: .sisyphus/evidence/task-6-audit-pages.png
  ```

  **Commit**: NO | Message: `style(status): polish Turkish audit surfaces` | Files: `app/status/page.tsx`, `app/humans/page.tsx`, `app/activity/page.tsx`

- [x] 7. Redesign Vote and Rewards as One Coherent Protected Actions Section

  **What to do**: Polish `/vote` and `/rewards` as sibling protected-action demos under the nav dropdown `Kullanım Alanları`. Turkish framing: `Korumalı Oylama` and `Korumalı Ödüller`. Emphasize that one HumanPass proof unlocks both. Translate all app-owned copy: headings, errors, result labels, status labels, vote button labels, duplicate vote/claim states, reward card, helper CTAs. Remove option emoji (`📦`, `🗳️`, `🎫`, `☕`, locks/shields) and replace with text-only cards or numbered/geometric marks. Preserve voting message construction, nonce, signing, endpoint payloads, reward claim/status endpoints, duplicate-claim handling, proof gating, polling, and status computations.
  **Must NOT do**: Do not change `VOTE_OPTIONS` IDs, `/api/vote`, `/api/vote/results`, `/api/reward/status`, `/api/reward/claim` payloads, duplicate behavior, or signature message semantics.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Two key demo flows need coherent premium presentation.
  - Skills: [`frontend-ui-ux`] - Needed for polished conversion/action UI.
  - Omitted: [`librarian`] - No external API docs needed.

  **Parallelization**: Can Parallel: YES | Wave 3 | Blocks: 10 | Blocked By: 1,2,3

  **References**:
  - Pattern: `app/vote/page.tsx:26-47` - Vote message and nonce helpers to preserve.
  - Pattern: `app/vote/page.tsx:121-170` - Vote signing/submission logic to preserve.
  - Pattern: `app/vote/page.tsx:174-241` - Header, RPC errors, success copy requiring Turkish/premium styling.
  - Pattern: `app/vote/page.tsx:243-369` - Disconnected, proof-gated, already-voted, vote options, live results states.
  - Pattern: `app/rewards/page.tsx:93-158` - Reward status and claim logic to preserve.
  - Pattern: `app/rewards/page.tsx:162-205` - Rewards header/errors/success copy requiring Turkish.
  - Pattern: `app/rewards/page.tsx:207-334` - Reward card, gating states, claim button, sidebar, developer CTA.
  - API/Type: `lib/server/vote-store` - Vote option IDs used by backend; do not rename IDs unless backend already handles labels separately.

  **Acceptance Criteria**:
  - [ ] `/vote` and `/rewards` are Turkish, light-themed, and emoji-free.
  - [ ] Unverified states still block protected actions and link to `/verify`.
  - [ ] Verified mocked user can vote once; duplicate vote state still appears.
  - [ ] Verified mocked user can claim reward once; duplicate/claimed state remains visible.
  - [ ] `Kullanım Alanları` dropdown links to both pages.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Protected vote flow
    Tool: Playwright
    Steps: Use existing e2e mocked wallet verification flow, open `/vote`, click one Turkish vote option, assert Turkish success and duplicate/recorded state.
    Expected: Voting behavior unchanged; UI is Turkish, premium, emoji-free.
    Evidence: .sisyphus/evidence/task-7-vote.png

  Scenario: Reward gated flow
    Tool: Playwright
    Steps: Open `/rewards` disconnected/unverified, assert verification-required state; then use mocked verified state if available and claim reward.
    Expected: Unverified is blocked; verified can claim; claimed/duplicate state remains clear in Turkish.
    Evidence: .sisyphus/evidence/task-7-rewards.png
  ```

  **Commit**: NO | Message: `style(actions): unify vote and rewards UI` | Files: `app/vote/page.tsx`, `app/rewards/page.tsx`

- [x] 8. Redesign Developers Page as Premium Turkish Integration Proof

  **What to do**: Polish `/developers` as the visible technical credibility page. Translate explanatory UI copy to Turkish while leaving actual code snippets valid and mostly English where code requires it. Reorder content for demo speed: hero/value statement, three-step integration, quickstart code, contract info, examples, EIP-712 security, use cases. Remove emoji from architecture cards and list markers. Keep code block component behavior. Make `Developers` page visually consistent with premium light theme and suitable for a 10-15 second demo glance. Preserve all imports and code constants unless copy-only comments are safely adjusted.
  **Must NOT do**: Do not break code snippets by translating identifiers/imports/keywords. Do not remove key security explanations. Do not alter contract address environment variable usage.

  **Recommended Agent Profile**:
  - Category: `writing` - Reason: Heavy Turkish technical copy rewrite with code snippet preservation.
  - Skills: [`frontend-ui-ux`] - Needed because copy and visual hierarchy are coupled.
  - Omitted: [`librarian`] - Existing repo docs/code are sufficient.

  **Parallelization**: Can Parallel: YES | Wave 3 | Blocks: 10 | Blocked By: 1,2,3

  **References**:
  - Pattern: `app/developers/page.tsx:6-145` - Code snippet constants; do not translate executable identifiers.
  - Pattern: `app/developers/page.tsx:147-153` - CodeBlock component styling.
  - Pattern: `app/developers/page.tsx:155-188` - Header and quickstart narrative requiring Turkish rewrite.
  - Pattern: `app/developers/page.tsx:190-231` - Architecture and contract info sections.
  - Pattern: `app/developers/page.tsx:233-339` - Code examples, auditability, EIP-712 sections.
  - Pattern: `app/developers/page.tsx:341-374` - Network, MVP, CTA sections requiring concise Turkish.

  **Acceptance Criteria**:
  - [ ] `/developers` top-level nav link remains visible.
  - [ ] Page explanatory copy is Turkish and emoji-free.
  - [ ] Code snippets remain syntactically recognizable and are not broken by translated identifiers.
  - [ ] The first viewport communicates integration in one function/check.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Developer credibility page
    Tool: Playwright
    Steps: Open `/developers` at 1440x900, assert Turkish heading, quickstart code visible, and no emoji text in rendered page outside code syntax.
    Expected: Page is premium, readable, and explains integration quickly.
    Evidence: .sisyphus/evidence/task-8-developers-desktop.png

  Scenario: Developer mobile readability
    Tool: Playwright
    Steps: Set viewport 390x844, open `/developers`, scroll through first two code blocks.
    Expected: No horizontal page overflow except inside code blocks; headings/buttons remain readable.
    Evidence: .sisyphus/evidence/task-8-developers-mobile.png
  ```

  **Commit**: NO | Message: `style(developers): localize premium integration page` | Files: `app/developers/page.tsx`

- [x] 9. Polish Simulator and Health as Secondary Utility Pages

  **What to do**: Redesign `/simulator` and `/health` as secondary but polished utility pages. `/simulator` should keep the bot/protection demonstration but be less gimmicky: Turkish copy, no robot/play/stop symbols, calmer counters, clear start/pause/reset controls, and no emoji empty state. `/health` should be a clean operational dashboard in Turkish with light cards, status dots, and unchanged health fetch behavior. Preserve simulation generation, intervals, counters, reset behavior, `/api/health` fetch, chain ID checks, `WalletConnect`, and all health data fields.
  **Must NOT do**: Do not remove the simulator route. Do not change simulated data semantics, refresh/fetch timing, health response type expectations, or network health logic.

  **Recommended Agent Profile**:
  - Category: `visual-engineering` - Reason: Utility dashboards require clean presentation and state clarity.
  - Skills: [`frontend-ui-ux`] - Needed for mature dashboard polish.
  - Omitted: [`writing`] - Copy is concise and UI-bound.

  **Parallelization**: Can Parallel: YES | Wave 3 | Blocks: 10 | Blocked By: 1,2,3

  **References**:
  - Pattern: `app/simulator/page.tsx:19-61` - Simulation labels/actions/reasons requiring Turkish copy.
  - Pattern: `app/simulator/page.tsx:119-165` - Simulation state/interval logic to preserve.
  - Pattern: `app/simulator/page.tsx:167-237` - Header, counters, controls requiring premium Turkish styling.
  - Pattern: `app/simulator/page.tsx:239-308` - Live feed, empty state, value prop, CTAs.
  - Pattern: `app/health/page.tsx:8-23` - Health response shape to preserve.
  - Pattern: `app/health/page.tsx:67-94` - Health fetch and network hook logic to preserve.
  - Pattern: `app/health/page.tsx:95-236` - Operational dashboard UI and labels requiring Turkish copy.

  **Acceptance Criteria**:
  - [ ] `/simulator` and `/health` render Turkish app-owned text and no emoji characters.
  - [ ] Simulator start/pause/reset still updates counters and feed.
  - [ ] Health page still fetches `/api/health`, shows loading/error/ok states, and displays wallet/network info.
  - [ ] Both pages are reachable through secondary navigation/menu or route direct access.
  - [ ] `npm run typecheck` passes after this task's edits.

  **QA Scenarios**:
  ```
  Scenario: Simulator controls
    Tool: Playwright
    Steps: Open `/simulator`, click Turkish start button, wait 2 seconds, assert counters increase; click pause and reset.
    Expected: Simulation behavior unchanged; visual language is Turkish, calm, and emoji-free.
    Evidence: .sisyphus/evidence/task-9-simulator.png

  Scenario: Health dashboard
    Tool: Playwright
    Steps: Open `/health`, wait for health request to settle or show fetch error, assert Turkish operational labels and wallet connect visibility.
    Expected: Health page remains functional and premium-styled; no backend/config change required.
    Evidence: .sisyphus/evidence/task-9-health.png
  ```

  **Commit**: NO | Message: `style(utility): polish simulator and health` | Files: `app/simulator/page.tsx`, `app/health/page.tsx`

- [x] 10. Update Tests-After Coverage and Execute Full Route QA Sweep

  **What to do**: Update existing tests after UI/copy changes. Adjust `tests/e2e/demo.spec.ts` selectors from English labels to Turkish labels. Add or update Playwright coverage for all routes at desktop `1440x900` and mobile `390x844`. Include assertions: app-owned text Turkish on key headings/buttons, no emoji in rendered app-owned text, `Developers` visible, `Vote`/`Rewards` accessible through `Kullanım Alanları`, `/humans` not primary nav, wallet connect renders, route pages load without app console errors, wrong-network/error/status UI remains accessible. Capture screenshots for `/`, `/verify`, `/vote`, `/rewards`, `/developers`, and route sweep evidence. Update Vitest only if shared label changes break existing tests. Run full validation commands.
  **Must NOT do**: Do not weaken tests by removing behavior assertions. Do not skip e2e. Do not require manual confirmation. Do not use brittle visual-only assertions as the sole proof.

  **Recommended Agent Profile**:
  - Category: `unspecified-high` - Reason: Cross-route QA and test maintenance require careful execution.
  - Skills: [`playwright`] - Needed for browser route sweep and screenshots if available in execution context.
  - Omitted: [`frontend-ui-ux`] - Visual implementation should already be complete; this task verifies.

  **Parallelization**: Can Parallel: NO | Wave 4 | Blocks: Final Verification Wave | Blocked By: 4,5,6,7,8,9

  **References**:
  - Test: `tests/e2e/demo.spec.ts:130-140` - Landing/nav assertions to update for Turkish nav/dropdown.
  - Test: `tests/e2e/demo.spec.ts:142-148` - Vote disconnected state assertions to update.
  - Test: `tests/e2e/demo.spec.ts:150-186` - Full verify/status/humans/vote flow to keep behavior coverage.
  - Test: `tests/e2e/demo.spec.ts:188-205` - Duplicate voting behavior to preserve.
  - Config: `playwright.config.ts` - Existing Playwright setup and evidence artifact pattern.
  - Script: `package.json:5-16` - Required validation commands.
  - Pattern: `components/nav.tsx` - Required nav assertions after Task 2.

  **Acceptance Criteria**:
  - [ ] `npm run lint` passes.
  - [ ] `npm run typecheck` passes.
  - [ ] `npm run test` passes.
  - [ ] `npm run test:e2e` passes.
  - [ ] `npm run build` passes.
  - [ ] Screenshots exist in `.sisyphus/evidence/` for demo-critical routes.
  - [ ] Playwright route sweep covers all 11 routes on desktop and mobile.
  - [ ] Automated rendered-text check finds no app-owned emoji in body/nav/main content; code blocks may be excluded only for code syntax, not UI labels.

  **QA Scenarios**:
  ```
  Scenario: Full command validation
    Tool: Bash
    Steps: Run `npm run lint && npm run typecheck && npm run test && npm run test:e2e && npm run build`.
    Expected: All commands exit 0; Playwright evidence is written under `.sisyphus/evidence/`.
    Evidence: .sisyphus/evidence/task-10-validation.txt

  Scenario: Desktop and mobile route sweep
    Tool: Playwright
    Steps: Visit `/`, `/demo`, `/verify`, `/vote`, `/rewards`, `/status`, `/humans`, `/activity`, `/simulator`, `/developers`, `/health` at 1440x900 and 390x844; collect console errors and screenshots for critical pages.
    Expected: Every route loads, has Turkish app-owned headings, no emoji UI text, no layout overflow, wallet/nav behavior remains intact.
    Evidence: .sisyphus/evidence/task-10-route-sweep.json
  ```

  **Commit**: NO | Message: `test(frontend): update Turkish redesign coverage` | Files: `tests/e2e/demo.spec.ts`, optional `tests/**/*` if required by changed labels

## Final Verification Wave (MANDATORY — after ALL implementation tasks)
> 4 review agents run in PARALLEL. ALL must APPROVE. Present consolidated results to user and get explicit "okay" before completing.
> **Do NOT auto-proceed after verification. Wait for user's explicit approval before marking work complete.**
> **Never mark F1-F4 as checked before getting user's okay.** Rejection or user feedback -> fix -> re-run -> present again -> wait for okay.
- [ ] F1. Plan Compliance Audit — oracle
- [ ] F2. Code Quality Review — unspecified-high
- [ ] F3. Real Manual QA — unspecified-high (+ playwright if UI)
- [ ] F4. Scope Fidelity Check — deep
## Commit Strategy
- Commit after successful implementation and verification only if user explicitly requests a git commit.
- Suggested commit message if requested: `style(frontend): premium Turkish light redesign`
- Do not push unless user explicitly requests it.

## Success Criteria
- HumanPass presents as a premium, credible Turkish product in a 2-minute demo.
- Demo-critical pages are polished and route behavior is unchanged.
- Secondary pages are no longer header clutter but remain accessible and styled.
- Automated checks and Playwright evidence prove the work without user intervention.
