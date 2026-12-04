import { baseURL as testBase } from "./config.mjs";
import assert from "node:assert/strict";
import {
  activitySuggestions,
  reviewedSignals,
} from "../src/services/profileSignals.js";
import { chromium } from "playwright";
const model = {
  profile: { skills: "CSS" },
  posts: [
    {
      id: 1,
      title: "Learning React",
      description: "First experiment",
      skills: "React",
      recommendationUse: true,
    },
  ],
  profileReviews: {},
};
const suggestion = activitySuggestions(model)[0];
model.profileReviews[suggestion.id] = {
  status: "Accepted",
  skill: "React",
  destination: "learning",
  revision: suggestion.revision,
};
assert.equal(reviewedSignals(model).length, 1);
assert.equal(model.profile.skills, "CSS");
model.posts[0].description = "Changed evidence";
assert.equal(reviewedSignals(model).length, 0);
model.posts = [];
assert.equal(activitySuggestions(model).length, 0);
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(testBase + "/profile");
await page.getByRole("button", { name: /Review Accessibility from/ }).click();
await page.getByRole("button", { name: "Save reviewed update" }).click();
await page
  .getByRole("heading", { name: "Reviewed activity updates" })
  .waitFor();
await page.reload();
await page
  .getByRole("heading", { name: "Reviewed activity updates" })
  .waitFor();
assert.ok(
  !(await page.locator(".detail-grid .tags").innerText()).includes(
    "Accessibility",
  ),
);
await browser.close();
console.log(
  "PASS: review, persistence, no expertise inference, source edit/delete invalidation",
);
