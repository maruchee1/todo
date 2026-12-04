import mongoose from "mongoose";
import { afterAll, beforeEach, inject } from "vitest";
import { connectDb } from "@/lib/mongodb";

process.env.MONGODB_URI = inject("mongoUri");

beforeEach(async () => {
  const { connection } = await connectDb();
  await Promise.all(
    Object.values(connection.collections).map((c) => c.deleteMany({})),
  );
});

afterAll(async () => {
  await mongoose.disconnect();
  delete (globalThis as { __mongoose?: unknown }).__mongoose;
});
