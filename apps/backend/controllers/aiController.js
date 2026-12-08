const Issue = require('../models/Issue');
const AiAnalysis = require('../models/AiAnalysis');
const { analyzeIssuePayload } = require('../services/aiAnalyzerService');

exports.analyzeBug = async (req, res, next) => {
  try {
    const { issueId, checkKey, title, description, evidence, severity } = req.body;

    let targetTitle = title;
    let targetDescription = description || '';
    let targetEvidence = evidence || '';
    let targetSeverity = severity || 'Medium';
    let targetCheckKey = checkKey || 'custom';
    let projectId = null;
    let resolvedIssueId = null;

    if (issueId) {
      const issue = await Issue.findOne({ _id: issueId, userId: req.user.id }).lean();
      if (!issue) {
        return res.status(404).json({ message: 'Issue not found.' });
      }
      targetTitle = issue.title;
      targetDescription = issue.description;
      targetEvidence = issue.evidence;
      targetSeverity = issue.severity;
      targetCheckKey = issue.checkKey;
      projectId = issue.projectId;
      resolvedIssueId = issue._id;
    }

    if (!targetTitle || !String(targetTitle).trim()) {
      return res.status(400).json({ message: 'Provide an issueId or an issue title to analyze.' });
    }

    const analysisResult = await analyzeIssuePayload({
      checkKey: targetCheckKey,
      title: targetTitle,
      description: targetDescription,
      evidence: targetEvidence,
      severity: targetSeverity
    });

    const record = await AiAnalysis.create({
      userId: req.user.id,
      projectId,
      issueId: resolvedIssueId,
      checkKey: targetCheckKey,
      issueTitle: String(targetTitle).trim(),
      ...analysisResult
    });

    res.status(201).json({ analysis: record });
  } catch (err) {
    next(err);
  }
};

exports.getAnalysisHistory = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || '1', 10));
    const limit = Math.min(50, Math.max(10, parseInt(req.query.limit || '20', 10)));
    const skip = (page - 1) * limit;

    const [total, history] = await Promise.all([
      AiAnalysis.countDocuments({ userId: req.user.id }),
      AiAnalysis.find({ userId: req.user.id })
        .populate('projectId', 'name url')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean()
    ]);

    res.json({
      history,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) }
    });
  } catch (err) {
    next(err);
  }
};
