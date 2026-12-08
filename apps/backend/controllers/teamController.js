const User = require('../models/User');
const Issue = require('../models/Issue');
const ProjectMember = require('../models/ProjectMember');
const IssueComment = require('../models/IssueComment');
const ActivityLog = require('../models/ActivityLog');
const { authorizeProjectAccess } = require('../services/rbacService');

async function logActivity({ projectId, actor, actionType, summary }) {
  return ActivityLog.create({
    projectId,
    actorId: actor.id,
    actorName: actor.name || actor.email,
    actionType,
    summary
  });
}

exports.getProjectTeam = async (req, res, next) => {
  try {
    const { project, role } = await authorizeProjectAccess(req.user, req.params.projectId, 'Viewer');
    const ownerUser = await User.findById(project.userId).select('name email').lean();

    const members = await ProjectMember.find({ projectId: project._id })
      .sort({ createdAt: 1 })
      .lean();

    const roster = [];
    if (ownerUser) {
      roster.push({
        _id: `owner_${ownerUser._id}`,
        userId: ownerUser._id,
        invitedEmail: ownerUser.email,
        memberName: ownerUser.name,
        role: 'Owner',
        status: 'Active',
        isPrimaryOwner: true
      });
    }
    for (const m of members) {
      if (ownerUser && m.invitedEmail === ownerUser.email) continue;
      roster.push(m);
    }

    const [activities, issues] = await Promise.all([
      ActivityLog.find({ projectId: project._id }).sort({ createdAt: -1 }).limit(30).lean(),
      Issue.find({ projectId: project._id }).sort({ status: 1, lastDetectedAt: -1 }).lean()
    ]);

    res.json({
      project: { _id: project._id, name: project.name, url: project.url },
      currentUserRole: role,
      members: roster,
      activities,
      issues
    });
  } catch (err) {
    next(err);
  }
};

