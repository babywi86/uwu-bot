"use strict";
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createAdminSystem } = require("../lib/admin-system");

async function main() {
  const client = new EventEmitter();
  client.user = {
    tag: "uwu system#0001",
    username: "uwu system",
    id: "123456789012345678",
    displayAvatarURL: () => "https://example.com/avatar.png"
  };
  const admin = createAdminSystem(client, { isOwner: id => id === "111111111111111111" });

  assert.equal(typeof admin.resolveCommand, "function");
  assert.equal(admin.resolveCommand("!owners"), "!owners");
  assert.equal(admin.resolveCommand("!not-an-existing-command"), "!not-an-existing-command");
  assert.equal(admin.isCommandEnabled("!owners"), true);

  let privatePayload;
  let publicReply;
  const ownerMessage = {
    guild: { id: "222222222222222222" },
    content: "#vip",
    author: {
      id: "111111111111111111",
      bot: false,
      send: async payload => { privatePayload = payload; }
    },
    reply: async payload => { publicReply = payload; }
  };
  assert.equal(await admin.handleMessage(ownerMessage), true);
  assert.ok(privatePayload?.embeds?.length, "#vip must DM an Embed panel to the owner");
  assert.match(publicReply, /تم إرسال لوحة VIP/);

  let commandGuide;
  const commandMessage = {
    guild: { id: "222222222222222222" },
    content: "#cmd",
    author: { id: "333333333333333333", bot: false },
    reply: async payload => { commandGuide = payload; }
  };
  assert.equal(await admin.handleMessage(commandMessage), true);
  assert.ok(commandGuide?.embeds?.length, "#cmd must send the command guide");
  assert.ok(commandGuide?.components?.length, "#cmd must include category navigation");

  console.log("PASS admin module load");
  console.log("PASS resolveCommand export and command lookup");
  console.log("PASS #vip owner DM delivery");
  console.log("PASS #cmd command guide and category menu");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
