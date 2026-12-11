 
import {
  ApprovalDecision,
  AssetCondition,
  AssetStatus,
  BudgetTransaction,
 TransactionType,
  ItemType,
  MovementType,
  PurchaseOrderStatus,
  RequestStatus,
} from "../generated/prisma/client.js";
// ...existing code...
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { applyConsumableMovement } from "./stock.service.js";

/**
- Pure helper to validate goods receipt quantities & compute PO totals.
- Tested directly by Vitest.
 */
export function validateReceiveLineQuantity(params: {
  quantityOrdered: number;
  quantityAlreadyReceived: number;
  quantityGoodNow: number;
  quantityDamagedNow: number;
}) {
  const remaining = params.quantityOrdered - params.quantityAlreadyReceived;
  if (params.quantityGoodNow < 0 || params.quantityDamagedNow < 0) {
    throw new AppError(400, "Received and damaged quantities cannot be negative.");
  }
  if (params.quantityGoodNow + params.quantityDamagedNow > remaining) {
    throw new AppError(
      400,
      `Cannot receive more than remaining ordered quantity (${remaining}).`
    );
  }
  return remaining - params.quantityGoodNow;
}

export async function getProcurementShortages() {
  const lines = await prisma.requestLine.findMany({
    where: {
      request: {
        status: {
          in: [RequestStatus.AWAITING_PROCUREMENT, RequestStatus.PARTIALLY_ISSUED],
        },
      },
    },
    include: {
      item: {
        select: { id: true, sku: true, name: true, type: true, unit: true, estimatedUnitCost: true },
      },
      request: {
        select: {
          id: true,
          requestNumber: true,
          status: true,
          submittedAt: true,
          college: { select: { code: true } },
          department: { select: { name: true } },
        },
      },
    },
    orderBy: { request: { submittedAt: "asc" } },
  });

  return lines
    .map((l) => {
      const shortageRemaining = l.quantityRequested - l.quantityIssued - l.quantityProcured;
      return {
        ...l,
        estimatedUnitCost: Number(l.estimatedUnitCost),
        shortageRemaining,
        item: {
          ...l.item,
          estimatedUnitCost: Number(l.item.estimatedUnitCost),
        },
      };
    })
    .filter((l) => l.shortageRemaining > 0);
}

