
client.on("messageCreate", async message => {
  if (message.author.bot || !message.guild) return;

  const id = message.author.id;
  const content = message.content.trim();
  const lower = content.toLowerCase();

  if (id === OWNER_ID && !content.startsWith("!")) {
    const now = Date.now();

    if (now - lastOwnerReply >= COOLDOWN) {
      lastOwnerReply = now;
      await message.reply("ارحب اونر السيرفر تاج راسي");
    }
    return;
  }

  if (lower.includes("السلام عليكم")) {
    await message.reply("وعليكم السلام ورحمة الله وبركاته ♡");
  }

  const args = content.split(/\s+/);
  const command = args[0].toLowerCase();

  // Staff lists
  if (["!owners", "!mods", "!staff", "!admins"].includes(command)) {
    if (!isStaff(id)) {
      return message.reply("ما عندك صلاحية.");
    }

    await message.guild.members.fetch();

    let users = [];

    if (command === "!owners") {
      users = permissions.owners;
    }

    if (command === "!mods") {
      users = permissions.mods;
    }

    if (command === "!staff") {
      users = [...new Set([
        OWNER_ID,
        ...permissions.owners,
        ...permissions.mods
      ])];
    }

    if (command === "!admins") {
      users = message.guild.members.cache
        .filter(member => member.permissions.has("Administrator"))
        .map(member => member.id);
    }

    const mentions = users
      .filter(userId => message.guild.members.cache.has(userId))
      .map(userId => `<@${userId}>`);

    return message.reply(
      mentions.length
        ? mentions.join("\n")
        : "ما فيه أعضاء في هذي القائمة."
    );
  }

  // Staff management
  const staffCommands = [
    "!addowner", "!removeowner", "!addmod", "!removemod"
  ];

  if (staffCommands.includes(command)) {
    const target = message.mentions.users.first();

    if (!target) {
      return message.reply("منشن العضو أولًا.");
    }

    if (target.bot || target.id === OWNER_ID) {
      return message.reply("ما نقدر نضيف هذا الحساب.");
    }

    let list;
    let action;

    if (command === "!addowner" || command === "!removeowner") {
      if (id !== OWNER_ID) {
        return message.reply("هذا الأمر للأونر الأساسي فقط ♡");
      }

      list = permissions.owners;
      action = command === "!addowner" ? "add" : "remove";
    } else {
      if (!isOwner(id)) {
        return message.reply("هذا الأمر خاص بالأونرز.");
      }

      list = permissions.mods;
      action = command === "!addmod" ? "add" : "remove";
    }

    if (action === "add") {
      if (list.includes(target.id)) {
        return message.reply("العضو موجود بالقائمة بالفعل.");
      }
      list.push(target.id);
    } else {
      if (!list.includes(target.id)) {
        return message.reply("العضو مو موجود بالقائمة.");
      }
      list.splice(list.indexOf(target.id), 1);
    }

    savePermissions();

    return message.reply(
      action === "add"
        ? `تمت الإضافة: ${target} ♡`
        : `تمت الإزالة: ${target} ♡`
    );
  }

  // Remove punishments
  const removeCommands = {
    "!unmute": "mute",
    "!unnoroles": "noroles",
    "!unblack": "black"
  };

  if (removeCommands[command]) {
    const target = await getTarget(message);
    return removePunishment(message, target, removeCommands[command]);
  }

  // Add punishments
  if (command === "!black" || command === "!noroles") {
    const target = await getTarget(message);
    return startPunishment(
      message,
      target,
      command === "!black" ? "black" : "noroles"
    );
  }

  const muteWord = punishments.mute.words.some(word =>
    lower === word || lower.startsWith(word + " ")
  );

  if (muteWord) {
    const target = await getTarget(message);
    return startPunishment(message, target, "mute");
  }
});
