"use strict";
const fs = require("node:fs");
const assert = require("node:assert/strict");
const source = fs.readFileSync("index.js", "utf8");
const admin = fs.readFileSync("lib/admin-system.js", "utf8");
const checks = [
  ["owner greeting preserved", source.includes("ارحبي اميرة السيرفر ও")],
  ["10 minute owner cooldown preserved", source.includes("const COOLDOWN = 10 * 60 * 1000")],
  ["No Roles commands preserved", source.includes('command === "!noroles"') && source.includes('command === "!unnoroles"')],
  ["staff commands preserved", ["!owners","!mods","!staff","!admins","!addowner","!removeowner","!addmod","!removemod"].every(x=>source.includes(x))],
  ["DM commands preserved", source.includes('name: "dm"') && source.includes('name: "dmall"')],
  ["VIP panel present", admin.includes('text === "#vip"') && admin.includes('message.reply(panel("home"))')],
  ["command directory present", admin.includes('text === "#cmd"')],
  ["hash-prefixed command compatibility", admin.includes('raw.startsWith("#")') && source.includes('command.startsWith("#")')],
  ["capture system removed", !/FateCore|fate-capture|captures|async function capture/i.test(admin+source)],
  ["command role and alias controls", admin.includes("roleIds") && admin.includes("aliases")],
  ["persistent settings", admin.includes("settings.json") && admin.includes("commands.json")],
  ["VIP panel is posted in the current channel", admin.includes('message.reply(panel("home"))') && !admin.includes("message.author.send(panel")],
  ["VIP image uploads are supported and stored", admin.includes('getUploadedFiles("image", false)') && admin.includes("writeBuffer(destination, bytes)")],
  ["VIP save errors are reported", admin.includes("تعذر تنفيذ العملية أو حفظها")]
];
for (const [name, ok] of checks) {
  console.log((ok ? "PASS " : "FAIL ") + name);
  assert.ok(ok, name);
}
console.log("All static project checks passed.");
