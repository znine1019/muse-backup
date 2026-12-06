'use strict';

const {
  AUDIT_ACTIONS,
  COLLECTIONS,
  MEMBERSHIP_STATUS,
  REVIEW_STATUS,
  ROLES,
  USER_STATUS
} = require('../lib/constants');
const { fail } = require('../lib/errors');
const { getPerformanceEvent } = require('../lib/performance-events');
const { deterministicId } = require('../lib/repository');
const { loadActiveActor, loadOptionalUser } = require('../lib/session');
const {
  getOrCreateRegistrationUser,
  resolveRegistrationIdentity
} = require('../lib/registration-account');
const { getDocumentOrNull } = require('../lib/transaction');
const { validateCoachProfilePayload } = require('../lib/validation');

function readableCoachProfile(profile) {
  if (!profile) {
    return null;
  }
  return {
    id: profile._id,
    userId: profile.userId,
    name: profile.name || '',
    identityNote: profile.identityNote || '',
    reviewStatus: profile.reviewStatus || '',
    reviewComment: profile.reviewComment || '',
    currentReviewId: profile.currentReviewId || '',
    submittedAt: profile.submittedAt || null,
    reviewedAt: profile.reviewedAt || null,
    source: profile.source || ''
  };
}

function createCoachActions({ repository }) {
  async function getCoachProfile({ identity }) {
    const user = await loadOptionalUser(repository, identity);
    if (!user) {
      return {
        userStatus: 'unregistered',
        registered: false,
        pendingProfileType: '',
        roles: [],
        profile: null
      };
    }
    const profile = await repository.getCoachProfile(user._id);
    return {
      userStatus: user.status,
      registered: true,
      pendingProfileType: user.pendingProfileType || '',
      roles: user.roles || [],
      profile: readableCoachProfile(profile)
    };
  }

  async function submitCoachProfile({ identity, payload }) {
    const input = validateCoachProfilePayload(payload);
    const registration = await resolveRegistrationIdentity(
      repository,
      identity,
      ROLES.COACH
    );
    const profileId = repository.coachProfileIdForUser(registration.userId);

    return repository.db.runTransaction(async (transaction) => {
      const account = await getOrCreateRegistrationUser(
        repository,
        transaction,
        registration
      );
      const { user: currentUser, userReference } = account;
      const profileReference = transaction
        .collection(COLLECTIONS.COACH_PROFILES)
        .doc(profileId);
      const currentProfile = await getDocumentOrNull(profileReference);
      if (
        currentProfile &&
        currentProfile.reviewStatus === REVIEW_STATUS.APPROVED
      ) {
        fail('COACH_PROFILE_APPROVED', '教练实名资料已通过审核，无需重复提交。');
      }
      if (
        currentProfile &&
        currentProfile.reviewStatus === REVIEW_STATUS.PENDING
      ) {
        fail('REVIEW_ALREADY_PENDING', '教练实名资料正在审核中，请勿重复提交。');
      }
      if (
        currentUser.status === USER_STATUS.PENDING_REVIEW &&
        currentUser.pendingProfileType &&
        currentUser.pendingProfileType !== ROLES.COACH
      ) {
        fail(
          'REGISTRATION_ALREADY_PENDING',
          '当前账号已有待审核注册资料，请先完成原审核。'
        );
      }

      const existingCoach = (currentUser.roles || []).includes(ROLES.COACH);
      const source = existingCoach ? 'legacy_backfill' : 'self_registration';
      const nextSubmissionCount =
        (Number(currentProfile && currentProfile.submissionCount) || 0) + 1;
      const reviewId = deterministicId(
        'coach_review',
        currentUser._id,
        nextSubmissionCount
      );
      const nextStatus =
        currentUser.status === USER_STATUS.ACTIVE
          ? USER_STATUS.ACTIVE
          : USER_STATUS.PENDING_REVIEW;
      const submittedAt = repository.db.serverDate();

      await profileReference.set({
        data: {
          userId: currentUser._id,
          name: input.name,
          identityNote: input.identityNote,
          reviewStatus: REVIEW_STATUS.PENDING,
          reviewComment: '',
          currentReviewId: reviewId,
          submittedAt,
          reviewedBy: '',
          reviewedAt: null,
          source,
          submissionCount: nextSubmissionCount,
          createdAt:
            (currentProfile && currentProfile.createdAt) ||
            repository.db.serverDate(),
          updatedAt: repository.db.serverDate(),
          schemaVersion: 1
        }
      });

      await transaction
        .collection(COLLECTIONS.REGISTRATION_REVIEWS)
        .doc(reviewId)
        .set({
          data: {
            reviewId,
            userId: currentUser._id,
            profileId,
            profileType: ROLES.COACH,
            status: REVIEW_STATUS.PENDING,
            comment: '',
            requestedTrainingGroupId: '',
            submittedAt: repository.db.serverDate(),
            reviewedBy: '',
            reviewedAt: null
          }
        });

      await userReference.update({
        data: {
          status: nextStatus,
          pendingProfileType: ROLES.COACH,
          updatedAt: repository.db.serverDate()
        }
      });

      await transaction
        .collection(COLLECTIONS.AUDIT_LOGS)
        .doc(deterministicId('audit_coach_profile', currentUser._id, reviewId))
        .set({
          data: {
            actorUserId: currentUser._id,
            action: AUDIT_ACTIONS.COACH_PROFILE_SUBMITTED,
            targetType: 'user',
            targetId: currentUser._id,
            result: 'success',
            metadata: {
              profileType: ROLES.COACH,
              backfillExistingCoach: existingCoach
            },
            createdAt: repository.db.serverDate()
          }
        });

      return {
        status: nextStatus,
        pendingProfileType: ROLES.COACH,
        profile: readableCoachProfile({
          _id: profileId,
          userId: currentUser._id,
          name: input.name,
          identityNote: input.identityNote,
          reviewStatus: REVIEW_STATUS.PENDING,
          currentReviewId: reviewId,
          source
        })
      };
    });
  }

  const GROUP_MEMBERS_MAX_LIMIT = 100;

  function formatLatestPerformance(record) {
    if (!record) {
      return null;
    }
    const def = getPerformanceEvent(record.eventCode);
    const eventName = record.eventName || (def && def.name) || record.eventCode || '';
    const unit = record.unit || (def && def.unit) || '';
    const num = Number(record.value);
    let displayValue = `${record.value}${unit ? ` ${unit}` : ''}`;
    if (unit === '秒' && Number.isFinite(num) && num >= 60) {
      const minutes = Math.floor(num / 60);
      const seconds = Math.round((num % 60) * 100) / 100;
      const whole = Math.floor(seconds);
      const frac = Math.round((seconds - whole) * 100);
      const secText = frac > 0
        ? `${String(whole).padStart(2, '0')}.${String(frac).padStart(2, '0')}`
        : String(whole).padStart(2, '0');
      displayValue = `${minutes}分${secText}秒`;
    }
    return {
      eventCode: record.eventCode || '',
      eventName,
      value: record.value,
      unit,
      achievedAt: record.achievedAt || '',
      displayValue
    };
  }

  function resolveMemberStatus(user, profile) {
    if (!user) {
      return { accountStatus: 'unverified', statusLabel: '未实名', verified: false };
    }
    if (user.status === USER_STATUS.DISABLED) {
      return { accountStatus: 'disabled', statusLabel: '已停用', verified: false };
    }
    if (user.status === USER_STATUS.REJECTED) {
      return { accountStatus: 'rejected', statusLabel: '已驳回', verified: false };
    }
    if (user.status === USER_STATUS.PENDING_REVIEW) {
      return { accountStatus: 'pending_review', statusLabel: '待审核', verified: false };
    }
    if (user.status === USER_STATUS.PENDING_PROFILE || !profile) {
      return { accountStatus: 'pending_profile', statusLabel: '未实名', verified: false };
    }
    if (profile.reviewStatus !== REVIEW_STATUS.APPROVED) {
      return {
        accountStatus:
          profile.reviewStatus === REVIEW_STATUS.REJECTED ? 'rejected' : 'pending_review',
        statusLabel:
          profile.reviewStatus === REVIEW_STATUS.REJECTED ? '资料已驳回' : '资料待审核',
        verified: false
      };
    }
    return { accountStatus: 'active', statusLabel: '正常', verified: true };
  }

  async function listGroupMembers({ identity, payload }) {
    const actor = await loadActiveActor(repository, identity, [
      ROLES.COACH,
      ROLES.DEVELOPER
    ]);
    const isDeveloper = actor.roles.includes(ROLES.DEVELOPER);

    const requestedGroupId =
      typeof payload.groupId === 'string' ? payload.groupId.trim() : '';
    const rawLimit = payload.limit === undefined ? GROUP_MEMBERS_MAX_LIMIT : Number(payload.limit);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(GROUP_MEMBERS_MAX_LIMIT, Math.max(1, Math.floor(rawLimit)))
      : GROUP_MEMBERS_MAX_LIMIT;
    const rawOffset = payload.offset === undefined ? 0 : Number(payload.offset);
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.floor(rawOffset)) : 0;

    let allowedGroups = [];
    if (isDeveloper) {
      const allGroups = await repository.listAllTrainingGroups();
      allowedGroups = (allGroups || []).filter((group) => group && !group.deletedAt);
    } else {
      const coachGroupIds = Array.from(
        new Set((await repository.getCoachGroupIds(actor._id)) || [])
      ).filter(Boolean);
      const groupsMap = await repository.getGroupsMap(coachGroupIds);
      allowedGroups = coachGroupIds
        .map((id) => groupsMap.get(id))
        .filter((group) => group && !group.deletedAt);
    }

    allowedGroups.sort((left, right) =>
      String(left.name || '').localeCompare(String(right.name || ''), 'zh-CN')
    );
    const allowedGroupMap = new Map(allowedGroups.map((group) => [group._id, group]));
    const allowedGroupIds = allowedGroups.map((group) => group._id);

    let targetGroupIds = allowedGroupIds;
    if (requestedGroupId) {
      if (!allowedGroupMap.has(requestedGroupId)) {
        if (isDeveloper) {
          fail('TRAINING_GROUP_NOT_FOUND', '指定的训练组不存在。');
        }
        fail('OUT_OF_SCOPE', '只能查看本人负责训练组的学生名单。');
      }
      targetGroupIds = [requestedGroupId];
    }

    const groupOptions = allowedGroups.map((group) => ({
      id: group._id,
      name: group.name || '未命名训练组',
      seasonLabel: group.seasonLabel || '',
      enabled: Boolean(group.enabled)
    }));

    if (!targetGroupIds.length) {
      if (isDeveloper) {
        await repository.writeAudit({
          actorUserId: actor._id,
          action: AUDIT_ACTIONS.COACH_GROUP_MEMBERS_VIEWED,
          targetType: 'training_group',
          targetId: requestedGroupId || 'all',
          result: 'success',
          metadata: {
            scope: requestedGroupId || 'all',
            groupCount: 0,
            returnedCount: 0,
            total: 0
          }
        });
      }
      return {
        groups: groupOptions,
        selectedGroupId: requestedGroupId,
        members: [],
        total: 0,
        limit,
        offset,
        hasMore: false
      };
    }

    const membershipResult = await repository.listMembershipsForGroups(targetGroupIds, {
      statuses: [MEMBERSHIP_STATUS.ACTIVE]
    });
    const activeMemberships = (membershipResult && membershipResult.records) || [];

    const memberGroupIdsMap = new Map();
    for (const item of activeMemberships) {
      if (!item || !item.userId || !item.groupId) {
        continue;
      }
      if (!allowedGroupMap.has(item.groupId)) {
        continue;
      }
      if (!memberGroupIdsMap.has(item.userId)) {
        memberGroupIdsMap.set(item.userId, new Set());
      }
      memberGroupIdsMap.get(item.userId).add(item.groupId);
    }

    const candidateUserIds = Array.from(memberGroupIdsMap.keys());
    const [usersMap, profilesMap] = await Promise.all([
      repository.getUsersMap(candidateUserIds),
      repository.getProfilesMap(candidateUserIds)
    ]);

    const entries = [];
    for (const userId of candidateUserIds) {
      const user = usersMap.get(userId) || null;
      if (user && user.status === USER_STATUS.DELETED) {
        continue;
      }
      const profile = profilesMap.get(userId) || null;
      const statusInfo = resolveMemberStatus(user, profile);
      const groupIds = Array.from(memberGroupIdsMap.get(userId) || []);
      const groupNames = groupIds
        .map((id) => {
          const group = allowedGroupMap.get(id);
          return group ? group.name : '';
        })
        .filter(Boolean);

      entries.push({
        userId,
        name: statusInfo.verified
          ? (profile && profile.name) || '学生'
          : (profile && profile.name) || '未实名学生',
        groupIds,
        groupNames,
        accountStatus: statusInfo.accountStatus,
        statusLabel: statusInfo.statusLabel,
        verified: statusInfo.verified,
        primaryEventName: statusInfo.verified
          ? (profile && (profile.primaryEventName || profile.primaryTrainingProject)) || ''
          : ''
      });
    }

    entries.sort((left, right) => {
      if (left.verified !== right.verified) {
        return left.verified ? -1 : 1;
      }
      return String(left.name).localeCompare(String(right.name), 'zh-CN');
    });

    const total = entries.length;
    const pagedEntries = entries.slice(offset, offset + limit);
    const hasMore = offset + pagedEntries.length < total;

    const verifiedPageIds = pagedEntries
      .filter((item) => item.verified)
      .map((item) => item.userId);
    const latestPerformanceMap = new Map();
    if (verifiedPageIds.length) {
      const perfResult = await repository.listApprovedPerformanceRecordsForStatistics({
        studentUserIds: verifiedPageIds,
        maxRecords: 2000
      });
      for (const record of (perfResult && perfResult.records) || []) {
        if (!record || !record.studentUserId) {
          continue;
        }
        const prev = latestPerformanceMap.get(record.studentUserId);
        const curDate = String(record.achievedAt || '');
        const prevDate = prev ? String(prev.achievedAt || '') : '';
        if (!prev || curDate >= prevDate) {
          latestPerformanceMap.set(record.studentUserId, record);
        }
      }
    }

    const members = pagedEntries.map((item) => ({
      userId: item.userId,
      name: item.name,
      groupIds: item.groupIds,
      groupNames: item.groupNames,
      accountStatus: item.accountStatus,
      statusLabel: item.statusLabel,
      primaryEventName: item.primaryEventName,
      latestPerformance: item.verified
        ? formatLatestPerformance(latestPerformanceMap.get(item.userId))
        : null,
      canViewProfile: item.verified
    }));

    if (isDeveloper) {
      await repository.writeAudit({
        actorUserId: actor._id,
        action: AUDIT_ACTIONS.COACH_GROUP_MEMBERS_VIEWED,
        targetType: 'training_group',
        targetId: requestedGroupId || 'all',
        result: 'success',
        metadata: {
          scope: requestedGroupId || 'all',
          groupCount: targetGroupIds.length,
          returnedCount: members.length,
          total
        }
      });
    }

    return {
      groups: groupOptions,
      selectedGroupId: requestedGroupId,
      members,
      total,
      limit,
      offset,
      hasMore
    };
  }

  return {
    'coach.get_profile': getCoachProfile,
    'coach.submit_profile': submitCoachProfile,
    'coach.list_group_members': listGroupMembers
  };
}

module.exports = createCoachActions;
