const { Request } = require('../models/request.model');
const { User } = require('../models/user.model');
const requestService = require('./request.service');
const delegationService = require('./delegation.service');

async function getDashboardData(userId, userRole) {
  const leaveBalance = await requestService.getLeaveBalanceSummary(userId);

  if (userRole === 'Employee') {
    const [allMy, recent] = await Promise.all([
      Request.find({ ownerId: userId }).select('status'),
      Request.find({ ownerId: userId })
        .populate('ownerId', 'name')
        .sort({ createdAt: -1 })
        .limit(5),
    ]);

    const countsByStatus = allMy.reduce((acc, r) => {
      acc[r.status] = (acc[r.status] || 0) + 1;
      return acc;
    }, {});

    return {
      role: userRole,
      leaveBalance,
      countsByStatus,
      totalRequests: allMy.length,
      recentRequests: recent.map(requestService.mapRequest),
    };
  }

  if (userRole === 'Manager') {
    const [inboxData, teamUsers] = await Promise.all([
      requestService.getInboxRequests(userId, userRole, { page: 1, limit: 5 }),
      User.find({ managerId: userId }).select('_id'),
    ]);
    const teamIds = teamUsers.map((u) => u._id);
    const recentTeam = await Request.find({ ownerId: { $in: teamIds } })
      .populate('ownerId', 'name')
      .sort({ createdAt: -1 })
      .limit(5);

    const delegators = await delegationService.getActiveDelegatorIds(userId);

    return {
      role: userRole,
      leaveBalance,
      pendingApprovalsCount: inboxData.pagination.total,
      activeDelegationsInCount: delegators.length,
      teamSize: teamIds.length,
      recentRequests: recentTeam.map(requestService.mapRequest),
    };
  }

  // HR or Admin
  const [allReqs, activeUsersCount, recent] = await Promise.all([
    Request.find().select('status'),
    User.countDocuments({ isActive: true }),
    Request.find()
      .populate('ownerId', 'name')
      .sort({ createdAt: -1 })
      .limit(5),
  ]);

  const countsByStatus = allReqs.reduce((acc, r) => {
    acc[r.status] = (acc[r.status] || 0) + 1;
    return acc;
  }, {});

  return {
    role: userRole,
    leaveBalance,
    totalRequests: allReqs.length,
    activeUsersCount,
    countsByStatus,
    recentRequests: recent.map(requestService.mapRequest),
  };
}

module.exports = { getDashboardData };
