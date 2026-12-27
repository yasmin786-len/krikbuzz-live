const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true });

const prefDefaults = { liveMatch: true, wickets: true, predictions: true, leaderboard: true, reminders: true, ai: true };
const boolPrefs = Object.fromEntries(Object.keys(prefDefaults).map((k) => [k, { type: Boolean, default: true }]));

const User = model('User', new Schema({
  name: { type: String, required: true, trim: true, maxlength: 60 },
  username: { type: String, required: true, unique: true, trim: true, maxlength: 24 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, select: false },
  googleId: { type: String, unique: true, sparse: true },
  role: { type: String, enum: ['fan', 'admin'], default: 'fan' },
  tokenVersion: { type: Number, default: 0 },
  college: { type: String, default: '', maxlength: 80 },
  avatar: { type: String, default: '' },
  favoriteTeams: [String],
  prefs: boolPrefs,
  settings: {
    theme: { type: String, enum: ['dark', 'light', 'system'], default: 'dark' },
    timeZone: { type: String, default: 'Asia/Kolkata' },
    refreshInterval: { type: Number, default: 15 },
    visibility: { type: String, enum: ['public', 'private'], default: 'public' },
  },
}, { timestamps: true }));

const team = { name: String, short: String, flag: String, players: [String] };
const Match = model('Match', new Schema({
  series: { type: String, required: true },
  tournament: { type: String, required: true },
  title: String,
  venue: String,
  umpires: String,
  toss: String,
  startTime: { type: Date, required: true },
  status: { type: String, enum: ['upcoming', 'live', 'completed'], default: 'upcoming' },
  maxOvers: { type: Number, default: 20 },
  teams: { type: [team], validate: (v) => v.length === 2 },
  battingFirst: { type: Number, default: 0 },
  lastSeq: { type: Number, default: 0 },
  state: { type: Schema.Types.Mixed, default: null },
  summaries: { type: [Schema.Types.Mixed], default: [] },
  followers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true, minimize: false }));

const deliverySchema = new Schema({
  match: ref('Match'),
  seq: { type: Number, required: true },
  innings: Number,
  over: Number,
  ball: Number,
  striker: String,
  nonStriker: String,
  bowler: String,
  runsBat: { type: Number, default: 0 },
  extraType: { type: String, enum: ['wide', 'noball', 'bye', 'legbye', null], default: null },
  extraRuns: { type: Number, default: 0 },
  wicket: { type: { type: String }, playerOut: String, fielder: String },
  commentary: String,
  aiCommentary: { type: Boolean, default: false },
}, { timestamps: true });
deliverySchema.index({ match: 1, seq: 1 }, { unique: true });
const Delivery = model('Delivery', deliverySchema);

const predictionSchema = new Schema({
  user: ref('User'),
  match: ref('Match'),
  innings: { type: Number, required: true },
  over: { type: Number, required: true },
  bucket: { type: String, enum: ['low', 'mid', 'high'], required: true },
  status: { type: String, enum: ['pending', 'settled'], default: 'pending' },
  actualRuns: Number,
  actualBucket: String,
  points: { type: Number, default: 0 },
  settledAt: Date,
}, { timestamps: true });
predictionSchema.index({ user: 1, match: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ match: 1, status: 1 });
const Prediction = model('Prediction', predictionSchema);

const messageSchema = new Schema({
  match: ref('Match'),
  channel: { type: String, required: true },
  user: ref('User'),
  text: { type: String, required: true, maxlength: 300 },
  reactions: [{ user: { type: Schema.Types.ObjectId }, emoji: String }],
  removed: { type: Boolean, default: false },
}, { timestamps: true });
messageSchema.index({ match: 1, channel: 1, createdAt: -1 });
const Message = model('Message', messageSchema);

const notificationSchema = new Schema({
  user: ref('User'),
  type: { type: String, enum: ['live', 'wicket', 'prediction', 'leaderboard', 'reminder', 'ai', 'system'] },
  title: String,
  body: String,
  match: { type: Schema.Types.ObjectId, ref: 'Match' },
  read: { type: Boolean, default: false },
  key: String,
}, { timestamps: true });
notificationSchema.index({ user: 1, createdAt: -1 });
notificationSchema.index({ user: 1, key: 1 }, { unique: true, partialFilterExpression: { key: { $type: 'string' } } });
const Notification = model('Notification', notificationSchema);

module.exports = { User, Match, Delivery, Prediction, Message, Notification, prefDefaults };
