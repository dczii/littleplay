import {adminHeaders, endpoint, env, HttpError, parentId} from "../_shared/http.ts";

Deno.serve(endpoint(async request => {
  const id = await parentId(request);
  const response = await fetch(env("SUPABASE_URL") + "/auth/v1/admin/users/" + encodeURIComponent(id), {
    method: "DELETE", headers: adminHeaders(),
  });
  if (!response.ok) throw new HttpError(503, "Account deletion could not be completed.");
  return {deleted: true};
}));
