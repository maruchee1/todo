import { NextResponse } from "next/server";
import { parseBody, route } from "@/lib/api";
import { goalSchema } from "@/lib/validation";
import { Goal } from "@/models/Goal";

export const GET = route(async () => {
  const goals = await Goal.find().sort({ createdAt: 1 }).lean();
  return NextResponse.json(goals);
});

export const POST = route(async (request) => {
  const goal = await Goal.create(await parseBody(request, goalSchema));
  return NextResponse.json(goal.toObject(), { status: 201 });
});
