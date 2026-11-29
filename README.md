# AutoParts PriceMaster 🚗📦

A desktop application designed specifically for automotive and spare parts retail & wholesale businesses. It allows instant parsing of supplier price list PDFs, dynamic selling price calculation, profit margin control (both store-wide and item-by-item), automatic price revision audits, and historical backups.

---

## 🚀 How to Launch the Application

### Method 1: Native Windows Desktop App (Recommended)
Double-click `Launch-Desktop-App.bat` or run:
```bash
npm run desktop
```
This opens the standalone Windows desktop app window.

### Method 2: Web Browser Mode (Chrome / Edge)
Double-click `Launch-Browser-Mode.bat` or run:
```bash
npm run server
```
Then navigate to: **[http://localhost:4321](http://localhost:4321)**

---

## 🎯 Key Features Built for Your Business

### 1. Flexible Business Pricing & Profit Calculation
Supports all real-world pricing practices:
- **Profit % Above MRP** *(Your custom requirement)*:
  - Take the supplier's MRP and add your desired profit percentage.
  - *Example:* A part with MRP of **₹10** and a profit margin of **15%** calculates to a selling price of **₹11.50** (+ GST).
- **Cost-Plus Markup (NDP + %)**:
  - Wholesale pricing: Adds profit margin directly on top of Net Dealer Price (NDP).
  - *Example:* NDP ₹1,000 + 20% = ₹1,200.
- **Discount off MRP (MRP - %)**:
  - Give a fixed discount off printed MRP for retail sales.
- **Per-Item Custom Overrides**:
  - Click on any product to set a custom fixed price or a specific profit percentage.
- **Tiered Price Slabs**:
  - Set different default margins based on item value (e.g., higher margins for small washers/bolts, lower margins for expensive engine assemblies).

### 2. High-Speed PDF Upload with Fuzzy Header Detection
- Parses large supplier price books (e.g. 126 pages / 6,516 parts) in **under 1.5 seconds**.
- Automatically adapts to heading changes (`Part Code` vs `Part No`, `NDP` vs `Cost Price`, `MRP` vs `List Price`).
- Previews total pages, item count, and price impacts before committing.

### 3. Product Mapping & Historical Price Backups
- Uses `Part Code` as the permanent unique identifier.
- When next month's price list is uploaded:
  - Highlights new parts.
  - Detects supplier price hikes/drops (e.g., `▲ +8.2% NDP hike`).
  - Preserves your custom pricing overrides.
  - Automatically saves a complete snapshot backup in `data/backups/`.
  - Roll back to any prior price list with one click.

### 4. Walk-In Customer Quotation Slip
- Search parts and add them to a quick quotation slip with quantity.
- Instant GST breakdown (5% or 18%).
- Print clean slips or 1-click **"Copy for WhatsApp"** to send formatted quotes to customers.

### 5. Excel Export
- 1-click export of the entire calculated price book to `.xlsx` with clean column widths and formatting.

### 5. Role-Based Login: Owner vs. Worker Access
- **👔 Owner Dashboard (PIN Protected)**:
  - Full access to dealer purchase cost (NDP), supplier cost hikes, net profit amounts (₹ and %), pricing formulas, PDF upload, and backups.
  - Default Owner PIN is **`1234`** (customizable in Pricing Settings tab).
- **👷‍♂️ Worker / Counter Staff Mode**:
  - Strictly hides dealer purchase costs (NDP) and profit margins.
  - Workers have zero editing or PDF upload permissions.
  - Workers can look up parts, view MRP, view customer selling rates (with/without GST), see regularly sold fast-movers, and generate walk-in quote slips.

### 6. Regularly Sold (Fast-Moving) Parts Selection & Pricing
- **1-Click Star Toggle**: Mark any part as **Regularly Sold** (⭐) directly in the catalog.
- **Dedicated Filter**: Click `⭐ Regularly Sold` to filter the catalog down to only the store's active fast-movers.
- **Set Price for Regularly Sold Only**:
  - Set custom profit margins specifically for fast-moving items (e.g. MRP + 10% or Cost + 15%) without altering the rest of the 6,000 slow-moving items.
  - Bulk select items to add or remove from the fast-moving list.

### 7. Print Selected Rate List & Regular Items Separately
- **🖨️ Print Regularly Sold Rate Sheet**:
  - Click **"Print Regular Items"** in the toolbar to generate a ready-to-print A4 price sheet of all your active fast-moving parts.
  - Great for keeping a laminated copy on the shop counter or workshop desk!
- **🖨️ Print Selected Items Rate List**:
  - Select any 5, 10, or 20 items using checkboxes and click **"Print Selected Rate Sheet"** in the bottom action bar.
- **Privacy Guaranteed**:
  - Customer rate sheets hide internal dealer purchase costs (NDP) and profit margins by default (Owner has a toggle to include them if printing internal audit sheets).
  - Also includes a 1-click **"Export Excel"** button for that exact printed subset.

---

## 📁 Project Directory Structure
```
priceChart/
├── Launch-Desktop-App.bat      # Desktop launcher
├── Launch-Browser-Mode.bat     # Browser launcher
├── data/
│   ├── price_master_db.json    # Persistent catalog database
│   └── backups/                # Automatic snapshot backups
├── electron/
│   ├── main.cjs                # Electron window & dialogs
│   ├── preload.cjs             # IPC bridge
│   ├── pdfEngine.cjs           # PDF extractor & fuzzy matcher
│   ├── dataStore.cjs           # Pricing calculations & backups
│   └── server.cjs              # Local high-speed API & static server
├── src/
│   ├── components/             # React UI components
│   │   ├── PriceCatalog.jsx    # Virtualized / paginated catalog table
│   │   ├── PricingSettings.jsx # Profit % & calculation formula settings
│   │   ├── ItemPriceModal.jsx  # Single product override modal
│   │   ├── BulkPriceModal.jsx  # Multi-product bulk pricing modal
│   │   ├── UploadModal.jsx     # PDF upload & preview
│   │   ├── QuoteSlip.jsx       # Quick customer estimate slip
│   │   └── PriceHistory.jsx    # Audit trail & backup restore
│   ├── api.js                  # Frontend API client
│   ├── App.jsx                 # Main application shell
│   └── index.css               # Tailwind styling
├── dist/                       # Optimized production build
└── package.json
```
