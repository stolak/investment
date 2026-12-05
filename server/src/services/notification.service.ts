import { prisma } from '../utils/prisma.js';
import { httpError, serialize, shortId } from '../utils/helpers.js';
import type { AuthUser } from '../types/express/index.js';

/** List AppNotification for the current user (org-scoped). */
export async function listMine(actor: AuthUser, opts?: { unread_only?: boolean; limit?: number }) {
  const rows = await prisma.appNotification.findMany({
    where: {
      organisationId: actor.organisationId,
      OR: [{ userId: actor.id }, { userId: null }],
      ...(opts?.unread_only ? { isRead: false } : {})
    },
    orderBy: { createdAt: 'desc' },
    take: opts?.limit ?? 50
  });
  return serialize(rows);
}

export async function markRead(actor: AuthUser, id: string) {
  const row = await prisma.appNotification.findFirst({
    where: {
      id,
      organisationId: actor.organisationId,
      OR: [{ userId: actor.id }, { userId: null }]
    }
  });
  if (!row) throw httpError(404, 'Notification not found');
  const updated = await prisma.appNotification.update({
    where: { id },
    data: { isRead: true }
  });
  return serialize(updated);
}

/** Optional helper for future workflow fanout (not wired by default). */
export async function createNotification(params: {
  organisationId: string;
  userId?: string | null;
  title: string;
  body: string;
  link?: string | null;
}) {
  const row = await prisma.appNotification.create({
    data: {
      id: shortId('ntf'),
      organisationId: params.organisationId,
      userId: params.userId ?? null,
      title: params.title,
      body: params.body,
      link: params.link ?? null
    }
  });
  return serialize(row);
}

/**
 * Pending counts mirroring dashboard work queues — for header badge.
 * Sums pending_approval across txns / subs / reds / nav.
 */
export async function pendingCounts(actor: AuthUser) {
  const orgId = actor.organisationId;
  const [pending_transactions, pending_subscriptions, pending_redemptions, pending_nav] =
    await Promise.all([
      prisma.investmentTransaction.count({
        where: { organisationId: orgId, status: 'pending_approval' }
      }),
      prisma.subscription.count({
        where: { organisationId: orgId, status: 'pending_approval' }
      }),
      prisma.redemption.count({
        where: { organisationId: orgId, status: 'pending_approval' }
      }),
      prisma.navRecord.count({
        where: { organisationId: orgId, status: 'pending_approval' }
      })
    ]);

  const pending_approvals =
    pending_transactions + pending_subscriptions + pending_redemptions + pending_nav;

  return serialize({
    pending_approvals,
    pending_transactions,
    pending_subscriptions,
    pending_redemptions,
    pending_nav
  });
}
