// Usage: npm run make-admin -- you@example.com
const mongoose = require('mongoose');
const config = require('../src/config');
const { User } = require('../src/models');

(async () => {
  await mongoose.connect(config.mongoUri);
  const email = String(process.argv[2] || '').toLowerCase();
  const user = await User.findOneAndUpdate({ email }, { role: 'admin' });
  console.log(user ? `${email} is now an admin. Reload the app.` : `No user with email "${email}". Sign up first.`);
  await mongoose.disconnect();
})();