export async function createPurchaseOrder(params: {
  supplierId: string;
  createdById: string;
  expectedDate?: string;
  notes?: string;
  submitImmediately?: boolean;
  lines: Array<{
    itemId: string;
    requestLineId?: string;
    quantityOrdered: number;
    unitCost: number;
  }>;
}) {
  const supplier = await prisma.supplier.findUnique({ where: { id: params.supplierId } });
  if (!supplier || !supplier.isActive) {
    throw new AppError(400, "Selected supplier does not exist or is inactive.");
  }

  return prisma.$transaction(async (tx) => {
    let totalCost = 0;

    for (const line of params.lines) {
      const item = await tx.item.findUnique({ where: { id: line.itemId } });
      if (!item || !item.isActive) {
        throw new AppError(400, "One or more items in this PO do not exist.");
      }

      if (line.requestLineId) {
        const reqLine = await tx.requestLine.findUnique({ where: { id: line.requestLineId } });
        if (!reqLine || reqLine.itemId !== line.itemId) {
          throw new AppError(400, "Invalid linked request line.");
        }
        const remainingToOrder =
          reqLine.quantityRequested - reqLine.quantityIssued - reqLine.quantityProcured;
        if (line.quantityOrdered > remainingToOrder) {
          throw new AppError(
            409,
            `Only ${remainingToOrder} unit(s) remain un-ordered for ${item.name}.`
          );
        }
        await tx.requestLine.update({
          where: { id: reqLine.id },
          data: { quantityProcured: { increment: line.quantityOrdered } },
        });
      }

      totalCost += line.quantityOrdered * line.unitCost;
    }

    const count = await tx.purchaseOrder.count();
    const poNumber = `PO-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const po = await tx.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: supplier.id,
        createdById: params.createdById,
        status: params.submitImmediately
          ? PurchaseOrderStatus.ORDERED
          : PurchaseOrderStatus.DRAFT,
        totalCost: totalCost.toFixed(2),
        expectedDate: params.expectedDate ? new Date(params.expectedDate) : null,
        notes: params.notes || null,
        lines: {
          create: params.lines.map((l) => ({
            itemId: l.itemId,
            requestLineId: l.requestLineId || null,
            quantityOrdered: l.quantityOrdered,
            unitCost: l.unitCost.toFixed(2),
          })),
        },
      },
      include: { lines: true, supplier: true },
    });

    // Record supplier PO_PAYMENT budget transaction when submitted immediately as ORDERED
    if (params.submitImmediately) {
      const transactionCount = await tx.budgetTransaction.count();
      const transactionNumber = `BT-${new Date().getFullYear()}-${String(transactionCount + 1).padStart(4, "0")}`;

      await tx.budgetTransaction.create({
        data: {
          transactionNumber,
          type: TransactionType.PO_PAYMENT,
          amount: totalCost.toFixed(2),
          description: `Payment for purchase order ${po.poNumber}`,
          supplierId: supplier.id,
          purchaseOrderId: po.id,
          createdById: params.createdById,
        },
      });
    }

    return po;
  });
}

export async function markPurchaseOrderOrdered(poId: string) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new AppError(404, "Purchase Order not found.");
  if (po.status !== PurchaseOrderStatus.DRAFT) {
    throw new AppError(409, "Only DRAFT purchase orders can be marked ORDERED.");
  }

  return prisma.purchaseOrder.update({
    where: { id: poId },
    data: { status: PurchaseOrderStatus.ORDERED },
  });
}

export async function cancelPurchaseOrder(poId: string) {
  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: poId },
      include: { lines: true },
    });
    if (!po) throw new AppError(404, "Purchase Order not found.");
    if (
      po.status !== PurchaseOrderStatus.DRAFT &&
      po.status !== PurchaseOrderStatus.ORDERED
    ) {
      throw new AppError(409, "Cannot cancel a Purchase Order that already received goods.");
    }

    // Release procured quantities back to shortage queue
    for (const line of po.lines) {
      if (line.requestLineId) {
        await tx.requestLine.update({
          where: { id: line.requestLineId },
          data: { quantityProcured: { decrement: line.quantityOrdered } },
        });
      }
    }

    return tx.purchaseOrder.update({
      where: { id: poId },
      data: { status: PurchaseOrderStatus.CANCELLED },
    });
  });
}

export async function receivePurchaseOrderGoods(params: {
  poId: string;
  receivedById: string;
  notes?: string;
  lines: Array<{
    poLineId: string;
    quantityGood: number;
    quantityDamaged: number;
    assets?: Array<{ assetTag: string; serialNumber: string }>;
  }>;
}) {
  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.poId },
      include: {
        lines: {
          include: {
            item: true,
            requestLine: { include: { request: true } },
          },
        },
      },
    });
    if (!po) throw new AppError(404, "Purchase Order not found.");
    if (
      po.status !== PurchaseOrderStatus.ORDERED &&
      po.status !== PurchaseOrderStatus.PARTIALLY_RECEIVED
    ) {
      throw new AppError(409, `PO status ${po.status} cannot receive deliveries.`);
    }

    const totalReceivingNow = params.lines.reduce(
      (sum, l) => sum + l.quantityGood + l.quantityDamaged,
      0
    );
    if (totalReceivingNow === 0) {
      throw new AppError(400, "Enter at least 1 received or damaged unit.");
    }

    const receiptCount = await tx.goodsReceipt.count();
    const receiptNumber = `GRN-${new Date().getFullYear()}-${String(receiptCount + 1).padStart(4, "0")}`;

    const receipt = await tx.goodsReceipt.create({
      data: {
        receiptNumber,
        purchaseOrderId: po.id,
        receivedById: params.receivedById,
        notes: params.notes || null,
      },
    });

    const poLineMap = new Map(po.lines.map((l) => [l.id, l]));
    const requestsToWakeUp = new Map<string, boolean>();

    for (const inputLine of params.lines) {
      if (inputLine.quantityGood === 0 && inputLine.quantityDamaged === 0) continue;

      const poLine = poLineMap.get(inputLine.poLineId);
      if (!poLine) throw new AppError(400, "Invalid PO line reference.");

      validateReceiveLineQuantity({
        quantityOrdered: poLine.quantityOrdered,
        quantityAlreadyReceived: poLine.quantityReceived,
        quantityGoodNow: inputLine.quantityGood,
        quantityDamagedNow: inputLine.quantityDamaged,
      });

      if (inputLine.quantityGood > 0) {
        if (poLine.item.type === ItemType.CONSUMABLE) {
          await applyConsumableMovement(tx, {
            itemId: poLine.itemId,
            type: MovementType.IN,
            quantity: inputLine.quantityGood,
            reason: `Goods Receipt ${receiptNumber} (${po.poNumber})`,
            performedById: params.receivedById,
            goodsReceiptId: receipt.id,
          });
        } else {
          const assetsInput = inputLine.assets ?? [];
          if (assetsInput.length !== inputLine.quantityGood) {
            throw new AppError(
              400,
              `Provide exact Asset Tag & Serial # for all ${inputLine.quantityGood} unit(s) of ${poLine.item.name}.`
            );
          }

          for (const a of assetsInput) {
            const asset = await tx.asset.create({
              data: {
                itemId: poLine.itemId,
                assetTag: a.assetTag.trim().toUpperCase(),
                serialNumber: a.serialNumber.trim(),
                condition: AssetCondition.NEW,
                status: AssetStatus.AVAILABLE,
                purchasedAt: new Date(),
                notes: `Received via ${receiptNumber} (${po.poNumber})`,
              },
            });

            const updatedItem = await tx.item.update({
              where: { id: poLine.itemId },
              data: { currentStock: { increment: 1 } },
            });

            await tx.stockMovement.create({
              data: {
                itemId: poLine.itemId,
                assetId: asset.id,
                type: MovementType.IN,
                quantityDelta: 1,
                balanceAfter: updatedItem.currentStock,
                reason: `PO Receipt ${receiptNumber}: ${asset.assetTag}`,
                performedById: params.receivedById,
                goodsReceiptId: receipt.id,
              },
            });
          }
        }

        await tx.purchaseOrderLine.update({
          where: { id: poLine.id },
          data: { quantityReceived: { increment: inputLine.quantityGood } },
        });

        if (
          poLine.requestLine &&
          (poLine.requestLine.request.status === RequestStatus.AWAITING_PROCUREMENT ||
            poLine.requestLine.request.status === RequestStatus.PARTIALLY_ISSUED)
        ) {
          // Track whether the requester opted into availability reminders
          requestsToWakeUp.set(
            poLine.requestLine.request.id,
            Boolean(poLine.requestLine.request.remindWhenAvailable)
          );
        }
      }
    }

    // Wake up linked staff requests and trigger availability reminder when requested
    for (const [reqId, shouldRemind] of requestsToWakeUp) {
      await tx.request.update({
        where: { id: reqId },
        data: {
          status: RequestStatus.READY_FOR_ISSUE,
          ...(shouldRemind ? { reminderNotifiedAt: new Date() } : {}),
          approvalSteps: {
            create: {
              level: "STORE_KEEPER",
              decision: ApprovalDecision.APPROVED,
              actorId: params.receivedById,
              comment: `Stock received via ${receiptNumber}. Ready for issue.`,
            },
          },
        },
      });
    }

    // Re-evaluate overall PO status
    const refreshedLines = await tx.purchaseOrderLine.findMany({
      where: { purchaseOrderId: po.id },
    });
    const allReceived = refreshedLines.every(
      (l) => l.quantityReceived >= l.quantityOrdered
    );

    const updatedPo = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: allReceived
          ? PurchaseOrderStatus.RECEIVED
          : PurchaseOrderStatus.PARTIALLY_RECEIVED,
      },
    });

    return { receipt, purchaseOrder: updatedPo };
  });
}