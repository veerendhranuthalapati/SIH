# Signup & i18n Audit (pre-implementation)

Status of the current signup UX and multilingual system **before** this pass begins.

## 1. Current signup support

- Route: `frontend/src/app/signup/page.tsx` (v1, added in the previous pass).
- It offers role buttons (`farmer` / `consumer` / `b2b_buyer` / `logistics`) with friendly labels, a
  single set of fields (email, password, phone, name), and calls
  `register()` from `frontend/src/lib/api.ts` → `POST /api/auth/register`, then routes to `/login`.

### Backend registration hard rules (already enforced)
| Rule | Mechanism | Result |
|---|---|---|
| ADMIN must not self-register | `UserCreate._no_public_admin` validator | 422 `admin role cannot be created via public registration` |
| Password ≥ 8 chars | `UserCreate._password_strength` | 422 |
| Password has both letters AND digits | `_password_strength` | 422 |
| Email must be valid | `EmailStr` | 422 |
| Duplicate email | `POST /auth/register` handler | 400 `Email already registered` |

- `POST /auth/register` accepts `preferred_language` (persisted to `User.preferred_language`, default `"en"`).
- `POST /auth/login` returns a JWT; `login()` frontend helper exists.
- **No** endpoint yet to update `preferred_language` after signup (gap → this pass adds `PATCH /auth/me/lang`).

## 2. Role model

- `UserRole` enum: `farmer`, `consumer`, `b2b_buyer`, `logistics`, `admin` (backend + frontend `User.role`).
- Frontend login uses `user.role` to route to role dashboards. Frontend must present only:
  `FARMER → "Farmer"`, `CONSUMER → "Consumer"`, `B2B_BUYER → "Business Buyer"`,
  `LOGISTICS → "Logistics Provider"` (friendly labels; never expose the enum codes).
- ADMIN is operator-provisioned only; guarded server-side and must not appear in the signup UI.

## 3. Language system (existing)

- Centralized provider: `frontend/src/lib/i18n.tsx`.
  - `Lang = 'en'|'hi'|'kn'|'te'`; `LANGUAGES[]` with native names (no flags); flat key→string dict per language.
  - `LanguageProvider` wraps the whole app in `src/app/layout.tsx`.
  - `useI18n()` returns `{ t, lang, setLang }`; persisted to `localStorage` key `kisanlink_lang`;
    instant switching, no reload.
  - `demandBand()` helper exported.
- `LanguageSelector` component exists and is rendered **only inside `DashboardLayout.tsx`** (logged-in shell).

### Coverage (files that use `t()`)
| File | Uses i18n | Notes |
|---|---|---|
| `src/lib/i18n.tsx` | n/a (source) | 4 languages, ~112 keys/platform “farmer” subset |
| `src/components/DashboardLayout.tsx` | Yes | nav groups (`navDecide`, `navSell`, …), nav labels, sign-out partial, notifications labels are **hardcoded English** (`Notifications`, `No notifications yet.`, `mark read`, `View`, `Mark all as read`) |
| `src/app/dashboard/farmer/page.tsx` | Partially | most headings/labels translated, but leftover hardcoded: `Decision Cockpit`, reason chips (`Better price`, `Closest market`, `Strong demand`, `Transport cost is manageable`, `Channel adds value over open market`, `Good time to sell now`), `NEXT`/`THEN`, InfoHint tooltip text |
| `src/app/login/page.tsx` | No | fully hardcoded English |
| `src/app/signup/page.tsx` | No | fully hardcoded English |
| `src/app/dashboard/farmer/recommend/page.tsx` | No | fully hardcoded English |
| `src/app/dashboard/farmer/listings/page.tsx` | No | hardcoded |
| `src/app/dashboard/farmer/opportunities/page.tsx` | No | hardcoded |
| `src/app/dashboard/farmer/market-opportunities/page.tsx` | No | hardcoded |
| `src/app/dashboard/farmer/prices/page.tsx` | No | hardcoded |
| `src/app/dashboard/farmer/sales/page.tsx` | No | hardcoded |
| `src/app/dashboard/farmer/voice/page.tsx` | No | hardcoded |
| `src/app/dashboard/consumer/**` | No | hardcoded |
| `src/app/dashboard/b2b_buyer/**` | No | hardcoded |
| `src/app/dashboard/logistics/page.tsx` | No | hardcoded |

**Audit verdict:** i18n exists but covers only navigation + the farmer dashboard shell. The large
majority of farmer-facing content is hardcoded English. Translation of these pages into EN/HI/KN/TE is the bulk of this pass.

## 4. Auth screens

- `login/page.tsx` — hardcoded English; has a “New to KISANLINK? Create account” link added previously;
  no disabled/error/loading states beyond a basic error message.
- `signup/page.tsx` — hardcoded English; role buttons + `register()`; on success routes to `/login`.
  Missing per spec: friendly role labels (present), role-specific fields, show/hide + confirm password,
  real backend password rules surface, all states (idle/submitting/success/server-error/duplicate-email),
  post-signup auto-login (backend supports JWT) or clean redirect.

## 5. Duplicate logic / integration points

- No prior per-role-fields signup component; no global (pre-auth) language selector.
- `User.preferred_language` exists on the model and is set at registration; persisted again via new `PATCH /auth/me/lang`.

## 6. Gap list (this pass)

1. Add `PATCH /auth/me/lang` (done in code, see `backend/app/api/auth.py`).
2. Report/document signup UX + per-role fields + password UX + all states + ADMIN block + auto-login path.
3. Extend i18n into a comprehensive namespaced dictionary (auth, forms, errors, notifications, nav, each module).
4. Global language selector reachable pre-auth (login/signup) and post-auth; native names, no flags.
5. Translate every farmer-facing page content.
6. Persist language via backend preference + localStorage across refresh/logout/login.
7. Responsive long-text layouts 360–1440px; mobile-friendly signup; touch targets.
8. Tests: signup per role(4) + validation, i18n EN/HI/KN/TE, backend signup/language.
9. Docs: `docs/SIGNUP_AND_I18N.md` + final PASS/FAIL report with TRANSLATION GAPS count.
