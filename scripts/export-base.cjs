// Export the same baseline the browser loads, including workbook additions and corrections.
const path = require('node:path');
const root = path.resolve(process.argv[2]);
global.window = {};
for (const file of ['jobs.js', 'positions.js', 'workbook.js']) require(path.join(root, file));
process.stdout.write(JSON.stringify({roles: window.POSITIONS, notices: window.RECRUITMENT}));
