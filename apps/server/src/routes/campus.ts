import type { FastifyInstance } from "fastify";
import { askSchema, campusTools } from "@sdu/shared";
import { z } from "zod";
import { ApiError } from "../errors";
import type { campusRepository } from "../repositories/campus";
import { createRewriter, type LlmClient } from "../services/llm";

export function registerCampus(
  app: FastifyInstance,
  repository: ReturnType<typeof campusRepository>,
  llm: LlmClient | null = null,
) {
  const campus = repository.campus();
  const rewriter = llm ? createRewriter(llm, campus) : null;
  app.get("/health", () => ({ status: "ok" }));
  app.get("/campus", () => campus);
  app.get("/places", () => campus.places);
  app.get("/places/:id", (request) => {
    const { id } = z.object({ id: z.string() }).parse(request.params);
    const place = repository.place(id);
    if (!place)
      throw new ApiError(
        404,
        "PLACE_NOT_FOUND",
        `No campus place with ID ${id}`,
      );
    return place;
  });
  app.get("/floors", () => campus.floors);
  app.get("/schedule", () => campus.schedule);
  app.get("/routes", () => campus.links);
  app.post("/assistant/ask", async (request) => {
    const input = askSchema.parse(request.body);
    const tools = campusTools(campus, input.lang);
    const answer = tools.tryAsk(input);
    if (answer) return answer;

    const rewrite = await rewriter?.rewrite(
      input.question,
      input.lang,
      request.ip,
    );
    if (rewrite) {
      const rewrittenAnswer = tools.tryAsk({
        ...input,
        question: rewrite.question,
      });
      if (rewrittenAnswer && rewrite.verify(rewrittenAnswer))
        return rewrittenAnswer;
    }
    return tools.ask(input);
  });
}
