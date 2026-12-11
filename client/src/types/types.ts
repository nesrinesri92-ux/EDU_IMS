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
  currentHolder: { id: string; username: string; fullName: string } | null;
}

export interface ItemRecord {
  imageUrl: string | null;
  id: string;
  sku: string;
  name: string;
  description: string | null;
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
}
export type Role =
  | "ADMIN"
  | "STORE_KEEPER"
  | "STAFF"
  | "DEPT_HEAD"
  | "COLLEGE_APPROVER"
  | "UNIVERSITY_APPROVER"
  | "PROCUREMENT"
  | "SUPPLIER";

export interface SupplierSummary {
  id: string;
  name: string;
}