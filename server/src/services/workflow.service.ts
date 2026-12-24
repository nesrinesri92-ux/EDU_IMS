import {
  ApprovalDecision,
  TransactionType,
  ItemType,
  MovementType,
  RequestPriority,
  
  RequestStatus,
  Role,
} from "../generated/prisma/client.js";
import { prisma } from "../lib/prisma.js";
import { AppError } from "../lib/errors.js";
import { applyConsumableMovement, issueAssetUnit } from "./stock.service.js";

/**
- Pure state-machine helper: decides next status after Dept Head approves.
- Tested directly by Vitest.
 */
export function evaluateDeptHeadApprovalTransition(params: {
   
  hasAnyAsset: boolean;
  totalEstimatedCost: number;
  smallRequestMaxCost: number;
}): { nextStatus: RequestStatus; skippedCollegeAndUniversity: boolean } {
  const canSkip =
    !params.hasAnyAsset && params.totalEstimatedCost <= params.smallRequestMaxCost;

  if (canSkip) {
    return {
      nextStatus: RequestStatus.APPROVED_FOR_STORE,
      skippedCollegeAndUniversity: true,
    };
  }

  return {
    nextStatus: RequestStatus.PENDING_COLLEGE,
    skippedCollegeAndUniversity: false,
  };
}

export async function getSmallRequestMaxCost(): Promise<number> {
  const setting = await prisma.systemSetting.findUnique({
    where: { key: "SMALL_REQUEST_MAX_COST" },
  });
  return Number(setting?.value ?? 5000);
}

export function checkCollegeBudget(params: {
  allocatedBudget: number;
  spentBudget: number;
  requestCost: number;
}): { remainingBudget: number; exceedsBudget: boolean } {
  const remainingBudget = params.allocatedBudget - params.spentBudget;
  return {
    remainingBudget,
    exceedsBudget: params.requestCost > remainingBudget,
  };
}

export function evaluateRequestRouting(params: {
  allLinesInStore: boolean;
}): "STORE_PAYMENT_DRIVER" | "UNIVERSITY_PROCUREMENT" {
  return params.allLinesInStore ? "STORE_PAYMENT_DRIVER" : "UNIVERSITY_PROCUREMENT";
}

export function canBroadcastRequest(status: RequestStatus): boolean {
  return (
    status !== RequestStatus.PENDING_DEPT_HEAD &&
    status !== RequestStatus.CHANGES_REQUESTED &&
    status !== RequestStatus.REJECTED &&
    status !== RequestStatus.CANCELLED
  );
}

