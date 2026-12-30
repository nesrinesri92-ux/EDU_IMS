export type Role =
  | "ADMIN"
  | "STORE_KEEPER"
  | "STAFF"
  | "DEPT_HEAD"
  | "COLLEGE_APPROVER"
  | "UNIVERSITY_APPROVER"
  | "PROCUREMENT"
  | "FINANCE"
  | "SUPPLIER";

export interface CollegeSummary {
  id: string;
  code: string;
  name: string;
}

export interface DepartmentSummary {
  id: string;
  code: string;
  name: string;
  collegeId: string;
}

export interface CollegeWithDepts extends CollegeSummary {
  departments: DepartmentSummary[];
}

export interface SupplierSummary {
  id: string;
  name: string;
}

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  jobTitle: string | null;
  avatarUrl: string | null;
  lastLoginAt?: string | null;
  role: Role;
  college: CollegeSummary | null;
  department: { id: string; code: string; name: string } | null;
  supplier: SupplierSummary | null;
}

export interface ManagedUser {
  id: string;
  username: string;
  fullName: string;
  email: string | null;
  avatarUrl?: string | null;
  role: Role;
  isActive: boolean;
  isDemoAccount: boolean;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt?: string;
  collegeId: string | null;
  departmentId: string | null;
  supplierId: string | null;
  college: CollegeSummary | null;
  department: { id: string; code: string; name: string } | null;
  supplier: SupplierSummary | null;
}

export type ItemType = "CONSUMABLE" | "ASSET";
export type AssetCondition = "NEW" | "GOOD" | "FAIR" | "POOR" | "DAMAGED" | "LOST";
export type AssetStatus = "AVAILABLE" | "ISSUED" | "MAINTENANCE" | "RETIRED";

export interface CategoryRecord {
  id: string;
  name: string;
  description: string | null;
  _count?: { items: number };
}

export interface AssetRecord {
  id: string;
  assetTag: string;
  serialNumber: string;
  condition: AssetCondition;
  status: AssetStatus;
  notes: string | null;
  itemId: string;
  item: { id: string; sku: string; name: string };
  currentHolder: { id: string; username: string; fullName: string; avatarUrl?: string | null } | null;
}

export interface ItemRecord {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  type: ItemType;
  unit: string;
  storageLocation: string;
  reorderLevel: number;
  currentStock: number;
  estimatedUnitCost: number;
  isActive: boolean;
  isLowStock: boolean;
  categoryId: string;
  category: { id: string; name: string };
  _count?: { assets: number };
  assets?: AssetRecord[];
  isApparel?: boolean;
  sizeOptions?: string | null;
  color?: string | null;
  brandOrMaterial?: string | null;
  specifications?: string | null;
}