

const {
  Client,
  GatewayIntentBits,
  Partials,
  ActivityType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  REST,
  Routes,
  PermissionFlagsBits,
  EmbedBuilder
} = require("discord.js");

const fs = require("fs");
const path = require("path");

const TOKEN = process.env.DISCORD_TOKEN;
const OWNER_ID = process.env.OWNER_ID;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const COOLDOWN = 10 * 60 * 1000;
const DM_LIMIT = 10;
let lastOwnerReply = 0;

const LOG_CHANNELS = {
  noroles: "1580944288395829248",
  black: "1580944358331392201",
  ban: "1580132326040535201"
};

if (!TOKEN || !OWNER_ID || !CLIENT_ID || !GUILD_ID) {
  throw new Error("Missing environment variables.");
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ],
  partials: [Partials.Channel]
});

const permissionsFile = path.join(__dirname, "permissions.json");

let permissions = {
  owners: [],
  mods: [],
  noroles: {}
};

function loadPermissions() {
  try {
    if (fs.existsSync(permissionsFile)) {
      const data = JSON.parse(fs.readFileSync(permissionsFile, "utf8"));

      permissions = {
        owners: Array.isArray(data.owners) ? data.owners : [],
        mods: Array.isArray(data.mods) ? data.mods : [],
        noroles: data.noroles || {}
      };
    }
  } catch (error) {
    console.error("Permissions loading error:", error);
  }
}

function savePermissions() {
  fs.writeFileSync(
    permissionsFile,
    JSON.stringify(permissions, null, 2)
  );
}

loadPermissions();

function isOwner(id) {
  return id === OWNER_ID || permissions.owners.includes(id);
}

function isStaff(id) {
  return isOwner(id) || permissions.mods.includes(id);
}

function getRole(guild, name) {
  const wanted = name.trim().toLowerCase();

  return guild.roles.cache.find(
    role => role.name.trim().toLowerCase() === wanted
  );
}

function getPunishmentBlockReason(guild, target, actor) {
  if (!target) return "ما لقيت العضو.";

  if (target.user.bot) {
    return "ما تقدر تطبق العقوبة على البوتات.";
  }

  if (isStaff(target.id)) {
    return "ما أقدر أعاقب الأونر أو المود.";
  }

  const botMember = guild.members.me;

  if (!botMember) {
    return "ما قدرت أتحقق من رتبة البوت.";
  }

  if (target.roles.highest.position >= botMember.roles.highest.position) {
    return "ما أقدر أنفذ العقوبة، رتبة العضو أعلى من رتبة البوت أو مساوية لها.";
  }

  if (
    actor &&
    target.roles.highest.position >= actor.roles.highest.position
  ) {
    return "ما أقدر أعاقب عضو رتبته أعلى منك أو مساوية لرتبتك.";
  }

  return null;
}

async function getTarget(message) {
  const mentioned = message.mentions.members.first();
  if (mentioned) return mentioned;

  const ids = message.content.match(/\d{17,20}/g);

  if (ids && ids.length) {
    try {
      return await message.guild.members.fetch(ids[0]);
    } catch {
      return null;
    }
  }

  if (message.reference) {
    try {
      const replied = await message.fetchReference();
      return await message.guild.members.fetch(replied.author.id);
    } catch {
      return null;
    }
  }

  return null;
}

function getTargetId(message) {
  const mentioned = message.mentions.users.first();
  if (mentioned) return mentioned.id;

  const ids = message.content.match(/\d{17,20}/g);
  return ids && ids.length ? ids[0] : null;
}

// =========================
// MODERATION LOGS
// =========================

