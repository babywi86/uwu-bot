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
  const categoryButtons = commandGuide.components.flatMap(row => row.components || []);
  assert.equal(categoryButtons.length, 4, "#cmd must expose the three existing categories and FateCore capture section");
  assert.deepEqual(categoryButtons.map(button => button.data.custom_id), [
    "uwu:cmdcat:0", "uwu:cmdcat:1", "uwu:cmdcat:2", "uwu:cmdcat:3"
  ]);
  const interactionHandler = client.listeners("interactionCreate")[0];
  for (const [index, expected] of [
    [0, "!owners"],
    [1, "!noroles"],
    [2, "/dm"]
  ]) {
    let categoryPayload;
    await interactionHandler({
      customId: "uwu:cmdcat:" + index,
      user: { id: "333333333333333333" },
      update: async payload => { categoryPayload = payload; }
    });
    const description = categoryPayload?.embeds?.[0]?.data?.description || "";
    assert.ok(description.includes(expected), "Category " + index + " must display " + expected);
    assert.ok(description.includes("\x60\x60\x60"), "Commands must be displayed in copyable code blocks");
    assert.equal(categoryPayload.components[0].components[0].data.custom_id, "uwu:cmdback");
  }
  let fatePayload;
  await interactionHandler({
    customId: "uwu:cmdcat:3",
    user: { id: "333333333333333333" },
    update: async payload => { fatePayload = payload; }
  });
  assert.match(fatePayload?.embeds?.[0]?.data?.description || "", /ليس دليلًا شاملًا/);
  assert.match(fatePayload?.embeds?.[0]?.data?.description || "", /لا يتم تنفيذ هذه الأوامر/);
  let homePayload;
  await interactionHandler({
    customId: "uwu:cmdback",
    user: { id: "333333333333333333" },
    update: async payload => { homePayload = payload; }
  });
  assert.equal(homePayload?.embeds?.[0]?.data?.title, "✦ uwu system | دليل الأوامر");


  let presenceUpdate;
  client.user.setPresence = async value => { presenceUpdate = value; };
  let modalReply;
  const activityModal = {
    customId: "uwu:submit:activity",
    user: { id: "111111111111111111" },
    fields: {
      getTextInputValue: key => {
        const fields = { type: "Listening", text: "Elian test" };
        assert.ok(Object.hasOwn(fields, key), `Unexpected activity modal field lookup: ${key}`);
        return fields[key];
      }
    },
    isModalSubmit: () => true,
    reply: async payload => { modalReply = payload; }
  };
  await interactionHandler(activityModal);
  assert.equal(presenceUpdate?.activities?.[0]?.name, "Elian test");
  assert.equal(presenceUpdate?.activities?.[0]?.type, 2);
  assert.match(modalReply?.content || "", /تم تنفيذ العملية/);

  console.log("PASS admin module load");
  console.log("PASS resolveCommand export and command lookup");
  console.log("PASS #vip owner DM delivery");
  console.log("PASS #cmd command guide, category buttons, code blocks, FateCore disclaimer and back navigation");
  console.log("PASS VIP activity modal reads its actual type/text fields and updates presence");
}
main().catch(error => { console.error(error); process.exitCode = 1; });
