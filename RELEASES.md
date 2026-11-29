# Shrisaimotor AutoStation — Packaging, Distribution & Remote Release Guide

This guide explains how to package **Shrisaimotor AutoStation**, install it on your father's shop computer, protect his shop records from being overwritten, and set up automatic remote updates for future releases.

---

## 1. How to Package the Application for Your Father

You have two simple ways to package the application into a Windows file you can hand over to your father:

### Option A: Complete Windows Installer (`.exe` Setup) — Recommended
Creates a professional setup file that installs the app, creates a desktop shortcut with the custom logo icon, and adds an entry in the Windows Start Menu.

1. **Build the production executable**:
   ```powershell
   npm run dist
   ```
2. **Output**:
   Your setup file will be generated in:
   `dist-release\Shrisaimotor AutoStation Setup 1.2.0.exe`

3. **How to deliver to your father**:
   * Copy the `.exe` file to a **USB Pen Drive**, or upload it to **Google Drive / OneDrive / WeTransfer**.
   * On your father's shop PC, double-click `Shrisaimotor AutoStation Setup 1.2.0.exe`.
   * It installs cleanly in seconds, places the branded icon on his desktop, and launches immediately.

---

### Option B: Standalone Portable `.exe` (Zero-Install)
If you don't want any installation wizard and just want a single `.exe` file that runs instantly when clicked (ideal to run directly from a USB stick or Desktop):

1. **Run the portable packaging command**:
   ```powershell
   npm run dist:portable
   ```
2. **Output**:
   `dist-release\Shrisaimotor AutoStation 1.2.0.exe`
3. Just copy this single file to his desktop. Double-clicking it opens the application directly.

---

## 2. Critical Rule: Protecting Your Father's Shop Data Across Future Updates

When your father starts using the app, he will create:
* Real customer GST invoices
* Battery sales records & serial numbers
* Workshop repair job cards
* Custom profit formulas and price overrides

### How We Protect It:
In [electron/dataStore.cjs](file:///C:/Users/MANAV/OneDrive/Desktop/priceChart/electron/dataStore.cjs#L5-L35), the database location is configured as follows:
* When packaged in production, all database files are automatically stored in Windows **`%APPDATA%\shrisaimotor-autostation\data\`** (independent of the application folder).
* **On First Launch**: The app automatically seeds the master catalog of 6,532 parts and store settings into his `%APPDATA%`.
* **On Future Updates (v1.3.0, v1.4.0, etc.)**: Installing a new update replaces only the application code — **his customer invoices, battery serials, and custom prices remain 100% untouched and safe**.

---

## 3. How to Release Remote Updates in the Future

> *"should i list it on any thing like any software or something such that he can install it if i remotely release a version in future?"*

### Recommended: GitHub Releases + `electron-updater` (100% Free & Automatic)
This is the standard architecture used by apps like VS Code, Discord, and Slack:

```
[Your Developer PC]
   │
   │  1. You make improvements (e.g. v1.3.0)
   │  2. Run: npm run dist -- --publish always
   ▼
[GitHub Releases (Private or Public Repository)]
   │
   │  3. GitHub hosts the update .exe and latest.yml
   ▼
[Father's Shop PC]
   │
   │  4. AutoStation checks GitHub automatically on startup
   │  5. Downloads update silently in background
   ▼
"Update v1.3.0 is ready. Restart to apply."
   │
   └──> Father clicks Restart. App updates in 5 seconds without touching his data!
```

#### Steps to enable automatic updates:
1. Create a repository on GitHub (e.g. `github.com/your-username/shrisaimotor-autostation`).
2. Add `electron-updater` to the project:
   ```powershell
   npm install electron-updater
   ```
3. In `electron/main.cjs`, add:
   ```javascript
   const { autoUpdater } = require('electron-updater');
   app.whenReady().then(() => {
     autoUpdater.checkForUpdatesAndNotify();
   });
   ```
4. Whenever you finish a new version, update `"version": "1.3.0"` in `package.json` and push to GitHub. The father's machine will auto-update itself!

---

### Alternative: Web Cloud Station (Access from Phone, Tablet & Home)
If in the future your father wants to access AutoStation not only from his shop PC, but also from his mobile phone, home tablet, or another counter without managing `.exe` files:
1. The app is built with standard React and Node.js REST API.
2. It can be hosted on a cloud platform (such as Render, Railway, or DigitalOcean) for ~₹300/month.
3. Your father visits `station.shrisaimotor.com` in his browser and clicks *"Add to Home Screen / Install App"*.
4. Any change you make updates instantly across all his devices with zero download steps.

---

### Quick Summary Checklist for Delivery:
1. Run `npm run dist` to create `dist-release\Shrisaimotor AutoStation Setup 1.2.0.exe`.
2. Transfer the file to your father via USB drive or Google Drive.
3. Run the installer on his PC.
4. Future updates can be distributed either by sending an updated setup file or by hooking up GitHub Releases for zero-touch auto-updates.
