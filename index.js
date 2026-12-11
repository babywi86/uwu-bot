
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder
} = require("discord.js");

const fs = require("fs");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const TOKEN = process.env.DISCORD_TOKEN;
const OWNER_ID = process.env.OWNER_ID;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const COOLDOWN = 10 * 60 * 1000;
let lastOwnerReply = 0;

const FILE = "./permissions.json";

let permissions = { owners: [], mods: [] };

if (fs.existsSync(FILE)) {
  try {
    permissions = JSON.parse(fs.readFileSync(FILE, "utf8"));
    permissions.owners ||= [];
    permissions.mods ||= [];
  } catch (error) {
    console.error("Permissions file error:", error);
  }
}

function savePermissions() {
  fs.writeFileSync(FILE, JSON.stringify(permissions, null, 2));
}

function isOwner(id) {
  return id === OWNER_ID || permissions.owners.includes(id);
}

function isStaff(id) {
  return isOwner(id) || permissions.mods.includes(id);
}

const commands = [
  new SlashCommandBuilder()
    .setName("dm")
    .setDescription("Send a private message")
    .addUserOption(option =>
      option.setName("member")
        .setDescription("Choose a member")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("message")
        .setDescription("Write your message")
        .setRequired(true)
        .setMaxLength(1800))
].map(command => command.toJSON());

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);

  try {
    const rest = new REST({ version: "10" }).setToken(TOKEN);

    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );

    console.log("uwu commands are ready!");
  } catch (error) {
    console.error("Command registration error:", error);
  }
});

client.on("messageCreate", async message => {
  if (message.author.bot || !message.guild) return;

  const id = message.author.id;
  const content = message.content.trim();

  // Owner automatic reply: once every 10 minutes
  if (id === OWNER_ID && !content.startsWith("!")) {
    const now = Date.now();

    if (now - lastOwnerReply >= COOLDOWN) {
      lastOwnerReply = now;
      await message.reply("ارحب اونر السيرفر تاج راسي");
    }
    return;
  }

  const args = content.split(/\s+/);
  const command = args[0].toLowerCase();

  const managementCommands = [
    "!addowner",
    "!removeowner",
    "!addmod",
    "!removemod"
  ];

  if (!managementCommands.includes(command)) return;

  // Only the main owner can manage staff
  if (id !== OWNER_ID) {
    return message.reply("هذا الأمر خاص بالأونر الأساسي ♡");
  }

  const target = message.mentions.users.first();

  if (!target) {
    return message.reply("منشن العضو أولًا.");
  }

  if (target.bot || target.id === OWNER_ID) {
    return message.reply("ما نقدر نضيف هذا الحساب.");
  }

  let list;
  let action;

  if (command === "!addowner") {
    list = permissions.owners;
    action = "add";
  } else if (command === "!removeowner") {
    list = permissions.owners;
    action = "remove";
  } else if (command === "!addmod") {
    list = permissions.mods;
    action = "add";
  } else if (command === "!removemod") {
    list = permissions.mods;
    action = "remove";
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

    const index = list.indexOf(target.id);
    list.splice(index, 1);
  }

  savePermissions();

  const messages = {
    "!addowner": "تمت إضافة الأونر",
    "!removeowner": "تمت إزالة الأونر",
    "!addmod": "تمت إضافة المود",
    "!removemod": "تمت إزالة المود"
  };

  await message.reply(`${messages[command]}: ${target.tag} ♡`);
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.commandName === "dm") {
    if (!isStaff(interaction.user.id)) {
      return interaction.reply({
        content: "ما عندك صلاحية استخدام هذا الأمر.",
        ephemeral: true
      });
    }

    const member = interaction.options.getUser("member");
    const content = interaction.options.getString("message");

    try {
      await member.send(content);

      await interaction.reply({
        content: `تم إرسال الرسالة إلى ${member.tag} ♡`,
        ephemeral: true
      });
    } catch (error) {
      await interaction.reply({
        content: "ما قدرت أرسل الرسالة، يمكن الخاص مقفل.",
        ephemeral: true
      });
    }
  }
});

client.login(TOKEN);
