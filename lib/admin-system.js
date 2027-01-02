"use strict";
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { ActivityType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle } = require("discord.js");

const DIR = path.join(__dirname, "..", "data");
const FILES = { settings: path.join(DIR, "settings.json"), commands: path.join(DIR, "commands.json"), captures: path.join(DIR, "fate-capture.json") };
const DEFAULTS = { prefix: "!", welcomeMessage: "ارحبي اميرة السيرفر ও", features: { noroles: true, dm: true, dmall: true, staff: true }, presence: { status: "idle", activityType: "Listening", activityText: "Elian ." } };
const DEFINITIONS = [
  ["!owners","الإدارة","عرض قائمة الأونرز."],["!mods","الإدارة","عرض قائمة المودز."],["!staff","الإدارة","عرض طاقم الإدارة."],["!admins","الإدارة","عرض أعضاء الإدارة."],
  ["!addowner","الإدارة","إضافة أونر."],["!removeowner","الإدارة","إزالة أونر."],["!addmod","الإدارة","إضافة مود."],["!removemod","الإدارة","إزالة مود."],
  ["!noroles","الإشراف","تطبيق No Roles بعد اختيار السبب."],["!unnoroles","الإشراف","فك No Roles واستعادة الرتب."],
  ["/dm","الرسائل الخاصة","إرسال رسالة خاصة لأعضاء محددين بعد التأكيد."],["/dmall","الرسائل الخاصة","إرسال إعلان خاص للأعضاء بعد التأكيد."]
];
function read(file, fallback) { try { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file,"utf8")) : structuredClone(fallback); } catch(e) { console.error("[uwu] JSON read failed",e); return structuredClone(fallback); } }
function write(file, value) { fs.mkdirSync(DIR,{recursive:true}); const tmp=file+"."+process.pid+".tmp"; fs.writeFileSync(tmp,JSON.stringify(value,null,2),{mode:0o600}); fs.renameSync(tmp,file); }
function safe(v,n) { return String(v == null ? "" : v).replace(/[\u0000-\u001f]/g," ").slice(0,n || 900); }
function activityType(v) { return ({Playing:ActivityType.Playing,Watching:ActivityType.Watching,Listening:ActivityType.Listening,Competing:ActivityType.Competing})[v] || ActivityType.Playing; }
function embed(title,description) { return new EmbedBuilder().setColor(0xb58acb).setTitle(title).setDescription(description).setFooter({text:"uwu system • VIP"}).setTimestamp(); }

