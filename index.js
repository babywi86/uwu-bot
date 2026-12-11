
const {
  Client,
  GatewayIntentBits,
  Partials,
  ActivityType,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  REST,
  Routes,
  PermissionFlagsBits
} = require("discord.js");

const fs = require("fs");
const path = require("path");

const TOKEN = process.env.DISCORD_TOKEN;
const OWNER_ID = process.env.OWNER_ID;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const COOLDOWN = 10 * 60 * 1000;
let lastOwnerReply = 0;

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
  fs.writeFileSync(permissionsFile, JSON.stringify(permissions, null, 2));
}

loadPermissions();

function isOwner(id) {
  return id === OWNER_ID || permissions.owners.includes(id);
}

function isStaff(id) {
  return isOwner(id) || permissions.mods.includes(id);
}

async function getTarget(message) {
  const member = message.mentions.members.first();
  if (member) return member;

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

function getRole(guild, name) {
  return guild.roles.cache.find(role => role.name === name);
}

async function startPunishment(message, target, type) {
  if (!isStaff(message.author.id)) {
    return message.reply("ما عندك صلاحية.");
  }

  if (!target) return message.reply("منشن العضو أولًا.");

  if (target.id === message.author.id || target.user.bot) {
    return message.reply("ما تقدر تطبق العقوبة على هذا العضو.");
  }

  const settings = {
    mute: {
      title: "Muted",
      reasons: ["سبام", "غثيث"]
    },
    noroles: {
      title: "No Roles",
      reasons: ["صور شخصية", "مكلبة"]
    },
    black: {
      title: "Blacklist",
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

  const row = new ActionRowBuilder().addComponents(menu);

  const prompt = await message.reply({
    content: `اختاري سبب تطبيق ${setting.title} على ${target}.`,
    components: [row]
  });

  const collector = prompt.createMessageComponentCollector({ time: 60000 });

  collector.on("collect", async interaction => {
    if (interaction.user.id !== message.author.id) {
      return interaction.reply({
        content: "هذا الاختيار مو لك.",
        ephemeral: true
      });
    }

    if (interaction.values[0] === "cancel") {
      await interaction.update({
        content: "تم إلغاء العقوبة ♡",
        components: []
      });
      collector.stop();
      return;
    }

    try {
      const role = getRole(message.guild, setting.title);

      if (!role) {
        await interaction.update({
          content: `ما لقيت رتبة ${setting.title}.`,
          components: []
        });
        collector.stop();
        return;
      }

      if (!message.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
        await interaction.update({
          content: "البوت يحتاج صلاحية Manage Roles.",
          components: []
        });
        collector.stop();
        return;
      }

      if (role.position >= message.guild.members.me.roles.highest.position) {
        await interaction.update({
          content: "ارفعي رتبة البوت فوق رتبة العقوبة.",
          components: []
        });
        collector.stop();
        return;
      }

      if (type === "noroles") {
        const oldRoles = target.roles.cache
          .filter(r =>
            r.id !== message.guild.id &&
            !r.managed &&
            r.position < message.guild.members.me.roles.highest.position
          )
          .map(r => r.id);

        permissions.noroles[target.id] = oldRoles;
        savePermissions();

        await target.roles.remove(oldRoles);
        await target.roles.add(role);
      } else {
        await target.roles.add(role);
      }

      await interaction.update({
        content: `تم تطبيق ${setting.title} على ${target} ♡\nالسبب: ${interaction.values[0]}`,
        components: []
      });

      collector.stop();

    } catch (error) {
      console.error("Punishment error:", error);
      await interaction.update({
        content: "ما قدرت أطبق العقوبة. تأكدي من ترتيب الرتب والصلاحيات.",
        components: []
      }).catch(() => {});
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

  if (!target) return message.reply("منشن العضو أولًا.");

  const roleNames = {
    mute: "Muted",
    noroles: "No Roles",
    black: "Blacklist"
  };

  const role = getRole(message.guild, roleNames[type]);
  if (!role) return message.reply(`ما لقيت رتبة ${roleNames[type]}.`);

  try {
    if (type === "noroles") {
      await target.roles.remove(role);

      const oldRoles = permissions.noroles[target.id] || [];

      const restorable = oldRoles.filter(roleId => {
        const oldRole = message.guild.roles.cache.get(roleId);
        return oldRole &&
          !oldRole.managed &&
          oldRole.position < message.guild.members.me.roles.highest.position;
      });

      if (restorable.length) await target.roles.add(restorable);

      delete permissions.noroles[target.id];
      savePermissions();
    } else {
      await target.roles.remove(role);
    }

    return message.reply(`تم فك ${roleNames[type]} عن ${target} ♡`);
  } catch (error) {
    console.error("Remove punishment error:", error);
    return message.reply("ما قدرت أفك العقوبة. تأكدي من الصلاحيات وترتيب الرتب.");
  }
}

// Bot ready and presence
client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);

  client.user.setPresence({
    activities: [{ name: "Elian .", type: ActivityType.Listening }],
    status: "online"
  });

  console.log("uwu commands are ready!");

  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      {
        body: [{
          name: "dm",
          description: "إرسال رسالة خاصة لعضو",
          options: [
            {
              name: "member",
              description: "العضو",
              type: 6,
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

// Slash command handler
client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "dm") {
    if (!isStaff(interaction.user.id)) {
      return interaction.reply({
        content: "ما عندك صلاحية.",
        ephemeral: true
      });
    }

    const member = interaction.options.getUser("member");
    const text = interaction.options.getString("message");

    try {
      await member.send(text);
      return interaction.reply({
        content: `تم إرسال الرسالة إلى ${member} ♡`,
        ephemeral: true
      });
    } catch {
      return interaction.reply({
        content: "ما قدرت أرسل الرسالة لهذا العضو.",
        ephemeral: true
      });
    }
  }
});

// Message handler
client.on("messageCreate", async message => {
  if (message.author.bot || !message.guild) return;

  const id = message.author.id;
  const content = message.content.trim();
  const lower = content.toLowerCase();

  // Greeting comes first, including for owners
  if (lower.includes("السلام عليكم")) {
    await message.reply("وعليكم السلام ورحمة الله وبركاته ♡");
    return;
  }

  // Registered owner automatic reply
  if (isOwner(id) && !content.startsWith("!")) {
    const now = Date.now();

    if (now - lastOwnerReply >= COOLDOWN) {
      lastOwnerReply = now;
      await message.reply("ارحبي أميرة السيرفر ♡");
    }
    return;
  }

  const args = content.split(/\s+/);
  const command = args[0].toLowerCase();

  // Staff lists
  if (["!owners", "!mods", "!staff", "!admins"].includes(command)) {
    if (!isStaff(id)) return message.reply("ما عندك صلاحية.");

    await message.guild.members.fetch();

    let users = [];

    if (command === "!owners") {
      users = [OWNER_ID, ...permissions.owners];
    }

    if (command === "!mods") {
      users = permissions.mods;
    }

    if (command === "!staff") {
      users = [...new Set([OWNER_ID, ...permissions.owners, ...permissions.mods])];
    }

    if (command === "!admins") {
      users = message.guild.members.cache
        .filter(member => member.permissions.has(PermissionFlagsBits.Administrator))
        .map(member => member.id);
    }

    const mentions = users
      .filter(userId => message.guild.members.cache.has(userId))
      .map(userId => `<@${userId}>`);

    return message.reply(
      mentions.length ? mentions.join("\n") : "ما فيه أعضاء في هذي القائمة."
    );
  }

  // Staff management
  const staffCommands = ["!addowner", "!removeowner", "!addmod", "!removemod"];

  if (staffCommands.includes(command)) {
    if (!isStaff(id)) return message.reply("ما عندك صلاحية.");

    const target = message.mentions.users.first();
    if (!target) return message.reply("منشن العضو أولًا.");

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
      if (!isOwner(id)) return message.reply("هذا الأمر خاص بالأونرز.");

      list = permissions.mods;
      action = command === "!addmod" ? "add" : "remove";
    }

    if (action === "add") {
      if (list.includes(target.id)) return message.reply("العضو موجود بالقائمة بالفعل.");
      list.push(target.id);
    } else {
      if (!list.includes(target.id)) return message.reply("العضو مو موجود بالقائمة.");
      list.splice(list.indexOf(target.id), 1);
    }

    savePermissions();

    return message.reply(
      action === "add" ? `تمت الإضافة: ${target} ♡` : `تمت الإزالة: ${target} ♡`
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
    return startPunishment(message, target, command === "!black" ? "black" : "noroles");
  }

  // Mute keywords
  const muteWord = ["اسكت", "اخرس", "mute"].some(word =>
    lower === word || lower.startsWith(word + " ")
  );

  if (muteWord || command === "!mute") {
    const target = await getTarget(message);
    return startPunishment(message, target, "mute");
  }
});

// Error handling
client.on("error", error => console.error("Discord client error:", error));

process.on("unhandledRejection", error => {
  console.error("Unhandled rejection:", error);
});

client.login(TOKEN);
