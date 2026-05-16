
## 2026-05-16 - Validation blockers resolved
- npm run test initially failed because use-monad-network unit expectations still checked English substrings; assertions were updated to Turkish messages returned by the hook.
- Initial e2e route sweep needed mobile nav scoping because hidden desktop text remains in the DOM at mobile width.
