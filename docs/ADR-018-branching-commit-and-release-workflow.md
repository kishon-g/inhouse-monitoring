# Inhouse Monitoring — ADR-018: Branching Strategy, Commit Policy, CI/CD & Release Management

> Canonical architectural specification for Git branching (`main`, `develop`, `feature/*`, `release/*`), mandatory pre-commit quality checks, OpenSpec-driven feature development, GitHub branch protection & IDE branch locking, Squash-and-Merge enforcement, semantic versioning (`vX.X.X`), cherry-pick release promotion, and production-only Vercel deployments.
>
> **Builds on:** `ADR-001` (Tech Stack & Tooling — pnpm, Biome, TypeScript, Vitest, Vercel).

---

## 1. Context & Problem Statement

As **Inhouse Monitoring** moves into active development and production operations, ad-hoc commits directly to long-lived branches, unverified merges, and automatic per-commit deployments introduce stability, auditability, and cost/noise risks.

Requirements driving this workflow:
1. **Strict Pre-Commit Quality Gate:** Every commit must pass Biome linting/formatting checks and TypeScript typechecking before it is created; if any check fails, the commit is aborted.
2. **Locked Long-Lived Branches (`main` & `develop`):** Direct commits and direct pushes to both `main` and `develop` are strictly prohibited—enforced remotely via GitHub Branch Protection / Rulesets and locally via Git hooks & IDE branch-locking indicators.
3. **Feature-Branch & OpenSpec Discipline:** All work (both OpenSpec change artifacts and application code) is created on short-lived feature branches cut from `develop`, then merged back via Pull Request.
4. **Green CI + Squash-and-Merge Only:** Every PR targeting `develop` must pass all CI checks before merging, and **Squash and merge** is the sole permitted merge strategy—making every merged feature a single atomic commit.
5. **Versioned Releases (`vX.X.X`) & Cherry-Pick Promotion:** Every change promoted into `develop` requires a semantic version bump (`vX.X.X`), turning each change into an identifiable release. Promoting changes from `develop` to `main` is done by cherry-picking specific commit(s) onto a dedicated `release/vX.X.X` branch.
6. **DAE vs. Production Policy:** `develop` is designated as the **DAE** release branch; however, **DAE deployments are currently disabled**—releases go straight to production from `main`.
7. **Release-Only Production Deployments on Vercel:** Automatic per-commit Vercel deployments are disabled (`vercel.json`). Only a successful production release on `main` triggers a Vercel Production deployment.

---

## 2. Branching Model

```text
main (Production — Locked)
 └── release/vX.X.X (Cherry-pick target squash commit(s) from develop → PR to main)

develop (Integration / DAE — Locked)
 └── feat/<change-name> | fix/<issue-name> (OpenSpec + code changes → PR to develop)
```

| Branch | Purpose | Created From | Merges Into | Direct Commits / Pushes | Vercel Deployment |
|---|---|---|---|---|---|
| `main` | Production source of truth | Permanent | — | **Blocked (Locked)** | **Yes — on published production release only** |
| `develop` | Integration & future DAE release branch | Permanent | Promoted to `main` via `release/*` cherry-pick | **Blocked (Locked)** | **No (DAE deployment disabled for now)** |
| `feat/*`, `fix/*`, `chore/*` | Feature development, OpenSpec changes, bug fixes | `develop` | `develop` (via PR, Squash & Merge) | Allowed (after local checks pass) | **No** |
| `release/vX.X.X` | Release preparation & selective cherry-picking | `main` | `main` (via PR, Squash & Merge) | Allowed (cherry-pick + version metadata) | **No** (deploys only after `main` release) |

---

## 3. Local Commit & Push Policy

### 3.1 Mandatory Pre-Commit Checks
Before **every** commit, the developer (or AI coding agent) MUST run both Biome checks and TypeScript typechecking:

```bash
pnpm check                  # Biome lint + format check (biome check)
pnpm exec tsc --noEmit      # TypeScript typecheck
```

- **Fail-Closed Rule:** If **either** `pnpm check` or `pnpm exec tsc --noEmit` exits with a non-zero status, **do not commit**. Fix all lint, formatting, and type errors first, then re-run both commands until clean.
- Optionally run `pnpm test` locally before pushing to catch unit test regressions early.

### 3.2 Preventing Direct Commits Locally & IDE Lock Icons
To reinforce remote protection locally and surface lock indicators in IDEs:
1. **GitHub Branch Protection / Rulesets:** Configuring branch protection rules on `main` and `develop` automatically causes Git-aware IDEs (e.g., VS Code with GitHub Pull Requests / GitLens, JetBrains IDEs) to display a **lock icon** next to `main` and `develop` and warn/block direct commits or pushes.
2. **Local Git Hooks (`.githooks/`):** Tracked in-repo and automatically enabled via `package.json` (`"prepare": "git config core.hooksPath .githooks || true"`):
   - `.githooks/pre-commit`: Rejects commits immediately if the current branch is `main` or `develop`, then runs `pnpm check` and `pnpm exec tsc --noEmit`, aborting the commit on any failure.
   - `.githooks/pre-push`: Rejects direct pushes targeting `refs/heads/main` or `refs/heads/develop`.
3. **IDE Workspace Settings (`.vscode/settings.json`):** Configures VS Code's native `"git.branchProtection": ["main", "develop"]` and `"git.branchProtectionPrompt": "alwaysCommitToNewBranch"`, displaying a lock icon next to both branches and prompting/forcing commits onto a new branch.

---

## 4. Feature Development Workflow (OpenSpec + PR to `develop`)

1. **Sync `develop`:**
   ```bash
   git checkout develop
   git pull origin develop
   ```
2. **Create a Feature Branch from `develop`:**
   ```bash
   git checkout -b feat/<short-change-name>
   ```
3. **Author OpenSpec & Code Changes:**
   - Create and complete the OpenSpec change (`openspec/changes/<change-name>/`) and corresponding implementation, tests, and documentation on the feature branch.
   - Update the version (`vX.X.X`) as required so the change is tracked as a versioned release upon landing in `develop`.
4. **Verify & Commit:**
   - Run `pnpm check` and `pnpm exec tsc --noEmit` (must pass with zero errors).
   - Commit and push the feature branch to `origin`.
5. **Open Pull Request to `develop`:**
   - Target branch: `develop`.
   - Wait for all GitHub Actions CI checks (`.github/workflows/ci.yml`) to turn **green**:
     - **Test** (`pnpm test`)
     - **Build** (`pnpm build`)
     - **Typecheck** (`pnpm exec tsc --noEmit`)
     - **Lint** (`pnpm check`)
6. **Squash and Merge:**
   - Once all CI checks pass and review requirements are met, merge using **Squash and merge** only.
   - Delete the merged feature branch after merge.

---

## 5. Versioning & Release Promotion (`develop` → `release/vX.X.X` → `main`)

### 5.1 Version Naming Convention (`vX.X.X`)
- All releases follow **Semantic Versioning** prefixed with `v`: `vMAJOR.MINOR.PATCH` (e.g., `v1.0.0`, `v1.2.0`, `v1.2.1`).
  - `MAJOR` — breaking changes or major architectural milestones.
  - `MINOR` — backward-compatible new features.
  - `PATCH` — backward-compatible bug fixes and maintenance updates.
- **Every change merged to `develop` requires a version update** so that each merged change corresponds to an explicit, traceable release version.

### 5.2 Cherry-Pick Promotion via Release Branch
Because PRs into `develop` are **Squash-and-Merged**, each feature/fix exists as a single atomic commit on `develop`, enabling clean selective promotion to `main`:

1. **Create a Release Branch from `main`:**
   ```bash
   git checkout main
   git pull origin main
   git checkout -b release/vX.X.X
   ```
2. **Cherry-Pick Approved Commit(s) from `develop`:**
   ```bash
   git cherry-pick <squash-commit-sha>
   ```
   *(Resolve any conflicts carefully, re-run `pnpm check`, `pnpm exec tsc --noEmit`, `pnpm test`, and `pnpm build`.)*
3. **Open Pull Request from `release/vX.X.X` to `main`:**
   - All CI checks (`Test`, `Build`, `Typecheck`, `Lint`) must pass and turn **green**.
   - Merge into `main` via **Squash and merge**.
