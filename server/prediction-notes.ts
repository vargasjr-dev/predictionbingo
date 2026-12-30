import { z } from "zod";

export const predictionNotes = z.string().trim().max(5000)
  .refine(value => !value.includes("\0"))
  .transform(value => value || null).nullable().optional();
