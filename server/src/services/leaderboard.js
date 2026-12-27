const mongoose = require('mongoose');
const { Prediction, User, Match } = require('../models');

// Points are always summed from settled predictions, so they can never drift.
async function standings({ scope = 'overall', matchId, name } = {}) {
  const filter = { status: 'settled' };
  if (scope === 'match') filter.match = new mongoose.Types.ObjectId(matchId);
  if (scope === 'series' || scope === 'tournament') {
    filter.match = { $in: await Match.find({ [scope]: name }).distinct('_id') };
  }
  const rows = await Prediction.aggregate([
    { $match: filter },
    { $group: {
      _id: '$user', points: { $sum: '$points' }, predictions: { $sum: 1 },
      correct: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } }, matches: { $addToSet: '$match' },
    } },
    { $sort: { points: -1, correct: -1, predictions: 1, _id: 1 } },
  ]);
  const users = new Map((await User.find({ _id: { $in: rows.map((r) => r._id) } }, 'username avatar settings.visibility').lean())
    .map((u) => [String(u._id), u]));
  return rows.filter((r) => users.has(String(r._id))).map((r, i) => {
    const u = users.get(String(r._id));
    return {
      userId: String(r._id), rank: i + 1, username: u.username, avatar: u.avatar,
      private: u.settings?.visibility === 'private', points: r.points, predictions: r.predictions,
      correct: r.correct, matches: r.matches.length, accuracy: Math.round((r.correct * 100) / r.predictions),
    };
  });
}

// Hide identity of private profiles from everyone except themselves.
const publicRow = (row, viewerId) => {
  const { private: hidden, ...rest } = row;
  return hidden && row.userId !== viewerId ? { ...rest, userId: null, username: 'Private fan', avatar: '' } : rest;
};
module.exports = { standings, publicRow };
