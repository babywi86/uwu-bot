
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  PermissionFlagsBits
} = require("discord.js");

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

const OWNER_ID = process.env.OWNER_ID;
const TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID = process.env.CLIENT_ID;
const GUILD_ID = process.env.GUILD_ID;

const commands = [
  new SlashCommandBuilder()
    .setName("dm")
    .setDescription("Send a private message to a member")
    .addUserOption(option =>
      option.setName("member")
        .setDescription("Choose a member")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("message")
        .setDescription("Message content")
        .setRequired(true)
        .setMaxLength(1800)),

  new SlashCommandBuilder()
    .setName("staff_add")
    .setDescription("Add a staff role")
    .addUserOption(option =>
      option.setName("member")
        .setDescription("Choose a member")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("role")
        .setDescription("Choose a role")
        .setRequired(true)
        .addChoices(
          { name: "Owner", value: "Owner" },
          { name: "Admin", value: "Admin" },
          { name: "Mod", value: "Mod" }
        )),

  new SlashCommandBuilder()
    .setName("staff_remove")
    .setDescription("Remove a staff role")
    .addUserOption(option =>
      option.setName("member")
        .setDescription("Choose a member")
        .setRequired(true))
    .addStringOption(option =>
      option.setName("role")
        .setDescription("Choose a role")
        .setRequired(true)
        .addChoices(
          { name: "Owner", value: "Owner" },
          { name: "Admin", value: "Admin" },
          { name: "Mod", value: "Mod" }
        ))
].map(command => command.toJSON());

client.once("ready", async () => {
  console.log(`Logged in as ${client.user.tag}`);

  const rest = new REST({ version: "10" }).setToken(TOKEN);

  await rest.put(
    Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
    { body: commands }
  );

  console.log("uwu commands are ready!");
});

client.on("messageCreate", async message => {
  if (message.author.bot) return;

  if (message.author.id === OWNER_ID) {
    await message.reply("ارحب اونر السيرفر تاج راسي");
  }
});

client.on("interactionCreate", async interaction => {
  if (!interaction.isChatInputCommand()) return;

  if (interaction.user.id !== OWNER_ID) {
    return interaction.reply({
      content: "هذا الأمر خاص بأونر السيرفر ♡",
      ephemeral: true
    });
  }

  if (interaction.commandName === "dm") {
    const member = interaction.options.getUser("member");
    const content = interaction.options.getString("message");

    try {
      await member.send(content);
      await interaction.reply({
        content: `تم إرسال الرسالة إلى ${member.tag} ♡`,
        ephemeral: true
      });
    } catch {
      await interaction.reply({
        content: "ما قدرت أرسل الرسالة، يمكن الخاص مقفل.",
        ephemeral: true
      });
    }
  }

  if (
    interaction.commandName === "staff_add" ||
    interaction.commandName === "staff_remove"
  ) {
    const user = interaction.options.getUser("member");
    const roleName = interaction.options.getString("role");
    const guild = interaction.guild;

    let role = guild.roles.cache.find(r => r.name === roleName);

    if (!role && interaction.commandName === "staff_add") {
      role = await guild.roles.create({ name: roleName });
    }

    if (!role) {
      return interaction.reply({
        content: "ما لقيت هذي الرتبة.",
        ephemeral: true
      });
    }

    const target = await guild.members.fetch(user.id);

    if (interaction.commandName === "staff_add") {
      await target.roles.add(role);
      return interaction.reply({
        content: `تمت إضافة رتبة ${roleName} إلى ${user.tag} ♡`,
        ephemeral: true
      });
    }

    await target.roles.remove(role);
    return interaction.reply({
      content: `تمت إزالة رتبة ${roleName} من ${user.tag}.`,
      ephemeral: true
    });
  }
});

client.login(TOKEN);
