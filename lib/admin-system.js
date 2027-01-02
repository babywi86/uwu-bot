"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { ActivityType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, LabelBuilder, FileUploadBuilder } = require("discord.js");

const DEFAULT_DIR = path.join(__dirname, "..", "data");
const DEFAULTS = { prefix: "!", welcomeMessage: "ارحبي اميرة السيرفر ও", features: { noroles: true, dm: true, dmall: true, staff: true }, presence: { status: "idle", activityType: "Listening", activityText: "Elian ." } };
const DEFINITIONS = [
  ["!owners","الإدارة","عرض قائمة الأونرز."],["!mods","الإدارة","عرض قائمة المودز."],["!staff","الإدارة","عرض طاقم الإدارة."],["!admins","الإدارة","عرض أعضاء الإدارة."],
  ["!addowner","الإدارة","إضافة أونر."],["!removeowner","الإدارة","إزالة أونر."],["!addmod","الإدارة","إضافة مود."],["!removemod","الإدارة","إزالة مود."],
  ["!noroles","الإشراف","تطبيق No Roles بعد اختيار السبب."],["!unnoroles","الإشراف","فك No Roles واستعادة الرتب."],
  ["/dm","الرسائل الخاصة","إرسال رسالة خاصة لأعضاء محددين بعد التأكيد."],["/dmall","الرسائل الخاصة","إرسال إعلان خاص للأعضاء بعد التأكيد."]
];
function read(file, fallback) {
  try { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : structuredClone(fallback); }
  catch (error) { console.error("[uwu] JSON read failed", error); return structuredClone(fallback); }
}
function write(file, value) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + "." + process.pid + "." + Date.now() + ".tmp";
  let fd;
  try {
    fd = fs.openSync(tmp, "w", 0o600);
    fs.writeFileSync(fd, JSON.stringify(value, null, 2));
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, file);
    try { const dirFd = fs.openSync(dir, "r"); fs.fsyncSync(dirFd); fs.closeSync(dirFd); } catch {}
  } catch (error) {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
    try { fs.unlinkSync(tmp); } catch {}
    throw error;
  }
}
function writeBuffer(file, buffer) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = file + "." + process.pid + "." + Date.now() + ".tmp";
  let fd;
  try {
    fd = fs.openSync(tmp, "w", 0o600);
    fs.writeFileSync(fd, buffer);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(tmp, file);
  } catch (error) {
    if (fd !== undefined) try { fs.closeSync(fd); } catch {}
    try { fs.unlinkSync(tmp); } catch {}
    throw error;
  }
}
function safe(v, n) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g, " ").slice(0, n || 900); }
function activityType(v) { return ({ Playing: ActivityType.Playing, Watching: ActivityType.Watching, Listening: ActivityType.Listening, Competing: ActivityType.Competing })[v] || ActivityType.Playing; }
function embed(title, description) { return new EmbedBuilder().setColor(0xb58acb).setTitle(title).setDescription(description).setFooter({ text: "uwu system • VIP" }).setTimestamp(); }