function createAdminSystem(client, opts) {
  const settings = Object.assign(read(FILES.settings,DEFAULTS),{});
  settings.features = Object.assign({},DEFAULTS.features,settings.features || {});
  settings.presence = Object.assign({},DEFAULTS.presence,settings.presence || {});
  const commandData = read(FILES.commands,{});
  let captures = read(FILES.captures,[]);
  if (!Array.isArray(captures)) captures=[];
  const isOwner=opts.isOwner;

  function saveSettings(){write(FILES.settings,settings);}
  function config(name){if(!commandData[name]) commandData[name]={enabled:true,roleIds:[],aliases:[]}; return commandData[name];}
  function commands(){return DEFINITIONS.map(d=>({name:d[0],category:d[1],description:d[2],...config(d[0])}));}
  function resolveCommand(token){const t=String(token).toLowerCase(); for(const c of commands()) if(c.name.toLowerCase()===t || (c.aliases||[]).some(a=>a.toLowerCase()===t)) return c.name; return token;}
  function enabled(token){const name=resolveCommand(token), c=commands().find(x=>x.name===name); if(!c) return true; if(c.enabled===false)return false; const feature=name.includes("noroles")?"noroles":name==="/dm"?"dm":name==="/dmall"?"dmall":name.startsWith("!")?"staff":null; return !feature || settings.features[feature]!==false;}
  function roleAllowed(message,token){const c=config(resolveCommand(token)); const userId=message.author?.id || message.user?.id; if(!c.roleIds.length || isOwner(userId))return true; const roles=message.member?.roles; return Boolean(roles && c.roleIds.some(id=>roles.cache ? roles.cache.has(id) : Array.isArray(roles) && roles.includes(id)));}

  function back(){return new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:home").setLabel("الرئيسية").setStyle(ButtonStyle.Secondary),new ButtonBuilder().setCustomId("uwu:refresh").setLabel("تحديث").setStyle(ButtonStyle.Secondary));}
  function panel(page){
    const e=embed("✦ uwu system | VIP Control","لوحة تحكم الأونر. اختاري القسم المطلوب.");
    const rows=[];
    if(page==="home"){
      e.addFields({name:"البوت",value:(client.user ? client.user.tag : "غير متاح"),inline:true},{name:"الحالة",value:settings.presence.status,inline:true},{name:"النشاط",value:settings.presence.activityType+": "+settings.presence.activityText},{name:"البريفكس",value:settings.prefix,inline:true},{name:"الأوامر الأصلية",value:String(DEFINITIONS.length),inline:true},{name:"FateCore",value:String(captures.length)+" عنصر ملتقط",inline:true});
      if(client.user)e.setThumbnail(client.user.displayAvatarURL({size:256}));
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:section").setPlaceholder("اختاري قسمًا").addOptions([{label:"معلومات البوت",value:"info"},{label:"الهوية",value:"identity"},{label:"الحالة والنشاط",value:"presence"},{label:"الإعدادات والميزات",value:"settings"},{label:"إدارة الأوامر",value:"commands"},{label:"التقاط FateCore",value:"capture"}])));
    } else if(page==="info"){
      e.setTitle("معلومات البوت").addFields({name:"الاسم",value:client.user.username,inline:true},{name:"ID",value:client.user.id,inline:true},{name:"الصورة",value:"الصورة الحالية تظهر أعلى اللوحة."},{name:"الحالة",value:settings.presence.status,inline:true},{name:"النشاط",value:settings.presence.activityType+": "+settings.presence.activityText},{name:"البريفكس",value:settings.prefix});
      e.setThumbnail(client.user.displayAvatarURL({size:512})); rows.push(back());
    } else if(page==="identity"){
      e.setTitle("التحكم بالهوية").setDescription("تغيير الاسم والصورة ينفذ عبر Discord API.");
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:modal:username").setLabel("تغيير الاسم").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("uwu:modal:avatar").setLabel("تغيير الصورة").setStyle(ButtonStyle.Primary)));
      e.addFields({name:"البانر",value:"تعديل بانر حساب البوت غير مدعوم من واجهة discord.js v14 القياسية، لذلك لم أضف زرًا شكليًا."}); rows.push(back());
    } else if(page==="presence"){
      e.setTitle("الحالة والنشاط").setDescription("اختاري حالة الاتصال أو عدّلي النشاط.");
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:status").setPlaceholder("الحالة").addOptions([{label:"Online",value:"online"},{label:"Idle",value:"idle"},{label:"Do Not Disturb",value:"dnd"},{label:"Invisible",value:"invisible"}])));
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:modal:activity").setLabel("تعديل النشاط").setStyle(ButtonStyle.Primary))); rows.push(back());
    } else if(page==="settings"){
      e.setTitle("إعدادات البوت").setDescription("تُحفظ الإعدادات في data/settings.json.");
      e.addFields({name:"البريفكس",value:settings.prefix,inline:true},{name:"رسالة الأونر",value:safe(settings.welcomeMessage,500)},...Object.keys(settings.features).map(k=>({name:k,value:settings.features[k]?"مفعّل":"متوقف",inline:true})));
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:modal:prefix").setLabel("تغيير البريفكس").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("uwu:modal:greeting").setLabel("رسالة الأونر").setStyle(ButtonStyle.Secondary)));
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:feature").setPlaceholder("تبديل ميزة").addOptions(Object.keys(settings.features).map(k=>({label:k+" — "+(settings.features[k]?"مفعّل":"متوقف"),value:k}))))); rows.push(back());
    } else if(page==="commands"){
      e.setTitle("إدارة الأوامر").setDescription("اختاري أمرًا لتفعيل/تعطيل أو تعديل الرتب والـ Aliases.");
      const list=commands(); e.addFields({name:"الحالة",value:list.filter(x=>x.enabled!==false).length+" مفعّل • "+list.filter(x=>x.enabled===false).length+" متوقف"});
      rows.push(new ActionRowBuilder().addComponents(new StringSelectMenuBuilder().setCustomId("uwu:command").setPlaceholder("اختاري أمرًا").addOptions(list.slice(0,25).map(c=>({label:c.name,value:c.name,description:safe(c.description,90),emoji:c.enabled===false?"⛔":"✅"}))))); rows.push(back());
    } else if(page==="capture"){
      e.setTitle("التقاط FateCore").setDescription("يتم حفظ النصوص والـ Embeds ومعلومات الأزرار والقوائم الظاهرة من رسائل البوت المحدد.");
      e.addFields({name:"العناصر المحفوظة",value:String(captures.length)},{name:"حدود الالتقاط",value:"هذا لا يستخرج كود FateCore الداخلي ولا يسمح بتنفيذ الوظائف تلقائيًا. يلزم كود مرخّص أو API/SDK من المطور."});
      rows.push(new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:capture:review").setLabel("مراجعة آخر العناصر").setStyle(ButtonStyle.Primary))); rows.push(back());
    }
    return {embeds:[e],components:rows};
  }
  function commandDetail(name){
    const c=commands().find(x=>x.name===name), e=embed("إدارة الأمر "+name,c.description);
    e.addFields({name:"التصنيف",value:c.category,inline:true},{name:"الحالة",value:c.enabled===false?"متوقف":"مفعّل",inline:true},{name:"الرتب",value:c.roleIds.length?c.roleIds.map(id=>"<@&"+id+">").join(" "):"كل الرتب وفق صلاحيات الأمر الأصلية"},{name:"Aliases",value:c.aliases.length?c.aliases.join(", "):"لا توجد"});
    return {embeds:[e],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:toggle:"+encodeURIComponent(name)).setLabel(c.enabled===false?"تفعيل":"تعطيل").setStyle(c.enabled===false?ButtonStyle.Success:ButtonStyle.Danger),new ButtonBuilder().setCustomId("uwu:roles:"+encodeURIComponent(name)).setLabel("تحديد الرتب").setStyle(ButtonStyle.Primary),new ButtonBuilder().setCustomId("uwu:aliases:"+encodeURIComponent(name)).setLabel("Aliases").setStyle(ButtonStyle.Secondary)),back()]};
  }
  function modal(kind,name){
    const m=new ModalBuilder().setCustomId("uwu:submit:"+kind+(name?":"+encodeURIComponent(name):"")).setTitle("uwu system • "+kind);
    let id="value",label="القيمة",value="",style=TextInputStyle.Short,required=true;
    if(kind==="username"){label="اسم البوت";value=client.user.username;}
    if(kind==="avatar")label="رابط صورة HTTPS";
    if(kind==="prefix"){label="البريفكس (1-5 رموز)";value=settings.prefix;}
    if(kind==="greeting"){label="رسالة الأونر";value=settings.welcomeMessage;style=TextInputStyle.Paragraph;}
    if(kind==="activity"){m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("type").setLabel("Playing / Watching / Listening / Competing").setStyle(TextInputStyle.Short).setValue(settings.presence.activityType).setRequired(true)),new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId("text").setLabel("نص النشاط").setStyle(TextInputStyle.Short).setValue(settings.presence.activityText).setRequired(false)));return m;}
    if(kind==="aliases"){label="Aliases مفصولة بفواصل";value=config(name).aliases.join(", ");style=TextInputStyle.Paragraph;required=false;}
    if(kind==="roles"){label="Role IDs مفصولة بفواصل (فارغ = الجميع)";value=config(name).roleIds.join(", ");style=TextInputStyle.Paragraph;required=false;}
    return m.addComponents(new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId(id).setLabel(label).setStyle(style).setValue(safe(value,4000)).setRequired(required)));
  }

  function guideCategories(){ return [...new Set(commands().map(c=>c.category).concat(["FateCore • ملتقط"]))]; }
  function capturedCommandLines(){
    const found=[];
    const add=value=>{
      for(const line of String(value||"").split(/\r?\n/)){
        const candidate=line.trim().replace(/^\x60+|\x60+$/g,"").trim();
        if(/^#[A-Za-z0-9_-]+(?:\s+[^\r\n]{1,220})?$/.test(candidate) && !found.includes(candidate)) found.push(candidate);
      }
    };
    for(const c of captures){
      add(c.content);
      for(const e of c.embeds||[]){add(e.title);add(e.description);for(const field of e.fields||[]){add(field.name);add(field.value);}}
      for(const component of c.components||[]){add(component.value);for(const option of component.options||[])add(option.value);}
    }
    return found;
  }
  function commandGuideHome(){
    const cats=guideCategories();
    const e=embed("✦ uwu system | دليل الأوامر","اختاري أحد الأزرار لعرض أوامر التصنيف. كل أمر ظاهر داخل كتلة مستقلة لتسهيل نسخه.");
    e.addFields(...cats.map(cat=>({name:cat,value:cat==="FateCore • ملتقط" ? "أوامر مؤكدة من النصوص الملتقطة: "+capturedCommandLines().length+" • العناصر المحفوظة: "+captures.length : commands().filter(c=>c.category===cat).length+" أمر"})));
    const buttons=cats.map((cat,index)=>new ButtonBuilder().setCustomId("uwu:cmdcat:"+index).setLabel(cat).setStyle(cat==="FateCore • ملتقط"?ButtonStyle.Success:ButtonStyle.Primary));
    const rows=[];
    for(let n=0;n<buttons.length;n+=5) rows.push(new ActionRowBuilder().addComponents(...buttons.slice(n,n+5)));
    return {embeds:[e],components:rows};
  }
  function commandGuideCategory(cat,page=0){
    const e=embed("✦ uwu system | "+cat,"عرض أوامر القسم.");
    if(cat==="FateCore • ملتقط"){
      const lines=capturedCommandLines();
      const pageSize=8, pageCount=Math.max(1,Math.ceil(lines.length/pageSize));
      const current=Math.max(0,Math.min(page,pageCount-1));
      const visible=lines.slice(current*pageSize,(current+1)*pageSize);
      const chunks=visible.map(line=>"\x60\x60\x60\n"+line+"\n\x60\x60\x60");
      const intro="**ملاحظة:** هذا عرض جزئي لما ظهر حرفيًا في رسائل FateCore الملتقطة، وليس دليلًا شاملًا أو قائمة رسمية كاملة. لا يتم تنفيذ هذه الأوامر بواسطة uwu system.\n\n";
      const section=lines.length ? "**صيغ أوامر مؤكدة من النصوص الملتقطة (صفحة "+(current+1)+"/"+pageCount+"):**\n"+chunks.join("\n\n") : "لم يُعثر في البيانات المحفوظة على سطر أمر يبدأ بـ # بصيغة مكتملة يمكن تأكيدها.";
      const latest=!lines.length ? captures.slice(-8).reverse().map(c=>"• **"+safe(c.name,100)+"** — "+safe(c.description||"تم التقاط محتوى مرئي.",220)).join("\n") : "";
      const remainder=latest ? "\n\n**آخر معلومات مرئية محفوظة:**\n"+latest : "";
      e.setDescription((intro+section+remainder).slice(0,3900));
      const controls=[];
      if(current>0) controls.push(new ButtonBuilder().setCustomId("uwu:cmdfate:"+(current-1)).setLabel("السابق").setStyle(ButtonStyle.Secondary));
      if(current<pageCount-1) controls.push(new ButtonBuilder().setCustomId("uwu:cmdfate:"+(current+1)).setLabel("التالي").setStyle(ButtonStyle.Primary));
      controls.push(new ButtonBuilder().setCustomId("uwu:cmdback").setLabel("رجوع للتصنيفات").setStyle(ButtonStyle.Secondary));
      return {embeds:[e],components:[new ActionRowBuilder().addComponents(...controls)]};
    }
    const items=commands().filter(c=>c.category===cat);
    e.setDescription(items.map(c=>"**"+c.description+"**\n\x60\x60\x60\n"+c.name+"\n\x60\x60\x60\nالحالة: "+(c.enabled===false?"متوقف":"مفعّل")).join("\n\n").slice(0,3900)||"لا توجد أوامر في هذا التصنيف.");
    return {embeds:[e],components:[new ActionRowBuilder().addComponents(new ButtonBuilder().setCustomId("uwu:cmdback").setLabel("رجوع للتصنيفات").setStyle(ButtonStyle.Secondary))]};
  }
  async function listCommands(message){ await message.reply(commandGuideHome()); }
  async function handleMessage(message){
    if(!message.guild||message.author.bot)return false;
    const text=message.content.trim().toLowerCase();
    if(text==="#vip"){if(!isOwner(message.author.id)){await message.reply("هذه اللوحة مخصصة للأونر فقط.");return true;}try{await message.author.send(panel("home"));await message.reply("تم إرسال لوحة VIP في الخاص.");}catch(error){console.error("[uwu VIP] Could not DM owner:",error);await message.reply("تعذر إرسال لوحة VIP في الخاص. افتحي الرسائل الخاصة للبوت ثم أعيدي المحاولة.");}return true;}
    if(text==="#cmd"){await listCommands(message);return true;}
    return false;
  }
  async function capture(message){
    if(!message.guild||!message.author?.bot||message.author.id===client.user?.id)return;
    const expected=process.env.FATECORE_BOT_ID;
    if(expected?message.author.id!==expected:!/fate\s*core/i.test(message.author.username||""))return;
    const embeds=(message.embeds||[]).map(e=>({title:safe(e.title,256),description:safe(e.description,3500),fields:(e.fields||[]).map(f=>({name:safe(f.name,256),value:safe(f.value,1024)}))}));
    const components=(message.components||[]).flatMap(r=>(r.components||[]).map(c=>({type:c.type,customId:c.customId||null,label:safe(c.label,100),placeholder:safe(c.placeholder,150),options:(c.options||[]).map(o=>({label:safe(o.label,100),value:safe(o.value,100),description:safe(o.description,100)}))})));
    const raw=JSON.stringify({content:message.content,embeds,components,bot:message.author.id});
    const digest=crypto.createHash("sha256").update(raw).digest("hex");
    if(captures.some(c=>c.digest===digest))return;
    captures.push({id:digest.slice(0,16),digest,sourceBotId:message.author.id,sourceBot:message.author.username,guildId:message.guild.id,channelId:message.channel.id,messageId:message.id,name:embeds.find(e=>e.title)?.title||safe(message.content.split("\n")[0],100)||"FateCore output",category:"FateCore • ملتقط",description:safe(message.content||embeds.map(e=>e.description).join("\n"),1200),content:safe(message.content,3500),embeds,components,capturedAt:new Date().toISOString(),executable:false});
    captures=captures.slice(-500);write(FILES.captures,captures);
  }
  async function interaction(i){
    if(!i.customId?.startsWith("uwu:"))return;
    if(i.customId.startsWith("uwu:") && (i.customId.startsWith("uwu:submit:")||i.customId.startsWith("uwu:section")||i.customId.startsWith("uwu:home")||i.customId.startsWith("uwu:refresh")||i.customId.startsWith("uwu:status")||i.customId.startsWith("uwu:feature")||i.customId.startsWith("uwu:command")||i.customId.startsWith("uwu:toggle")||i.customId.startsWith("uwu:roles")||i.customId.startsWith("uwu:aliases")||i.customId.startsWith("uwu:modal")||i.customId.startsWith("uwu:capture"))&&!isOwner(i.user.id))return i.reply({content:"هذه اللوحة مخصصة للأونر فقط.",ephemeral:true}).catch(()=>{});
    try{
      const id=i.customId;
      if(id==="uwu:section")return i.update(panel(i.values[0]));
      if(id==="uwu:home"||id==="uwu:refresh")return i.update(panel("home"));
      if(id==="uwu:status"){settings.presence.status=i.values[0];await client.user.setPresence({status:i.values[0],activities:settings.presence.activityText?[{name:settings.presence.activityText,type:activityType(settings.presence.activityType)}]:[]});saveSettings();return i.update(panel("presence"));}
      if(id==="uwu:feature"){const k=i.values[0];settings.features[k]=!settings.features[k];saveSettings();return i.update(panel("settings"));}
      if(id==="uwu:command")return i.update(commandDetail(i.values[0]));
      if(id.startsWith("uwu:toggle:")){const n=decodeURIComponent(id.slice(11));const c=config(n);c.enabled=c.enabled===false;write(FILES.commands,commandData);return i.update(commandDetail(n));}
      if(id.startsWith("uwu:roles:")||id.startsWith("uwu:aliases:")){const isRoles=id.startsWith("uwu:roles:");return i.showModal(modal(isRoles?"roles":"aliases",decodeURIComponent(id.slice(isRoles?10:12))));}
      if(id.startsWith("uwu:modal:"))return i.showModal(modal(id.slice(10)));
      if(id==="uwu:capture:review")return i.update({embeds:[embed("آخر العناصر الملتقطة",captures.slice(-10).reverse().map(c=>"**"+safe(c.name,100)+"**\\n"+safe(c.description,180)+"\\nEmbeds: "+(c.embeds?.length||0)+" • Components: "+(c.components?.map(x=>safe(x.label||x.placeholder||x.type,45)).join(", ")||"لا توجد")+"\\n"+c.capturedAt).join("\\n\\n").slice(0,3900)||"لا توجد عناصر.")],components:[back()]});
      if(id==="uwu:cmdback") return i.update(commandGuideHome());
      if(id.startsWith("uwu:cmdfate:")) return i.update(commandGuideCategory("FateCore • ملتقط",Number(id.slice("uwu:cmdfate:".length))));
      if(id.startsWith("uwu:cmdcat:")){
        const cat=guideCategories()[Number(id.slice("uwu:cmdcat:".length))];
        if(!cat) return i.reply({content:"هذا التصنيف لم يعد متاحًا. افتحي #cmd مجددًا.",ephemeral:true});
        return i.update(commandGuideCategory(cat));
      }
      if(i.isModalSubmit()&&id.startsWith("uwu:submit:")){
        const parts=id.split(":"),kind=parts[2],name=parts[3]?decodeURIComponent(parts.slice(3).join(":")):null,value=kind==="activity"?null:i.fields.getTextInputValue("value");
        if(kind==="username"){if(value.trim().length<2||value.trim().length>32)throw Error("اسم البوت يجب أن يكون بين 2 و32 حرفًا.");await client.user.setUsername(value.trim());}
        else if(kind==="avatar"){const url=new URL(value);if(url.protocol!=="https:")throw Error("رابط HTTPS مطلوب.");const res=await fetch(url,{signal:AbortSignal.timeout(15000)});if(!res.ok||!(res.headers.get("content-type")||"").startsWith("image/"))throw Error("تعذر جلب صورة صالحة.");const b=Buffer.from(await res.arrayBuffer());if(b.length>8*1024*1024)throw Error("الصورة أكبر من 8MB.");await client.user.setAvatar(b);}
        else if(kind==="prefix"){if(!value.trim()||value.trim().length>5||/\s/.test(value.trim()))throw Error("البريفكس من 1 إلى 5 رموز دون مسافات.");settings.prefix=value.trim();saveSettings();}
        else if(kind==="greeting"){settings.welcomeMessage=safe(value,1800);saveSettings();}
        else if(kind==="activity"){const t=i.fields.getTextInputValue("type").trim(),v=i.fields.getTextInputValue("text").trim();if(!["Playing","Watching","Listening","Competing"].includes(t))throw Error("نوع النشاط غير صحيح.");settings.presence.activityType=t;settings.presence.activityText=safe(v,128);await client.user.setPresence({status:settings.presence.status,activities:v?[{name:v,type:activityType(t)}]:[]});saveSettings();}
        else if(kind==="aliases"){const a=value.split(",").map(x=>x.trim()).filter(Boolean);if(a.some(x=>x.length>32||/\s/.test(x)))throw Error("كل Alias كلمة واحدة وبحد أقصى 32 حرفًا.");config(name).aliases=[...new Set(a)];write(FILES.commands,commandData);return i.reply({embeds:commandDetail(name).embeds,ephemeral:true});}
        else if(kind==="roles"){const a=value.split(",").map(x=>x.trim()).filter(Boolean);if(a.some(x=>!/^\d{17,20}$/.test(x)))throw Error("Role IDs غير صحيحة.");config(name).roleIds=[...new Set(a)];write(FILES.commands,commandData);return i.reply({embeds:commandDetail(name).embeds,ephemeral:true});}
        return i.reply({content:"تم تنفيذ العملية وحفظ الإعدادات.",ephemeral:true});
      }
    }catch(e){console.error("[uwu VIP]",e);const msg="تعذر تنفيذ العملية: "+safe(e.message,250);if(i.deferred||i.replied)return i.followUp({content:msg,ephemeral:true}).catch(()=>{});return i.reply({content:msg,ephemeral:true}).catch(()=>{});}
  }
  client.on("interactionCreate",interaction);
  client.on("messageCreate",capture);
  return {handleMessage,resolveCommand,isCommandEnabled:enabled,hasCommandRole:roleAllowed,settings,saveSettings};
}
module.exports={createAdminSystem};
