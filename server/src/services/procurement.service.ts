import {
  ApprovalDecision,
  AssetCondition,
  AssetStatus,
  ItemType,
  MovementType,
  PurchaseOrderStatus,
  RequestStatus,
  TransactionType,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { applyConsumableMovement, type TxClient } from "./stock.service.js";
import { checkCollegeBudget } from "./workflow.service.js";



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
    throw new AppError(400, `Cannot receive more than remaining ordered quantity (${remaining}).`);
  }
  return remaining - params.quantityGoodNow;
}

export function assertCanPlaceOrderWithSupplier(
  status: PurchaseOrderStatus,
  adminPaymentApprovedAt?: Date | null
) {
  if (status !== PurchaseOrderStatus.FUNDS_TRANSFERRED) {
    throw new AppError(
      409,
      "Finance must transfer funds to Procurement before paying the supplier."
    );
  }
  if (!adminPaymentApprovedAt) {
    throw new AppError(
      409,
      "Procurement must ask Admin Approval before paying the supplier."
    );
  }
}

export async function getProcurementShortages() {
  const lines = await prisma.requestLine.findMany({
    where: {
     request: {
     status: {
       in: [
         RequestStatus.AWAITING_PROCUREMENT,
         RequestStatus.PARTIALLY_ISSUED,
         RequestStatus.PENDING_ADMIN_PURCHASE,
         RequestStatus.ADMIN_APPROVED_FOR_PO,
       ],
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
          college: { select: { id: true, code: true } },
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
        item: { ...l.item, estimatedUnitCost: Number(l.item.estimatedUnitCost) },
      };
    })
    .filter((l) => l.shortageRemaining > 0);
}

export async function createPurchaseOrder(params: {
  supplierId: string;
  createdById: string;
  expectedDate?: string;
  notes?: string;
  submitForFinance?: boolean;
  askSupplierFirst?: boolean;
  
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
 
  return prisma.$transaction(async (tx: TxClient) => {
    let totalCost = 0;

    for (const line of params.lines) {
      const item = await tx.item.findUnique({ where: { id: line.itemId } });
      if (!item || !item.isActive) {
        throw new AppError(400, "One or more items in this PO do not exist.");
      }

      if (line.requestLineId) {
        const reqLine = await tx.requestLine.findUnique({
       where: { id: line.requestLineId },
       include: { request: true },
     });
     if (!reqLine || reqLine.itemId !== line.itemId) {
       throw new AppError(400, "Invalid linked request line.");
     }
     if (reqLine.request.status !== RequestStatus.ADMIN_APPROVED_FOR_PO) {
       throw new AppError(
         409,
         "Admin must approve this purchase request before Procurement can create a PO to a supplier."
       );
     }
        const remainingToOrder =
          reqLine.quantityRequested - reqLine.quantityIssued - reqLine.quantityProcured;
        if (line.quantityOrdered > remainingToOrder) {
          throw new AppError(409, `Only ${remainingToOrder} unit(s) remain un-ordered for ${item.name}.`);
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

    return tx.purchaseOrder.create({
      data: {
         
        poNumber,
        supplierId: supplier.id,
        createdById: params.createdById,
        status:
       params.askSupplierFirst === false
         ? PurchaseOrderStatus.PENDING_FINANCE
         : PurchaseOrderStatus.PENDING_SUPPLIER_CHECK,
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
  });
const initialStatus =
  params.askSupplierFirst === true
    ? PurchaseOrderStatus.PENDING_SUPPLIER_CHECK
    : params.submitForFinance !== false
    ? PurchaseOrderStatus.PENDING_FINANCE
    : PurchaseOrderStatus.DRAFT;
}
   
export async function transferFundsByFinance(params: {
  poId: string;
  financeUserId: string;
  collegeId?: string | null;
  note?: string;
}) {
  return prisma.$transaction(async (tx: TxClient) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.poId },
      include: {
        supplier: true,
        lines: { include: { requestLine: { include: { request: true } } } },
      },
    });
    if (!po) throw new AppError(404, "Purchase Order not found.");
    if (po.status !== PurchaseOrderStatus.PENDING_FINANCE && po.status !== PurchaseOrderStatus.DRAFT) {
      throw new AppError(409, `PO status ${po.status} is not awaiting Finance transfer.`);
    }

    const inferredCollegeId =
      params.collegeId ||
      po.lines.find((l) => l.requestLine?.request.collegeId)?.requestLine?.request.collegeId ||
      null;

    const poAmount = Number(po.totalCost);

    if (inferredCollegeId) {
      const college = await tx.college.findUniqueOrThrow({ where: { id: inferredCollegeId } });
      const budgetCheck = checkCollegeBudget({
        allocatedBudget: Number(college.allocatedBudget),
        spentBudget: Number(college.spentBudget),
        requestCost: poAmount,
      });
      if (budgetCheck.exceedsBudget) {
        throw new AppError(
          409,
          `Insufficient budget in ${college.code}. Remaining: ${budgetCheck.remainingBudget.toLocaleString()} ETB, PO requires: ${poAmount.toLocaleString()} ETB.`
        );
      }

      await tx.college.update({
        where: { id: college.id },
        data: { spentBudget: { increment: poAmount.toFixed(2) } },
      });
    }

    const txnCount = await tx.budgetTransaction.count();
    const txnNum = `TXN-${new Date().getFullYear()}-${String(txnCount + 1).padStart(4, "0")}`;
    const transferRef = `FIN-TRF-${new Date().getFullYear()}-${String(txnCount + 1).padStart(4, "0")}`;

    await tx.budgetTransaction.create({
      data: {
        transactionNumber: txnNum,
        type: TransactionType.PO_PAYMENT,
        amount: poAmount.toFixed(2),
        description: `Demo Bank Transfer ${transferRef} for ${po.poNumber} -> ${po.supplier.name}`,
        collegeId: inferredCollegeId,
        supplierId: po.supplierId,
        purchaseOrderId: po.id,
        createdById: params.financeUserId,
      },
    });

    const updatedPo = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: PurchaseOrderStatus.FUNDS_TRANSFERRED,
        financeTransferRef: transferRef,
        financeTransferredAt: new Date(),
        financeTransferredById: params.financeUserId,
        messages: {
          create: {
            senderId: params.financeUserId,
            message: `Finance transferred ${poAmount.toLocaleString()} ETB to Procurement (Demo Ref: ${transferRef}). ${params.note || "Procurement may now place order with supplier."}`,
          },
        },
      },
    });

    return { order: updatedPo, transferRef };
  });
}

export async function requestAdminPoPaymentApproval(poId: string, actorId: string) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new AppError(404, "Purchase Order not found.");
  if (
    po.status !== PurchaseOrderStatus.FUNDS_TRANSFERRED &&
    po.status !== PurchaseOrderStatus.PENDING_FINANCE
  ) {
    throw new AppError(409, `Cannot request payment approval while PO is ${po.status}.`);
  }

  return prisma.purchaseOrder.update({
    where: { id: po.id },
    data: {
      adminPaymentRequestedAt: new Date(),
      messages: {
        create: {
          senderId: actorId,
          message: `Procurement requested Admin Approval to pay supplier for ${po.poNumber}.`,
        },
      },
    },
  });
}

export async function adminDecidePoPayment(
  poId: string,
  adminId: string,
  approve: boolean,
  reason?: string
) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new AppError(404, "Purchase Order not found.");
  if (!po.adminPaymentRequestedAt) {
    throw new AppError(409, "Procurement has not requested Admin approval for this PO yet.");
  }

  return prisma.purchaseOrder.update({
    where: { id: po.id },
    data: {
      adminPaymentApprovedAt: approve ? new Date() : null,
      ...(approve ? {} : { adminPaymentRequestedAt: null }),
      messages: {
        create: {
          senderId: adminId,
          message: approve
            ? `Admin APPROVED Procurement to pay supplier for ${po.poNumber}.`
            : `Admin REJECTED supplier payment request: ${reason || "Rejected by Admin"}`,
        },
      },
    },
  });
}