async function sendLog(guild, type, data) {
  const channelId = LOG_CHANNELS[type];

  if (!channelId) {
    console.error("[LOG] Unknown log type:", type);
    return false;
  }

  try {
    console.log(`[LOG] Sending ${type} log to ${channelId}`);

    const channel = await client.channels.fetch(channelId);

    if (!channel || !channel.isTextBased()) {
      console.error("[LOG] Channel not found or not text-based:", channelId);
      return false;
    }

    const now = Math.floor(Date.now() / 1000);

    const embed = new EmbedBuilder()
      .setColor(data.color || 0x9b83b8)
      .setTitle(data.title || "Moderation Log")
      .setDescription(
        `**العضو:** ${data.userId ? `<@${data.userId}>` : "غير معروف"}\n` +
        `**بواسطة:** ${data.actorId ? `<@${data.actorId}>` : "غير معروف"}`
      )
      .addFields(
        {
          name: "اسم العضو",
          value: String(data.userText || "غير معروف"),
          inline: true
        },
        {
          name: "السبب",
          value: String(data.reason || "غير محدد"),
          inline: true
        },
        {
          name: "معرّف العضو",
          value: String(data.userId || "غير معروف"),
          inline: false
        },
        {
          name: "التاريخ والوقت",
          value: `<t:${now}:F>`,
          inline: false
        }
      )
      .setFooter({ text: "uwu moderation logs" })
      .setTimestamp();

    if (data.avatar) {
      embed.setThumbnail(data.avatar);
    }

    try {
      await channel.send({ embeds: [embed] });
      console.log(`[LOG] ${type} log sent successfully.`);
      return true;
    } catch (embedError) {
      console.error("[LOG] Embed failed, trying text log:", embedError);

      await channel.send({
        content:
          `**${data.title || "Moderation Log"}**\n` +
          `العضو: ${data.userText || "غير معروف"}\n` +
          `بواسطة: ${data.actorText || "غير معروف"}\n` +
          `السبب: ${data.reason || "غير محدد"}\n` +
          `ID: ${data.userId || "غير معروف"}\n` +
          `التاريخ: <t:${now}:F>\n` +
          (data.avatar ? data.avatar : "")
      });

      console.log(`[LOG] Text log sent for ${type}.`);
      return true;
    }
  } catch (error) {
    console.error(`[LOG] Failed to send ${type} log:`, error);
    return false;
  }
}

async function sendModerationLog(message, type, title, target, reason, color) {
  return sendLog(message.guild, type, {
    title,
    userText: target.tag || target.username || "Unknown",
    userId: target.id,
    actorText: message.author.tag,
    actorId: message.author.id,
    reason,
    avatar: target.displayAvatarURL({ size: 512 }),
    color
  });
}

// =========================
// PUNISHMENTS
// =========================

