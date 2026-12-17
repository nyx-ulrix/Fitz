/** Self-check for the demo overlay. Run: npx tsx src/app/lib/demo.check.ts */
import assert from "node:assert/strict";
import { clearDemoChanges, handleDemoWrite, isDemoToken, mergeDemoResponse } from "./demo";

const jwt = (claims: object) => `x.${btoa(JSON.stringify(claims))}.y`;
assert.equal(isDemoToken(jwt({ app_metadata: { demo: true } })), true);
assert.equal(isDemoToken(jwt({ app_metadata: {} })), false);
assert.equal(isDemoToken("garbage"), false);

const server = { items: [{ id: "a", name: "Tee" }, { id: "b", name: "Jeans" }] };
mergeDemoResponse("/wardrobe", server);
handleDemoWrite("/wardrobe/a", "PUT", { name: "White tee" });
handleDemoWrite("/wardrobe/b", "DELETE", {});
const added = handleDemoWrite("/wardrobe", "POST", { name: "Blazer" })!.item as { id: string };
const merged = mergeDemoResponse("/wardrobe", server).items as { id: string; name: string }[];
assert.deepEqual(merged.map((i) => i.name), ["White tee", "Blazer"]);
assert.ok(added.id.startsWith("demo-"));
assert.equal(handleDemoWrite("/wardrobe", "GET", {}), undefined);
assert.throws(() => handleDemoWrite("/jams/join", "POST", { code: "X" }));

mergeDemoResponse("/profile", { profile: { id: "u", name: "Demo" } });
handleDemoWrite("/profile", "PUT", { name: "Me" });
assert.equal((mergeDemoResponse("/profile", { profile: { id: "u", name: "Demo" } }).profile as { name: string }).name, "Me");

clearDemoChanges();
assert.equal((mergeDemoResponse("/wardrobe", server).items as unknown[]).length, 2);
console.log("demo check: ok");
