import { campusSchema, type Campus } from "@sdu/shared";
import { NetworkError, RequestError, type Api } from "../api/client";

const cacheKey = "sdunav.campus.v1";

export async function loadCampus(api: Api): Promise<Campus> {
  let campus: Campus;
  try {
    campus = await api.campus();
  } catch (error) {
    if (
      !(error instanceof NetworkError) &&
      !(error instanceof RequestError && error.status >= 500)
    )
      throw error;
    const data = localStorage.getItem(cacheKey);
    if (!data) throw error;
    return campusSchema.parse(JSON.parse(data));
  }
  try {
    localStorage.setItem(cacheKey, JSON.stringify(campus));
  } catch (error) {
    console.warn("Campus data could not be saved for offline use", error);
  }
  return campus;
}
