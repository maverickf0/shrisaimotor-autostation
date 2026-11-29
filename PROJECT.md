# Shrisaimotor AutoStation — Architecture & Long-Term Project Reference (`PROJECT.md`)

> **Purpose:** Complete engineering, UX, data-model, and release reference so anyone returning years later can understand *why* things are built the way they are and safely extend the application without breaking shop workflows or customer records.

---

## 1. Tech Stack & Runtime Architecture

- **Desktop Shell:** Electron ([electron/main.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/main.cjs), [electron/preload.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/preload.cjs))
- **Local Embedded API + Static Server:** Node.js `http` server on port `4321` ([electron/server.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/server.cjs))
  - Both the Electron window and local browser fallback talk to `http://localhost:4321/api/*` ([src/api.js](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/api.js)).
- **Frontend:** React 19 + Vite + Tailwind CSS + Lucide Icons ([src/App.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/App.jsx))
- **Data Storage:** Crash-safe JSON stores with atomic writes (`tmp` → `rename` in [electron/backupEngine.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/backupEngine.cjs)):
  - **Development:** `./data/` (`price_master_db.json`, `previous_lists_db.json`, `backups/`, `archives/`)
  - **Packaged Windows App (`app.isPackaged === true`):** Windows `%APPDATA%\shrisaimotor-autostation\data\` ([electron/dataStore.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/dataStore.cjs#L6-L18)).
  - **CRITICAL INVARIANT:** Updating or reinstalling the `.exe` **never** overwrites `%APPDATA%\...\data\`. Only application code in `Program Files` / `LocalAppData\Programs` updates.

---

## 2. Module & File Map

### Backend (`electron/`)
| File | Responsibility |
| :--- | :--- |
| [electron/dataStore.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/dataStore.cjs) | Core DB load/save, PDF/Excel catalog ingestion, brand & GST calculations, Quotes, Invoices/Estimates, Battery Chalans, Exide Claims, Workshop Job Cards |
| [electron/backupEngine.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/backupEngine.cjs) | Atomic writes, Financial Year archives (`archive_FY_YYYY-YY.json`), AES-256-GCM `.ssmbak` encryption/decryption, smart diff/selective merge, OneDrive auto-detection & mirroring, deep archive search |
| [electron/updater.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/updater.cjs) | Checks public GitHub Releases (`releases/latest`), compares semver against `package.json`, downloads Windows Setup `.exe` to `%TEMP%\shrisaimotor-updates\` with progress tracking |
| [electron/server.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/server.cjs) | REST endpoints on port `4321`, serves `dist/`, triggers non-blocking daily encrypted mirror check on startup |
| [electron/pdfEngine.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/pdfEngine.cjs) | High-speed fuzzy header parser for supplier PDF/Excel/CSV price lists |
| [electron/main.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/main.cjs) & [electron/preload.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/preload.cjs) | Electron window lifecycle, native OS dialogs (PDF/Excel/Folder picker), PDF Print Preview (`print:preview-pdf`), and update installer launcher (`update:launch-installer`) |

### Frontend (`src/components/`)
- **Parts & Catalog:** [PriceCatalog.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/PriceCatalog.jsx), [ItemPriceModal.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/ItemPriceModal.jsx), [BulkPriceModal.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/BulkPriceModal.jsx), [UploadModal.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/UploadModal.jsx), [PriceHistory.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/PriceHistory.jsx), [PriceListComparisonModal.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/PriceListComparisonModal.jsx)
- **Estimate & Billing (Simple Bills):** [BillingManager.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/BillingManager.jsx)
- **Quotation:** [QuoteSlip.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/QuoteSlip.jsx)
- **Battery & Warranty:** [BatteryTracker.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/BatteryTracker.jsx), [ExideClaimSheet.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/ExideClaimSheet.jsx)
- **Workshop:** [WorkshopManager.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/WorkshopManager.jsx)
- **Settings & Backup Vault:** [SettingsDrawer.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/SettingsDrawer.jsx), [BackupCenter.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/BackupCenter.jsx), [CustomSelectField.jsx](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/src/components/CustomSelectField.jsx)

---

## 3. Key Product & Engineering Decisions

### A. Catalog Pricing, GST & Bulk Operations
1. **GST Handling on Imports:** Sheets imported without a GST column should not force a wrong GST slab if NDP-inclusive vs exclusive differs; both per-item and **Bulk GST / Price Edit** support changing GST slabs (`0%`, `5%`, `12%`, `18%`, `28%`) and recalculating NDP-included GST values cleanly.
2. **Select All Everywhere:** Bulk tables include a **"Select All Matching"** option (not capped at 50/100/200 page size).
3. **Double-Click to Edit Everywhere:** Double-clicking any row across Catalog, Saved Quotations, Bills/Estimates, Battery Chalans, and Workshop Job Cards opens its edit/detail modal directly. Action cells call `onDoubleClick={(e) => e.stopPropagation()}` so button double-clicks don't open modals accidentally.

### B. Quotations (`QuoteSlip.jsx`)
- **Saved Quotation History:** Quotations are saved persistently (`db.quotations`) with an organized **Active Quote / Saved List** switcher so previous customer quotes can be searched, reopened, edited, or reprinted cleanly.
- **High-Density Print & PDF:** Print styles use high-contrast black ink (`print:text-black`, darker borders/headings) in `src/index.css`, `QuoteSlip.jsx`, and `BillingManager.jsx` so printed slips never wash out on thermal or laser shop printers.

### C. Estimate & Billing (`BillingManager.jsx`)
1. **Manual Bill / Estimate Number:** Pre-fills sequential `EST-YYYY-XXXX` or `INV-YYYY-XXXX` when creating, while allowing manual override on create/edit with backend duplicate rejection (`createInvoice` / `updateInvoice`).
   - *Important API detail:* `updateInvoiceApi` sends `targetInvoiceNumber` separately from the new `invoiceNumber` so renaming an existing bill # never breaks lookup in `server.cjs`.
2. **Internal Manual Chalan Reference (`chalanNumber`):**
   - Added as an optional field (`Chalan #:`) next to `Bill #:` and `Date:`.
   - Shown as a `Chalan: ...` badge in the Bills table and indexed in search.
   - **NEVER printed on the customer bill / PDF** — printed invoice layout remains identical to before.
