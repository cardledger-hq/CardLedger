# Audit Tracker — week of 2026-12-24 → 2026-12-31

> **Temporary file.** Findings from the post-push code audit of 21 commits (~56.6k lines).
> Each block is one planned PR. Update the Status column as blocks land, then delete this file.
>
> Status values: `open` · `in-progress` · `fixed (#PR)` · `wontfix (reason)` · `not-a-bug (reason)`
> Severity: `high` · `med` · `low`
> IDs (A1, B3, …) are stable — reference them in commit/PR messages.

Baseline health at audit time: `tsc` clean, 281/281 tests pass, ESLint 0 errors (41 warnings, mostly generated Prisma code).

---

## Block A — Data-loss & sync bugs (first PR)

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| A1 | high | `src/components/portfolio/AddToCollectionModal.tsx:214-220`, `src/lib/store/collectionStore.ts:216-341` | "Got it" flow deletes the wishlist item before the collection add is server-confirmed. `addEntry` resolves with the optimistic entry immediately (never returns `null` — the guard at :214 is dead) and the mutation runs in the background; on server rejection the entry is dropped (:330-335) but the wishlist item is already gone. | fixed (#192) |
| A2 | high | `src/lib/store/collectionStore.ts:731-758` vs `:516-521`, `:592-605` | Offline outbox UPDATE replay destructures 12 fields but omits `tradeHighlightRank`, so highlight pin/unpin/reorder mutations queued offline replay as field-less no-ops and are silently lost. Router `updateEntry` already accepts `tradeHighlightRank` (`collectionRouter.ts:399,520-529`). | fixed (#192) |
| A3 | high | `src/server/routers/collectionRouter.ts:532-546`, `:586`, `:632`, `:683-687` vs `pullChanges :760-764` | `updatedAt` is deliberately frozen for curation/private edits (it doubles as the public "Updated Xd ago" listing-recency signal), but delta sync (`pullChanges` `updatedAt > cursor`, driven by SSE → `CollectionDataInitializer.tsx:148`) is keyed on `updatedAt` — highlight/cert/cost/custom-value edits never propagate to other devices. Tombstone deletes are fine (`deletedAt` write auto-bumps `updatedAt`). | fixed (#192) |

**Fix direction for A3 (approved):** add `syncedAt DateTime @default(now()) @updatedAt` to `CollectionEntry` — auto-advances on every write, never frozen. Key `pullChanges` (where + cursor) on `syncedAt`. Keep `updatedAt` as the listing-recency field. Migration backfills `syncedAt = updatedAt` so existing client cursors stay valid.

---

## Block B — Store engine consolidation + drift bugs

The optimistic-update/outbox/rollback engine is copy-pasted across `wishlistStore`, `collectionStore`, `binderStore`, `profileStore` with diverging behavior. Extracting one shared `runMutation`/outbox helper is the highest-value consolidation and closes most items below.

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| B1 | high | `src/lib/store/binderStore.ts:1004-1012`, `:1184-1193` + callers `BinderSpreadEditor.tsx:870-885`, `BinderSlotModal.tsx:130-145` | `removeEntry`/`moveEntry` swallow non-network failures without rethrow while callers unconditionally toast success → success toast (plus double toast) on failure. | fixed (#193) |
| B2 | high | `binderStore.ts:834`, `:1011`, `:1137`, `:1191`, `:581`, `:683` (pattern in all stores) | Rollback restores a snapshot captured at mutation start; a failing older mutation reverts a concurrent newer one's successful changes (no `pullChanges` on that path). | fixed (#193) |
| B3 | med | `profileStore.ts:540-592` (same shape in collection/binder/wishlist `processQueue`) | `processQueue` iterates a snapshot then `set({ offline_mutations: remaining })`, overwriting mutations enqueued during its awaits → lost offline edits. | fixed (#193) |
| B4 | med | `binderStore.ts:1276-1284`, `:1292-1362` | `processQueue` drops permanently-failed CREATE/ADD but leaves optimistic rows in state; `pullChanges` only merges server rows and never deletes local ghosts. | fixed (#193) |
| B5 | med | `wishlistStore.ts:310` vs `:344-353`, `WishlistItemModal.tsx:265-268` | Inconsistent error contract: `updateItem` rethrows, `removeItem` swallows → "Removed from wishlist" toast even on rollback; unhandled rejections on `updateItem` callers without try/catch. | fixed (#193) |
| B6 | med | `wishlistStore.ts:175,245,317`, `collectionStore.ts:289,406,520` vs `storeUtils.ts:60-72` | LWW `clientTimestamp` is raw `Date.now()` in wishlist/collection while binder/profile use `nextMonotonicTimestamp` — client clock behind server gets edits ignored then reverted. | fixed (#193) |
| B7 | med | `collectionRouter.ts:262-385` vs `wishlistRouter.ts:131-136` | `addToCollection` has no idempotency guard; replayed offline ADD whose response was lost hits P2002 and `addEntry`'s catch removes the optimistic row though the server row exists. | fixed (#193) |
| B8 | med | `profileStore.ts:324-340`, `SettingsClient.tsx:329-332,372-377` | LWW-ignored writes return `true`; Settings toasts "saved" though the change was discarded. | fixed (#193) |
| B9 | low | `collectionStore.ts:786-788` vs `wishlistStore.ts:392-394` | `processQueue` drops logic errors without triggering `needsPull` (wishlist store does). | fixed (#193) |
| B10 | med | `src/components/portfolio/AddToCollectionModal.tsx:200-229`, `CardCollectionActionsShared.tsx:114-116` | Same fire-and-forget "success before confirm" class as A1 for other add-entry call sites (see A1 fix pattern: gate dependent actions on `collectionCreateBarrier.waitFor`). | fixed (#193) |
| B11 | high | `src/lib/store/storeUtils.ts` (`isClientNetworkError`) | Found while testing B1–B10: transient 5xx server failures are classified as *permanent* rejections, so `flushOutbox` drops the queued mutation and removes its optimistic row — a server restart/migration window during reconnect silently discards offline edits. 5xx must stay queued and retry. | fixed (#193) |

---

## Block C — Binder UI extraction (SpreadEditor ↔ PublicBinderViewer)

~500 lines of near-verbatim twin code despite `BinderShell.tsx` already existing. Extract before further binder UI work.

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| C1 | high | `BinderSpreadEditor.tsx:519-536,960-971,1403-1507` vs `PublicBinderViewer.tsx:448-459,542-553,1171-1229` | Pagination stack (math, `commitPageInput`, first/prev/next/last JSX) copy-pasted verbatim → extract `BinderPagination`. | fixed (#198) |
| C2 | high | `binderStore.ts:440-1194` | Optimistic set → offline check → `waitForBinderReady` → try/catch → toast + wholesale rollback boilerplate repeated 8× → `runBinderMutation` helper (~400 lines saved). (Overlaps B2.) | fixed (#198) |
| C3 | med | `BinderSpreadEditor.tsx:392-453` vs `PublicBinderViewer.tsx:165-275` | Page-grid shells share `buildBinderPageSlots`/`BinderPageSheet`/identical grid classNames; only cell contents differ → `BinderPageGrid` with cell render-prop. | fixed (#198) |
| C4 | med | `BinderSpreadEditor.tsx:569-612` vs `PublicBinderViewer.tsx:486-540` | Keyboard ArrowLeft/Right nav effect duplicated → shared hook. | fixed (#198) |
| C5 | med | `BinderSpreadEditor.tsx:1570-1624`, `PublicBinderViewer.tsx:1246-1250,1390-1468` | `isGraded` + trailing badge cluster (variant/grade pill, trade pill, price) duplicated 3× → `SlotBadges`. | fixed (#198) |
| C6 | med | `binderView.ts:322-353`, `publicBinderService.ts:356-462`, `ogImageService.ts:271-300` | Binder summary stats computed 3× — reuse `computeBinderSummary`; "first-4 preview cards" loop duplicated (`publicBinderService.ts:412-456` vs `ogImageService.ts:271-294`). | fixed (#198) |
| C7 | med | `binderRouter.ts:47-68` vs `profile.ts:168` | `normalizeCoverCrop` re-implements `normalizeCardArtCrop` (same JSON column; types are aliases) and diverges by not clamping x/y/zoom → reuse `normalizeCardArtCrop`. | fixed (#198) |
| C8 | low | `BinderSpreadEditor.tsx:1044-1133` vs `PublicBinderViewer.tsx:681-803` | View-mode toggle + metadata strip duplicated → `ViewModeToggle`. | fixed (#198) |
| C9 | low | `binderRouter.ts:288-290 … :1144-1146` | Router postlude `pg_notify + revalidateUserProfileCache + revalidatePublicBinderCache` repeated 9× → `notifyBinderChanged(userId, binderId)`. | fixed (#198) |
| C10 | low | `binderRouter.ts:708-735` vs `:899-948` | LWW collision/displacement logic duplicated between `addEntry` and `moveEntry` → shared helper. | fixed (#198) |
| C11 | low | `BinderSpreadEditor.tsx:734-784` | `handleAddCollectionCopy`/`handleAddChaseCard` near-identical → one `handleAdd({...})`. | fixed (#198) |
| C12 | low | `templates.tsx:390/604/765` | OG renderers repeat the 1200×630 shell. | fixed (#198) |

---

## Block D — Editable inputs & grading selects

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| D1 | med | `WishlistItemModal.tsx:112-125`, `AddToCollectionModal.tsx:108-121`, `EditablePriceInput.tsx:23-29`, `EditableEstValueInput.tsx:32-43`, `EditableTradeControls.tsx:88-99` | USD↔local currency converter copy-pasted 5×. | fixed (#199) |
| D2 | med | `EditablePriceInput.tsx:65-97`, `EditableEstValueInput.tsx:95-141`, `EditableTradeControls.tsx:148-194,250-288` | Editable inline edit/save/cancel currency widget triplicated (EstValue/AskingPrice near-identical incl. clear-to-null) → `EditableCurrencyField` + `EditableTextField`. | fixed (#199) |
| D3 | med | `WishlistItemModal.tsx:494-551`, `AddToCollectionModal.tsx:306-345`, `EditableConditionSelect.tsx:61+` | Grader+grade select block (`GRADING_COMPANIES`/`GRADER_SCALES`) copy-pasted → `<GradingSelects>` + `<ConditionToggle>`. | fixed (#199) |
| D4 | med | `portfolioService.ts:15-34`, `grading.ts:259-289`, `wishlist.ts:215-244` | Three raw-price resolvers with differing fallbacks (`getPriceForVariant`, `resolveEntryMarketValue`, `resolveVariantRawPrice`) — consolidate or document the split. | fixed (#199) |
| D5 | low | `EditableVariantSelect.tsx:51-55`, `PortfolioView.tsx:55-60` | Variant label maps re-inlined instead of `VARIANT_DISPLAY_LABELS`. | fixed (#199) |
| D6 | low | `WishlistItemModal.tsx:189-194`, `EditableTradeControls.tsx:25-30`, `AddToCollectionModal.tsx:414` | Inline grade validity duplicates `isValidGrade`; `ALL_TRADE_STATUSES` vs `Object.values(TradeStatus)`. | fixed (#199) |
| D7 | low | `binder.ts:99-103` vs `WishlistItemModal.tsx:54-59`, `WishlistPageView.tsx:48+` vs `wishlist.ts:67-107` | `WISHLIST_INTENTS` vs `INTENT_OPTIONS` duplicate; per-intent badge-class switches parallel trade-status class maps. | fixed (#199) |
| D8 | low | `CollectionManagerModal.tsx:75-82`, `WishlistItemModal.tsx:72-83`, `AddToCollectionModal.tsx:69-83` | Re-implements `getAvailableCardVariants` (`wishlist.ts:170-181`); modalKey-remount wrapper duplicated. | fixed (#199) |

---

## Block E — Modals, profile routes & public tabs

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| E1 | med | `CollectionEntryDetailModal.tsx:630-666`, `CollectionEntryEditModal.tsx:57-84`, `ShowcaseEditor.tsx:724-842` | Identical isDesktop→Dialog else Drawer shell (header/body/footer) copy-pasted 3× → `ResponsiveModal`. | fixed (#197) |
| E2 | med | `ProfileHeaderShell.tsx:214-250` vs `CollectionEntryDetailModal.tsx:485-524` | Social chip row (Discord copy-button vs `<a>` with `buildUrl`) duplicated verbatim → `SocialHandleChips`. | fixed (#197) |
| E3 | med | `PublicTradeListTab.tsx:158-159,240-273` vs `CollectionEntryDetailModal.tsx:276-282,606-628` | Highlight-star button + `toggleTradeHighlight` wiring duplicated. | fixed (#197) |
| E4 | med | `profileService.ts:755-786,788-816,853-915` | Three near-identical collectionEntry→public-row mappers (spotlight/trade/holdings) with the same `resolveEntryMarketValue` glue. | fixed (#197) |
| E5 | low-med | `ProfileCollectionRoute.tsx:8-24`, `ProfileTradeRoute.tsx:8-24`, `ProfileWishlistRoute.tsx:8-23`, `ProfilePortfolioRoute.tsx:8-23` | Visibility-guard block repeated 4× → `ProfileSectionRoute(visibilityKey, privacyKey, label, tab)`. | fixed (#197) |
| E6 | low | `PublicTradeListTab.tsx:367-406`, `PublicWishlistTab.tsx:225-261`, `PublicCollectionTab.tsx:180-229` | Filter-pill groups + count badge duplicated → `<ChipGroup>`. | fixed (#197) |
| E7 | low | `PublicTradeListTab.tsx:117-147` vs `PublicCollectionTab.tsx:99-107` | Sort comparators (value-desc/name-asc/newest) duplicated. | fixed (#197) |
| E8 | low | `PublicTradeListTab.tsx:322-330`, `PublicCollectionTab.tsx:249-258`, `PublicWishlistTab.tsx:358-368`, `CollectionEntryDetailModal.tsx:386-396` | `marketPrice !== null ? formatPrice : getMarketValueFallbackLabel` tile ×4 → `PriceWithFallback`. | fixed (#197) |
| E9 | low | `ProfileOverviewView.tsx:155-172,175-192`, `ShowcaseEditor.tsx:406-417,774-779` | Showcase `ProfileCardTile` block duplicated between owner/visitor branches. | fixed (#197) |
| E10 | low-med | `ShowcaseEditor.tsx:391-399,440-447`, `profileRouter.ts:631-660`, `ProfileOverviewView.tsx:88-95` | Showcase data-loss: `setShowcaseSlots` is a destructive full-replace (`deleteMany`+recreate) and the editor opens right after fire-and-forget `initialize()` — unhydrated store + one edit silently unpins the rest. | fixed (#197) |
| E11 | low | `profileRouter.ts:580-620` | LWW check + entry-ownership check run outside the `631-660` transaction (TOCTOU under concurrent full-replaces). | fixed (#197) |
| E12 | low | `profileRouter.ts:399-473` | Mutation with only `clientTimestamp` runs `user.update({ data: {} })`, bumping `@updatedAt` and polluting LWW with a no-op write. | fixed (#197) |
| E13 | low | `EditableVariantSelect.tsx:24` | `useState(initialVariant)` never resyncs when the prop changes without remount (stale Select inside `CollectionEntryEditPanel`). | fixed (#199) |

---

## Block F — Landing page & nav

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| F1 | med | `src/app/page.tsx:80-97,100-118,121-186` | Five near-identical section shells (`FadeInView > section > mx-auto grid max-w-6xl lg:grid-cols-12`) — extract `ShowcaseSection`; also fixes inconsistent fade (first two sections lack FadeInView). | fixed (#196) |
| F2 | low | `Header.tsx:55-93,95-123` vs `MobileNav.tsx:33-72,104-146` | `ActiveNavLink`/`NavLinkInner` and `BindersNavLink`/`BindersNavLinkInner` duplicated → one shared `NavLink`. | fixed (#196) |
| F3 | low | `UserNav.tsx:167-215` vs `Header.tsx:44-53` | UserNav hardcodes the 4 workspace hrefs/labels/badges that already exist as `workspaceNavItems` (already imported by MobileNav) — drift risk. | fixed (#196) |

---

## Block G — Remaining bugs & cleanups

| ID | Sev | Location | Issue | Status |
|----|-----|----------|-------|--------|
| G1 | med | `public/sw.js` build + `apis` cache (`sw.ts:30-40`) | NetworkFirst caches authenticated workspace navigations + GET `/api/*` (incl. tRPC queries) for 24h → stale personal data on shared devices (mitigated: `logoutCleanup.ts:20-25` wipes caches on sign-out). Consider cache partitioning/skip-authenticated. | fixed (#204) |
| G2 | med | `BinderSlotModal.tsx:147-154` | `handleFulfillWithCopy` fires `toast.success('Chase slot fulfilled')` before the mutation resolves. | fixed (#203) |
| G3 | low-med | `BinderSlotModal.tsx:533`, `BinderSpreadEditor.tsx:1710` | Move-target page select `Array.from({ length: totalPages + 1 })` offers phantom pages (`totalPages` is spread-rounded `displayTotalPages`). Verify "extend page" intent. | fixed (#204) |
| G4 | low | `binderRouter.ts:1022-1104`, `:689-697` | TOCTOU on `collectionEntryId` uniqueness (fulfill check outside transaction; in-transaction check racy under read-committed) → possible duplicate copy in one binder. | open |
| G5 | low | `binderRouter.ts:595-599`, `:1127-1132` | Idempotency lookup lacks `deletedAt: null` → retries can return tombstoned rows. | open |
| G6 | low | `BinderSpreadEditor.tsx:153-155,549-560` | setState-during-render anti-patterns (EditorTooltip; stale selectedSlotId resets). | open |
| G7 | low | `PublicBinderViewer.tsx:228`, `BinderSpreadEditor.tsx:309` | Pocket aria-labels use global `slotIndex+1` → "pocket 10" on page 2. | fixed (#203) |
| G8 | low | `middleware.ts:5` vs `:28-36` | `GUEST_ONLY_ROUTES` contains `/sign-up` but matcher only lists `/sign-in`; `startsWith(route)` over-matches siblings like `/collections`. `/sign-up` is dead code. | fixed (#203) |
| G9 | low | `adminAnalyticsService.ts:671-675` | Search `ILIKE` wildcards `%`/`_` unescaped → over-broad matches. | fixed (#203) |
| G10 | low | `scripts/syncPublicRoadmap.ts:330` | GraphQL `items(first: 100)` silently truncates large projects → stage sync gaps. | fixed (#203) |
| G11 | low | `collectionRouter.ts:267,380` vs `wishlistRouter.ts:116` | Zod prices accept `Infinity` (no `.finite()`); `grade` lacks `max(32)`. | fixed (#203) |
| G12 | low | `collectionRouter.ts:536-546` + `portfolioService.ts:148,172` | Money is float end-to-end (`Number(Decimal)`, float reduce); UTC date bucketing can exclude late-evening local purchases from "today's" chart point. | fixed — chart bucketing (#204); money = Decimal(12,6) kept + contract documented in AGENTS.md + round6dp API-boundary rounding |
| G13 | low | `EditableVariantSelect.tsx:34-36` | Double error toast on validation failure. | fixed (#203) |
| G14 | low | `src/app/cards/page.tsx:58`, `src/app/cards/[cardId]/page.tsx:99,103` | JSON-LD `JSON.stringify` inside `<script>` without `<`-escaping (classic `</script>` breakout hardening; data is server-fetched card data today — low risk). Standard fix: `.replace(/</g, '\\u003c')`. | fixed (#203) |
| G15 | low | `SettingsClient.tsx:448`, `MobileNav.tsx:382`, `UserNav.tsx:225` | `window.location.href` internal navigation lint warnings (several are intentional full reloads — review case by case). | open |
| G16 | low | `PortfolioView.tsx:155-158`, `PublicPortfolioTab.tsx:36-39`, `BinderSlotModal.tsx:220-224,431-435`, `Columns.tsx:131-136`, `PublicPortfolioColumns.tsx:134-142`, `CollectionEntryDetailModal.tsx:353-357`, `AddToCollectionModal.tsx:288` | `graded && company && grade ? formatGradeBadge(...) : 'Raw (NM)'` ternary inlined ~8× despite well-factored `grading.ts` → add `formatConditionLabel()` + `RAW_CONDITION_LABEL` constant. | fixed (#203) |
| G17 | low | `Columns.tsx` vs `PublicPortfolioColumns.tsx` | ~120 identical stripped lines between private/public portfolio tables — share cell renderers. | wontfix (deferred — dedupe only with type-level cost-basis gating + privacy review) |
| G18 | low | admin analytics `_components/` | Percent formatter (`rate.toFixed(...)`) ×3 (`AdminAnalyticsClient.tsx:53`, `ActivationFunnelCard.tsx:11`, `EngagementFrequencyCard.tsx:16`) + hand-rolled UTC `Intl.DateTimeFormat` ×4 → `formatPercent` + `utcDayFormatters` module. | fixed (#203) |
| G19 | low | `PublicCollectionTab.tsx` + siblings | `mapToDetailItem`/`useCollectionEntryDetail`/`toggleTradeHighlight` verified genuinely reused (not dead abstractions) — no action. | not-a-bug (confirmed shared) |
| G20 | med | dev migration workflow / AGENTS.md | Found while testing A/B: a migration file can exist without its changes applied to a dev DB (hand-written migration.sql bypasses migrate dev create-AND-apply; consumers pulling the file are also exposed) -> 500s on every full-row query. Fix: hard rules in AGENTS.md + vendored prisma/skills so agents follow pnpm db:migrate (PR #195). PR #194 (auto-migrate on pnpm dev) closed as superseded per author workflow preference. | fixed (#195) |
| G21 | high | wishlist/collection outbox LWW ordering (wishlistRouter/collectionRouter writes) | Found in prod testing: offline add-to-wishlist then Got-It resurrects the wishlist item on reconnect — the ADD replay stamps server-now `updatedAt`, so the queued DELETE's capture-time `clientTimestamp` is LWW-ignored and dropped. Class: offline add-then-edit loses the edit too. Fix: stamp capture-time `updatedAt` on replayed writes + `syncedAt` cursor on WishlistItem. | fixed (#200) |
| G22 | high | prisma/migrations history integrity | CollectionEntry's updatedAt/deletedAt/tradeStatus/askingPrice/tradeNote shipped via schema drift (no migration) so fresh replay (migrate dev shadow / empty-DB deploy) died in 20261229's backfill; plus dead og\* columns on user/Binder failing migrate dev's drift check. Idempotent repair migrations restore replay; migrate dev works again. | fixed (#200) |
| G23 | med | AddToCollectionModal blocking barrier-wait | A1's fix blocked the modal on the background create (loading spinner online while offline was instant — backwards for offline-first). Fixed: instant optimistic close + restore-compensation when the create aborts. | fixed (#200) |
| G24 | med | (workspace) layout Suspense + store initialize offline calls | Prod testing: switching workspace pages always flashed a skeleton (layout held {children} behind an async getSession + Suspense fallback per navigation), and offline navigation fired getWishlist/getBinders/getCollection/getMyProfile unconditionally. Fixed: instant shell (auth lives in tRPC + per-view useAuthSession gates) + offline guards in all four stores' initialize/pullChanges (SWR: memory first, background refresh). | fixed (#201) |
| G25 | high | binderRouter/profileRouter write stamping | Same class as G21 (found while auditing local-first completeness): binderRouter has LWW checks but no capture-time `updatedAt` stamps on writes, so offline add-entry→move/delete can still resurrect/lose rows on replay; `profileRouter.updateProfileDisplay` likewise unstamped (showcase path at :641 does stamp). Mitigated partially by profileStore coalescing. Fix = the G21 stamp pattern on binder + profile write paths. | fixed (#202) |

---

## Verified clean (no action)

- **Authorization** — every `binderRouter` / `collectionRouter` / `wishlistRouter` / `profileRouter` mutation scopes `ctx.user.id`; no cross-user mutation path found. `avatarCardId` points at the global catalog `Card` model (no `userId`) — intentional.
- **XSS / injection** — OG pipeline is satori-escaped JSX → rasterized JPEG (structurally cannot emit SVG/XSS; binder colors whitelist-resolved). Bio JSX-escaped; social handles regex-validated + `encodeURIComponent`. Admin analytics SQL fully parameterized (`Prisma.sql`).
- **Open redirect** — `authRedirect.ts:15-40` rejects `//`, `\`, control chars, auth/API prefixes.
- **Route flattening (#163)** — no stale `/dashboard` links in Header/MobileNav/UserNav/Footer; `~offline` route map covers flattened URLs.
- **Leaks** — binder keyboard listeners cleaned up; no orphan intervals. Unsafe JSON parsing: none (typed normalizers).
- **OG templates vs service** — `ogImageService` does not re-implement `templates.tsx` primitives; legal pages share `LegalDocument` + `src/lib/legal`.
- **`Card` ownership checks** — intentionally absent (global catalog model); do not flag elsewhere.
