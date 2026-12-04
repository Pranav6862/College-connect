import { baseURL as testBase } from "./config.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch();
const p = await b.newPage();
await p.goto(testBase + "/skills");
await p.getByRole("button", { name: "Connect", exact: true }).first().click();
await p
  .getByLabel("Message", { exact: true })
  .fill("I would like to learn interface design.");
await p.getByRole("button", { name: "Save request" }).click();
await p.getByRole("button", { name: /Connection requests/ }).click();
await p.getByText("Pending", { exact: true }).waitFor();
await p.reload();
await p.getByRole("button", { name: "Withdraw request" }).click();
await p.getByText("Withdrawn", { exact: true }).waitFor();
await p.goto(testBase + "/workshops");
await p.getByRole("button", { name: "Register", exact: true }).click();
await p.getByRole("button", { name: "Cancel registration" }).waitFor();
await p.getByLabel("Preview role").selectOption("faculty");
await p
  .getByRole("navigation", { name: "Main navigation", exact: true })
  .getByRole("link", { name: "Workshops", exact: true })
  .click();
await p.getByRole("button", { name: "Registrations & attendance" }).click();
await p.getByRole("button", { name: "Mark attended" }).click();
await p.getByText("Attended", { exact: true }).waitFor();
await p.getByRole("button", { name: "Close dialog" }).click();
await p.getByRole("button", { name: "Cancel workshop", exact: true }).click();
await p.getByRole("button", { name: "Confirm cancellation" }).click();
await p.getByText("Cancelled", { exact: true }).waitFor();
await b.close();
console.log(
  "PASS: connection persistence/withdrawal, registration, attendance, workshop cancellation",
);
