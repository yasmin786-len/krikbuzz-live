const { User, Notification } = require('../models');
const { publish } = require('../redis');

const PREF = { live: 'liveMatch', wicket: 'wickets', prediction: 'predictions', leaderboard: 'leaderboard', reminder: 'reminders', ai: 'ai' };

// Creates one notification per opted-in user; `key` makes repeated events idempotent.
async function notify(filter, data) {
  const pref = PREF[data.type];
  const users = await User.find({ ...filter, ...(pref && { [`prefs.${pref}`]: { $ne: false } }) }, '_id').lean();
  if (!users.length) return 0;
  let docs = [];
  try {
    docs = await Notification.insertMany(users.map((u) => ({ ...data, user: u._id })), { ordered: false });
  } catch (e) {
    if (e.code !== 11000 && !e.writeErrors) throw e;
    docs = e.insertedDocs || [];
  }
  await Promise.all(docs.map((n) => publish({ kind: 'notification', userId: String(n.user), notification: n })));
  return docs.length;
}

async function sendReminders(now = new Date()) {
  const { Match } = require('../models');
  const soon = await Match.find({ status: 'upcoming', startTime: { $gt: now, $lte: new Date(+now + 30 * 60000) } }).lean();
  for (const m of soon) {
    const mins = Math.max(1, Math.round((m.startTime - now) / 60000));
    await notify({}, { type: 'reminder', title: 'Upcoming Match Reminder', match: m._id, key: `reminder:${m._id}`,
      body: `${m.teams[0].short} vs ${m.teams[1].short} starts in ${mins} minutes.` });
  }
}
module.exports = { notify, sendReminders };
