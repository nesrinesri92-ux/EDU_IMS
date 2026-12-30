import "dotenv/config";
import { ItemType, MovementType } from "../src/generated/prisma/client.js";
import { prisma } from "../src/lib/prisma.js";

const REALISTIC_CATEGORIES = [
  { name: "Uniforms, Gowns & Apparel", description: "Staff uniforms, academic gowns, lab coats, scrubs" },
  { name: "Footwear & Safety Gear", description: "Duty boots, workshop safety shoes, helmets" },
  { name: "Medical & Clinical Supplies", description: "Hospital and CoHS clinical instruments & consumables" },
  { name: "Engineering & Workshop Equipment", description: "CoE electronics, civil, and workshop tools" },
  { name: "IT & Computing", description: "Laptops, networking, toner, smart boards" },
  { name: "Office Stationery", description: "Paper, markers, notebooks, general supplies" },
  { name: "Furniture & Facilities", description: "Office chairs, desks, hall equipment" },
];

const REALISTIC_ITEMS = [
  // === UNIFORMS, GOWNS & APPAREL (isApparel = true) ===
  {
    sku: "APP-UNI-001",
    name: "University Staff Uniform Suit",
    type: ItemType.CONSUMABLE,
    unit: "set",
    storageLocation: "Apparel Store - Rack U1",
    reorderLevel: 10,
    openingStock: 45,
    estimatedUnitCost: "3200.00",
    category: "Uniforms, Gowns & Apparel",
    isApparel: true,
    sizeOptions: "S, M, L, XL, XXL",
    color: "Navy Blue",
    brandOrMaterial: "Wool-Polyester Blend",
    specifications: "2-piece formal jacket & trousers with EDU chest emblem slot.",
  },
  {
    sku: "APP-GWN-002",
    name: "Academic Graduation & Ceremonial Gown",
    type: ItemType.CONSUMABLE,
    unit: "piece",
    storageLocation: "Apparel Store - Rack G1",
    reorderLevel: 15,
    openingStock: 60,
    estimatedUnitCost: "1850.00",
    category: "Uniforms, Gowns & Apparel",
    isApparel: true,
    sizeOptions: "S, M, L, XL, XXL",
    color: "Black & Gold Trim",
    brandOrMaterial: "Heavy Matte Polyester",
    specifications: "Includes matching mortarboard cap and gold tassel for staff/graduates.",
  },
  {
    sku: "APP-LBC-003",
    name: "White Laboratory & Medical Coat",
    type: ItemType.CONSUMABLE,
    unit: "piece",
    storageLocation: "Apparel Store - Rack L2",
    reorderLevel: 20,
    openingStock: 80,
    estimatedUnitCost: "950.00",
    category: "Uniforms, Gowns & Apparel",
    isApparel: true,
    sizeOptions: "S, M, L, XL, XXL",
    color: "White",
    brandOrMaterial: "100% Cotton Twill (240gsm)",
    specifications: "Long-sleeve chemical-resistant coat with 3 pockets for CoE & CoHS labs.",
  },
  {
    sku: "APP-SCR-004",
    name: "Hospital Clinical Scrubs Set",
    type: ItemType.CONSUMABLE,
    unit: "set",
    storageLocation: "Apparel Store - Rack M1",
    reorderLevel: 15,
    openingStock: 50,
    estimatedUnitCost: "1100.00",
    category: "Uniforms, Gowns & Apparel",
    isApparel: true,
    sizeOptions: "XS, S, M, L, XL, XXL",
    color: "Teal / Navy Blue",
    brandOrMaterial: "Breathable Cotton-Polyester",
    specifications: "Washable V-neck top & drawstring trousers for Medicine, Nursing & Midwifery.",
  },

  // === FOOTWEAR & SAFETY GEAR (isApparel = true) ===
  {
    sku: "FTW-BOT-001",
    name: "Duty & Security Leather Boots",
    type: ItemType.CONSUMABLE,
    unit: "pair",
    storageLocation: "Footwear Bay - B1",
    reorderLevel: 10,
    openingStock: 35,
    estimatedUnitCost: "2900.00",
    category: "Footwear & Safety Gear",
    isApparel: true,
    sizeOptions: "38, 39, 40, 41, 42, 43, 44, 45",
    color: "Black",
    brandOrMaterial: "Full-Grain Genuine Leather",
    specifications: "Ankle-high, oil-resistant rubber sole, padded collar.",
  },
  {
    sku: "FTW-SAF-002",
    name: "Engineering Workshop Safety Shoes",
    type: ItemType.CONSUMABLE,
    unit: "pair",
    storageLocation: "Footwear Bay - B2",
    reorderLevel: 12,
    openingStock: 40,
    estimatedUnitCost: "2400.00",
    category: "Footwear & Safety Gear",
    isApparel: true,
    sizeOptions: "38, 39, 40, 41, 42, 43, 44, 45",
    color: "Black / Yellow Stitch",
    brandOrMaterial: "Suede Leather + Steel Toe",
    specifications: "Anti-slip, puncture-resistant midsole for MME, MVE, PRE, CIV workshops.",
  },
  {
    sku: "SFT-HLM-003",
    name: "Industrial Safety Helmet (Hard Hat)",
    type: ItemType.CONSUMABLE,
    unit: "piece",
    storageLocation: "Safety Bay - S1",
    reorderLevel: 15,
    openingStock: 55,
    estimatedUnitCost: "420.00",
    category: "Footwear & Safety Gear",
    isApparel: true,
    sizeOptions: "Adjustable (53–62 cm)",
    color: "Yellow / White",
    brandOrMaterial: "High-Density ABS",
    specifications: "6-point ratchet suspension, EN397 compliant.",
  },

  // === MEDICAL & CLINICAL (CoHS) ===
  {
    sku: "MED-BPM-001",
    name: "Digital Blood Pressure Monitor",
    type: ItemType.ASSET,
    unit: "unit",
    storageLocation: "Medical Store - M2",
    reorderLevel: 4,
    openingStock: 0,
    estimatedUnitCost: "4800.00",
    category: "Medical & Clinical Supplies",
    isApparel: false,
    color: "White",
    brandOrMaterial: "Omron-Grade Clinical Digital",
    specifications: "Upper-arm cuff (22–42cm), LCD memory, AC adapter & battery.",
  },
  {
    sku: "MED-STT-002",
    name: "Cardiology Dual-Head Stethoscope",
    type: ItemType.CONSUMABLE,
    unit: "piece",
    storageLocation: "Medical Store - M2",
    reorderLevel: 8,
    openingStock: 25,
    estimatedUnitCost: "3600.00",
    category: "Medical & Clinical Supplies",
    isApparel: false,
    color: "Black / Burgundy",
    brandOrMaterial: "Stainless Steel Chestpiece",
    specifications: "High-acoustic sensitivity for MED, NUR, IESO & MID departments.",
  },
  {
    sku: "MED-GLV-003",
    name: "Nitrile Examination Gloves (Box of 100)",
    type: ItemType.CONSUMABLE,
    unit: "box",
    storageLocation: "Medical Store - M3",
    reorderLevel: 25,
    openingStock: 100,
    estimatedUnitCost: "520.00",
    category: "Medical & Clinical Supplies",
    isApparel: true,
    sizeOptions: "S, M, L, XL",
    color: "Blue",
    brandOrMaterial: "Powder-Free Nitrile",
    specifications: "Latex-free medical grade disposable gloves.",
  },

  // === ENGINEERING & WORKSHOP (CoE) ===
  {
    sku: "ENG-OSC-001",
    name: "Digital Storage Oscilloscope (100MHz)",
    type: ItemType.ASSET,
    unit: "unit",
    storageLocation: "Engineering Vault - E1",
    reorderLevel: 2,
    openingStock: 0,
    estimatedUnitCost: "38000.00",
    category: "Engineering & Workshop Equipment",
    isApparel: false,
    brandOrMaterial: "Dual-Channel 1GSa/s",
    specifications: "7-inch color display, USB data logging, 2 probes included.",
  },
  {
    sku: "ENG-ARD-002",
    name: "Arduino & Sensor Lab Starter Kit",
    type: ItemType.CONSUMABLE,
    unit: "kit",
    storageLocation: "Engineering Store - E2",
    reorderLevel: 10,
    openingStock: 30,
    estimatedUnitCost: "2100.00",
    category: "Engineering & Workshop Equipment",
    isApparel: false,
    specifications: "UNO board, breadboard, jumper wires, ultrasonic/temp sensors for CSE & ELE.",
  },
  {
    sku: "ENG-TRP-003",
    name: "Aluminum Surveying Tripod",
    type: ItemType.ASSET,
    unit: "unit",
    storageLocation: "Engineering Vault - E3",
    reorderLevel: 3,
    openingStock: 0,
    estimatedUnitCost: "7500.00",
    category: "Engineering & Workshop Equipment",
    isApparel: false,
    color: "Yellow / Silver",
    brandOrMaterial: "Heavy-Duty Aluminum",
    specifications: "5/8-inch thread for Total Station & Theodolite (CIV Dept).",
  },

  // === IT, OFFICE & FURNITURE ===
  {
    sku: "IT-TNR-001",
    name: "LaserJet Black Toner Cartridge (85A/26A)",
    type: ItemType.CONSUMABLE,
    unit: "cartridge",
    storageLocation: "IT Store - Shelf T1",
    reorderLevel: 12,
    openingStock: 32,
    estimatedUnitCost: "3400.00",
    category: "IT & Computing",
    isApparel: false,
    color: "Black",
    specifications: "High-yield ~3,100 pages for department & college printers.",
  },
  {
    sku: "OFF-NTB-001",
    name: "Student Lecture Notebooks (Pack of 50)",
    type: ItemType.CONSUMABLE,
    unit: "pack",
    storageLocation: "Central Store - Rack A4",
    reorderLevel: 10,
    openingStock: 40,
    estimatedUnitCost: "2250.00",
    category: "Office Stationery",
    isApparel: false,
    specifications: "100-page A5 ruled exercise books for distribution to students.",
  },
  {
    sku: "FUR-CHR-001",
    name: "Ergonomic Mesh Office Chair",
    type: ItemType.ASSET,
    unit: "unit",
    storageLocation: "Furniture Store - Bay F1",
    reorderLevel: 5,
    openingStock: 0,
    estimatedUnitCost: "9800.00",
    category: "Furniture & Facilities",
    isApparel: false,
    color: "Black",
    brandOrMaterial: "Breathable Mesh + Steel Base",
    specifications: "Adjustable lumbar support, armrests & swivel casters for offices.",
  },
];