function createAdminSystem(client, opts = {}) {
  const dir = opts.dataDir || DEFAULT_DIR;
  const files = { settings: path.join(dir, "settings.json"), commands: path.join(dir, "commands.json"), avatar: path.join(dir, "assets") };
  const settings = Object.assign({}, DEFAULTS, read(files.settings, DEFAULTS));
  settings.features = Object.assign({}, DEFAULTS.features, settings.features || {});
  settings.presence = Object.assign({}, DEFAULTS.presence, settings.presence || {});
  const commandData = read(files.commands, {});
  const isOwner = opts.isOwner || (() => false);
  const downloadAttachment = opts.fetchAttachment || (async attachment => {
    const response = await fetch(attachment.url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error("تعذر تنزيل الصورة من Discord.");
    const bytes = Buffer.from(await response.arrayBuffer());
    return { bytes, contentType: response.headers.get("content-type") || attachment.contentType || "" };
  });

  function saveSettings() { write(files.settings, settings); return true; }
  function saveCommands() { write(files.commands, commandData); return true; }
  function config(name) { if (!commandData[name]) commandData[name] = { enabled: true, roleIds: [], aliases: [] }; return commandData[name]; }
  function commands() { return DEFINITIONS.map(d => ({ name: d[0], category: d[1], description: d[2], ...config(d[0]) })); }
  function resolveCommand(token) { const raw = String(token).toLowerCase(); const t = raw.startsWith("#") ? "!" + raw.slice(1) : raw; for (const c of commands()) if (c.name.toLowerCase() === t || (c.aliases || []).some(a => a.toLowerCase() === t)) return c.name; return token; }
  function enabled(token) { const name = resolveCommand(token), c = commands().find(x => x.name === name); if (!c) return true; if (c.enabled === false) return false; const feature = name.includes("noroles") ? "noroles" : name === "/dm" ? "dm" : name === "/dmall" ? "dmall" : name.startsWith("!") ? "staff" : null; return !feature || settings.features[feature] !== false; }
  function roleAllowed(message, token) { const c = config(resolveCommand(token)); const userId = message.author?.id || message.user?.id; if (!c.roleIds.length || isOwner(userId)) return true; const roles = message.member?.roles; return Boolean(roles && c.roleIds.some(id => roles.cache ? roles.cache.has(id) : Array.isArray(roles) && roles.includes(id))); }

  function back() { return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:home").setLabel("الرئيسية").setStyle(ButtonStyle.Secondary), new ButtonBuilder().setCustomId("uwu:refresh").setLabel("تحديث").setStyle(ButtonStyle.Secondary)); }
  function panel(page, notice) {
    const e = embed("✦ uwu system | VIP Control", "لوحة تحكم الأونر. اختاري القسم المطلوب." + (notice ? "\n\n" + notice : ""));
    const rows = [];
    if (page === "home") {
      e.addFields({ name: "البوت", value: client.user ? client.user.tag : "غير متاح", inline: true }, { name: "الحالة", value: settings.presence.status, inline: true }, { name: "النشاط", value: settings.presence.activityType + ": " + settings.presence.activityText }, { name: "البريفكس", value: settings.prefix, inline: true }, { name: "الأوامر", value: String(DEFINITIONS.length), inline: true });
      if (client.user) e.setThumbnail(client.user.displayAvatarURL({ size: 256 }));
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:section").setPlaceholder("اختاري قسمًا").addOptions([{ label: "معلومات البوت", value: "info" }, { label: "الهوية", value: "identity" }, { label: "الحالة والنشاط", value: "presence" }, { label: "الإعدادات والميزات", value: "settings" }, { label: "إدارة الأوامر", value: "commands" }])));
    } else if (page === "info") {
      e.setTitle("معلومات البوت").addFields({ name: "الاسم", value: client.user.username, inline: true }, { name: "ID", value: client.user.id, inline: true }, { name: "الصورة", value: "الصورة الحالية تظهر أعلى اللوحة." }, { name: "الحالة", value: settings.presence.status, inline: true }, { name: "النشاط", value: settings.presence.activityType + ": " + settings.presence.activityText }, { name: "البريفكس", value: settings.prefix });
      e.setThumbnail(client.user.displayAvatarURL({ size: 512 })); rows.push(back());
    } else if (page === "identity") {
      e.setTitle("التحكم بالهوية").setDescription("تغيير الاسم والصورة ينفذ عبر Discord API." + (notice ? "\n\n" + notice : ""));
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:modal:username").setLabel("تغيير الاسم").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("uwu:modal:avatar").setLabel("رفع صورة / افتار").setStyle(ButtonStyle.Primary)));
      e.addFields({ name: "الصورة الحالية", value: "تظهر الصورة الجديدة هنا بعد نجاح التحديث." });
      if (client.user) e.setThumbnail(client.user.displayAvatarURL({ size: 512 }));
      e.addFields({ name: "البانر", value: "تعديل بانر حساب البوت غير مدعوم من واجهة discord.js v14 القياسية." }); rows.push(back());
    } else if (page === "presence") {
      e.setTitle("الحالة والنشاط").setDescription("اختاري حالة الاتصال أو عدّلي النشاط.");
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:status").setPlaceholder("الحالة").addOptions([{ label: "Online", value: "online" }, { label: "Idle", value: "idle" }, { label: "Do Not Disturb", value: "dnd" }, { label: "Invisible", value: "invisible" }])));
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:modal:activity").setLabel("تعديل النشاط").setStyle(ButtonStyle.Primary))); rows.push(back());
    } else if (page === "settings") {
      e.setTitle("إعدادات البوت").setDescription("تُحفظ الإعدادات في data/settings.json.");
      e.addFields({ name: "البريفكس", value: settings.prefix, inline: true }, { name: "رسالة الأونر", value: safe(settings.welcomeMessage, 500) }, ...Object.keys(settings.features).map(k => ({ name: k, value: settings.features[k] ? "مفعّل" : "متوقف", inline: true })));
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:modal:prefix").setLabel("تغيير البريفكس").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("uwu:modal:greeting").setLabel("رسالة الأونر").setStyle(ButtonStyle.Secondary)));
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:feature").setPlaceholder("تبديل ميزة").addOptions(Object.keys(settings.features).map(k => ({ label: k + " — " + (settings.features[k] ? "مفعّل" : "متوقف"), value: k }))))); rows.push(back());
    } else if (page === "commands") {
      e.setTitle("إدارة الأوامر").setDescription("اختاري أمرًا لتفعيل/تعطيل أو تعديل الرتب والـ Aliases.");
      const list = commands(); e.addFields({ name: "الحالة", value: list.filter(x => x.enabled !== false).length + " مفعّل • " + list.filter(x => x.enabled === false).length + " متوقف" });
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:command").setPlaceholder("اختاري أمرًا").addOptions(list.slice(0, 25).map(c => ({ label: c.name, value: c.name, description: safe(c.description, 90), emoji: c.enabled === false ? "⛔" : "✅" }))))); rows.push(back());
    }
    return { embeds: [e], components: rows };
  }
  function commandDetail(name) {
    const c = commands().find(x => x.name === name), e = embed("إدارة الأمر " + name, c.description);
    e.addFields({ name: "التصنيف", value: c.category, inline: true }, { name: "الحالة", value: c.enabled === false ? "متوقف" : "مفعّل", inline: true }, { name: "الرتب", value: c.roleIds.length ? c.roleIds.map(id => "<@&" + id + ">").join(" ") : "كل الرتب وفق صلاحيات الأمر الأصلية" }, { name: "Aliases", value: c.aliases.length ? c.aliases.join(", ") : "لا توجد" });
    return { embeds: [e], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:toggle:" + encodeURIComponent(name)).setLabel(c.enabled === false ? "تفعيل" : "تعطيل").setStyle(c.enabled === false ? ButtonStyle.Success : ButtonStyle.Danger), new ButtonBuilder().setCustomId("uwu:roles:" + encodeURIComponent(name)).setLabel("تحديد الرتب").setStyle(ButtonStyle.Primary), new ButtonBuilder().setCustomId("uwu:aliases:" + encodeURIComponent(name)).setLabel("Aliases").setStyle(ButtonStyle.Secondary)), back()] };
  }
  function modal(kind, name) {
    const m = new ModalBuilder().setCustomId("uwu:submit:" + kind + (name ? ":" + encodeURIComponent(name) : "")).setTitle("uwu system • " + kind);
    let id = "value", label = "القيمة", value = "", style = TextInputStyle.Short, required = true;
    if (kind === "username") { label = "اسم البوت"; value = client.user.username; }
    if (kind === "avatar") {
      const upload = new FileUploadBuilder().setCustomId("image").setMinValues(0).setMaxValues(1).setRequired(false).setFileTypes("image");
      return m.addLabelComponents(new LabelBuilder().setLabel("الصورة الجديدة").setDescription("اختياري: ارفعي PNG أو JPG أو GIF. إذا لم تختاري ملفًا ستبقى الصورة الحالية كما هي.").setFileUploadComponent(upload));
    }
    if (kind === "prefix") { label = "البريفكس (1-5 رموز)"; value = settings.prefix; }
    if (kind === "greeting") { label = "رسالة الأونر"; value = settings.welcomeMessage; style = TextInputStyle.Paragraph; }
    if (kind === "activity") {
      return m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("type").setLabel("Playing / Watching / Listening / Competing").setStyle(TextInputStyle.Short).setValue(settings.presence.activityType).setRequired(true)), new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("text").setLabel("نص النشاط").setStyle(TextInputStyle.Short).setValue(settings.presence.activityText).setRequired(false)));
    }
    if (kind === "aliases") { label = "Aliases مفصولة بفواصل"; value = config(name).aliases.join(", "); style = TextInputStyle.Paragraph; required = false; }
    if (kind === "roles") { label = "Role IDs مفصولة بفواصل (فارغ = الجميع)"; value = config(name).roleIds.join(", "); style = TextInputStyle.Paragraph; required = false; }
    return m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setValue(safe(value, 4000)).setRequired(required)));
  }
  function guideCategories() { return [...new Set(commands().map(c => c.category))]; }
  function commandGuideHome() {
    const cats = guideCategories();
    const e = embed("✦ uwu system | دليل الأوامر", "اختاري أحد الأزرار لعرض أوامر التصنيف. كل أمر ظاهر داخل كتلة مستقلة لتسهيل نسخه.");
    e.addFields(...cats.map(cat => ({ name: cat, value: commands().filter(c => c.category === cat).length + " أمر" })));
    const buttons = cats.map((cat, index) => new ButtonBuilder().setCustomId("uwu:cmdcat:" + index).setLabel(cat).setStyle(ButtonStyle.Primary));
    const rows = []; for (let n = 0; n < buttons.length; n += 5) rows.push(new ActionRowBuilder().addComponents(...buttons.slice(n, n + 5)));
    return { embeds: [e], components: rows };
  }
  function commandGuideCategory(cat) {
    const e = embed("✦ uwu system | " + cat, "عرض أوامر القسم.");
    const items = commands().filter(c => c.category === cat);
    e.setDescription(items.map(c => "**" + c.description + "**\n\x60\x60\x60\n" + c.name.replace(/^!/, "#") + "\n\x60\x60\x60\nالحالة: " + (c.enabled === false ? "متوقف" : "مفعّل")).join("\n\n").slice(0, 3900) || "لا توجد أوامر في هذا التصنيف.");
    return { embeds: [e], components: [new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:cmdback").setLabel("رجوع للتصنيفات").setStyle(ButtonStyle.Secondary))] };
  }
  async function listCommands(message) { await message.reply(commandGuideHome()); }
  async function handleMessage(message) {
    if (!message.guild || message.author.bot) return false;
    const text = message.content.trim().toLowerCase();
    if (text === "#vip") {
      if (!isOwner(message.author.id)) { await message.reply("هذه اللوحة مخصصة للأونر فقط."); return true; }
      try { await message.reply(panel("home")); }
      catch (error) { console.error("[uwu VIP] Could not send panel in channel:", error); await message.reply("تعذر إرسال لوحة VIP في هذه القناة. تحققي من صلاحية إرسال الرسائل والتضمينات."); }
      return true;
    }
    if (text === "#cmd") { await listCommands(message); return true; }
    return false;
  }

  async function storeAvatar(attachment) {
    if (!attachment) return { changed: false };
    if (attachment.size > 8 * 1024 * 1024) throw new Error("حجم الصورة يتجاوز الحد المسموح 8MB.");
    const downloaded = await downloadAttachment(attachment);
    const bytes = Buffer.from(downloaded.bytes);
    if (!bytes.length || bytes.length > 8 * 1024 * 1024) throw new Error("حجم الصورة غير صالح أو يتجاوز 8MB.");
    const type = String(downloaded.contentType || attachment.contentType || "").split(";")[0].toLowerCase();
    const signatures = [
      { type: "image/png", ext: "png", ok: b => b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10])) },
      { type: "image/jpeg", ext: "jpg", ok: b => b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 },
      { type: "image/gif", ext: "gif", ok: b => b.length >= 6 && ["GIF87a", "GIF89a"].includes(b.subarray(0, 6).toString("ascii")) }
    ];
    const format = signatures.find(x => x.type === type && x.ok(bytes));
    if (!format) throw new Error("صيغة الصورة غير مدعومة. استخدمي PNG أو JPG أو GIF صالحًا.");
    fs.mkdirSync(files.avatar, { recursive: true });
    const destination = path.join(files.avatar, "bot-avatar." + format.ext);
    writeBuffer(destination, bytes);
    await client.user.setAvatar(bytes);
    for (const ext of ["png", "jpg", "gif"]) { const old = path.join(files.avatar, "bot-avatar." + ext); if (old !== destination) try { fs.unlinkSync(old); } catch {} }
    return { changed: true, url: client.user.displayAvatarURL({ size: 512 }) };
  }

  async function interaction(i) {
    if (!i.customId?.startsWith("uwu:")) return;
    const protectedIds = ["uwu:submit:", "uwu:section", "uwu:home", "uwu:refresh", "uwu:status", "uwu:feature", "uwu:command", "uwu:toggle:", "uwu:roles:", "uwu:aliases:", "uwu:modal:"];
    if (protectedIds.some(prefix => i.customId.startsWith(prefix)) && !isOwner(i.user.id)) return i.reply({ content: "هذه اللوحة مخصصة للأونر فقط.", ephemeral: true }).catch(() => {});
    try {
      const id = i.customId;
      if (id === "uwu:section") return i.update(panel(i.values[0]));
      if (id === "uwu:home" || id === "uwu:refresh") return i.update(panel("home"));
      if (id === "uwu:status") {
        const previous = settings.presence.status;
        settings.presence.status = i.values[0];
        try {
          await client.user.setPresence({ status: i.values[0], activities: settings.presence.activityText ? [{ name: settings.presence.activityText, type: activityType(settings.presence.activityType) }] : [] });
          saveSettings();
        } catch (error) {
          settings.presence.status = previous;
          try { await client.user.setPresence({ status: previous, activities: settings.presence.activityText ? [{ name: settings.presence.activityText, type: activityType(settings.presence.activityType) }] : [] }); } catch {}
          throw error;
        }
        return i.update(panel("presence", "تم حفظ الحالة بنجاح."));
      }
      if (id === "uwu:feature") {
        const k = i.values[0]; if (!Object.hasOwn(settings.features, k)) throw new Error("الميزة المطلوبة غير موجودة.");
        const previous = settings.features[k]; settings.features[k] = !previous;
        try { saveSettings(); } catch (error) { settings.features[k] = previous; throw error; }
        return i.update(panel("settings", "تم حفظ إعداد الميزة بنجاح."));
      }
      if (id === "uwu:command") return i.update(commandDetail(i.values[0]));
      if (id.startsWith("uwu:toggle:")) {
        const n = decodeURIComponent(id.slice(11)), c = config(n), hadValue = Object.hasOwn(c, "enabled"), previous = c.enabled;
        c.enabled = c.enabled === false;
        try { saveCommands(); } catch (error) { if (hadValue) c.enabled = previous; else delete c.enabled; throw error; }
        return i.update(commandDetail(n));
      }
      if (id.startsWith("uwu:roles:") || id.startsWith("uwu:aliases:")) { const isRoles = id.startsWith("uwu:roles:"); return i.showModal(modal(isRoles ? "roles" : "aliases", decodeURIComponent(id.slice(isRoles ? 10 : 12)))); }
      if (id.startsWith("uwu:modal:")) return i.showModal(modal(id.slice(10)));
      if (id === "uwu:cmdback") return i.update(commandGuideHome());
      if (id.startsWith("uwu:cmdcat:")) {
        const cat = guideCategories()[Number(id.slice("uwu:cmdcat:".length))];
        if (!cat) return i.reply({ content: "هذا التصنيف لم يعد متاحًا. افتحي #cmd مجددًا.", ephemeral: true });
        return i.update(commandGuideCategory(cat));
      }
      if (i.isModalSubmit() && id.startsWith("uwu:submit:")) {
        const parts = id.split(":"), kind = parts[2], name = parts[3] ? decodeURIComponent(parts.slice(3).join(":")) : null;
        if (kind === "avatar") {
          const uploaded = i.fields.getUploadedFiles("image", false);
          const attachment = uploaded?.first?.() || (uploaded && [...uploaded.values()][0]);
          const result = await storeAvatar(attachment);
          const message = result.changed ? "تم تحديث الصورة وحفظ نسخة دائمة منها بنجاح." : "لم يتم إرفاق صورة؛ أبقينا الصورة الحالية دون تغيير.";
          return i.update(panel("identity", message));
        }
        const value = i.fields.getTextInputValue("value");
        if (kind === "username") {
          if (value.trim().length < 2 || value.trim().length > 32) throw new Error("اسم البوت يجب أن يكون بين 2 و32 حرفًا.");
          await client.user.setUsername(value.trim());
          return i.update(panel("identity", "تم تحديث اسم البوت بنجاح."));
        }
        if (kind === "prefix") {
          if (!value.trim() || value.trim().length > 5 || /\s/.test(value.trim())) throw new Error("البريفكس من 1 إلى 5 رموز دون مسافات.");
          const old = settings.prefix; settings.prefix = value.trim();
          try { saveSettings(); } catch (error) { settings.prefix = old; throw error; }
          return i.update(panel("settings", "تم حفظ البريفكس بنجاح."));
        }
        if (kind === "greeting") {
          const old = settings.welcomeMessage; settings.welcomeMessage = safe(value, 1800);
          try { saveSettings(); } catch (error) { settings.welcomeMessage = old; throw error; }
          return i.update(panel("settings", "تم حفظ رسالة الأونر بنجاح."));
        }
        if (kind === "activity") {
          const t = i.fields.getTextInputValue("type").trim(), v = i.fields.getTextInputValue("text").trim();
          if (!["Playing", "Watching", "Listening", "Competing"].includes(t)) throw new Error("نوع النشاط غير صحيح.");
          const old = { ...settings.presence }; settings.presence.activityType = t; settings.presence.activityText = safe(v, 128);
          try {
            await client.user.setPresence({ status: settings.presence.status, activities: v ? [{ name: v, type: activityType(t) }] : [] });
            saveSettings();
          } catch (error) {
            settings.presence = old;
            try { await client.user.setPresence({ status: old.status, activities: old.activityText ? [{ name: old.activityText, type: activityType(old.activityType) }] : [] }); } catch {}
            throw error;
          }
          return i.update(panel("presence", "تم حفظ النشاط بنجاح."));
        }
        if (kind === "aliases" || kind === "roles") {
          const a = value.split(",").map(x => x.trim()).filter(Boolean);
          if (kind === "aliases") {
            if (a.some(x => x.length > 32 || /\s/.test(x))) throw new Error("كل Alias كلمة واحدة وبحد أقصى 32 حرفًا.");
            const c = config(name), old = [...c.aliases]; c.aliases = [...new Set(a)];
            try { saveCommands(); } catch (error) { c.aliases = old; throw error; }
          } else {
            if (a.some(x => !/^\d{17,20}$/.test(x))) throw new Error("Role IDs غير صحيحة.");
            const c = config(name), old = [...c.roleIds]; c.roleIds = [...new Set(a)];
            try { saveCommands(); } catch (error) { c.roleIds = old; throw error; }
          }
          return i.update(commandDetail(name));
        }
      }
    } catch (error) {
      console.error("[uwu VIP]", error);
      const msg = "تعذر تنفيذ العملية أو حفظها: " + safe(error.message, 220);
      if (i.deferred || i.replied) return i.followUp({ content: msg, ephemeral: true }).catch(() => {});
      return i.reply({ content: msg, ephemeral: true }).catch(() => {});
    }
  }
  client.on("interactionCreate", interaction);
  return { handleMessage, resolveCommand, isCommandEnabled: enabled, hasCommandRole: roleAllowed, settings, saveSettings, saveCommands, panel };
}
module.exports = { createAdminSystem };
