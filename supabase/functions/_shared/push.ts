import {jwtVerify, type JWTVerifyGetKey} from "npm:jose@6.1.2";
import {HttpError} from "./http.ts";

export async function verifyPush(token: string, keys: JWTVerifyGetKey, audience: string, email: string) {
  const {payload} = await jwtVerify(token, keys, {
    algorithms: ["RS256"], audience, issuer: ["accounts.google.com", "https://accounts.google.com"],
    requiredClaims: ["exp", "iat"],
  }).catch(() => { throw new HttpError(401, "Invalid notification authentication."); });
  if (payload.email !== email || payload.email_verified !== true) {
    throw new HttpError(403, "Unexpected notification sender.");
  }
}
