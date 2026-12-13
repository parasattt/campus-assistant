import { z } from "zod";

export const languageSchema = z.enum(["en", "ru", "kk"]);
export type Language = z.infer<typeof languageSchema>;
export const blockSchema = z.enum([
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
  "H",
  "I",
]);
const floorSchema = z.int().min(1).max(3);
const idSchema = z.string().regex(/^[a-zA-Z0-9-]{1,100}$/);
const localized = z.object({ en: z.string(), ru: z.string(), kk: z.string() });
const point = z.tuple([z.number(), z.number()]);
const placeType = z.enum([
  "block",
  "classroom",
  "lecture_hall",
  "venue",
  "library",
  "entrance",
  "service",
  "canteen",
  "cafe",
  "shop",
  "medical",
  "sport",
]);
export const placeSchema = z.object({
  id: idSchema,
  b: blockSchema,
  f: floorSchema,
  type: placeType,
  cat: z.enum([
    "block",
    "rooms",
    "halls",
    "study",
    "services",
    "food",
    "health",
    "sport",
  ]),
  code: z.string().optional(),
  alt: z.string().optional(),
  barrel: z.int().min(1).max(4).optional(),
  pos: point.optional(),
  key: z.literal(1).optional(),
  hwing: z.literal(1).optional(),
  between: z.literal(1).optional(),
  icon: z.string().optional(),
  n: localized.optional(),
  kw: z.string().optional(),
});
export type Place = z.infer<typeof placeSchema>;
type Block = Place["b"];
const lines = z.array(z.string());
export const campusSchema = z.object({
  places: z.array(placeSchema).min(1),
  faculty: z.partialRecord(
    blockSchema,
    localized.extend({ lbl: z.object({ en: lines, ru: lines, kk: lines }) }),
  ),
  order: z.array(blockSchema),
  links: z.record(blockSchema, z.array(blockSchema)),
  anchors: z.record(blockSchema, point),
  wings: z.partialRecord(blockSchema, point),
  barrels: z.record(z.string(), point),
  floors: z.array(floorSchema),
  schedule: z
    .array(
      z.object({
        placeId: idSchema,
        time: localized,
        subject: localized,
        demo: z.boolean(),
      }),
    )
    .min(1),
});
export type Campus = z.infer<typeof campusSchema>;

export const clarifyOptionSchema = z.object({
  id: idSchema.optional(),
  label: z.string().min(1).max(120),
  detail: z.string().max(200).optional(),
  query: z.string().trim().min(1).max(1000),
});
export type ClarifyOption = z.infer<typeof clarifyOptionSchema>;

export const clarifyContentSchema = z.object({
  kind: z.literal("clarify"),
  prompt: z.string().min(1).max(300),
  options: z.array(clarifyOptionSchema).min(2).max(9),
});
export type ClarifyContent = z.infer<typeof clarifyContentSchema>;

export const contentSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("places"),
    items: z
      .array(z.object({ id: idSchema, title: z.string(), detail: z.string() }))
      .max(20),
  }),
  z.object({
    kind: z.literal("route"),
    from: idSchema,
    to: idSchema,
    path: z.array(blockSchema),
    steps: z.array(z.string()),
    ef: floorSchema,
    target: z.string(),
    isBlock: z.boolean(),
    entranceNote: z.string(),
  }),
  clarifyContentSchema,
]);
export type AnswerContent = z.infer<typeof contentSchema>;
export const askSchema = z.object({
  question: z.string().trim().min(1).max(1000),
  lang: languageSchema,
  focus: idSchema.nullable(),
  here: idSchema.nullable(),
  clarification: clarifyContentSchema.nullable().optional(),
});
export type AskInput = z.infer<typeof askSchema>;
export const answerSchema = z.object({
  text: z.string(),
  content: contentSchema.nullable(),
  focus: idSchema.nullable(),
  here: idSchema.nullable(),
});
export type Answer = z.infer<typeof answerSchema>;
export type Route =
  | { same: true; from: Place; to: Place }
  | {
      same?: false;
      from: Place;
      to: Place;
      sf: number;
      ef: number;
      path: Block[];
      steps: string[];
    };

export const ratingSchema = z.enum(["up", "down"]);
export type Rating = z.infer<typeof ratingSchema>;
export const newTurnSchema = z.object({
  id: idSchema,
  createdAt: z.int().min(0).max(8640000000000000),
  question: askSchema.shape.question,
  answer: z.string().min(1).max(8000),
  content: contentSchema.nullable(),
  contextLocation: idSchema.nullable().optional(),
});
export const turnSchema = newTurnSchema.extend({
  feedback: ratingSchema.optional(),
  feedbackAt: z.int().min(0).max(8640000000000000).optional(),
});
export type Turn = z.infer<typeof turnSchema>;
export const favoritesSchema = z.array(idSchema).max(500);
export const sessionSchema = z.object({
  user: z.object({ email: z.email() }).nullable(),
  csrf: z.string().min(32),
  googleClientId: z.string().nullable(),
  devAuth: z.boolean(),
  examAuth: z.boolean().default(false),
});
export type Session = z.infer<typeof sessionSchema>;

export function feedbackExport(
  turns: readonly Turn[],
  user: string | null,
  now: number,
) {
  return {
    exportedAt: new Date(now).toISOString(),
    user,
    items: turns.flatMap((turn) =>
      turn.feedback
        ? [
            {
              id: turn.id,
              askedAt: new Date(turn.createdAt).toISOString(),
              ratedAt:
                turn.feedbackAt === undefined
                  ? null
                  : new Date(turn.feedbackAt).toISOString(),
              rating: turn.feedback === "up" ? "helpful" : "not_helpful",
              question: turn.question,
              answer: turn.answer,
            },
          ]
        : [],
    ),
  };
}
