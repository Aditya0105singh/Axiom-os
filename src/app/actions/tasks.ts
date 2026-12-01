"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/current-user";
import { resolveTask } from "@/server/services/tasks";
import { limited } from "@/server/security/rate-limit";

const Input = z.object({ taskId: z.string().regex(/^tsk_[\w]+$/).max(80), note: z.string().max(280).default("") });

export async function resolveTaskAction(input: z.input<typeof Input>) {
  const user = await requireUser();
  const rl = await limited("task");
  if (rl) return { error: rl } as const;
  const p = Input.safeParse(input);
  if (!p.success) return { error: "Invalid task." } as const;
  try {
    await resolveTask(user, p.data.taskId, p.data.note);
    revalidatePath("/tasks");
    return { ok: true } as const;
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not resolve the task." } as const;
  }
}
