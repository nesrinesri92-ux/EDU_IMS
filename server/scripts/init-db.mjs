import pg from "pg";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const rl = readline.createInterface({ input, output });

async function main() {
  console.log("=== University Inventory Database Setup ===");
  const pgPassword = await rl.question(
    "Enter your PostgreSQL 'postgres' superuser password: "
  );
  rl.close();

  const client = new pg.Client({
    host: "localhost",
    port: 5432,
    user: "postgres",
    password: pgPassword.trim(),
    database: "postgres",
  });

  try {
    await client.connect();
    console.log("Connected to PostgreSQL.");

    const userRes = await client.query(
      "SELECT 1 FROM pg_roles WHERE rolname = 'inventory'"
    );
    if (userRes.rowCount === 0) {
      await client.query(
        "CREATE USER inventory WITH PASSWORD 'inventory_secret_2026' CREATEDB"
      );
      console.log("Created user: inventory");
    } else {
      await client.query(
        "ALTER USER inventory WITH PASSWORD 'inventory_secret_2026' CREATEDB"
      );
      console.log("User 'inventory' existed — password & CREATEDB synced.");
    }

    const dbRes = await client.query(
      "SELECT 1 FROM pg_database WHERE datname = 'inventory_db'"
    );
    if (dbRes.rowCount === 0) {
      await client.query("CREATE DATABASE inventory_db OWNER inventory");
      console.log("Created database: inventory_db");
    } else {
      await client.query("ALTER DATABASE inventory_db OWNER TO inventory");
      console.log("Database 'inventory_db' existed — owner synced.");
    }

    const appClient = new pg.Client({
      host: "localhost",
      port: 5432,
      user: "postgres",
      password: pgPassword.trim(),
      database: "inventory_db",
    });
    await appClient.connect();
    await appClient.query("GRANT ALL ON SCHEMA public TO inventory");
    await appClient.end();

    console.log("Database setup complete!");
  } catch (err) {
    console.error("Setup failed:", err.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();