exports.getPendingInvites = async (req, res, next) => {
  try {
    const email = (req.user.email || '').toLowerCase().trim();
    if (!email) return res.json({ invites: [] });

    const invites = await ProjectMember.find({ invitedEmail: email, status: 'Pending' })
      .populate('projectId', 'name url')
      .populate('invitedBy', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    res.json({ invites });
  } catch (err) {
    next(err);
  }
};

exports.acceptInvite = async (req, res, next) => {
  try {
    const email = (req.user.email || '').toLowerCase().trim();
    const invite = await ProjectMember.findOne({
      _id: req.params.inviteId,
      invitedEmail: email,
      status: 'Pending'
    });
    if (!invite) {
      return res.status(404).json({ message: 'Pending invitation not found.' });
    }

    invite.userId = req.user.id;
    invite.memberName = req.user.name || email;
    invite.status = 'Active';
    await invite.save();

    await logActivity({
      projectId: invite.projectId,
      actor: req.user,
      actionType: 'INVITE_ACCEPTED',
      summary: `${invite.memberName} (${email}) joined as ${invite.role}.`
    });

    res.json({ membership: invite });
  } catch (err) {
    next(err);
  }
};

exports.inviteMember = async (req, res, next) => {
  try {
    const { project, role } = await authorizeProjectAccess(req.user, req.params.projectId, 'Admin');
    const { email, memberRole = 'Member' } = req.body;

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ message: 'Valid email address is required.' });
    }
    if (!['Admin', 'Member', 'Viewer'].includes(memberRole)) {
      return res.status(400).json({ message: 'Role must be Admin, Member, or Viewer.' });
    }
    if (memberRole === 'Admin' && role !== 'Owner') {
      return res.status(403).json({ message: 'Only project Owners can assign Admin role.' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const existingUser = await User.findOne({ email: cleanEmail }).lean();

    if (existingUser && String(existingUser._id) === String(project.userId)) {
      return res.status(400).json({ message: 'This user is already the project Owner.' });
    }

    const membership = await ProjectMember.findOneAndUpdate(
      { projectId: project._id, invitedEmail: cleanEmail },
      {
        projectId: project._id,
        userId: existingUser ? existingUser._id : null,
        invitedEmail: cleanEmail,
        memberName: existingUser ? existingUser.name : cleanEmail.split('@')[0],
        role: memberRole,
        status: existingUser ? 'Active' : 'Pending',
        invitedBy: req.user.id
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    await logActivity({
      projectId: project._id,
      actor: req.user,
      actionType: 'MEMBER_INVITED',
      summary: `${req.user.name} added ${cleanEmail} as ${memberRole} (${membership.status}).`
    });

    res.status(201).json({ membership });
  } catch (err) {
    next(err);
  }
};

exports.updateMemberRole = async (req, res, next) => {
  try {
    const { project, role } = await authorizeProjectAccess(req.user, req.params.projectId, 'Admin');
    const { memberRole } = req.body;
    if (!['Admin', 'Member', 'Viewer'].includes(memberRole)) {
      return res.status(400).json({ message: 'Role must be Admin, Member, or Viewer.' });
    }
    if (memberRole === 'Admin' && role !== 'Owner') {
      return res.status(403).json({ message: 'Only project Owners can grant Admin role.' });
    }

    const member = await ProjectMember.findOneAndUpdate(
      { _id: req.params.memberId, projectId: project._id },
      { role: memberRole },
      { returnDocument: 'after' }
    );
    if (!member) {
      return res.status(404).json({ message: 'Team member not found.' });
    }

    await logActivity({
      projectId: project._id,
      actor: req.user,
      actionType: 'ROLE_UPDATED',
      summary: `${req.user.name} changed ${member.invitedEmail} role to ${memberRole}.`
    });

    res.json({ membership: member });
  } catch (err) {
    next(err);
  }
};

exports.removeMember = async (req, res, next) => {
  try {
    const { project } = await authorizeProjectAccess(req.user, req.params.projectId, 'Admin');
    const deleted = await ProjectMember.findOneAndDelete({
      _id: req.params.memberId,
      projectId: project._id
    });
    if (!deleted) {
      return res.status(404).json({ message: 'Team member not found.' });
    }

    await logActivity({
      projectId: project._id,
      actor: req.user,
      actionType: 'MEMBER_REMOVED',
      summary: `${req.user.name} removed ${deleted.invitedEmail} from project.`
    });

    res.json({ message: 'Team member removed.' });
  } catch (err) {
    next(err);
  }
};

exports.assignIssue = async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.issueId);
    if (!issue) {
      return res.status(404).json({ message: 'Issue not found.' });
    }

    const { project } = await authorizeProjectAccess(req.user, issue.projectId, 'Member');
    const { assigneeEmail } = req.body;

    let assignedObj = { userId: null, name: '', email: '' };
    if (assigneeEmail && assigneeEmail.trim()) {
      const cleanEmail = assigneeEmail.trim().toLowerCase();
      const targetUser = await User.findOne({ email: cleanEmail }).lean();
      assignedObj = {
        userId: targetUser ? targetUser._id : null,
        name: targetUser ? targetUser.name : cleanEmail,
        email: cleanEmail
      };
    }

    issue.assignedTo = assignedObj;
    issue.assignmentHistory.push({
      assignedToEmail: assignedObj.email || 'Unassigned',
      assignedToName: assignedObj.name || 'Unassigned',
      assignedByName: req.user.name || req.user.email,
      assignedAt: new Date()
    });
    await issue.save();

    await logActivity({
      projectId: project._id,
      actor: req.user,
      actionType: 'ISSUE_ASSIGNED',
      summary: `${req.user.name} assigned "${issue.title}" to ${assignedObj.email || 'Unassigned'}.`
    });

    res.json({ issue });
  } catch (err) {
    next(err);
  }
};

exports.getIssueComments = async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.issueId).lean();
    if (!issue) {
      return res.status(404).json({ message: 'Issue not found.' });
    }
    await authorizeProjectAccess(req.user, issue.projectId, 'Viewer');

    const comments = await IssueComment.find({ issueId: issue._id })
      .sort({ createdAt: 1 })
      .lean();
    res.json({ comments });
  } catch (err) {
    next(err);
  }
};

exports.addIssueComment = async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.issueId).lean();
    if (!issue) {
      return res.status(404).json({ message: 'Issue not found.' });
    }
    const { project } = await authorizeProjectAccess(req.user, issue.projectId, 'Member');

    const body = String(req.body.body || '').trim();
    if (!body) {
      return res.status(400).json({ message: 'Comment cannot be empty.' });
    }

    const comment = await IssueComment.create({
      projectId: project._id,
      issueId: issue._id,
      authorId: req.user.id,
      authorName: req.user.name || req.user.email,
      authorEmail: req.user.email,
      body
    });

    await logActivity({
      projectId: project._id,
      actor: req.user,
      actionType: 'COMMENT_ADDED',
      summary: `${req.user.name} commented on "${issue.title}".`
    });

    res.status(201).json({ comment });
  } catch (err) {
    next(err);
  }
};
