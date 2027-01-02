"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { createAdminSystem } = require("../lib/admin-system");

async function main() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "uwu-vip-"));
  const client = new EventEmitter();
  let avatarChanges = 0;
  let currentAvatar = "https://example.com/avatar-old.png";
  let presence;
  client.user = {
    tag: "uwu system#0001", username: "uwu system", id: "123456789012345678",
    displayAvatarURL: () => currentAvatar,
    setAvatar: async bytes => { avatarChanges++; assert.ok(Buffer.isBuffer(bytes)); currentAvatar = "https://example.com/avatar-new.png"; },
    setUsername: async value => { client.user.username = value; },
    setPresence: async value => { presence = value; }
  };
  const png = Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]);
  const admin = createAdminSystem(client, {
    dataDir,
    isOwner: id => id === "111111111111111111",
    fetchAttachment: async attachment => attachment.url.includes("not-image") ? ({ bytes: Buffer.from("text"), contentType: "text/plain" }) : ({ bytes: png, contentType: "image/png" })
  });

  assert.equal(admin.resolveCommand("#owners"), "!owners");
  assert.equal(admin.isCommandEnabled("!owners"), true);

  let channelPayload, dmCalled = false;
  const ownerMessage = {
    guild: { id: "222222222222222222" }, content: "#vip",
    author: { id: "111111111111111111", bot: false, send: async () => { dmCalled = true; } },
    reply: async payload => { channelPayload = payload; return { id: "panel-message" }; }
  };
  assert.equal(await admin.handleMessage(ownerMessage), true);
  assert.ok(channelPayload?.embeds?.length, "#vip sends the panel in the invoking channel");
  assert.equal(dmCalled, false, "#vip must never DM the panel");

  const handler = client.listeners("interactionCreate")[0];
  async function submit(customId, fields) {
    let updated, replied;
    await handler({
      customId, user: { id: "111111111111111111" },
      fields: { getTextInputValue: key => fields[key] },
      isModalSubmit: () => true,
      update: async payload => { updated = payload; },
      reply: async payload => { replied = payload; }
    });
    return { updated, replied };
  }
  async function select(customId, value) {
    let updated;
    await handler({ customId, user: { id: "111111111111111111" }, values: [value], update: async payload => { updated = payload; } });
    return updated;
  }

  await select("uwu:status", "online");
  await select("uwu:feature", "dm");
  await submit("uwu:submit:prefix", { value: "?" });
  await submit("uwu:submit:greeting", { value: "VIP greeting persisted" });
  await submit("uwu:submit:activity", { type: "Watching", text: "persistent activity" });
  await submit("uwu:submit:aliases:!owners", { value: "ownerlist, own" });
  await submit("uwu:submit:roles:!owners", { value: "123456789012345678" });
  await handler({ customId: "uwu:toggle:!mods", user: { id: "111111111111111111" }, update: async () => {} });

  const restartedClient = new EventEmitter();
  restartedClient.user = client.user;
  const restarted = createAdminSystem(restartedClient, { dataDir, isOwner: id => id === "111111111111111111" });
  assert.equal(restarted.settings.prefix, "?");
  assert.equal(restarted.settings.welcomeMessage, "VIP greeting persisted");
  assert.equal(restarted.settings.presence.status, "online");
  assert.equal(restarted.settings.presence.activityType, "Watching");
  assert.equal(restarted.settings.presence.activityText, "persistent activity");
  assert.equal(restarted.settings.features.dm, false);
  assert.equal(restarted.resolveCommand("ownerlist"), "!owners");
  assert.equal(restarted.isCommandEnabled("!mods"), false);
  const commandsOnDisk = JSON.parse(fs.readFileSync(path.join(dataDir, "commands.json"), "utf8"));
  assert.deepEqual(commandsOnDisk["!owners"].roleIds, ["123456789012345678"]);
  assert.deepEqual(commandsOnDisk["!owners"].aliases, ["ownerlist", "own"]);

  let imagePanel;
  await handler({
    customId: "uwu:submit:avatar", user: { id: "111111111111111111" },
    fields: { getUploadedFiles: id => { assert.equal(id, "image"); return new Map([["a", { size: png.length, contentType: "image/png", url: "https://cdn.example/image.png" }]]); } },
    isModalSubmit: () => true,
    update: async payload => { imagePanel = payload; }
  });
  assert.equal(avatarChanges, 1);
  assert.equal(currentAvatar, "https://example.com/avatar-new.png");
  assert.equal(imagePanel.embeds[0].data.thumbnail.url, currentAvatar);
  const savedImage = fs.readFileSync(path.join(dataDir, "assets", "bot-avatar.png"));
  assert.ok(savedImage.subarray(0, 8).equals(png.subarray(0, 8)), "avatar asset is saved as a real image file");

  let noImagePanel;
  await handler({
    customId: "uwu:submit:avatar", user: { id: "111111111111111111" },
    fields: { getUploadedFiles: () => null }, isModalSubmit: () => true,
    update: async payload => { noImagePanel = payload; }
  });
  assert.equal(avatarChanges, 1, "empty upload must not replace the current avatar");
  assert.match(noImagePanel.embeds[0].data.description, /دون تغيير/);

  let rejected;
  await handler({
    customId: "uwu:submit:avatar", user: { id: "111111111111111111" },
    fields: { getUploadedFiles: () => new Map([["bad", { size: 4, contentType: "text/plain", url: "https://cdn.example/not-image" }]]) },
    isModalSubmit: () => true, reply: async payload => { rejected = payload; }
  });
  assert.match(rejected.content, /صيغة الصورة غير مدعومة/);

  fs.rmSync(dataDir, { recursive: true, force: true });
  console.log("PASS #vip posts the VIP panel in the invoking server channel (no DM)");
  console.log("PASS settings, feature flags, command toggles, aliases and role restrictions persist after re-instantiation");
  console.log("PASS status/activity changes update Discord presence and persist");
  console.log("PASS avatar upload validates image bytes, persists the image file and updates the panel preview");
  console.log("PASS missing avatar attachment leaves the existing avatar unchanged");
  console.log("PASS invalid image upload is rejected with a clear error");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
