
# EDU Inventory and Procurement Management System

An enterprise-grade, offline-capable **Inventory, Requisition, Budget Control & Pay-On-Delivery Procurement System** built for **Ethiopian Defence University (EDU)**.

---

## Tech Stack & Architecture
- **Frontend:** React 19 + TypeScript + Vite (`client/`) with custom Defence UI Theme (`#0D1B2A` / `#1A73E8`), pure SVG analytics charts, Code-39 barcode labels, and Spring-Pop modals.
- **Backend:** Node.js + Express + TypeScript (`server/`) with modular Services, Zod validation, `scrypt` password hashing, `HttpOnly` JWT cookies, 5-attempt lockout, 15-minute inactivity auto-logout, and immutable audit logging.
- **Database:** PostgreSQL + Prisma 7 (`@prisma/adapter-pg`) with double-entry `StockMovement` ledger and `BudgetTransaction` ledger.
- **Testing:** Vitest unit & workflow suite (`23` automated tests).

---

## Demo Accounts & Credentials

> **Default Password for ALL Demo Accounts:** `Inventory@2026`
> *(You can change your password anytime under **My Profile → Password & Account Security**.)*

| Username | Password | Role | Scope / Access | Main Responsibilities |
| :--- | :--- | :--- | :--- | :--- |
| `admin` | `Inventory@2026` | `ADMIN` | University-wide (System Admin) | Manage users, colleges/depts, branding, audit logs, backups; approve purchase requests & Finance transfers. |
| `staff_cs` | `Inventory@2026` | `STAFF` | CCI / Computer Science | Submit requests, edit returned requests, track status, confirm physical receipt of items. |
| `cs_head` | `Inventory@2026` | `DEPT_HEAD` | CCI / Computer Science ONLY | Approve/return/reject CS department requests (strictly isolated from other departments). |
| `cci_approver` | `Inventory@2026` | `COLLEGE_APPROVER` | College of Computing & Informatics | Approve/return/reject requests across CCI departments; view CCI budget usage. |
| `univ_approver` | `Inventory@2026` | `UNIVERSITY_APPROVER` | University-wide | Final academic/executive approval on high-value or asset requests. |
| `storekeeper` | `Inventory@2026` | `STORE_KEEPER` | Central Store (Inventory Only) | Manage catalogue, serials, stock ledger, maintenance; issue in-store items; receive supplier deliveries (`GRN`). *Blocked from Finance & Supplier payments.* |
| `procurement` | `Inventory@2026` | `PROCUREMENT` | University Procurement Office | Ask Admin approval for shortages, create POs, message suppliers, ask Finance after GRN, and pay suppliers after approval/transfer. |
| `finance` | `Inventory@2026` | `FINANCE` | University Finance (Money Control) | Allocate college budgets, check remaining budgets, ask Admin transfer approval, transfer funds (`FIN-TRF-...`) to Procurement. |
| `supplier_lab` | `Inventory@2026` | `SUPPLIER` | External Vendor (`Addis Scientific`) | Confirm availability or reject, dispatch goods with vehicle/driver/waybill info, request payment, message Procurement. |

---

## Setup & Running Locally (Windows / VS Code)

### Prerequisites
- **Node.js LTS** (`v20.19+` or `v22+`)
- **PostgreSQL 15/16+**

### First-Time Setup
1. Configure `server/.env`:
   ```env
   PORT=4000
   NODE_ENV=development
   DATABASE_URL="postgresql://inventory:inventory_secret_2026@localhost:5432/inventory_db?schema=public"
   JWT_SECRET="replace-with-a-random-secret-key-at-least-32-chars"
   ## Accounting and Finance   Management            Logistics and Supply Chain Management 
     Law  
       Journalism and Communication

  ### Midwifery   
  Integrated Emergency Surgery and Obstetrics (IESO)    
Pharmacy  
 Medical 
 Laboratory and Radiology   
 Public Health 
Surgery and Anesthesia   
 Nursing 



    ### Metallurgical and Materials Engineering  
 Basic Sciences and Humanities
Motor Vehicle Engineering   
Production Engineering   
Production Engineering 
Electronics Engineering
 
Electrical Engineering
Computer Science & Engineering

Chemical Engineering 
Civil Engineering
Armament Engineering
Aerospace Engineering