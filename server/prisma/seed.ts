import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";
import { hashPassword } from "../src/lib/password.js";
import {
  AssetCondition,
  AssetStatus,
  ItemType,
  MovementType,
  Role,
} from "../src/generated/prisma/client.js";

async function main() {
  console.log("Seeding University Inventory Database...");

  // 1. System Settings
  const defaultSettings = [
    {
      key: "SMALL_REQUEST_MAX_COST",
      value: "5000",
      description: "Max estimated cost for small consumable requests to skip College & University approval.",
    },
    {
      key: "AUTO_LOGOUT_MINUTES",
      value: "15",
      description: "Inactivity auto-logout duration on shared PC.",
    },
    {
      key: "UNIVERSITY_NAME",
      value: "University Inventory System",
      description: "Name of the university using the inventory system.",
    },
    {
      key: "UNIVERSITY_LOGO_URL",
      value: "https://d7umqicpi7263.cloudfront.net/img/product/f0500b82-2551-4584-9f55-ec8b9348084d.png",
      description: "URL of the university logo for display in the inventory system.",
    },
    {
      key: "CURRENCY_CODE",
      value: "ETB",
      description: "Display currency for cost estimates and purchase orders.",
    },
    {
      key: "SHOW_DEMO_ACCOUNTS",
      value: "true",
      description: "Show demo account quick-fill buttons on Login screen.",
    },
  ];

  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  // 2. 3 Colleges & 2 Departments each
  const collegeDefs = [
    {
      code: "CCI",
      name: "College of Computing & Informatics",
      depts: [
        { code: "CS", name: "Computer Science" },
        { code: "IS", name: "Information Systems" },
      ],
    },
    {
      code: "CNCS",
      name: "College of Natural & Computational Sciences",
      depts: [
        { code: "CHEM", name: "Chemistry" },
        { code: "PHYS", name: "Physics" },
      ],
    },
    {
      code: "CET",
      name: "College of Engineering & Technology",
      depts: [
        { code: "ECE", name: "Electrical & Computer Engineering" },
        { code: "ME", name: "Mechanical Engineering" },
      ],
    },
  ];

  const collegesByCode: Record<string, string> = {};
  const deptsByCode: Record<string, string> = {};

  for (const col of collegeDefs) {
    const savedCol = await prisma.college.upsert({
      where: { code: col.code },
      update: {},
      create: { code: col.code, name: col.name },
    });
    collegesByCode[col.code] = savedCol.id;

    for (const dept of col.depts) {
      const savedDept = await prisma.department.upsert({
        where: { code: dept.code },
        update: {},
        create: {
          code: dept.code,
          name: dept.name,
          collegeId: savedCol.id,
        },
      });
      deptsByCode[dept.code] = savedDept.id;
    }
  }

  // 3. Suppliers (created before users so SUPPLIER user can link to one)
  const suppliers = [
    {
      name: "Addis Scientific & Lab Supplies PLC",
      contactPerson: "Dawit Tesfaye",
      phone: "+251-11-555-0101",
      email: "sales@addisscientific.example",
      address: "Bole Sub-City, Addis Ababa",
    },
    {
      name: "Ethio Office & Tech Solutions",
      contactPerson: "Sara Mekonnen",
      phone: "+251-11-555-0202",
      email: "orders@ethioofficetech.example",
      address: "Kirkos Sub-City, Addis Ababa",
    },
  ];

  for (const sup of suppliers) {
    await prisma.supplier.upsert({
      where: { name: sup.name },
      update: {},
      create: sup,
    });
  }

  const primarySupplier = await prisma.supplier.findUniqueOrThrow({
    where: { name: "Addis Scientific & Lab Supplies PLC" },
  });

  // 4. Demo Users for ALL 8 Roles (including SUPPLIER)
  const defaultPasswordHash = hashPassword("Inventory@2026");

  const userDefs = [
    {
      username: "admin",
      fullName: "System Administrator",
      role: Role.ADMIN,
      collegeId: null,
      departmentId: null,
      supplierId: null,
    },
    {
      username: "storekeeper",
      fullName: "Central Store Keeper",
      role: Role.STORE_KEEPER,
      collegeId: null,
      departmentId: null,
      supplierId: null,
    },
    {
      username: "procurement",
      fullName: "University Procurement Officer",
      role: Role.PROCUREMENT,
      collegeId: null,
      departmentId: null,
      supplierId: null,
    },
    {
      username: "univ_approver",
      fullName: "University Vice President Approver",
      role: Role.UNIVERSITY_APPROVER,
      collegeId: null,
      departmentId: null,
      supplierId: null,
    },
    {
      username: "cci_approver",
      fullName: "Dean of Computing College",
      role: Role.COLLEGE_APPROVER,
      collegeId: collegesByCode["CCI"],
      departmentId: null,
      supplierId: null,
    },
    {
      username: "cs_head",
      fullName: "Head of Computer Science",
      role: Role.DEPT_HEAD,
      collegeId: collegesByCode["CCI"],
      departmentId: deptsByCode["CS"],
      supplierId: null,
    },
    {
      username: "staff_cs",
      fullName: "Abebe Bikila (CS Lecturer)",
      role: Role.STAFF,
      collegeId: collegesByCode["CCI"],
      departmentId: deptsByCode["CS"],
      supplierId: null,
    },
    {
      username: "supplier_lab",
      fullName: "Dawit Tesfaye (Addis Scientific)",
      role: Role.SUPPLIER,
      collegeId: null,
      departmentId: null,
      supplierId: primarySupplier.id,
    },
  ];

  let adminUserId = "";
  for (const u of userDefs) {
    const saved = await prisma.user.upsert({
      where: { username: u.username },
      update: { isDemoAccount: true, supplierId: u.supplierId },
      create: {
        ...u,
        isDemoAccount: true,
        passwordHash: defaultPasswordHash,
      },
    });
    if (u.username === "admin") adminUserId = saved.id;
  }

  // 5. Categories
  const categoryNames = [
    "Office Stationery",
    "Laboratory Consumables",
    "Computing & IT Assets",
    "Laboratory Equipment",
  ];
  const categoriesByName: Record<string, string> = {};
  for (const name of categoryNames) {
    const cat = await prisma.category.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    categoriesByName[name] = cat.id;
  }

  // 6. Sample Items + Initial Double-Entry Ledger Stock
  const existingItems = await prisma.item.count();
  if (existingItems === 0) {
    const consumables = [
      {
        sku: "CON-PAP-001",
        name: "A4 Printing Paper (80gsm)",
        type: ItemType.CONSUMABLE,
        unit: "ream",
        storageLocation: "Central Store - Rack A1",
        reorderLevel: 15,
        initialStock: 40,
        estimatedUnitCost: "450.00",
        categoryId: categoriesByName["Office Stationery"],
      },
      {
        sku: "CON-MRK-002",
        name: "Whiteboard Markers (Pack of 12)",
        type: ItemType.CONSUMABLE,
        unit: "pack",
        storageLocation: "Central Store - Rack A2",
        reorderLevel: 10,
        initialStock: 8,
        estimatedUnitCost: "320.00",
        categoryId: categoriesByName["Office Stationery"],
      },
      {
        sku: "CON-CHM-003",
        name: "Ethanol 99% Lab Grade (1L)",
        type: ItemType.CONSUMABLE,
        unit: "bottle",
        storageLocation: "Central Store - Chemical Cabinet B1",
        reorderLevel: 5,
        initialStock: 12,
        estimatedUnitCost: "1200.00",
        categoryId: categoriesByName["Laboratory Consumables"],
      },
    ];

    for (const c of consumables) {
      const { initialStock, ...itemData } = c;
      const item = await prisma.item.create({
        data: { ...itemData, currentStock: initialStock },
      });
      await prisma.stockMovement.create({
        data: {
          itemId: item.id,
          type: MovementType.IN,
          quantityDelta: initialStock,
          balanceAfter: initialStock,
          reason: "Initial opening inventory balance",
          performedById: adminUserId,
        },
      });
    }

    const laptopItem = await prisma.item.create({
      data: {
        sku: "AST-LAP-001",
        name: "Dell Latitude 5540 Laptop",
        type: ItemType.ASSET,
        unit: "unit",
        storageLocation: "Central Store - Secure Vault C1",
        reorderLevel: 2,
        currentStock: 2,
        estimatedUnitCost: "65000.00",
        categoryId: categoriesByName["Computing & IT Assets"],
      },
    });

    const laptopAssets = [
      { assetTag: "UNI-LAP-0001", serialNumber: "DL5540-ET-9001" },
      { assetTag: "UNI-LAP-0002", serialNumber: "DL5540-ET-9002" },
    ];

    for (const a of laptopAssets) {
      const asset = await prisma.asset.create({
        data: {
          ...a,
          itemId: laptopItem.id,
          condition: AssetCondition.NEW,
          status: AssetStatus.AVAILABLE,
        },
      });
      await prisma.stockMovement.create({
        data: {
          itemId: laptopItem.id,
          assetId: asset.id,
          type: MovementType.IN,
          quantityDelta: 1,
          balanceAfter: 2,
          reason: `Initial asset registration (${a.assetTag})`,
          performedById: adminUserId,
        },
      });
    }
  }

  console.log("Seed complete! Default password for all demo users: Inventory@2026");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });