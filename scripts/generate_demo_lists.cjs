const fs = require('fs');
const path = require('path');
const XLSX = require('xlsx');
const PDFDocument = require('pdfkit');

const DEMO_DIR = path.join(__dirname, '..', 'demo_lists');
if (!fs.existsSync(DEMO_DIR)) {
  fs.mkdirSync(DEMO_DIR, { recursive: true });
}

// Also optionally save a copy to User Downloads if accessible
const DOWNLOADS_DIR = 'C:\\Users\\MANAV\\Downloads';

// Helper to save Excel
function saveExcel(filename, sheetName, rows) {
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const fullPath = path.join(DEMO_DIR, filename);
  XLSX.writeFile(wb, fullPath);
  console.log(`Saved Excel: ${fullPath}`);
  
  if (fs.existsSync(DOWNLOADS_DIR)) {
    try {
      XLSX.writeFile(wb, path.join(DOWNLOADS_DIR, filename));
    } catch (e) {}
  }
}

// Helper to save CSV
function saveCsv(filename, rows) {
  const content = rows.map(r => r.map(c => {
    const s = String(c);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  }).join(',')).join('\r\n');
  
  const fullPath = path.join(DEMO_DIR, filename);
  fs.writeFileSync(fullPath, content, 'utf8');
  console.log(`Saved CSV: ${fullPath}`);

  if (fs.existsSync(DOWNLOADS_DIR)) {
    try {
      fs.writeFileSync(path.join(DOWNLOADS_DIR, filename), content, 'utf8');
    } catch (e) {}
  }
}

// Helper to save PDF
function savePdf(filename, title, headers, items) {
  return new Promise((resolve, reject) => {
    const fullPath = path.join(DEMO_DIR, filename);
    const doc = new PDFDocument({ margin: 30, size: 'A4' });
    const writeStream = fs.createWriteStream(fullPath);
    doc.pipe(writeStream);

    // Title
    doc.fontSize(14).font('Helvetica-Bold').text(title, { align: 'center' });
    doc.fontSize(8).font('Helvetica').text('Automotive & Tractor Spare Parts Price Master List', { align: 'center' });
    doc.moveDown(0.8);

    // Header line
    doc.fontSize(8).font('Helvetica-Bold').text(headers.join('   '));
    doc.moveDown(0.3);

    // Items
    doc.font('Helvetica').fontSize(7.5);
    items.forEach(item => {
      doc.text(item.join('   '));
    });

    doc.end();

    writeStream.on('finish', () => {
      console.log(`Saved PDF: ${fullPath}`);
      if (fs.existsSync(DOWNLOADS_DIR)) {
        try {
          fs.copyFileSync(fullPath, path.join(DOWNLOADS_DIR, filename));
        } catch (e) {}
      }
      resolve();
    });

    writeStream.on('error', reject);
  });
}

