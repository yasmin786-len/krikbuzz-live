// Usage: npm run reset-password -- you@example.com NewPassword123
const mongoose = require('mongoose');
const bcrypt = require('bcrypt');
const config = require('../src/config');
const { User } = require('../src/models');

(async () => {
  const [email, password] = process.argv.slice(2);
  if (!email || !password || password.length < 8) return console.log('Give an email and a password of 8+ characters');
  await mongoose.connect(config.mongoUri);
  const user = await User.findOneAndUpdate({ email: email.toLowerCase() },
    { passwordHash: await bcrypt.hash(password, 12), $inc: { tokenVersion: 1 } });
  console.log(user ? 'Password updated.' : 'No such user.');
  await mongoose.disconnect();
})();
