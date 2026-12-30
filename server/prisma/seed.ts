import "dotenv/config";
import { prisma } from "../src/lib/prisma.js";
import { hashPassword } from "../src/lib/password.js";
import {
  ApprovalDecision,
  AssetCondition,
  AssetStatus,
  ItemType,
  MaintenanceCategory,
  MaintenanceStatus,
  MovementType,
  PurchaseOrderStatus,
  RequestPriority,
  RequestStatus,
  Role,
  TransactionType,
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
      key: "CURRENCY_CODE",
      value: "ETB",
      description: "Display currency for cost estimates and purchase orders.",
    },
    {
      key: "SHOW_DEMO_ACCOUNTS",
      value: "true",
      description: "Show demo account quick-fill buttons on Login screen.",
    },
    {
      key: "UNIVERSITY_NAME",
      value: " ",
      description: "Display name for university branding.",
    },
    {
      key: "UNIVERSITY_LOGO_URL",
      value: "",
      description: "Optional uploaded university logo URL.",
    },
  ];

  for (const s of defaultSettings) {
    await prisma.systemSetting.upsert({
      where: { key: s.key },
      update: {},
      create: s,
    });
  }

  // 2. 3 Colleges (with realistic budgets) & 2 Departments each
  const collegeDefs = [
    {
      code: "COHS",
      name: "College of Health & Medical Sciences",
      allocatedBudget: "500000.00",
      depts: [
        { code: "MW", name: "Midwifery" },
        { code: "IESO", name: "Integrated Emergency Surgery and Obstetrics" },
        { code: "PHAR", name: "Pharmacy" },
        { code: "MLR", name: "Medical Laboratory & Radiology" },
        { code: "PUBH", name: "Public Health" },
        { code: "SURG", name: "Surgery & Anesthesia" },
        { code: "NURS  ", name: "Nursing" },

      ],
    },
    {
      code: "COBSS",
      name: "College of Business and Social Studies",
      allocatedBudget: "450000.00",
      depts: [
        { code: "JCOM", name: "Journalism & Communication" },
        { code: "LAW", name: "Law" },
        { code: "LSCM", name: " Logistics & Supply Chain Management " },
        { code: "AFM", name: "Accounting & Finance Management " },
         

      ],
    },
    {
      code: "COE",
      name: "College of Engineering",
      allocatedBudget: "600000.00",
      depts: [
        { code: "MME ", name: "Metallurgical & Materials Engineering " },
        { code: "MVE", name: "Motor Vehicle Engineering " },
        { code: "PROD", name: "  Production Engineering" },
        { code: "ELEC", name: "Electronics Engineering" },
        { code: "EE ", name: " Electrical Engineering" },
        { code: "CSE ", name: "Computer Science & Engineering " },
        { code: "CHE ", name: " Chemical Engineering " },
        { code: "CIV ", name: "Civil Engineering " },
        { code: " ARM", name: " Armament Engineering " },
        { code: " AERO", name: "  Aerospace Engineering " },
      ],
    },
  ];

  const collegesByCode: Record<string, string> = {};
  const deptsByCode: Record<string, string> = {};

  for (const col of collegeDefs) {
   const colCode = col.code.trim();
    const colName = col.name.trim();
    const existingCol = await prisma.college.findFirst({
      where: { OR: [{ code: colCode }, { name: colName }] },
    });
    const savedCol = existingCol
      ? await prisma.college.update({
          where: { id: existingCol.id },
          data: { code: colCode, name: colName, allocatedBudget: col.allocatedBudget },
        })
      : await prisma.college.create({
          data: { code: colCode, name: colName, allocatedBudget: col.allocatedBudget },
        });
    collegesByCode[colCode] = savedCol.id;

   for (const dept of col.depts) {
      const deptCode = dept.code.trim();
      const deptName = dept.name.trim();

      const existingDept = await prisma.department.findFirst({
        where: {
          OR: [
            { code: deptCode },
            { collegeId: savedCol.id, name: deptName },
          ],
        },
      });

      const savedDept = existingDept
        ? await prisma.department.update({
            where: { id: existingDept.id },
            data: { code: deptCode, name: deptName, collegeId: savedCol.id },
          })
        : await prisma.department.create({
            data: { code: deptCode, name: deptName, collegeId: savedCol.id },
          });

      deptsByCode[deptCode] = savedDept.id;
    }
  }

  // 3. External Suppliers
  const suppliers = [
    {
      name: "Addis Scientific & Lab Supplies PLC",
      contactPerson: "Dawit Tesfaye",
      phone: "+251-11-555-0101",
      email: "sales@addisscientific.example",
      address: "Bole Sub-City, Woreda 03",
      cityRegion: "Addis Ababa (External)",
      isExternal: true,
    },
    {
      name: "Ethio Office & Tech Solutions",
      contactPerson: "Sara Mekonnen",
      phone: "+251-11-555-0202",
      email: "orders@ethioofficetech.example",
      address: "Kirkos Sub-City, Kazanchis",
      cityRegion: "Addis Ababa (External)",
      isExternal: true,
    },
  ];

  for (const sup of suppliers) {
    await prisma.supplier.upsert({
      where: { name: sup.name },
      update: { cityRegion: sup.cityRegion, isExternal: true },
      create: sup,
    });
  }

  const primarySupplier = await prisma.supplier.findUniqueOrThrow({
    where: { name: "Addis Scientific & Lab Supplies PLC" },
  });

  // 4. Demo Users for ALL 8 Roles
  const defaultPasswordHash = hashPassword("Inventory@2026");

  const userDefs = [
    { username: "admin", fullName: "System Administrator", jobTitle: "Inventory System Admin", role: Role.ADMIN, collegeId: null, departmentId: null, supplierId: null },
    { username: "storekeeper", fullName: "Central Store Keeper", jobTitle: "Chief Store Officer", role: Role.STORE_KEEPER, collegeId: null, departmentId: null, supplierId: null },
    { username: "procurement", fullName: "University Procurement Officer", jobTitle: "Senior Procurement Specialist", role: Role.PROCUREMENT, collegeId: null, departmentId: null, supplierId: null },
    { username: "univ_approver", fullName: "University Vice President Approver", jobTitle: "VP for Administration", role: Role.UNIVERSITY_APPROVER, collegeId: null, departmentId: null, supplierId: null },
    { username: "cci_approver", fullName: "Dean of Computing College", jobTitle: "College Dean", role: Role.COLLEGE_APPROVER, collegeId: collegesByCode["CCI"], departmentId: null, supplierId: null },
    { username: "cs_head", fullName: "Head of Computer Science", jobTitle: "Department Head", role: Role.DEPT_HEAD, collegeId: collegesByCode["CCI"], departmentId: deptsByCode["CS"], supplierId: null },
    { username: "staff_cs", fullName: "Abebe Bikila (CS Lecturer)", jobTitle: "Lecturer", role: Role.STAFF, collegeId: collegesByCode["CCI"], departmentId: deptsByCode["CS"], supplierId: null },
    { username: "supplier_lab", fullName: "Dawit Tesfaye (Addis Scientific)", jobTitle: "Vendor Account Manager", role: Role.SUPPLIER, collegeId: null, departmentId: null, supplierId: primarySupplier.id },
    
  ];

  const usersByUsername: Record<string, string> = {};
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
    usersByUsername[u.username] = saved.id;
  }

  const adminUserId = usersByUsername["admin"];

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

  // 6. Sample Items + Opening Ledger
  if ((await prisma.item.count()) === 0) {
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
        initialStock: 0, // Out of stock for realistic procurement demo
        estimatedUnitCost: "1200.00",
        categoryId: categoriesByName["Laboratory Consumables"],
      },
    ];

    for (const c of consumables) {
      const { initialStock, ...itemData } = c;
      const item = await prisma.item.create({
        data: { ...itemData, currentStock: initialStock },
      });
      if (initialStock > 0) {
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

    for (const a of [
      { assetTag: "UNI-LAP-0001", serialNumber: "DL5540-ET-9001" },
      { assetTag: "UNI-LAP-0002", serialNumber: "DL5540-ET-9002" },
    ]) {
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

  // 7. Realistic v3.0 Demo Data (Budgets, Requests, PO + Chat, Maintenance)
  if ((await prisma.budgetTransaction.count()) === 0) {
    let txnIdx = 1;
    for (const col of collegeDefs) {
      await prisma.budgetTransaction.create({
        data: {
          transactionNumber: `TXN-2026-${String(txnIdx++).padStart(4, "0")}`,
          type: TransactionType.ALLOCATION,
          amount: col.allocatedBudget,
          description: `Annual university budget allocation for ${col.code}`,
          collegeId: collegesByCode[col.code],
          createdById: adminUserId,
        },
      });
    }
  }

  if ((await prisma.request.count()) === 0) {
    const paper = await prisma.item.findUnique({ where: { sku: "CON-PAP-001" } });
    const ethanol = await prisma.item.findUnique({ where: { sku: "CON-CHM-003" } });

    if (paper && ethanol) {
      // Demo Request 1: Pending Dept Head approval (not broadcast outside CS dept)
      await prisma.request.create({
        data: {
          requestNumber: "REQ-2026-0001",
          purpose: "Final exam printing paper for CS courses",
          necessityJustification: "Required for upcoming semester final exams (450 students).",
          priority: RequestPriority.URGENT,
          status: RequestStatus.PENDING_DEPT_HEAD,
          fulfillmentRoute: "STORE_PAYMENT_DRIVER",
          totalEstimatedCost: "2250.00",
          requesterId: usersByUsername["staff_cs"],
          collegeId: collegesByCode["CCI"],
          departmentId: deptsByCode["CS"],
          lines: {
            create: {
              itemId: paper.id,
              quantityRequested: 5,
              estimatedUnitCost: paper.estimatedUnitCost,
            },
          },
          approvalSteps: {
            create: {
              level: "STAFF",
              decision: ApprovalDecision.SUBMITTED,
              actorId: usersByUsername["staff_cs"],
              comment: "Submitted for exam printing.",
            },
          },
        },
      });

      const fallbackCollegeId = collegesByCode["COE"] ?? Object.values(collegesByCode)[0];
      const fallbackDeptId =
        deptsByCode["CSE"] ??
        deptsByCode["CSE "] ??
        Object.values(deptsByCode)[0];

      // Demo Request 2: Out-of-stock item routed to Procurement with reminder agreement
      const procReq = await prisma.request.create({
        data: {
          requestNumber: "REQ-2026-0002",
          purpose: "Chemistry lab ethanol replenishment",
          necessityJustification: "Essential solvent for undergraduate organic lab.",
          priority: RequestPriority.NORMAL,
          status: RequestStatus.AWAITING_PROCUREMENT,
          fulfillmentRoute: "UNIVERSITY_PROCUREMENT",
          remindWhenAvailable: true,
          totalEstimatedCost: "12000.00",
          requesterId: usersByUsername["staff_cs"],
          collegeId: collegesByCode["CCI"],
          departmentId: deptsByCode["CS"],
          lines: {
            create: {
              itemId: ethanol.id,
              quantityRequested: 10,
              quantityProcured: 10,
              estimatedUnitCost: ethanol.estimatedUnitCost,
            },
          },
          approvalSteps: {
            create: [
              { level: "STAFF", decision: ApprovalDecision.SUBMITTED, actorId: usersByUsername["staff_cs"] },
              { level: "DEPT_HEAD", decision: ApprovalDecision.APPROVED, actorId: usersByUsername["cs_head"] },
              { level: "COLLEGE_APPROVER", decision: ApprovalDecision.APPROVED, actorId: usersByUsername["cci_approver"] },
              { level: "UNIVERSITY_APPROVER", decision: ApprovalDecision.APPROVED, actorId: usersByUsername["univ_approver"] },
            ],
          },
        },
        include: { lines: true },
      });

      // Demo PO + Supplier Chat + Supplier Budget Transaction
      if ((await prisma.purchaseOrder.count()) === 0) {
        const po = await prisma.purchaseOrder.create({
          data: {
            poNumber: "PO-2026-0001",
            status: PurchaseOrderStatus.ORDERED,
            totalCost: "12000.00",
            notes: "Deliver to Central Store Gate B",
            supplierId: primarySupplier.id,
            createdById: usersByUsername["procurement"],
            lines: {
              create: {
                itemId: ethanol.id,
                requestLineId: procReq.lines[0]?.id,
                quantityOrdered: 10,
                unitCost: "1200.00",
              },
            },
            messages: {
              create: [
                {
                  senderId: usersByUsername["procurement"],
                  message: "Please confirm availability and delivery date for 10x 1L Lab Ethanol.",
                },
                {
                  senderId: usersByUsername["supplier_lab"],
                  message: "Stock is packed in our Bole warehouse. Ready for delivery this Thursday.",
                },
              ],
            },
          },
        });

        await prisma.budgetTransaction.create({
          data: {
            transactionNumber: "TXN-2026-0004",
            type: TransactionType.PO_PAYMENT,
            amount: "12000.00",
            description: `Purchase Order ${po.poNumber} to ${primarySupplier.name}`,
            collegeId: collegesByCode["CCI"],
            supplierId: primarySupplier.id,
            purchaseOrderId: po.id,
            createdById: usersByUsername["procurement"],
          },
        });
      }
    }
  }

  // 8. Sample Maintenance Reception & Garage Records
  if ((await prisma.maintenanceRecord.count()) === 0) {
    const firstAsset = await prisma.asset.findFirst();
    await prisma.maintenanceRecord.create({
      data: {
        recordNumber: "MNT-2026-0001",
        category: MaintenanceCategory.GARAGE_MAINTENANCE,
        status: MaintenanceStatus.RECEIVED,
        vehicleOrUnitLabel: "University Bus #02 (Plate ET-3412)",
        odometerOrHours: "84,210 km",
        issueDescription: "Brake pad inspection and 85,000 km oil service",
        cost: "4500.00",
        performedByName: "University Central Garage",
        responsiblePersonId: usersByUsername["storekeeper"],
        responsiblePersonName: "Transport Coordinator",
        loggedById: usersByUsername["storekeeper"],
      },
    });

    if (firstAsset) {
      await prisma.maintenanceRecord.create({
        data: {
          recordNumber: "MNT-2026-0002",
          category: MaintenanceCategory.SERVICE_CARE,
          status: MaintenanceStatus.IN_REPAIR,
          itemId: firstAsset.itemId,
          assetId: firstAsset.id,
          issueDescription: "Keyboard backlight flicker & BIOS firmware update",
          cost: "850.00",
          performedByName: "ICT Hardware Workshop",
          responsiblePersonId: usersByUsername["staff_cs"],
          responsiblePersonName: "Abebe Bikila",
          loggedById: usersByUsername["storekeeper"],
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