3. **Item Small Notes (`subDescription`) & Search:**
   - Optional line below each item (`Small note below part (optional, e.g. Tyre S/N, Fitting detail...)`).
   - Displayed as tags in the Bills table and indexed in multi-token search (`tokens.every(t => hay.includes(t))`) alongside `chalanNumber`, `billDescription`, customer, and vehicle fields.
4. **Custom Vehicle Types & Models:** `CustomSelectField.jsx` persists `+ Add Custom...` entries globally via `settings.vehicleTypes` and `settings.vehicleModels` across Billing and Workshop.

### D. Battery Chalan & Exide Claims (`BatteryTracker.jsx`, `ExideClaimSheet.jsx`)
1. **Single Chalan, Multiple Batteries (`batteries[]`):**
   - One Battery Chalan represents one sale/chalan number and can hold 1 or more battery units in `batteries[]`.
   - **Independent Lifecycle per Unit:** Free period, Pro-Rata stage, warranty claim registration (`ACTIVE` / `CLAIMED` / `EXPIRED`), claim decision (`PENDING` / `APPROVED` / `REJECTED`), `replacementBatterySaleDate`, and replacement serials all operate independently per battery unit inside a chalan.
   - A unit-splitting tool also supports separating legacy chalans if needed.
2. **Claim Workflow UX:**
   - Chalan rows have a quick inline status dropdown button (`Claim` / `Pending ▾` / `Approved ▾` / `Rejected ▾`) plus `CLAIMED` sub-filters (`All`, `Pending`, `Approved`, `Rejected`).
   - **Exide Claim Sheet (`ExideClaimSheet.jsx`):** Defaults cleanly to a deduplicated **Claimed Batteries** list (instead of showing duplicate claim sheet wrappers) with status filters (`Pending` / `Approved` / `Rejected`), printable filtered lists, and **Pull Claimed Batteries** checkboxes to generate an Exide SOP Claim Dispatch Sheet.

### E. Global Modal Behavior (`src/utils/modalHelper.js`)
- `backdropCloseProps(onClose)` tracks `onMouseDown` target === currentTarget before closing on backdrop click so selecting text inside an input and dragging past the modal edge does **not** accidentally close the modal.

### F. Encrypted Backup Vault, Yearly Archives & Deep Search (`backupEngine.cjs`, `BackupCenter.jsx`)
1. **Access Location:** Lives inside **Settings → Backup & Vault** (and inside **Parts & Spares → Uploaded Lists & Backups**), keeping the left sidebar clean.
2. **Portable `.ssmbak` Format (`SSMBAK_V1`):**
   - Gzip-compressed JSON payload encrypted with **AES-256-GCM** using **PBKDF2-SHA256** (120,000 iterations).
   - Works identically for OneDrive users and offline PCs (like your father's shop PC via USB/Desktop/WhatsApp share).
3. **Upload / Smart Merge Modal:**
   - Decrypts in memory first and displays **New**, **Updated**, and **Conflict** counts per module before modifying local data.
   - Supports **Selective Module Checkboxes** + **Pick Individual Records** + 4 explicit actions: **Append New Only**, **Add Updated + Append (Smart Merge)**, **Full Replace**, or **Cancel**.
   - **Collision Protection:** If two PCs generated different bills with the same `INV-...`, default `KEEP_BOTH_RENUMBER` preserves the local bill and appends the incoming one as `INV-...-IMP`.
   - **Audit Search Inside Backup:** Lets you search inside any `.ssmbak` file without restoring it, and even pull a single old bill/chalan if needed.
4. **OneDrive & Folder Auto-Mirror:**
   - Auto-detects Windows `%OneDrive%` (`OneDrive\Shrisaimotor_Backups\`) or allows choosing any custom folder (`D:\...`, USB) + keeps rolling daily `.ssmbak` snapshots locally.
5. **Multi-Decade Storage & 6–7 Year Search:**
   - Indian Financial Year archives (`Apr–Mar`) store closed years in `data/archives/archive_FY_YYYY-YY.json` + encrypted `yearly_*.ssmbak` files (~15–20 MB compressed for 5–6 years at ~30 bills/day).
   - **Billing** and **Battery Tracker** include an **Old Years Archive** toggle next to search so 6–7+ year old tyre/battery bills remain searchable and printable directly.
   - *Future Scaling Note (10–15+ Years):* If cumulative archives exceed ~150–200 MB and cross-year text search feels slower than ~1–2 seconds, replace `readAllArchivesMap` scanning in `backupEngine.cjs` with an indexed SQLite FTS table—no frontend API changes needed.

---

## 4. Public GitHub Repository, Privacy & Remote Updates

### Safety Rule for a Public Repo
- **NEVER commit `data/` or `*.ssmbak`!** `.gitignore` explicitly blocks `data/`, `dist/`, `dist-release/`, `node_modules/`, and `*.ssmbak` so real shop sales, customer phone numbers, bank details, PINs, and backups never leave the shop PCs.

### How Remote Updates Work Without Data Loss
1. Public GitHub repo is configured in **`package.json`** (`"autoupdate": { "githubRepo": "maverickf0/shrisaimotor-autostation" }`) — and can also be overridden in **Settings → Backup & Vault → Remote App Updates**.
2. Make code edits anywhere, bump `"version"` in `package.json` (e.g., `1.3.0` → `1.4.0`), commit, and push a tag:
   ```powershell
   git add -A
   git commit -m "Release v1.4.0"
   git tag v1.4.0
   git push origin main --tags
   ```
3. GitHub Actions ([.github/workflows/release.yml](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/.github/workflows/release.yml)) automatically builds the Windows `.exe` installer on the cloud and publishes it to **GitHub Releases**.
4. Next time your father opens the app online, a top banner notifies him: **`New Update Ready: v1.4.0 — [Backup & Update Now]`**.
5. Clicking **Backup & Update Now** saves a safety backup first, downloads the installer, and launches setup—updating only the executable while preserving all his `%APPDATA%` shop records.

---

## 5. Common Development Commands

```powershell
# Start Vite + Electron in development
npm run app

# Build production frontend bundle (dist/)
npm run build

# Build Windows NSIS Setup + Portable .exe locally (output in dist-release/)
npm run dist

# Run built-in automated checks
npm test
```