async function startPunishment(message, target, type) {
  if (!isStaff(message.author.id)) {
    return message.reply("ما عندك صلاحية.");
  }

  if (!target) {
    return message.reply("منشن العضو أو اكتب الآيدي.");
  }

  const blockReason = getPunishmentBlockReason(
    message.guild,
    target,
    message.member
  );

  if (blockReason) {
    return message.reply(blockReason);
  }

  const settings = {
    mute: {
      title: "muted",
      display: "Muted",
      reasons: ["سبام", "غثيث"]
    },
    noroles: {
      title: "no roles",
      display: "No Roles",
      reasons: ["صور شخصية", "مكلبة"]
    },
    black: {
      title: "blacklist",
      display: "Blacklist",
      reasons: ["سبام", "إزعاج", "مخالفة قوانين السيرفر"]
    }
  };

  const setting = settings[type];
  if (!setting) return;

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`punish_${type}_${message.author.id}_${target.id}`)
    .setPlaceholder("اختاري سبب العقوبة")
    .addOptions([
      ...setting.reasons.map(reason => ({
        label: reason,
        value: reason
      })),
      { label: "إلغاء", value: "cancel" }
    ]);

  const prompt = await message.reply({
    content: `اختاري سبب تطبيق ${setting.display} على ${target}.`,
    components: [new ActionRowBuilder().addComponents(menu)]
  });

  const collector = prompt.createMessageComponentCollector({
    time: 60000
  });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "هذا الاختيار مو لك.",
        ephemeral: true
      });
    }

    if (interaction.values[0] === "cancel") {
      await interaction.update({
        content: "تم إلغاء العقوبة.",
        components: []
      });
      collector.stop();
      return;
    }

    try {
      await message.guild.roles.fetch();

      const currentTarget = await message.guild.members.fetch(target.id);

      const currentBlockReason = getPunishmentBlockReason(
        message.guild,
        currentTarget,
        message.member
      );

      if (currentBlockReason) {
        await interaction.update({
          content: currentBlockReason,
          components: []
        });
        collector.stop();
        return;
      }

      const role = getRole(message.guild, setting.title);
      const botMember = message.guild.members.me;

      if (!role) {
        await interaction.update({
          content: `ما لقيت رتبة ${setting.title}.`,
          components: []
        });
        collector.stop();
        return;
      }

      if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
        await interaction.update({
          content: "البوت يحتاج صلاحية Manage Roles.",
          components: []
        });
        collector.stop();
        return;
      }

      if (role.position >= botMember.roles.highest.position) {
        await interaction.update({
          content: "رتبة العقوبة أعلى من رتبة البوت أو مساوية لها.",
          components: []
        });
        collector.stop();
        return;
      }

      let oldRoles = [];

      if (type === "noroles") {
        oldRoles = currentTarget.roles.cache.filter(
          r => r.id !== message.guild.id && r.id !== role.id
        );

        const blockedRole = oldRoles.find(r =>
          r.managed || r.position >= botMember.roles.highest.position
        );

        if (blockedRole) {
          await interaction.update({
            content: `ما أقدر أنفذ No Roles لأن رتبة العضو (${blockedRole.name}) أعلى من رتبة البوت أو لا يمكن إدارتها.`,
            components: []
          });
          collector.stop();
          return;
        }

        // Save old roles, then apply the punishment.
        const savedRoleIds = oldRoles.map(r => r.id);

        try {
          if (savedRoleIds.length) {
            await currentTarget.roles.remove(savedRoleIds);
          }

          await currentTarget.roles.add(role);

          permissions.noroles[currentTarget.id] = savedRoleIds;
          savePermissions();
        } catch (roleError) {
          // Try to restore roles if applying No Roles fails.
          try {
            if (savedRoleIds.length) {
              await currentTarget.roles.add(savedRoleIds);
            }
          } catch (restoreError) {
            console.error("[NOROLES] Restore error:", restoreError);
          }

          throw roleError;
        }
      } else {
        await currentTarget.roles.add(role);
      }

      await interaction.update({
        content:
          `تم تطبيق ${setting.display} على ${currentTarget}.\n` +
          `السبب: ${interaction.values[0]}`,
        components: []
      });

      if (type === "noroles" || type === "black") {
        await sendModerationLog(
          message,
          type,
          `تطبيق ${setting.display}`,
          currentTarget.user,
          interaction.values[0],
          0x9b83b8
        );
      }

      collector.stop();

    } catch (error) {
      console.error(`[${type.toUpperCase()}] Punishment error:`, error);

      await interaction.update({
        content: "ما قدرت أطبق العقوبة. تأكدي من الصلاحيات وترتيب الرتب.",
        components: []
      }).catch(() => {});

      collector.stop();
    }
  });

  collector.on("end", async (_, reason) => {
    if (reason === "time") {
      await prompt.edit({
        content: "انتهى وقت اختيار العقوبة.",
        components: []
      }).catch(() => {});
    }
  });
}

