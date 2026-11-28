import assert from "node:assert/strict";
import { test } from "node:test";
import { cleanRepo } from "../src/lib/wanted-repo";

test("wanted repo: only plain owner/name values are kept", () => {
  assert.equal(cleanRepo("sam/habit-app"), "sam/habit-app");
  assert.equal(cleanRepo(" sam/habit.app_2 "), "sam/habit.app_2");
  for (const bad of ["", "sam", "sam/", "/x", "a/b/c", "sam/..", "sam/<script>", "https://github.com/sam/x", 42, null]) {
    assert.equal(cleanRepo(bad), null, String(bad));
  }
});
