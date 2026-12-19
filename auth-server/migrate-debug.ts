import "dotenv/config";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

async function main() {
  const db = drizzle(process.env.DATABASE_URL!);
  try {
    await migrate(db, { migrationsFolder: "./drizzle" });
    console.log("Migrations applied");
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

main();
