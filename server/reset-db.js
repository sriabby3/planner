'use strict';

const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'planner.sqlite');

function main() {
  try {
    if (fs.existsSync(DB_PATH)) {
      fs.unlinkSync(DB_PATH);
      console.log(`Deleted DB file: ${DB_PATH}`);
    } else {
      console.log(`DB file not found (nothing to delete): ${DB_PATH}`);
    }

    console.log('Next time you start the server, the DB will be recreated from schema.sql.');
  } catch (err) {
    console.error('Failed to reset DB:', err);
    process.exitCode = 1;
  }
}

main();