async function removePunishment(message, target, type) {
  if (!isStaff(message.author.id)) {
    return message.reply("ما عندك صلاحية.");
  }

  if (!target) {
    return message.reply("منشن العضو أو اكتب الآيدي.");
  }

  const roleNames = {
    mute: "muted",
    noroles: "no roles",
    black: "blacklist"
  };

  try {
    await message.guild.roles.fetch();

    const currentTarget = await message.guild.members.fetch(target.id);
    const role = getRole(message.guild, roleNames[type]);

    if (!role) {
      return message.reply(`ما لقيت رتبة ${roleNames[type]}.`);
    }

    const botMember = message.guild.members.me;

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return message.reply("البوت يحتاج صلاحية Manage Roles.");
    }

    if (role.position >= botMember.roles.highest.position) {
      return message.reply("رتبة العقوبة أعلى من رتبة البوت أو مساوية لها.");
    }

    if (type === "noroles") {
      const oldRoles = permissions.noroles[currentTarget.id] || [];

      const restorable = oldRoles.filter(roleId => {
        const oldRole = message.guild.roles.cache.get(roleId);

        return oldRole &&
          !oldRole.managed &&
          oldRole.position < botMember.roles.highest.position;
      });

      await currentTarget.roles.remove(role);

      if (restorable.length) {
        await currentTarget.roles.add(restorable);
      }

      delete permissions.noroles[currentTarget.id];
      savePermissions();

      await message.reply(`تم فك No Roles عن ${currentTarget}.`);
    } else {
      await currentTarget.roles.remove(role);
      await message.reply(`تم فك ${roleNames[type]} عن ${currentTarget}.`);
    }

    if (type === "noroles" || type === "black") {
      await sendModerationLog(
        message,
        type,
        `فك ${roleNames[type]}`,
        currentTarget.user,
        "فك العقوبة",
        0x63a88b
      );
    }

  } catch (error) {
    console.error(`[${type.toUpperCase()}] Remove error:`, error);

    return message.reply(
      "ما قدرت أفك العقوبة. تأكدي من الصلاحيات وترتيب الرتب."
    );
  }
}

// =========================
// BAN
// =========================

async function startBan(message, target) {
  console.log("[BAN] Command received:", message.content);

  if (!isStaff(message.author.id)) {
    return message.reply("ما عندك صلاحية.");
  }

  if (!target) {
    return message.reply("ما لقيت العضو. منشنه بالطريقة الصحيحة.");
  }

  const blockReason = getPunishmentBlockReason(
    message.guild,
    target,
    message.member
  );

  if (blockReason) {
    return message.reply(blockReason);
  }

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`ban_${message.author.id}_${target.id}`)
    .setPlaceholder("اختاري سبب الباند")
    .addOptions([
      { label: "اللحاد", value: "اللحاد" },
      { label: "نشر", value: "نشر" },
      { label: "إلغاء", value: "cancel" }
    ]);

  const prompt = await message.reply({
    content: `اختاري سبب حظر ${target}.`,
    components: [new ActionRowBuilder().addComponents(menu)]
  });

  const collector = prompt.createMessageComponentCollector({
    time: 60000
  });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "هذا الاختيار مو لك.",
        ephemeral: true
      });
    }

    if (interaction.values[0] === "cancel") {
      await interaction.update({
        content: "تم إلغاء الباند.",
        components: []
      });
      collector.stop();
      return;
    }

    try {
      const currentTarget = await message.guild.members.fetch(target.id);

      const currentBlockReason = getPunishmentBlockReason(
        message.guild,
        currentTarget,
        message.member
      );

      if (currentBlockReason) {
        await interaction.update({
          content: currentBlockReason,
          components: []
        });
        collector.stop();
        return;
      }

      const botMember = message.guild.members.me;

      if (!botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
        await interaction.update({
          content: "البوت يحتاج صلاحية Ban Members.",
          components: []
        });
        collector.stop();
        return;
      }

      await currentTarget.ban({
        reason: interaction.values[0]
      });

      await interaction.update({
        content:
          `تم حظر ${currentTarget.user.tag}.\n` +
          `السبب: ${interaction.values[0]}`,
        components: []
      });

      await sendModerationLog(
        message,
        "ban",
        "تم حظر عضو",
        currentTarget.user,
        interaction.values[0],
        0xb65d69
      );

      collector.stop();

    } catch (error) {
      console.error("[BAN] Error:", error);

      await interaction.update({
        content: "ما قدرت أنفذ الباند. تأكدي من صلاحية Ban Members وترتيب الرتب.",
        components: []
      }).catch(() => {});

      collector.stop();
    }
  });

  collector.on("end", async (_, reason) => {
    if (reason === "time") {
      await prompt.edit({
        content: "انتهى وقت اختيار سبب الباند.",
        components: []
      }).catch(() => {});
    }
  });
}