async function generateAllDemoLists() {
  console.log('Generating realistic demo price lists for testing...\n');

  // =========================================================================
  // DEMO 1: 2027 Price Revision (New parts, Price changes, Unchanged parts)
  // =========================================================================
  const demo1Headers = ['Part Code', 'Description', 'HSN', 'GST%', 'NDP', 'MRP', 'Currency'];
  const demo1Items = [
    // 1. Price increased (was ₹20,040 / ₹26,302)
    ['A50051800R', 'LH FRONT SUPPORT ASSEMBLY', '84329090', '5%', '21,500.00', '28,200.00', 'INR'],
    // 2. Unchanged existing item
    ['A50052380R', 'RH DISC COULTER SUPP. ASSEMBLY', '84329090', '5%', '7,366.00', '9,668.00', 'INR'],
    // 3. Price increased (was ₹5,500)
    ['A50052390R', 'DISC HUB BEARING ASSEMBLY', '84329090', '5%', '6,200.00', '8,150.00', 'INR'],
    // 4. ✨ Brand new part 1
    ['MTR-9001-CLUTCH', 'HEAVY DUTY CERAMIC CLUTCH DISC', '84329090', '18%', '4,200.00', '5,950.00', 'INR'],
    // 5. ✨ Brand new part 2
    ['MTR-9002-BRAKE-PAD', 'METALLIC BRAKE LINING KIT (PAIR)', '84329090', '18%', '1,850.00', '2,600.00', 'INR'],
    // 6. ✨ Brand new part 3
    ['MTR-9003-SEAL-KIT', 'HYDRAULIC RAM CYLINDER SEAL KIT', '84329090', '18%', '950.00', '1,400.00', 'INR'],
    // 7. ✨ Brand new part 4
    ['MTR-9004-BEARING', 'TAPER ROLLER BEARING 30207 HD', '84822000', '18%', '680.00', '980.00', 'INR'],
    // 8. ✨ Brand new part 5
    ['MTR-9005-PIN-BUSH', 'STEERING KNUCKLE PIN & BUSH SET', '84329090', '5%', '3,100.00', '4,350.00', 'INR'],
    // 9. ✨ Brand new part 6
    ['MTR-9006-FILTER-OIL', 'SPIN-ON ENGINE LUBRICATING OIL FILTER', '84212300', '18%', '340.00', '490.00', 'INR'],
    // 10. ✨ Brand new part 7
    ['MTR-9007-GASKET-HEAD', 'CYLINDER HEAD GASKET MULTILAYER STEEL', '84841000', '18%', '1,250.00', '1,800.00', 'INR']
  ];

  const demo1Rows = [demo1Headers, ...demo1Items];
  saveExcel('Demo1_Supplier_New_Revision_2027.xlsx', 'MG_India_2027', demo1Rows);
  saveCsv('Demo1_Supplier_New_Revision_2027.csv', demo1Rows);
  await savePdf(
    'Demo1_Supplier_New_Revision_2027.pdf',
    'MG INDIA SPARE PARTS PRICE LIST 2027 REVISION',
    demo1Headers,
    demo1Items
  );

  // =========================================================================
  // DEMO 2: Vendor B with Custom Column Headers & Reversed MRP before NDP
  // =========================================================================
  const demo2Headers = ['Item Code', 'Material Description', 'Retail Price (MRP)', 'Purchase Price (NDP)', 'Tax Rate', 'HSN Code'];
  const demo2Items = [
    ['BOSCH-INJ-01', 'CRDI FUEL INJECTOR NOZZLE', '14,500.00', '11,200.00', '18%', '84099941'],
    ['BOSCH-PUMP-02', 'HIGH PRESSURE COMMON RAIL FUEL PUMP', '38,000.00', '29,500.00', '18%', '84133020'],
    ['BOSCH-GLOW-03', 'CERAMIC DIESEL ENGINE GLOW PLUG 12V', '950.00', '680.00', '18%', '85118000'],
    ['BOSCH-ALT-04', 'HEAVY VEHICLE ALTERNATOR 24V 90A', '18,200.00', '13,900.00', '18%', '85115000'],
    ['BOSCH-START-05', 'STARTER MOTOR 12V 2.8KW', '16,800.00', '12,600.00', '18%', '85111000'],
    ['BOSCH-SENSOR-06', 'RAIL PRESSURE SENSOR OEM', '4,800.00', '3,400.00', '18%', '90318000']
  ];

  const demo2Rows = [demo2Headers, ...demo2Items];
  saveExcel('Demo2_Supplier_Reversed_Columns_Custom_Headers.xlsx', 'Bosch_Automotive', demo2Rows);
  saveCsv('Demo2_Supplier_Reversed_Columns_Custom_Headers.csv', demo2Rows);
  await savePdf(
    'Demo2_Supplier_Reversed_Columns_Custom_Headers.pdf',
    'BOSCH AUTOMOTIVE AFTERMARKET PRICE LIST',
    demo2Headers,
    demo2Items
  );

  // =========================================================================
  // DEMO 3: Missing HSN and Missing GST Columns (Tests fallback studio)
  // =========================================================================
  const demo3Headers = ['Part Number', 'Item Description', 'Cost (NDP)', 'Selling MRP'];
  const demo3Items = [
    ['TRAC-LINK-01', 'TOP LINK ASSEMBLY CAT-2 ADJUSTABLE', '2,400.00', '3,250.00'],
    ['TRAC-PIN-02', 'LOWER LINK CLEVIS PIN 28MM', '320.00', '480.00'],
    ['TRAC-BLADE-03', 'ROTAVATOR BORON STEEL L-BLADE (PACK OF 6)', '1,950.00', '2,750.00'],
    ['TRAC-SHAFT-04', 'PTO DRIVE SHAFT WITH SHEAR BOLT', '5,800.00', '7,900.00'],
    ['TRAC-JACK-05', 'HYDRAULIC BOTTLE JACK 5 TON', '1,650.00', '2,300.00'],
    ['TRAC-TYRE-VALVE', 'TRACTOR AIR-WATER TUBE VALVE ASSEMBLY', '180.00', '260.00']
  ];

  const demo3Rows = [demo3Headers, ...demo3Items];
  saveExcel('Demo3_Missing_HSN_and_GST_Slabs.xlsx', 'Agri_Implements', demo3Rows);
  saveCsv('Demo3_Missing_HSN_and_GST_Slabs.csv', demo3Rows);
  await savePdf(
    'Demo3_Missing_HSN_and_GST_Slabs.pdf',
    'TRACTOR IMPLEMENTS SPARE PARTS (SIMPLE LIST)',
    demo3Headers,
    demo3Items
  );

  // =========================================================================
  // DEMO 4: Part Number Supersessions / Revisions
  // =========================================================================
  const demo4Headers = ['Part Code', 'Description', 'HSN', 'GST%', 'NDP', 'MRP', 'Currency'];
  const demo4Items = [
    // Upgraded revision of A50051800R
    ['A50051800R-V2', 'LH FRONT SUPPORT ASSEMBLY (UPGRADED VERSION)', '84329090', '5%', '21,500.00', '28,200.00', 'INR'],
    // Upgraded revision of A50052380R
    ['A50052380R-V2', 'RH DISC COULTER SUPP. ASSY (REVISED BEARING)', '84329090', '5%', '7,950.00', '10,400.00', 'INR'],
    // New Clutch replacing OLD-CLUTCH-01
    ['MTR-CLUTCH-2027', 'HEAVY DUTY CERAMIC CLUTCH DISC NEW SPEC', '84329090', '18%', '4,400.00', '6,200.00', 'INR']
  ];

  const demo4Rows = [demo4Headers, ...demo4Items];
  saveExcel('Demo4_Part_Number_Supersessions.xlsx', 'Supersessions', demo4Rows);
  saveCsv('Demo4_Part_Number_Supersessions.csv', demo4Rows);
  await savePdf(
    'Demo4_Part_Number_Supersessions.pdf',
    'PART NUMBER REVISION & REPLACEMENT PRICE LIST',
    demo4Headers,
    demo4Items
  );

  console.log('\nAll demo price lists successfully generated!');
}

generateAllDemoLists().catch(console.error);