async function main() {
  console.log("Seeding realistic EDU University items (Uniforms, Gowns, Shoes, Medical, Engineering)...");

  const admin = await prisma.user.findFirst({ where: { username: "admin" } });
  const catMap = new Map<string, string>();

  for (const cat of REALISTIC_CATEGORIES) {
    const saved = await prisma.category.upsert({
      where: { name: cat.name },
      update: { description: cat.description },
      create: cat,
    });
    catMap.set(cat.name, saved.id);
  }

  for (const def of REALISTIC_ITEMS) {
    const { category, openingStock, ...rest } = def;
    const categoryId = catMap.get(category)!;
    const existing = await prisma.item.findUnique({ where: { sku: rest.sku } });

    if (existing) {
      await prisma.item.update({
        where: { id: existing.id },
        data: {
          isApparel: rest.isApparel,
          sizeOptions: rest.sizeOptions ?? null,
          color: rest.color ?? null,
          brandOrMaterial: rest.brandOrMaterial ?? null,
          specifications: rest.specifications ?? null,
        },
      });
    } else {
      const created = await prisma.item.create({
        data: {
          ...rest,
          categoryId,
          currentStock: openingStock,
        },
      });
      if (openingStock > 0 && admin) {
        await prisma.stockMovement.create({
          data: {
            itemId: created.id,
            type: MovementType.IN,
            quantityDelta: openingStock,
            balanceAfter: openingStock,
            reason: "Opening EDU catalogue stock",
            performedById: admin.id,
          },
        });
      }
    }
  }

  console.log(`Done! ${REALISTIC_ITEMS.length} realistic EDU items are ready.`);
}

main()
  .catch((err) => {
    console.error("Item seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });