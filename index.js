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
const ownerCooldowns = new Map();

const LOG_CHANNELS = {
  noroles: "1580944288395829248"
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
        noroles: data.noroles && typeof data.noroles === "object" ? data.noroles : {}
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

const { createAdminSystem } = require("./lib/admin-system");
const admin = createAdminSystem(client, { ownerId: OWNER_ID, isOwner, getPermissions: () => permissions });

function getRole(guild, name) {
  const wanted = name.trim().toLowerCase();

  return guild.roles.cache.find(
    role => role.name.trim().toLowerCase() === wanted
  );
}

function getPunishmentBlockReason(guild, target, actor) {
  if (!target) return "ما لقيت العضو.";

  if (target.user.bot) {
    return "ما تقدر تطبق No Roles على البوتات.";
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

// =========================
// LOGS
// =========================

async function sendLog(guild, data) {
  try {
    const channel = await client.channels.fetch(LOG_CHANNELS.noroles);

    if (!channel || !channel.isTextBased()) {
      console.error("[LOG] Channel not found.");
      return false;
    }

    const now = Math.floor(Date.now() / 1000);

    const embed = new EmbedBuilder()
      .setColor(data.color || 0x9b83b8)
      .setTitle(data.title || "No Roles Log")
      .setDescription(
        `**العضو:** <@${data.userId}>\n` +
        `**بواسطة:** <@${data.actorId}>`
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
          value: String(data.userId || "غير معروف")
        },
        {
          name: "التاريخ والوقت",
          value: `<t:${now}:F>`
        }
      )
      .setFooter({ text: "uwu moderation logs" })
      .setTimestamp();

    if (data.avatar) embed.setThumbnail(data.avatar);

    await channel.send({ embeds: [embed] });
    return true;
  } catch (error) {
    console.error("[LOG] Error:", error);
    return false;
  }
}

// =========================
// NO ROLES
// =========================

async function startNoRoles(message, target) {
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

  if (blockReason) return message.reply(blockReason);

  const menu = new StringSelectMenuBuilder()
    .setCustomId(`noroles_${message.author.id}_${target.id}`)
    .setPlaceholder("اختاري سبب العقوبة")
    .addOptions([
      { label: "صور شخصية", value: "صور شخصية" },
      { label: "مكلبة", value: "مكلبة" },
      { label: "إلغاء", value: "cancel" }
    ]);

  const prompt = await message.reply({
    content: `اختاري سبب تطبيق No Roles على ${target}.`,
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

    try {
      await interaction.deferUpdate();

      const updatePrompt = async content => {
        await prompt.edit({
          content,
          components: []
        }).catch(console.error);
      };

      if (interaction.values[0] === "cancel") {
        await updatePrompt("تم إلغاء العقوبة.");
        collector.stop();
        return;
      }

      await message.guild.roles.fetch();

      const currentTarget = await message.guild.members.fetch(target.id);

      const currentBlockReason = getPunishmentBlockReason(
        message.guild,
        currentTarget,
        message.member
      );

      if (currentBlockReason) {
        await updatePrompt(currentBlockReason);
        collector.stop();
        return;
      }

      const role = getRole(message.guild, "no roles");
      const botMember = message.guild.members.me;

      if (!role) {
        await updatePrompt("ما لقيت رتبة no roles.");
        collector.stop();
        return;
      }

      if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
        await updatePrompt("البوت يحتاج صلاحية Manage Roles.");
        collector.stop();
        return;
      }

      if (role.position >= botMember.roles.highest.position) {
        await updatePrompt("رتبة no roles أعلى من رتبة البوت أو مساوية لها.");
        collector.stop();
        return;
      }

      const oldRoles = currentTarget.roles.cache.filter(
        r => r.id !== message.guild.id && r.id !== role.id
      );

      const blockedRole = oldRoles.find(r =>
        r.managed || r.position >= botMember.roles.highest.position
      );

      if (blockedRole) {
        await updatePrompt(
          `ما أقدر أنفذ No Roles لأن رتبة العضو (${blockedRole.name}) أعلى من رتبة البوت أو لا يمكن إدارتها.`
        );
        collector.stop();
        return;
      }

      const savedRoleIds = oldRoles.map(r => r.id);

      try {
        if (savedRoleIds.length) {
          await currentTarget.roles.remove(savedRoleIds);
        }

        await currentTarget.roles.add(role);

        permissions.noroles[currentTarget.id] = savedRoleIds;
        savePermissions();
      } catch (roleError) {
        try {
          if (savedRoleIds.length) {
            await currentTarget.roles.add(savedRoleIds);
          }
        } catch (restoreError) {
          console.error("[NOROLES] Restore error:", restoreError);
        }

        throw roleError;
      }

      await updatePrompt(
        `تم تطبيق No Roles على ${currentTarget}.\nالسبب: ${interaction.values[0]}`
      );

      await sendLog(message.guild, {
        title: "تطبيق No Roles",
        userText: currentTarget.user.tag,
        userId: currentTarget.id,
        actorId: message.author.id,
        reason: interaction.values[0],
        avatar: currentTarget.user.displayAvatarURL({ size: 512 }),
        color: 0x9b83b8
      });

      collector.stop();

    } catch (error) {
      console.error("[NOROLES] Error:", error);

      await prompt.edit({
        content: "ما قدرت أطبق No Roles. تأكدي من الصلاحيات وترتيب الرتب.",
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

async function removeNoRoles(message, target) {
  if (!isStaff(message.author.id)) {
    return message.reply("ما عندك صلاحية.");
  }

  if (!target) {
    return message.reply("منشن العضو أو اكتب الآيدي.");
  }

  try {
    await message.guild.roles.fetch();

    const currentTarget = await message.guild.members.fetch(target.id);
    const role = getRole(message.guild, "no roles");

    if (!role) return message.reply("ما لقيت رتبة no roles.");

    const botMember = message.guild.members.me;

    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return message.reply("البوت يحتاج صلاحية Manage Roles.");
    }

    if (role.position >= botMember.roles.highest.position) {
      return message.reply("رتبة no roles أعلى من رتبة البوت أو مساوية لها.");
    }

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

    await sendLog(message.guild, {
      title: "فك No Roles",
      userText: currentTarget.user.tag,
      userId: currentTarget.id,
      actorId: message.author.id,
      reason: "فك العقوبة",
      avatar: currentTarget.user.displayAvatarURL({ size: 512 }),
      color: 0x63a88b
    });

  } catch (error) {
    console.error("[NOROLES] Remove error:", error);
    return message.reply("ما قدرت أفك No Roles. تأكدي من الصلاحيات وترتيب الرتب.");
  }
}

// =========================
// SLASH COMMANDS
// =========================

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);
  console.log("uwu commands are ready!");

  client.user.setPresence({
    activities: admin.settings.presence.activityText
      ? [{ name: admin.settings.presence.activityText, type: ({
          Playing: ActivityType.Playing,
          Watching: ActivityType.Watching,
          Listening: ActivityType.Listening,
          Competing: ActivityType.Competing
        })[admin.settings.presence.activityType] ?? ActivityType.Playing }]
      : [],
    status: admin.settings.presence.status || "idle"
  });

  try {
    const guild = await client.guilds.fetch(GUILD_ID).catch(() => null);
    if (guild) {
      await guild.members.fetch().catch(() => {});
    }

    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      {
        body: [
          {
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
          },
          {
            name: "dmall",
            description: "إرسال إعلان خاص للأعضاء الموافقين",
            options: [
              {
                name: "message",
                description: "نص الإعلان",
                type: 3,
                required: true
              }
            ]
          }
        ]
      }
    );

    console.log("Slash commands registered!");
  } catch (error) {
    console.error("Slash command error:", error);
  }
});

// =========================
// DM COMMANDS
// =========================

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (!["dm", "dmall"].includes(interaction.commandName)) return;
  if (!admin.isCommandEnabled("/" + interaction.commandName)) {
    return interaction.reply({ content: "هذا الأمر متوقف حاليًا من لوحة الأونر.", ephemeral: true });
  }
  if (!admin.hasCommandRole(interaction, "/" + interaction.commandName)) {
    return interaction.reply({ content: "رتبتك غير مسموح لها باستخدام هذا الأمر.", ephemeral: true });
  }

  if (!isStaff(interaction.user.id)) {
    return interaction.reply({
      content: "ما عندك صلاحية.",
      ephemeral: true
    });
  }

  const isDmAll = interaction.commandName === "dmall";

  if (isDmAll && !isOwner(interaction.user.id)) {
    return interaction.reply({
      content: "أمر dmall للأونرز فقط.",
      ephemeral: true
    });
  }

  const text = interaction.options.getString("message");

  let recipients = [];

  if (isDmAll) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const members = await interaction.guild.members.fetch();
      recipients = [...members.values()].filter(member =>
        !member.user.bot
      );
    } catch (error) {
      console.error("[DMALL] Fetch members error:", error);

      return interaction.editReply(
        "ما قدرت أجيب قائمة أعضاء السيرفر."
      );
    }
  } else {
    const membersInput = interaction.options.getString("members");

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

    await interaction.deferReply({ ephemeral: true });

    for (const id of ids) {
      try {
        const member = await interaction.guild.members.fetch(id);

        if (!member.user.bot) recipients.push(member);
      } catch {}
    }

    if (!recipients.length) {
      return interaction.editReply(
        "ما لقيت أعضاء صالحين للإرسال لهم."
      );
    }
  }

  if (!recipients.length) {
    return interaction.editReply("ما فيه أعضاء صالحين للإرسال.");
  }

  const confirmId = `dm_confirm_${interaction.id}`;
  const cancelId = `dm_cancel_${interaction.id}`;

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(confirmId)
      .setLabel("تأكيد الإرسال")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(cancelId)
      .setLabel("إلغاء")
      .setStyle(ButtonStyle.Secondary)
  );

  await interaction.editReply({
    content:
      `سيتم إرسال الرسالة إلى ${recipients.length} عضو.\n\n` +
      `**الرسالة:**\n${text}\n\n` +
      `تأكدي أن المستلمين وافقوا على استقبال الرسائل قبل المتابعة.`,
    components: [row]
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

    if (button.customId === cancelId) {
      await button.update({
        content: "تم إلغاء الإرسال.",
        components: []
      });

      collector.stop();
      return;
    }

    if (button.customId !== confirmId) return;

    await button.update({
      content: "جاري الإرسال للأعضاء الموافقين...",
      components: []
    });

    let sent = 0;
    let failed = 0;

    for (const member of recipients) {
      try {
        await member.send(text);
        sent++;
      } catch (error) {
        failed++;
        console.log(`[DM] Could not message ${member.id}:`, error.code || error.message);
      }
    }

    await interaction.editReply({
      content:
        `انتهى الإرسال.\n` +
        `تم الإرسال: ${sent}\n` +
        `تعذر الإرسال: ${failed}`,
      components: []
    }).catch(console.error);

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

  if (await admin.handleMessage(message)) return;

  let command = content.split(/\s+/)[0].toLowerCase();
  const configuredPrefix = admin.settings.prefix || "!";
  if (command.startsWith("#")) command = "!" + command.slice(1);
  else if (configuredPrefix !== "!" && command.startsWith(configuredPrefix)) command = "!" + command.slice(configuredPrefix.length);
  command = admin.resolveCommand(command);
  if (command.startsWith("!") && !admin.isCommandEnabled(command)) return message.reply("هذا الأمر متوقف حاليًا من لوحة الأونر.");
  if (command.startsWith("!") && !admin.hasCommandRole(message, command)) return message.reply("رتبتك غير مسموح لها باستخدام هذا الأمر.");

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

  // No Roles commands
  if (command === "!unnoroles") {
    const target = await getTarget(message);
    return removeNoRoles(message, target);
  }

  if (command === "!noroles") {
    const target = await getTarget(message);
    return startNoRoles(message, target);
  }

  // Owner greeting
  if (isOwner(id) && !content.startsWith("!") && !content.startsWith("#")) {
    const now = Date.now();
    const lastReply = ownerCooldowns.get(id) || 0;

    if (now - lastReply >= COOLDOWN) {
      ownerCooldowns.set(id, now);
      await message.reply(admin.settings.welcomeMessage || "ارحبي اميرة السيرفر ও");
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
