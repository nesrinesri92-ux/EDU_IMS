import {
  AssetCondition,
  AssetStatus,
  ItemType,
  MovementType,
  type Prisma,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";

export type TxClient = Prisma.TransactionClient;

/**
 * Pure helper to calculate signed stock delta for consumables.
 * Tested directly by Vitest.
 */
export function computeConsumableDelta(params: {
  type: MovementType;
  quantity: number;
  currentStock: number;
}): { delta: number; nextBalance: number } {
  const { type, quantity, currentStock } = params;

  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new AppError(400, "Quantity must be a non-negative whole number.");
  }

  if (type === MovementType.ADJUST) {
    // For ADJUST, `quantity` represents the verified physical count
    const delta = quantity - currentStock;
    return { delta, nextBalance: quantity };
  }

  if (quantity === 0) {
    throw new AppError(400, "Quantity must be greater than 0.");
  }

  if (type === MovementType.IN || type === MovementType.RETURN) {
    return { delta: quantity, nextBalance: currentStock + quantity };
  }

  if (type === MovementType.OUT || type === MovementType.DAMAGE) {
    if (currentStock < quantity) {
      throw new AppError(
        409,
        `Insufficient stock. Available: ${currentStock}, requested: ${quantity}`
      );
    }
    return { delta: -quantity, nextBalance: currentStock - quantity };
  }

  throw new AppError(400, `Unsupported movement type: ${type}`);
}

export async function applyConsumableMovement(
  tx: TxClient,
  params: {
    itemId: string;
    type: MovementType;
    quantity: number; // For ADJUST, this is the new physical count
    reason: string;
    performedById: string;
    requestId?: string;
    goodsReceiptId?: string;
  }
) {
  const item = await tx.item.findUnique({ where: { id: params.itemId } });
  if (!item) throw new AppError(404, "Item not found.");
  if (item.type !== ItemType.CONSUMABLE) {
    throw new AppError(
      400,
      "Bulk quantity movements are only for CONSUMABLE items. Use asset unit issue/return for ASSET items."
    );
  }

  const { delta, nextBalance } = computeConsumableDelta({
    type: params.type,
    quantity: params.quantity,
    currentStock: item.currentStock,
  });

  if (delta === 0 && params.type === MovementType.ADJUST) {
    throw new AppError(400, "Physical count already matches system stock.");
  }

  // Atomic concurrency-safe update
  if (delta < 0) {
    const absQty = Math.abs(delta);
    const updated = await tx.item.updateMany({
      where: { id: item.id, currentStock: { gte: absQty } },
      data: { currentStock: { decrement: absQty } },
    });
    if (updated.count === 0) {
      throw new AppError(409, `Insufficient stock for ${item.name} due to concurrent update.`);
    }
  } else {
    await tx.item.update({
      where: { id: item.id },
      data: { currentStock: { increment: delta } },
    });
  }

  const movement = await tx.stockMovement.create({
    data: {
      itemId: item.id,
      type: params.type,
      quantityDelta: delta,
      balanceAfter: nextBalance,
      reason: params.reason,
      performedById: params.performedById,
      requestId: params.requestId,
      goodsReceiptId: params.goodsReceiptId,
    },
  });

  return { movement, balanceAfter: nextBalance };
}

export async function issueAssetUnit(
  tx: TxClient,
  params: {
    assetId: string;
    holderId: string;
    reason: string;
    performedById: string;
    requestId?: string;
  }
) {
  const asset = await tx.asset.findUnique({
    where: { id: params.assetId },
    include: { item: true },
  });
  if (!asset) throw new AppError(404, "Asset unit not found.");
  if (asset.status !== AssetStatus.AVAILABLE) {
    throw new AppError(409, `Asset ${asset.assetTag} is currently ${asset.status}, not AVAILABLE.`);
  }

  const holder = await tx.user.findUnique({ where: { id: params.holderId } });
  if (!holder || !holder.isActive) {
    throw new AppError(400, "Target holder user does not exist or is disabled.");
  }

  // Atomic decrement on parent item
  const dec = await tx.item.updateMany({
    where: { id: asset.itemId, currentStock: { gte: 1 } },
    data: { currentStock: { decrement: 1 } },
  });
  if (dec.count === 0) {
    throw new AppError(409, "No available asset stock left to issue.");
  }

  const updatedItem = await tx.item.findUniqueOrThrow({ where: { id: asset.itemId } });

  const updatedAsset = await tx.asset.update({
    where: { id: asset.id },
    data: {
      status: AssetStatus.ISSUED,
      currentHolderId: holder.id,
    },
  });

  const movement = await tx.stockMovement.create({
    data: {
      itemId: asset.itemId,
      assetId: asset.id,
      type: MovementType.OUT,
      quantityDelta: -1,
      balanceAfter: updatedItem.currentStock,
      reason: `${params.reason} (Issued ${asset.assetTag} to ${holder.fullName})`,
      performedById: params.performedById,
      requestId: params.requestId,
    },
  });

  return { asset: updatedAsset, movement };
}

export async function returnAssetUnit(
  tx: TxClient,
  params: {
    assetId: string;
    condition: AssetCondition;
    reason: string;
    performedById: string;
  }
) {
  const asset = await tx.asset.findUnique({ where: { id: params.assetId } });
  if (!asset) throw new AppError(404, "Asset unit not found.");
  if (asset.status !== AssetStatus.ISSUED) {
    throw new AppError(409, `Asset ${asset.assetTag} is not currently ISSUED.`);
  }

  const isBroken =
    params.condition === AssetCondition.DAMAGED || params.condition === AssetCondition.LOST;
  const nextStatus = isBroken ? AssetStatus.MAINTENANCE : AssetStatus.AVAILABLE;

  const updatedAsset = await tx.asset.update({
    where: { id: asset.id },
    data: {
      status: nextStatus,
      condition: params.condition,
      currentHolderId: null,
    },
  });

  let balanceAfter: number;
  let delta = 0;

  if (!isBroken) {
    const updatedItem = await tx.item.update({
      where: { id: asset.itemId },
      data: { currentStock: { increment: 1 } },
    });
    balanceAfter = updatedItem.currentStock;
    delta = 1;
  } else {
    const item = await tx.item.findUniqueOrThrow({ where: { id: asset.itemId } });
    balanceAfter = item.currentStock;
  }

  const movement = await tx.stockMovement.create({
    data: {
      itemId: asset.itemId,
      assetId: asset.id,
      type: MovementType.RETURN,
      quantityDelta: delta,
      balanceAfter,
      reason: `${params.reason} (Returned ${asset.assetTag}, condition: ${params.condition})`,
      performedById: params.performedById,
    },
  });

  return { asset: updatedAsset, movement };
}

export async function recordManualConsumableMovement(params: {
  itemId: string;
  type: MovementType;
  quantity: number;
  reason: string;
  performedById: string;
}) {
  return prisma.$transaction((tx) => applyConsumableMovement(tx, params));
}