export async function markPurchaseOrderOrdered(poId: string, actorId: string) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) throw new AppError(404, "Purchase Order not found.");
  assertCanPlaceOrderWithSupplier(po.status, po.adminPaymentApprovedAt);

  return prisma.purchaseOrder.update({
    where: { id: poId },
    data: {
      status: PurchaseOrderStatus.ORDERED,
      supplierPaidAt: new Date(),
      messages: {
        create: {
          senderId: actorId,
          message: `Procurement paid supplier & placed ${po.poNumber} (Ref: ${po.financeTransferRef}, Admin approved).`,
        },
      },
    },
  });
}

export async function cancelOrRejectPurchaseOrder(params: {

  poId: string;
  actorId: string;
  isSupplierRejection?: boolean;
  reason?: string;
}) {
  return prisma.$transaction(async (tx: TxClient) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.poId },
      include: {
        lines: { include: { requestLine: { include: { request: true } } } },
        budgetTransactions: true,
      },
    });
    if (!po) throw new AppError(404, "Purchase Order not found.");

    const allowed: PurchaseOrderStatus[] = [
   PurchaseOrderStatus.DRAFT,
   PurchaseOrderStatus.PENDING_SUPPLIER_CHECK,
   PurchaseOrderStatus.PENDING_FINANCE,
   PurchaseOrderStatus.FUNDS_TRANSFERRED,
   PurchaseOrderStatus.ORDERED,
 ];
    if (!allowed.includes(po.status)) {
      throw new AppError(409, "Cannot cancel/reject a PO that already received deliveries.");
    }

    for (const line of po.lines) {
      if (line.requestLineId) {
        await tx.requestLine.update({
          where: { id: line.requestLineId },
          data: { quantityProcured: { decrement: line.quantityOrdered } },
        });
      }
    }

    for (const txn of po.budgetTransactions) {
      if (txn.type === TransactionType.PO_PAYMENT && txn.collegeId) {
        await tx.college.update({
          where: { id: txn.collegeId },
          data: { spentBudget: { decrement: Number(txn.amount).toFixed(2) } },
        });
        const cnt = await tx.budgetTransaction.count();
        await tx.budgetTransaction.create({
          data: {
            transactionNumber: `TXN-${new Date().getFullYear()}-${String(cnt + 1).padStart(4, "0")}`,
            type: TransactionType.REFUND,
            amount: txn.amount,
            description: `Refund for ${params.isSupplierRejection ? "supplier-rejected" : "cancelled"} ${po.poNumber}`,
            collegeId: txn.collegeId,
            supplierId: txn.supplierId,
            purchaseOrderId: po.id,
            createdById: params.actorId,
          },
        });
      }
    }

    return tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: params.isSupplierRejection
          ? PurchaseOrderStatus.SUPPLIER_REJECTED
          : PurchaseOrderStatus.CANCELLED,
        ...(params.isSupplierRejection
          ? {
              supplierRejectedAt: new Date(),
              supplierRejectionReason: params.reason || "Rejected by supplier",
            }
          : {}),
        messages: params.reason
          ? {
              create: {
                senderId: params.actorId,
                message: params.isSupplierRejection
                  ? `SUPPLIER REJECTED ORDER: ${params.reason}`
                  : `Order cancelled: ${params.reason}`,
              },
            }
          : undefined,
      },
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
  return prisma.$transaction(async (tx: TxClient) => {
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
   po.status !== PurchaseOrderStatus.SUPPLIER_DELIVERED &&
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

    const poLineMap = new Map(po.lines.map((l) => [l.id, l] as const));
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
         poLine.requestLine.request.status === RequestStatus.PARTIALLY_ISSUED ||
         poLine.requestLine.request.status === RequestStatus.ADMIN_APPROVED_FOR_PO)
     ) {
          requestsToWakeUp.set(
            
            poLine.requestLine.request.id,
            poLine.requestLine.request.remindWhenAvailable
          );
        }
      }
    }

    for (const [reqId, shouldRemind] of requestsToWakeUp.entries()) {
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
export async function supplierConfirmAvailability(params: {
  poId: string;
  actorId: string;
  available: boolean;
  note?: string;
}) {
  return prisma.$transaction(async (tx: TxClient) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: params.poId },
      include: { lines: true },
    });
    if (!po) throw new AppError(404, "Purchase Order not found.");
    if (po.status !== PurchaseOrderStatus.PENDING_SUPPLIER_CHECK) {
      throw new AppError(409, "Order is not awaiting supplier availability check.");
    }

    if (params.available) {
      return tx.purchaseOrder.update({
        where: { id: po.id },
        data: {
          status: PurchaseOrderStatus.PENDING_FINANCE,
          supplierAcknowledgedAt: new Date(),
          supplierDispatchNote:
            params.note || "Item available. Asking Finance & Procurement to send payment.",
          messages: {
            create: {
              senderId: params.actorId,
              message: `Supplier confirmed item IS AVAILABLE and asks to send payment. Note: ${params.note || "Ready upon payment."}`,
            },
          },
        },
      });
    }

    for (const line of po.lines) {
      if (line.requestLineId) {
        await tx.requestLine.update({
          where: { id: line.requestLineId },
          data: { quantityProcured: { decrement: line.quantityOrdered } },
        });
      }
    }

    return tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: PurchaseOrderStatus.SUPPLIER_UNAVAILABLE,
        supplierRejectedAt: new Date(),
        supplierRejectionReason: params.note || "Requested item is not available.",
        messages: {
          create: {
            senderId: params.actorId,
            message: `SUPPLIER REJECTED (NOT AVAILABLE): ${params.note || "Requested item is not available."}`,
          },
        },
      },
    });
  });
}

export async function supplierReportPaymentMissing(params: {
  poId: string;
  actorId: string;
  note: string;
}) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: params.poId } });
  if (!po) throw new AppError(404, "Purchase Order not found.");
  if (
    po.status !== PurchaseOrderStatus.ORDERED &&
    po.status !== PurchaseOrderStatus.DELIVERY_REQUESTED &&
    po.status !== PurchaseOrderStatus.SUPPLIER_DELIVERED
  ) {
    throw new AppError(409, `Cannot flag missing payment on PO with status ${po.status}.`);
  }
 
  return prisma.purchaseOrder.update({
    where: { id: po.id },
    data: {
      status: PurchaseOrderStatus.PAYMENT_UNVERIFIED,
      
      messages: {
        create: {
          senderId: params.actorId,
          message: `SUPPLIER PAYMENT ALERT: Payment not received in supplier account! Asking Finance/Procurement to send payment. Details: ${params.note}`,
        },
      },
    },
  });
}