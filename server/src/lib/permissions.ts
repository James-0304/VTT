import { RowDataPacket } from 'mysql2/promise';
import { query } from '../config/db';
import { Errors } from './errors';

export interface CampaignAccess {
  campaignId: number;
  ownerId: number;
  visibility: 'public' | 'private';
  status: string;
  isOwner: boolean;
  isMember: boolean;
  memberId: number | null;
  memberRole: 'player' | 'co_gm' | 'spectator' | null;
  characterId: number | null;
}

export async function getCampaignAccess(
  campaignId: number,
  userId: number
): Promise<CampaignAccess> {
  const rows = await query<RowDataPacket[]>(
    `SELECT c.id, c.owner_id, c.visibility, c.status,
            cm.id AS member_id, cm.role AS member_role, cm.character_id
     FROM campaigns c
     LEFT JOIN campaign_members cm
       ON cm.campaign_id = c.id AND cm.user_id = ? AND cm.status = 'active'
     WHERE c.id = ? AND c.deleted_at IS NULL`,
    [userId, campaignId]
  );

  if (rows.length === 0) {
    throw Errors.notFound('Campaign not found.');
  }

  const row = rows[0];
  const ownerId = Number(row.owner_id);
  const isOwner = ownerId === userId;
  const isMember = Boolean(row.member_id);

  return {
    campaignId: Number(row.id),
    ownerId,
    visibility: row.visibility,
    status: row.status,
    isOwner,
    isMember,
    memberId: row.member_id ? Number(row.member_id) : null,
    memberRole: row.member_role ?? null,
    characterId: row.character_id ? Number(row.character_id) : null,
  };
}

export async function requireCampaignOwner(
  campaignId: number,
  userId: number
): Promise<CampaignAccess> {
  const access = await getCampaignAccess(campaignId, userId);
  if (!access.isOwner) {
    throw Errors.forbidden('NOT_CAMPAIGN_OWNER', 'Only the campaign owner can perform this action.');
  }
  return access;
}

export async function requireCampaignMemberOrOwner(
  campaignId: number,
  userId: number
): Promise<CampaignAccess> {
  const access = await getCampaignAccess(campaignId, userId);
  if (!access.isOwner && !access.isMember) {
    if (access.visibility === 'private') {
      throw Errors.notFound('Campaign not found.');
    }
    throw Errors.forbidden('NOT_MEMBER', 'You must be a member of this campaign.');
  }
  return access;
}
