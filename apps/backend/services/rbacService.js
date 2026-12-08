const mongoose = require('mongoose');
const Project = require('../models/Project');
const ProjectMember = require('../models/ProjectMember');

const ROLE_WEIGHT = {
  Viewer: 1,
  Member: 2,
  Admin: 3,
  Owner: 4
};

function hasMinimumRole(userRole, minRole) {
  return (ROLE_WEIGHT[userRole] || 0) >= (ROLE_WEIGHT[minRole] || 99);
}

async function getAccessibleProjectIds(userId, userEmail = '') {
  const uid = mongoose.Types.ObjectId.isValid(userId) ? new mongoose.Types.ObjectId(userId) : userId;
  const owned = await Project.find({ userId: uid }).select('_id').lean();
  const memberQuery = [{ userId: uid, status: 'Active' }];
  if (userEmail) {
    memberQuery.push({ invitedEmail: userEmail.toLowerCase().trim(), status: 'Active' });
  }
  const memberships = await ProjectMember.find({ $or: memberQuery }).select('projectId').lean();

  const idSet = new Set();
  for (const p of owned) idSet.add(String(p._id));
  for (const m of memberships) idSet.add(String(m.projectId));

  return Array.from(idSet).map((id) => new mongoose.Types.ObjectId(id));
}

async function authorizeProjectAccess(user, projectId, minRole = 'Viewer') {
  if (!mongoose.Types.ObjectId.isValid(projectId)) {
    throw Object.assign(new Error('Invalid project ID.'), { statusCode: 400 });
  }

  const project = await Project.findById(projectId);
  if (!project) {
    throw Object.assign(new Error('Project not found.'), { statusCode: 404 });
  }

  // Original project creator is always Owner
  if (String(project.userId) === String(user.id)) {
    return { project, role: 'Owner' };
  }

  const member = await ProjectMember.findOne({
    projectId: project._id,
    status: 'Active',
    $or: [
      { userId: user.id },
      ...(user.email ? [{ invitedEmail: user.email.toLowerCase().trim() }] : [])
    ]
  }).lean();

  if (!member) {
    throw Object.assign(new Error('Project not found or access denied.'), { statusCode: 404 });
  }

  if (!hasMinimumRole(member.role, minRole)) {
    throw Object.assign(
      new Error(`Insufficient permissions. Requires ${minRole} role (your role: ${member.role}).`),
      { statusCode: 403 }
    );
  }

  return { project, role: member.role };
}

module.exports = {
  ROLE_WEIGHT,
  hasMinimumRole,
  getAccessibleProjectIds,
  authorizeProjectAccess
};
