"use strict";

/**
 * Creates a fresh, migrated, empty database for integration tests that need
 * one of their own (e.g. the admin audit tests), and optionally runs a test file
 * against it.
 *
 *   npm run test:db:reset                      recreate <DB_NAME>_test and migrate it
 *   npm run test:integration:audit             recreate it, then run the admin audit tests
 *   npm run test:integration:sectors           recreate, seed (--seed), run the sector access tests
 *
 * --seed also runs every seeder plus the sample staff accounts, so tests can
 * use the standard roles, sectors and accounts.
 *
 * Uses the same server and credentials as .env. The test database name is
 * TEST_DB_NAME, or DB_NAME + "_test". For safety it only ever drops a database
 * whose name ends in "_test".
 */

const path = require("path");
const { spawnSync } = require("child_process");
require("dotenv").config({ path: path.join(__dirname, "..", ".env"), quiet: true });
const { Client } = require("pg");

const backendDir = path.join(__dirname, "..");
const {
  DB_HOST = "localhost",
  DB_PORT = "5432",
  DB_USER,
  DB_PASSWORD,
  DB_NAME,
  NODE_ENV,
} = process.env;
const testDbName = process.env.TEST_DB_NAME || `${DB_NAME}_test`;

const fail = (message) => {
  console.error(`test-db: ${message}`);
  process.exit(1);
};

if (NODE_ENV === "production") fail("refusing to run with NODE_ENV=production.");
if (!DB_USER || !DB_NAME) fail("DB_USER and DB_NAME must be set in backend/.env.");
if (!/^[a-z0-9_]+_test$/.test(testDbName)) {
  fail(`test database name "${testDbName}" must be lowercase letters, digits or _ and end in "_test".`);
}
if (testDbName === DB_NAME) fail("the test database must not be the main database.");

const run = (command, args, env) => {
  const result = spawnSync(command, args, {
    cwd: backendDir,
    stdio: "inherit",
    shell: process.platform === "win32",
    env: { ...process.env, ...env },
  });
  return result.status ?? 1;
};

(async () => {
  // 1. Drop and recreate the test database (connect to the server's "postgres" database)
  const admin = new Client({
    host: DB_HOST, port: Number(DB_PORT), user: DB_USER, password: DB_PASSWORD, database: "postgres",
  });
  await admin.connect();
  try {
    await admin.query(
      "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
      [testDbName],
    );
    await admin.query(`DROP DATABASE IF EXISTS "${testDbName}"`);
    await admin.query(`CREATE DATABASE "${testDbName}"`);
    console.log(`test-db: created empty database ${testDbName}`);
  } finally {
    await admin.end();
  }

  // 2. Run every migration against it
  const migrateStatus = run("npx", ["sequelize-cli", "db:migrate", "--env", "test"], {
    DB_NAME: testDbName,
    NODE_ENV: "test",
  });
  if (migrateStatus !== 0) fail("migrations failed on the test database.");
  console.log(`test-db: ${testDbName} is migrated and empty`);

  // 2b. Optionally seed it like a fresh server, plus the sample staff accounts
  if (process.argv.includes("--seed")) {
    const dbEnv = { DB_NAME: testDbName, NODE_ENV: "test" };
    if (run("npx", ["sequelize-cli", "db:seed:all", "--env", "test"], dbEnv) !== 0) fail("seeders failed.");
    const staff = ["sequelize-cli", "db:seed", "--env", "test", "--seeders-path", "seeders/demo",
      "--seed", "20261129100100-demo-staff-accounts.js"];
    if (run("npx", staff, dbEnv) !== 0) fail("sample staff accounts failed.");
    console.log(`test-db: ${testDbName} is seeded`);
  }

  // 3. Optionally run a test file against it
  const runIndex = process.argv.indexOf("--run");
  if (runIndex !== -1) {
    const testFile = process.argv[runIndex + 1];
    if (!testFile) fail("--run needs a test file.");
    const url = `postgres://${encodeURIComponent(DB_USER)}:${encodeURIComponent(DB_PASSWORD || "")}@${DB_HOST}:${DB_PORT}/${testDbName}`;
    process.exit(
      run("node", ["--test", "--test-force-exit", "--test-concurrency=1", testFile], {
        ADMIN_AUDIT_TEST_DATABASE_URL: url,
        TEST_DATABASE_URL: url,
        NODE_ENV: "test",
      }),
    );
  }
})().catch((error) => fail(error.message));
