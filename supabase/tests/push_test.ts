import {createLocalJWKSet, exportJWK, generateKeyPair, SignJWT} from "npm:jose@6.1.2";
import {verifyPush} from "../functions/_shared/push.ts";

Deno.test("only a verified Pub/Sub signer for this audience and push identity is accepted", async () => {
  const key = await generateKeyPair("RS256");
  const impostor = await generateKeyPair("RS256");
  const keys = createLocalJWKSet({keys: [{...await exportJWK(key.publicKey), kid: "google"}]});
  const audience = "https://test/notifications";
  const email = "littleplay-push@example.invalid";
  const sign = (aud = audience, sender = email, trusted = true, verified = true) =>
    new SignJWT({email: sender, email_verified: verified}).setProtectedHeader({alg: "RS256", kid: "google"})
      .setIssuer("https://accounts.google.com").setAudience(aud).setIssuedAt().setExpirationTime("5m")
      .sign(trusted ? key.privateKey : impostor.privateKey);
  await verifyPush(await sign(), keys, audience, email);
  for (const candidate of [await sign("other"), await sign(audience, "other@example.invalid"),
      await sign(audience, email, false), await sign(audience, email, true, false), "unsigned"]) {
    let rejected = false;
    try { await verifyPush(candidate, keys, audience, email); } catch { rejected = true; }
    if (!rejected) throw Error("Untrusted notification was accepted");
  }
});