// =========================
// UNBAN
// =========================

async function unbanMember(message, targetId) {
  if (!isStaff(message.author.id)) {
    return message.reply("ما عندك صلاحية.");
  }

  if (!targetId) {
    return message.reply("منشن العضو أو اكتب آيديه.");
  }

  try {
    const botMember = message.guild.members.me;

    if (!botMember.permissions.has(PermissionFlagsBits.BanMembers)) {
      return message.reply("البوت يحتاج صلاحية Ban Members.");
    }

    const banEntry = await message.guild.bans.fetch(targetId);

    if (!banEntry) {
      return message.reply("هذا العضو مو موجود في قائمة المحظورين.");
    }

    await message.guild.members.unban(
      targetId,
      `Unbanned by ${message.author.tag}`
    );

    await message.reply(`تم فك الباند عن ${banEntry.user.tag}.`);

    await sendModerationLog(
      message,
      "ban",
      "تم فك حظر عضو",
      banEntry.user,
      "فك الباند",
      0x63a88b
    );

  } catch (error) {
    console.error("[UNBAN] Error:", error);

    return message.reply(
      "ما قدرت أفك الباند. تأكدي من آيدي العضو وصلاحية Ban Members."
    );
  }
}

// =========================
// READY AND SLASH COMMANDS
// =========================

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  console.log("uwu commands are ready!");

  client.user.setPresence({
    activities: [
      { name: "Elian .", type: ActivityType.Listening }
    ],
    status: "idle"
  });

  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      {
        body: [{
          name: "dm",
          description: "إرسال رسالة خاصة لأعضاء محددين",
          options: [
            {
              name: "members",
              description: "منشن أو آيديات الأعضاء، افصلي بينها بفواصل",
              type: 3,
              required: true
            },
            {
              name: "message",
              description: "نص الرسالة",
              type: 3,
              required: true
            }
          ]
        }]
      }
    );

    console.log("Slash commands registered!");
  } catch (error) {
    console.error("Slash command error:", error);
  }
});

// =========================
// SLASH DM
// =========================

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "dm") return;

  if (!isStaff(interaction.user.id)) {
    return interaction.reply({
      content: "ما عندك صلاحية.",
      ephemeral: true
    });
  }

  const membersInput = interaction.options.getString("members");
  const text = interaction.options.getString("message");

  const ids = [...new Set(
    (membersInput.match(/\d{17,20}/g) || [])
  )];

  if (!ids.length) {
    return interaction.reply({
      content: "اكتبي منشن أو آيدي عضو صحيح.",
      ephemeral: true
    });
  }

  if (ids.length > DM_LIMIT) {
    return interaction.reply({
      content: `الحد الأعلى ${DM_LIMIT} أعضاء في الرسالة الواحدة.`,
      ephemeral: true
    });
  }

  const recipients = [];

  for (const id of ids) {
    try {
      const member = await interaction.guild.members.fetch(id);

      if (!member.user.bot) {
        recipients.push(member);
      }
    } catch {}
  }

  if (!recipients.length) {
    return interaction.reply({
      content: "ما لقيت أعضاء صالحين للإرسال لهم.",
      ephemeral: true
    });
  }

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId("dm_confirm")
      .setLabel("تأكيد الإرسال")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId("dm_cancel")
      .setLabel("إلغاء")
      .setStyle(ButtonStyle.Secondary)
  );

  await interaction.reply({
    content:
      `بتنرسل رسالتك إلى ${recipients.length} أعضاء.\n` +
      `الرسالة:\n${text}\n\nهل تؤكدين الإرسال؟`,
    components: [row],
    ephemeral: true
  });

  const response = await interaction.fetchReply();

  const collector = response.createMessageComponentCollector({
    time: 60000
  });

  collector.on("collect", async button => {
    if (button.user.id !== interaction.user.id) {
      return button.reply({
        content: "هذا التأكيد مو لك.",
        ephemeral: true
      });
    }

    if (button.customId === "dm_cancel") {
      await button.update({
        content: "تم إلغاء الإرسال.",
        components: []
      });
      collector.stop();
      return;
    }

    await button.update({
      content: "جاري إرسال الرسائل...",
      components: []
    });

    let sent = 0;
    let failed = 0;

    for (const member of recipients) {
      try {
        await member.send(text);
        sent++;
      } catch {
        failed++;
      }
    }

    await interaction.editReply({
      content:
        `انتهى الإرسال.\n` +
        `تم الإرسال: ${sent}\n` +
        `تعذر الإرسال: ${failed}`,
      components: []
    });

    collector.stop();
  });

  collector.on("end", async (_, reason) => {
    if (reason === "time") {
      await interaction.editReply({
        content: "انتهى وقت التأكيد، تم إلغاء الإرسال.",
        components: []
      }).catch(() => {});
    }
  });
});

// =========================
// MESSAGE COMMANDS
// =========================

client.on("messageCreate", async message => {
  if (message.author.bot || !message.guild) return;

  const id = message.author.id;
  const content = message.content.trim();
  const lower = content.toLowerCase();

  console.log("[MESSAGE]", message.author.tag, content);

  if (lower.includes("السلام عليكم")) {
    await message.reply("وعليكم السلام ورحمة الله وبركاته ♡");
    return;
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
      users = [OWNER_ID, ...permissions.owners];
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
        .filter(member =>
          member.permissions.has(PermissionFlagsBits.Administrator)
        )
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
    "!addowner",
    "!removeowner",
    "!addmod",
    "!removemod"
  ];

  if (staffCommands.includes(command)) {
    if (!isStaff(id)) {
      return message.reply("ما عندك صلاحية.");
    }

    const target = await getTarget(message);

    if (!target) {
      return message.reply("منشن العضو أو اكتب الآيدي.");
    }

    if (target.user.bot || target.id === OWNER_ID) {
      return message.reply("ما نقدر نضيف هذا الحساب.");
    }

    let list;
    let action;

    if (command === "!addowner" || command === "!removeowner") {
      if (id !== OWNER_ID) {
        return message.reply("هذا الأمر للأونر الأساسي فقط.");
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
        ? `تمت الإضافة: ${target}`
        : `تمت الإزالة: ${target}`
    );
  }

  // Unban commands
  if (["فك", "unban", "!unban"].includes(command)) {
    return unbanMember(message, getTargetId(message));
  }

  // Ban commands - prefix and no prefix
  if (["برا", "ban", "باند", "!برا", "!ban", "!باند"].includes(command)) {
    console.log("[BAN] Alias matched:", command);
    const target = await getTarget(message);
    return startBan(message, target);
  }

  // Remove punishments
  const removeCommands = {
    "!unmute": "mute",
    "!unnoroles": "noroles",
    "!unblack": "black"
  };

  if (removeCommands[command]) {
    const target = await getTarget(message);

    return removePunishment(
      message,
      target,
      removeCommands[command]
    );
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

  // Mute
  const muteWord = ["اسكت", "اخرس", "mute"].some(word =>
    lower === word || lower.startsWith(word + " ")
  );

  if (muteWord || command === "!mute") {
    const target = await getTarget(message);
    return startPunishment(message, target, "mute");
  }

  // Owner greeting after command checks
  if (isOwner(id) && !content.startsWith("!")) {
    const now = Date.now();

    if (now - lastOwnerReply >= COOLDOWN) {
      lastOwnerReply = now;
      await message.reply("ارحبي أميرة السيرفر ♡");
    }
  }
});

// =========================
// ERROR HANDLING
// =========================

client.on("error", error => {
  console.error("Discord client error:", error);
});

process.on("unhandledRejection", error => {
  console.error("Unhandled rejection:", error);
});

client.login(TOKEN);
