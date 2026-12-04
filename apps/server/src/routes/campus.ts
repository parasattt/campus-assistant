import type { FastifyInstance } from "fastify";
import { askSchema, campusTools } from "@sdu/shared";
import { z } from "zod";
import { ApiError } from "../errors";
import type { campusRepository } from "../repositories/campus";

export function registerCampus(
  app: FastifyInstance,
  repository: ReturnType<typeof campusRepository>,
) {
  const campus = repository.campus();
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
  app.post("/assistant/ask", (request) => {
    const input = askSchema.parse(request.body);
    return campusTools(campus, input.lang).ask(input);
  });
}