// Create request with necessity justification, availability reminder flag, budget flag, and fulfillment route
export async function createRequest(params: {
  necessityJustification: string;
  remindWhenAvailable?: boolean;
  requesterId: string;
  purpose: string;
  priority?: RequestPriority;
  neededByDate?: string;
  lines: Array<{ itemId: string; quantityRequested: number; notes?: string }>;
}) {
  const requester = await prisma.user.findUnique({
    where: { id: params.requesterId },
  });
  if (!requester || !requester.collegeId || !requester.departmentId) {
    throw new AppError(
      400,
      "Only users assigned to a College and Department can submit item requests."
    );
  }

  // Load requester's college to evaluate available budget against estimated request cost
  const college = await prisma.college.findUnique({
    where: { id: requester.collegeId },
  });
  if (!college) {
    throw new AppError(404, "Requester's college was not found.");
  }

  const itemIds = params.lines.map((l) => l.itemId);
  const items = await prisma.item.findMany({
    where: { id: { in: itemIds }, isActive: true },
  });
  if (items.length !== itemIds.length) {
    throw new AppError(400, "One or more requested items do not exist or are inactive.");
  }

  const itemMap = new Map(items.map((i) => [i.id, i]));
  let totalCost = 0;
  for (const line of params.lines) {
    const item = itemMap.get(line.itemId)!;
    totalCost += Number(item.estimatedUnitCost) * line.quantityRequested;
  }

  const { exceedsBudget } = checkCollegeBudget({
    allocatedBudget: Number(college.allocatedBudget),
    spentBudget: Number(college.spentBudget),
    requestCost: totalCost,
  });

  // Check store stock across all lines and determine fulfillment route
  const allLinesInStore = params.lines.every(
    (l) => itemMap.get(l.itemId)!.currentStock >= l.quantityRequested
  );
  const fulfillmentRoute = evaluateRequestRouting({ allLinesInStore });

  // Segregation of duties: if a DEPT_HEAD submits their own request, route to PENDING_COLLEGE
  const submittedByHead = requester.role === Role.DEPT_HEAD;
  const initialStatus = submittedByHead
    ? RequestStatus.PENDING_COLLEGE
    : RequestStatus.PENDING_DEPT_HEAD;

  const initialSteps: Array<{
    level: string;
    decision: ApprovalDecision;
    actorId: string;
    comment: string | null;
  }> = [
    {
      level: requester.role,
      decision: ApprovalDecision.SUBMITTED,
      actorId: requester.id,
      comment: params.purpose,
    },
  ];

  if (submittedByHead) {
    initialSteps.push({
      level: "DEPT_HEAD",
      decision: ApprovalDecision.SKIPPED,
      actorId: requester.id,
      comment: "Submitted by Department Head; routed to College Approver (no self-approval).",
    });
  }

  return prisma.$transaction(async (tx) => {
    const count = await tx.request.count();
    const requestNumber = `REQ-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;

    const created = await tx.request.create({
      data: {
        requestNumber,
        purpose: params.purpose,
        necessityJustification: params.necessityJustification,
        remindWhenAvailable: Boolean(params.remindWhenAvailable),
        exceedsBudget,
        fulfillmentRoute,
        priority: params.priority ?? RequestPriority.NORMAL,
        neededByDate: params.neededByDate ? new Date(params.neededByDate) : null,
        status: initialStatus,
        totalEstimatedCost: totalCost.toFixed(2),
        requesterId: requester.id,
        collegeId: requester.collegeId!,
        departmentId: requester.departmentId!,
        lines: {
          create: params.lines.map((l) => ({
            itemId: l.itemId,
            quantityRequested: l.quantityRequested,
            estimatedUnitCost: itemMap.get(l.itemId)!.estimatedUnitCost,
            notes: l.notes || null,
          })),
        },
        approvalSteps: {
          create: initialSteps,
        },
      },
      include: { lines: true, approvalSteps: true },
    });

    return created;
  });
}

export async function resubmitRequest(params: {
  requestId: string;
  requesterId: string;
  purpose: string;
  priority?: RequestPriority;
  neededByDate?: string;
  lines: Array<{ itemId: string; quantityRequested: number; notes?: string }>;
}) {
  const existing = await prisma.request.findUnique({
    where: { id: params.requestId },
    include: { requester: true },
  });
  if (!existing) throw new AppError(404, "Request not found.");
  if (existing.requesterId !== params.requesterId) {
    throw new AppError(403, "Only the original requester can edit and resubmit.");
  }
  if (existing.status !== RequestStatus.CHANGES_REQUESTED) {
    throw new AppError(409, "Only requests marked CHANGES_REQUESTED can be edited.");
  }

  const itemIds = params.lines.map((l) => l.itemId);
  const items = await prisma.item.findMany({
    where: { id: { in: itemIds }, isActive: true },
  });
  if (items.length !== itemIds.length) {
    throw new AppError(400, "One or more selected items are invalid or inactive.");
  }

  const itemMap = new Map(items.map((i) => [i.id, i]));
  let totalCost = 0;
  for (const line of params.lines) {
    totalCost += Number(itemMap.get(line.itemId)!.estimatedUnitCost) * line.quantityRequested;
  }

  const nextStatus =
    existing.requester.role === Role.DEPT_HEAD
      ? RequestStatus.PENDING_COLLEGE
      : RequestStatus.PENDING_DEPT_HEAD;

  return prisma.$transaction(async (tx) => {
    await tx.requestLine.deleteMany({ where: { requestId: existing.id } });

    const updated = await tx.request.update({
      where: { id: existing.id },
      data: {
        purpose: params.purpose,
        priority: params.priority ?? existing.priority,
        neededByDate:
          params.neededByDate !== undefined
            ? params.neededByDate
              ? new Date(params.neededByDate)
              : null
            : existing.neededByDate,
        status: nextStatus,
        totalEstimatedCost: totalCost.toFixed(2),
        lines: {
          create: params.lines.map((l) => ({
            itemId: l.itemId,
            quantityRequested: l.quantityRequested,
            estimatedUnitCost: itemMap.get(l.itemId)!.estimatedUnitCost,
            notes: l.notes || null,
          })),
        },
        approvalSteps: {
          create: {
            level: existing.requester.role,
            decision: ApprovalDecision.RESUBMITTED,
            actorId: params.requesterId,
            comment: "Updated and resubmitted for approval.",
          },
        },
      },
    });

    return updated;
  });
}

export async function actOnApproval(params: {
  requestId: string;
  actor: {
    id: string;
    role: Role;
    collegeId: string | null;
    departmentId: string | null;
  };
  action: "APPROVE" | "RETURN" | "REJECT";
  comment?: string;
}) {
  const reqRecord = await prisma.request.findUnique({
    where: { id: params.requestId },
    include: {
      lines: { include: { item: true } },
    },
  });

  if (!reqRecord) throw new AppError(404, "Request not found.");

  let currentLevel = "";
  if (reqRecord.status === RequestStatus.PENDING_DEPT_HEAD) {
    if (
      params.actor.role !== Role.DEPT_HEAD ||
      params.actor.departmentId !== reqRecord.departmentId
    ) {
      throw new AppError(403, "Requires the Department Head of the requesting department.");
    }
    currentLevel = "DEPT_HEAD";
  } else if (reqRecord.status === RequestStatus.PENDING_COLLEGE) {
    if (
      params.actor.role !== Role.COLLEGE_APPROVER ||
      params.actor.collegeId !== reqRecord.collegeId
    ) {
      throw new AppError(403, "Requires the College Approver of the requesting college.");
    }
    currentLevel = "COLLEGE_APPROVER";
  } else if (reqRecord.status === RequestStatus.PENDING_UNIVERSITY) {
    if (params.actor.role !== Role.UNIVERSITY_APPROVER) {
      throw new AppError(403, "Requires the University Approver.");
    }
    currentLevel = "UNIVERSITY_APPROVER";
  } else {
    throw new AppError(409, `Request is currently ${reqRecord.status} and not awaiting approval.`);
  }

  if (params.action === "REJECT") {
    const reason = params.comment?.trim();
    if (!reason || reason.length < 3) {
      throw new AppError(400, "A rejection reason is required.");
    }

    return prisma.request.update({
      where: { id: reqRecord.id },
      data: {
        status: RequestStatus.REJECTED,
        rejectionReason: reason,
        approvalSteps: {
          create: {
            level: currentLevel,
            decision: ApprovalDecision.REJECTED,
            actorId: params.actor.id,
            comment: reason,
          },
        },
      },
    });
  }

  if (params.action === "RETURN") {
    const comment = params.comment?.trim();
    if (!comment || comment.length < 3) {
      throw new AppError(400, "Please explain what changes the requester needs to make.");
    }

    return prisma.request.update({
      where: { id: reqRecord.id },
      data: {
        status: RequestStatus.CHANGES_REQUESTED,
        approvalSteps: {
          create: {
            level: currentLevel,
            decision: ApprovalDecision.RETURNED,
            actorId: params.actor.id,
            comment,
          },
        },
      },
    });
  }

  // Re-check remaining college budget before approving at any level
  const college = await prisma.college.findUnique({
    where: { id: reqRecord.collegeId },
  });
  if (!college) {
    throw new AppError(404, "Requesting college not found.");
  }

  const requestCost = Number(reqRecord.totalEstimatedCost);
  const { exceedsBudget } = checkCollegeBudget({
    allocatedBudget: Number(college.allocatedBudget),
    spentBudget: Number(college.spentBudget),
    requestCost,
  });

  if (exceedsBudget) {
    throw new AppError(
      409,
      "Request exceeds remaining college budget. Request a budget allocation or reduce quantities."
    );
  }

  if (reqRecord.status === RequestStatus.PENDING_DEPT_HEAD) {
    const maxSmallCost = await getSmallRequestMaxCost();
    const hasAnyAsset = reqRecord.lines.some((l) => l.item.type === ItemType.ASSET);
    const { nextStatus, skippedCollegeAndUniversity } = evaluateDeptHeadApprovalTransition({
      hasAnyAsset,
      totalEstimatedCost: requestCost,
      smallRequestMaxCost: maxSmallCost,
    });

    const stepsToCreate: Array<{
      level: string;
      decision: ApprovalDecision;
      actorId: string;
      comment: string | null;
    }> = [
      {
        level: "DEPT_HEAD",
        decision: ApprovalDecision.APPROVED,
        actorId: params.actor.id,
        comment: params.comment?.trim() || null,
      },
    ];

    if (skippedCollegeAndUniversity) {
      stepsToCreate.push(
        {
          level: "COLLEGE_APPROVER",
          decision: ApprovalDecision.SKIPPED,
          actorId: params.actor.id,
          comment: `Auto-skipped (consumables <= ${maxSmallCost} threshold)`,
        },
        {
          level: "UNIVERSITY_APPROVER",
          decision: ApprovalDecision.SKIPPED,
          actorId: params.actor.id,
          comment: `Auto-skipped (consumables <= ${maxSmallCost} threshold)`,
        }
      );
    }

    return prisma.$transaction(async (tx) => {
      const updated = await tx.request.update({
        where: { id: reqRecord.id },
        data: {
          status: nextStatus,
          exceedsBudget: false,
          approvalSteps: { create: stepsToCreate },
        },
      });

      // Record REQUEST_COMMITMENT and increment college spentBudget when moving to APPROVED_FOR_STORE
      if (
        nextStatus === RequestStatus.APPROVED_FOR_STORE &&
        reqRecord.fulfillmentRoute === "STORE_PAYMENT_DRIVER"
      ) {
        await tx.college.update({
          where: { id: college.id },
          data: {
            spentBudget: { increment: requestCost },
          },
        });  

        await tx.budgetTransaction.create({
          data: {
            transactionNumber: `BTX-${reqRecord.requestNumber}`,
            collegeId: college.id,
            requestId: reqRecord.id,
            type: TransactionType.REQUEST_COMMITMENT,
            amount: requestCost.toFixed(2),
            description: `Budget commitment for ${reqRecord.requestNumber}`,
            createdById: params.actor.id,
          },
        });
      }

      return updated;
    });
  }

  const nextStatus =
    reqRecord.status === RequestStatus.PENDING_COLLEGE
      ? RequestStatus.PENDING_UNIVERSITY
      : RequestStatus.APPROVED_FOR_STORE;

  return prisma.$transaction(async (tx) => {
    const updated = await tx.request.update({
      where: { id: reqRecord.id },
      data: {
        status: nextStatus,
        exceedsBudget: false,
        approvalSteps: {
          create: {
            level: currentLevel,
            decision: ApprovalDecision.APPROVED,
            actorId: params.actor.id,
            comment: params.comment?.trim() || null,
          },
        },
      },
    });

    // Record REQUEST_COMMITMENT and increment college spentBudget when moving to APPROVED_FOR_STORE
    if (
      nextStatus === RequestStatus.APPROVED_FOR_STORE &&
      reqRecord.fulfillmentRoute === "STORE_PAYMENT_DRIVER"
    ) {
      await tx.college.update({
        where: { id: college.id },
        data: {
          spentBudget: { increment: requestCost },
        },
      });

      await tx.budgetTransaction.create({
        data: {
          transactionNumber: `BTX-${reqRecord.requestNumber}`,
          collegeId: college.id,
          requestId: reqRecord.id,
          type: TransactionType.REQUEST_COMMITMENT,
          amount: requestCost.toFixed(2),
          description: `Budget commitment for ${reqRecord.requestNumber}`,
          createdById: params.actor.id,
        },
      });
    }

    return updated;
  });
}

export async function cancelRequest(requestId: string, requesterId: string) {
  const reqRecord = await prisma.request.findUnique({ where: { id: requestId } });
  if (!reqRecord) throw new AppError(404, "Request not found.");
  if (reqRecord.requesterId !== requesterId) {
    throw new AppError(403, "Only the requester can cancel this request.");
  }

  const cancellable: RequestStatus[] = [
    RequestStatus.PENDING_DEPT_HEAD,
    RequestStatus.PENDING_COLLEGE,
    RequestStatus.PENDING_UNIVERSITY,
    RequestStatus.CHANGES_REQUESTED,
  ];
  if (!cancellable.includes(reqRecord.status)) {
    throw new AppError(409, "Cannot cancel a request after final approval.");
  }

  return prisma.request.update({
    where: { id: requestId },
    data: {
      status: RequestStatus.CANCELLED,
      approvalSteps: {
        create: {
          level: "STAFF",
          decision: ApprovalDecision.CANCELLED,
          actorId: requesterId,
          comment: "Cancelled by requester.",
        },
      },
    },
  });
}

export async function processStoreFulfillment(params: {
  requestId: string;
  storeKeeperId: string;
  selectedAssetIdsByLine?: Record<string, string[]>;
  comment?: string;
}) {
  const allowedStatuses: RequestStatus[] = [
    RequestStatus.APPROVED_FOR_STORE,
    RequestStatus.PARTIALLY_ISSUED,
    RequestStatus.READY_FOR_ISSUE,
  ];

  return prisma.$transaction(async (tx) => {
    const reqRecord = await tx.request.findUnique({
      where: { id: params.requestId },
      include: {
        lines: { include: { item: true } },
      },
    });
    if (!reqRecord) throw new AppError(404, "Request not found.");
    if (!allowedStatuses.includes(reqRecord.status)) {
      throw new AppError(
        409,
        `Request status ${reqRecord.status} is not ready for store fulfillment.`
      );
    }

    let issuedAnythingNow = false;
    let totalRemainingAcrossAllLines = 0;
    let totalIssuedAcrossAllLines = 0;

    for (const line of reqRecord.lines) {
      const remaining = line.quantityRequested - line.quantityIssued;
      if (remaining <= 0) {
        totalIssuedAcrossAllLines += line.quantityIssued;
        continue;
      }

      if (line.item.type === ItemType.CONSUMABLE) {
        const freshItem = await tx.item.findUniqueOrThrow({ where: { id: line.itemId } });
        const qtyToIssue = Math.min(remaining, freshItem.currentStock);

        if (qtyToIssue > 0) {
          await applyConsumableMovement(tx, {
            itemId: line.itemId,
            type: MovementType.OUT,
            quantity: qtyToIssue,
            reason: `Issued for ${reqRecord.requestNumber}`,
            performedById: params.storeKeeperId,
            requestId: reqRecord.id,
          });

          await tx.requestLine.update({
            where: { id: line.id },
            data: { quantityIssued: { increment: qtyToIssue } },
          });
          issuedAnythingNow = true;
        }

        const newIssued = line.quantityIssued + qtyToIssue;
        totalIssuedAcrossAllLines += newIssued;
        totalRemainingAcrossAllLines += line.quantityRequested - newIssued;
      } else {
        const chosenAssetIds = params.selectedAssetIdsByLine?.[line.id] ?? [];
        if (chosenAssetIds.length > remaining) {
          throw new AppError(400, `Too many assets selected for ${line.item.name}.`);
        }

        for (const assetId of chosenAssetIds) {
          await issueAssetUnit(tx, {
            assetId,
            holderId: reqRecord.requesterId,
            reason: `Request ${reqRecord.requestNumber}`,
            performedById: params.storeKeeperId,
            requestId: reqRecord.id,
          });
        }

        if (chosenAssetIds.length > 0) {
          await tx.requestLine.update({
            where: { id: line.id },
            data: { quantityIssued: { increment: chosenAssetIds.length } },
          });
          issuedAnythingNow = true;
        }

        const newIssued = line.quantityIssued + chosenAssetIds.length;
        totalIssuedAcrossAllLines += newIssued;
        totalRemainingAcrossAllLines += line.quantityRequested - newIssued;
      }
    }

    let nextStatus: RequestStatus;
    if (totalRemainingAcrossAllLines === 0) {
      nextStatus = RequestStatus.PAYMENT_AND_DRIVER;
    } else if (totalIssuedAcrossAllLines > 0) {
      nextStatus = RequestStatus.PARTIALLY_ISSUED;
    } else {
      nextStatus = RequestStatus.AWAITING_PROCUREMENT;
    }

    const summary =
      nextStatus === RequestStatus.PAYMENT_AND_DRIVER
        ? "All items issued from Central Store. Routed to Payment & Driver handling."
        : issuedAnythingNow
        ? "Available stock issued. Remaining shortage forwarded to Procurement."
        : "Out of stock in Central Store. Forwarded to Procurement.";

    const updated = await tx.request.update({
      where: { id: reqRecord.id },
      data: {
        status: nextStatus,
        approvalSteps: {
          create: {
            level: "STORE_KEEPER",
            decision: ApprovalDecision.APPROVED,
            actorId: params.storeKeeperId,
            comment: params.comment?.trim() || summary,
          },
        },
      },
    });

    return updated;
  });
}

export async function confirmRequestReceipt(requestId: string, requesterId: string) {
  const reqRecord = await prisma.request.findUnique({ where: { id: requestId } });
  if (!reqRecord) throw new AppError(404, "Request not found.");
  if (reqRecord.requesterId !== requesterId) {
    throw new AppError(403, "Only the requester can confirm receipt.");
  }
  if (reqRecord.status !== RequestStatus.ISSUED_PENDING_CONFIRMATION) {
    throw new AppError(409, "Request is not awaiting receipt confirmation.");
  }

  return prisma.request.update({
    where: { id: requestId },
    data: {
      status: RequestStatus.COMPLETED,
      completedAt: new Date(),
      approvalSteps: {
        create: {
          level: "STAFF",
          decision: ApprovalDecision.APPROVED,
          actorId: requesterId,
          comment: "Requester confirmed physical receipt of all items.",
        },
      },
    },
  });
}

export async function dispatchPaymentAndDriver(params: {
  requestId: string;
  actorId: string;
  paymentReference: string;
  driverName: string;
  driverPlate: string;
}) {
  const reqRecord = await prisma.request.findUnique({ where: { id: params.requestId } });
  if (!reqRecord) throw new AppError(404, "Request not found.");
  if (reqRecord.status !== RequestStatus.PAYMENT_AND_DRIVER) {
    throw new AppError(409, "Request is not awaiting payment & driver handling.");
  }

  return prisma.request.update({
    where: { id: reqRecord.id },
    data: {
      status: RequestStatus.ISSUED_PENDING_CONFIRMATION,
      paymentReference: params.paymentReference,
      paymentClearedAt: new Date(),
      driverName: params.driverName,
      driverPlate: params.driverPlate,
      approvalSteps: {
        create: {
          level: "PAYMENT_DRIVER",
          decision: ApprovalDecision.APPROVED,
          actorId: params.actorId,
          comment: `Payment Ref: ${params.paymentReference} | Driver: ${params.driverName} (${params.driverPlate})`,
        },
      },
    },
  });
}
export async function requestAdminPurchaseApproval(
  requestId: string,
  procurementUserId: string,
  comment?: string
) {
  const reqRecord = await prisma.request.findUnique({ where: { id: requestId } });
  if (!reqRecord) throw new AppError(404, "Request not found.");
  if (
    reqRecord.status !== RequestStatus.AWAITING_PROCUREMENT &&
    reqRecord.status !== RequestStatus.PARTIALLY_ISSUED
  ) {
    throw new AppError(409, `Request status ${reqRecord.status} is not awaiting procurement review.`);
  }

  return prisma.request.update({
    where: { id: reqRecord.id },
    data: {
      status: RequestStatus.PENDING_ADMIN_PURCHASE,
      approvalSteps: {
        create: {
          level: "PROCUREMENT",
          decision: ApprovalDecision.SUBMITTED,
          actorId: procurementUserId,
          comment: comment?.trim() || "Out of stock — requesting Admin approval to purchase.",
        },
      },
    },
  });
}

export async function adminDecidePurchase(
  requestId: string,
  adminId: string,
  approve: boolean,
  comment?: string
) {
  const reqRecord = await prisma.request.findUnique({ where: { id: requestId } });
  if (!reqRecord) throw new AppError(404, "Request not found.");
  if (reqRecord.status !== RequestStatus.PENDING_ADMIN_PURCHASE) {
    throw new AppError(409, "Request is not awaiting Admin purchase approval.");
  }
  if (!approve && (!comment || comment.trim().length < 3)) {
    throw new AppError(400, "A rejection reason is required.");
  }

  return prisma.request.update({
    where: { id: reqRecord.id },
    data: {
      status: approve ? RequestStatus.ADMIN_APPROVED_FOR_PO : RequestStatus.REJECTED,
      ...(!approve ? { rejectionReason: comment!.trim() } : {}),
      approvalSteps: {
        create: {
          level: "ADMIN",
          decision: approve ? ApprovalDecision.APPROVED : ApprovalDecision.REJECTED,
          actorId: adminId,
          comment: comment?.trim() || (approve ? "Approved for Procurement PO." : null),
        },
      },
    },
  });
}