4. **Tag & Publish Production Release:**
   - Create and publish the GitHub Release tagged `vX.X.X` targeting `main`.
   - Publishing the release triggers the production deployment workflow (`.github/workflows/release-deploy.yml`).
5. **Clean Up:**
   - Delete `release/vX.X.X` after the release is merged and deployed.

### 5.3 DAE Environment Policy
- `develop` is structurally reserved for **DAE** releases.
- **Current Policy:** No DAE deployment pipeline is active. All releases currently proceed directly to **Production** via `main` (through `release/vX.X.X`). When DAE is enabled in the future, a dedicated DAE deploy workflow can be attached to `develop` without altering this branching model.

---

## 6. Vercel Deployment Policy

Per-commit and per-PR deployments on Vercel are explicitly **disabled** to ensure only vetted production releases reach production:

- **`vercel.json`:**
  ```json
  {
    "$schema": "https://openapi.vercel.sh/vercel.json",
    "framework": "tanstack-start",
    "git": {
      "deploymentEnabled": false
    }
  }
  ```
- **Production Deployment Trigger (`.github/workflows/release-deploy.yml`):**
  - Triggered on GitHub `release: [published]` (for a release tagged `vX.X.X` on `main`), with `workflow_dispatch` reserved for controlled manual recovery.
  - Runs `Verify Release` (`pnpm test`) before executing `Deploy to Vercel Production` (`vercel deploy --prod --yes --build-env VITE_APP_VERSION=<vX.X.X>`).
  - **No commit-level deployments:** Pushing commits to feature branches, `develop`, or even `main` outside a published production release will **not** deploy to Vercel.

---

## 7. GitHub Repository & Branch Protection Configuration

### 7.1 Repository Merge Settings
Under **Settings → General → Pull Requests**:
- [x] **Allow squash merging** (ONLY enabled option)
- [ ] ~~Allow merge commits~~ (Disabled)
- [ ] ~~Allow rebase merging~~ (Disabled)
- [x] **Automatically delete head branches** (Recommended)

### 7.2 Branch Protection Rules / Rulesets (`develop` & `main`)
Apply identical strict protection rules to **both** `develop` and `main` under **Settings → Branches** (or **Settings → Rules → Rulesets**):

| Rule | `develop` | `main` |
|---|---|---|
| Restrict direct commits / pushes (Lock branch) | **Enabled** (PR required) | **Enabled** (PR required) |
| Require a pull request before merging | **Enabled** | **Enabled** |
| Require status checks to pass before merging | **Enabled** (`Test`, `Build`, `Typecheck`, `Lint`) | **Enabled** (`Test`, `Build`, `Typecheck`, `Lint`) |
| Require branches to be up to date before merging | **Enabled** | **Enabled** |
| Allowed merge methods | **Squash and merge only** | **Squash and merge only** |
| Block force pushes (`git push --force`) | **Enabled** | **Enabled** |
| Block branch deletions | **Enabled** | **Enabled** |
| Do not allow bypassing the above settings | **Enabled** (applies to admins as well) | **Enabled** (applies to admins as well) |

---

## 8. Consequences & Trade-Offs

### Benefits
- **Zero Broken Commits or Builds:** Pre-commit Biome + TypeScript checks and mandatory green CI prevent broken code from entering `develop` or `main`.
- **Clean, Cherry-Pickable History:** Enforcing Squash-and-Merge guarantees every feature in `develop` is a single atomic commit, making `release/vX.X.X` cherry-picks predictable and low-conflict.
- **Controlled Production Releases:** Disabling Vercel Git auto-deployments eliminates accidental or noisy deployments; production updates happen strictly on published `vX.X.X` releases from `main`.
- **Future-Ready for DAE:** Keeping `develop` isolated and versioned makes enabling DAE deployments later a non-breaking workflow addition.

### Trade-Offs
- **Extra Ceremony for Small Fixes:** Even minor fixes require a feature branch, PR to `develop`, and cherry-pick via `release/vX.X.X` to `main`.
- **Cherry-Pick Divergence:** Over time, `main` and `develop` commit hashes differ due to cherry-picking; keeping features atomic and versioned minimizes merge/cherry-pick friction.
