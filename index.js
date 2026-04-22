require('dotenv').config();
const { Client, GatewayIntentBits, Partials, AuditLogEvent, EmbedBuilder, REST, Routes, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { joinVoiceChannel, createAudioPlayer, createAudioResource, AudioPlayerStatus } = require('@discordjs/voice');
const fs = require('fs');
const config = require('./config.json');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration
  ],
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
  presence: { status: 'dnd' }
});

// Regex to detect URLs
const urlRegex = /(https?:\/\/[^\s]+)/g;

// Function to play welcome audio
function playWelcomeAudio(connection) {
  const filePath = './badr.mp3';
  if (fs.existsSync(filePath)) {
    const player = createAudioPlayer();
    const resource = createAudioResource(filePath);
    player.play(resource);
    connection.subscribe(player);
    
    player.on(AudioPlayerStatus.Idle, () => {
      player.stop();
    });
    
    player.on('error', error => {
      console.error(`Error playing audio: ${error.message}`);
    });
  }
}

client.once('clientReady', async () => {
  console.log(`Bot is logged in as ${client.user.tag}`);
  
  // Set bot status to Do Not Disturb
  client.user.setPresence({ status: 'dnd' });

  // Auto-join admin if they are already in a voice channel
  client.guilds.cache.forEach(async (guild) => {
    const adminMember = await guild.members.fetch(config.adminId).catch(() => null);
    if (adminMember && adminMember.voice.channelId) {
      try {
        const connection = joinVoiceChannel({
          channelId: adminMember.voice.channelId,
          guildId: guild.id,
          adapterCreator: guild.voiceAdapterCreator,
          selfDeaf: true,
          selfMute: false
        });

        playWelcomeAudio(connection);

        const voiceChannel = guild.channels.cache.get(adminMember.voice.channelId);
        if (voiceChannel) {
          voiceChannel.send(`@everyone <@${config.adminId}> ✨ **ويلكم بدر** ✨`).catch(() => {});
        }

        console.log(`Auto-joined admin in guild: ${guild.name}`);
      } catch (err) {
        console.error(`Failed to auto-join admin in guild ${guild.name}:`, err);
      }
    }
  });

  // Register Slash Commands
  const commands = [
    {
      name: 'مسح',
      description: 'مسح عدد معين من الرسائل',
      options: [
        {
          name: 'العدد',
          description: 'عدد الرسائل المراد مسحها (1-100)',
          type: 4,
          required: false,
        },
      ],
    },
    {
      name: 'قفل',
      description: 'قفل الروم الحالي ومنع الكتابة',
    },
    {
      name: 'فتح',
      description: 'فتح الروم الحالي والسماح بالكتابة',
    },
    {
      name: 'رتبة-إضافة',
      description: 'إعطاء رتبة لعضو معين',
      options: [
        {
          name: 'العضو',
          description: 'العضو المراد إعطاؤه الرتبة',
          type: 6, // USER
          required: true,
        },
        {
          name: 'الرتبة',
          description: 'الرتبة المراد إعطاؤها',
          type: 8, // ROLE
          required: true,
        },
      ],
    },
    {
      name: 'رتبة-سحب',
      description: 'سحب رتبة من عضو معين',
      options: [
        {
          name: 'العضو',
          description: 'العضو المراد سحب الرتبة منه',
          type: 6, // USER
          required: true,
        },
        {
          name: 'الرتبة',
          description: 'الرتبة المراد سحبها',
          type: 8, // ROLE
          required: true,
        },
      ],
    },
    {
      name: 'ثقة-إضافة',
      description: 'إضافة عضو إلى القائمة البيضاء (whitelist)',
      options: [
        {
          name: 'العضو',
          description: 'العضو المراد إعطاؤه الثقة',
          type: 6,
          required: true,
        },
      ],
    },
    {
      name: 'ثقة-سحب',
      description: 'سحب الثقة من عضو معين',
      options: [
        {
          name: 'العضو',
          description: 'العضو المراد سحب الثقة منه',
          type: 6,
          required: true,
        },
      ],
    },
  ];

  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);

  try {
    await rest.put(Routes.applicationCommands(client.user.id), { body: commands });
    console.log('Successfully registered slash commands.');
  } catch (error) {
    console.error('Failed to register slash commands:', error);
  }
  
  // Cache invites
  client.guilds.cache.forEach(async (guild) => {
    try {
      const firstInvites = await guild.invites.fetch();
      invites.set(guild.id, new Map(firstInvites.map((invite) => [invite.code, invite.uses])));
    } catch (err) {
      console.error(`Failed to cache invites for guild ${guild.id}:`, err);
    }
  });
});

client.on('interactionCreate', async (interaction) => {
  if (!interaction.isChatInputCommand()) return;

  const { commandName } = interaction;

  // Check permissions
  if (!interaction.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
    return interaction.reply({ content: '❌ ليس لديك صلاحية لاستخدام هذا الأمر.', flags: [MessageFlags.Ephemeral] });
  }

  if (commandName === 'مسح') {
    const amount = interaction.options.getInteger('العدد') || 100;
    if (amount < 1 || amount > 100) {
      return interaction.reply({ content: '❌ يجب أن يكون العدد بين 1 و 100.', flags: [MessageFlags.Ephemeral] });
    }

    try {
      const deleted = await interaction.channel.bulkDelete(amount, true);
      return interaction.reply({ content: `✅ تم مسح **${deleted.size}** رسالة بنجاح.`, flags: [MessageFlags.Ephemeral] });
    } catch (err) {
      console.error(err);
      return interaction.reply({ content: '❌ حدث خطأ أثناء محاولة مسح الرسائل.', flags: [MessageFlags.Ephemeral] });
    }
  }

  if (commandName === 'قفل') {
    try {
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
        SendMessages: false
      });
      return interaction.reply({ content: '🔒 تم قفل الروم بنجاح.' });
    } catch (err) {
      console.error(err);
      return interaction.reply({ content: '❌ حدث خطأ أثناء محاولة قفل الروم.', flags: [MessageFlags.Ephemeral] });
    }
  }

  if (commandName === 'فتح') {
    try {
      await interaction.channel.permissionOverwrites.edit(interaction.guild.roles.everyone, {
        SendMessages: null
      });
      return interaction.reply({ content: '🔓 تم فتح الروم بنجاح.' });
    } catch (err) {
      console.error(err);
      return interaction.reply({ content: '❌ حدث خطأ أثناء محاولة فتح الروم.', flags: [MessageFlags.Ephemeral] });
    }
  }

  if (commandName === 'رتبة-إضافة') {
    const targetMember = interaction.options.getMember('العضو');
    const targetRole = interaction.options.getRole('الرتبة');

    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({ content: '❌ ليس لدي صلاحية إدارة الرتب.', flags: [MessageFlags.Ephemeral] });
    }

    if (targetRole.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.reply({ content: '❌ لا يمكنني إعطاء هذه الرتبة لأنها أعلى من رتبتي.', flags: [MessageFlags.Ephemeral] });
    }

    try {
      await targetMember.roles.add(targetRole);
      return interaction.reply({ content: `✅ تم إعطاء رتبة **${targetRole.name}** للعضو **${targetMember.user.tag}** بنجاح.` });
    } catch (err) {
      console.error(err);
      return interaction.reply({ content: '❌ حدث خطأ أثناء محاولة إضافة الرتبة.', flags: [MessageFlags.Ephemeral] });
    }
  }

  if (commandName === 'رتبة-سحب') {
    const targetMember = interaction.options.getMember('العضو');
    const targetRole = interaction.options.getRole('الرتبة');

    if (!interaction.guild.members.me.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({ content: '❌ ليس لدي صلاحية إدارة الرتب.', flags: [MessageFlags.Ephemeral] });
    }

    if (targetRole.position >= interaction.guild.members.me.roles.highest.position) {
      return interaction.reply({ content: '❌ لا يمكنني سحب هذه الرتبة لأنها أعلى من رتبتي.', flags: [MessageFlags.Ephemeral] });
    }

    try {
      await targetMember.roles.remove(targetRole);
      return interaction.reply({ content: `✅ تم سحب رتبة **${targetRole.name}** من العضو **${targetMember.user.tag}** بنجاح.` });
    } catch (err) {
      console.error(err);
      return interaction.reply({ content: '❌ حدث خطأ أثناء محاولة سحب الرتبة.', flags: [MessageFlags.Ephemeral] });
    }
  }

  if (commandName === 'ثقة-إضافة') {
    if (interaction.user.id !== config.adminId) {
      return interaction.reply({ content: '❌ هذا الأمر مخصص لصاحب البوت فقط.', flags: [MessageFlags.Ephemeral] });
    }

    const targetUser = interaction.options.getUser('العضو');
    if (config.whitelistIds.includes(targetUser.id)) {
      return interaction.reply({ content: '❌ هذا العضو موجود بالفعل في القائمة البيضاء.', flags: [MessageFlags.Ephemeral] });
    }

    config.whitelistIds.push(targetUser.id);
    fs.writeFileSync('./config.json', JSON.stringify(config, null, 2));
    
    return interaction.reply({ content: `✅ تم إضافة **${targetUser.tag}** إلى القائمة البيضاء بنجاح.` });
  }

  if (commandName === 'ثقة-سحب') {
    if (interaction.user.id !== config.adminId) {
      return interaction.reply({ content: '❌ هذا الأمر مخصص لصاحب البوت فقط.', flags: [MessageFlags.Ephemeral] });
    }

    const targetUser = interaction.options.getUser('العضو');
    if (!config.whitelistIds.includes(targetUser.id)) {
      return interaction.reply({ content: '❌ هذا العضو ليس موجوداً في القائمة البيضاء.', flags: [MessageFlags.Ephemeral] });
    }

    config.whitelistIds = config.whitelistIds.filter(id => id !== targetUser.id);
    fs.writeFileSync('./config.json', JSON.stringify(config, null, 2));
    
    return interaction.reply({ content: `✅ تم سحب الثقة من **${targetUser.tag}** بنجاح.` });
  }
});

const invites = new Map();
const wait = require('node:timers/promises').setTimeout;

client.on('inviteCreate', async (invite) => {
  const guildInvites = invites.get(invite.guild.id);
  if (guildInvites) {
    guildInvites.set(invite.code, invite.uses);
  }
});

client.on('inviteDelete', async (invite) => {
  const guildInvites = invites.get(invite.guild.id);
  if (guildInvites) {
    guildInvites.delete(invite.code);
  }
});

// Handle text moderation
client.on('messageCreate', async (message) => {
  if (message.author.bot || !message.guild) return;

  // Handle ban channel functionality (Admin mentioning someone = instant ban)
  if (config.banChannelId && message.channel.id === config.banChannelId && message.author.id === config.adminId) {
    if (message.mentions.members.size > 0) {
      for (const [id, memberToBan] of message.mentions.members) {
        try {
          if (memberToBan.id !== client.user.id && memberToBan.id !== config.adminId) {
            if (!memberToBan.bannable) {
              await message.channel.send(`لا يتم التبنيد، رتبة ${memberToBan.user.tag} أعلى من رتبة البوت.`);
            } else {
              await memberToBan.ban({ reason: "Admin requested ban via designated ban channel" });
              await message.channel.send(`تم حظر ${memberToBan.user.tag} بنجاح`);
            }
          }
        } catch (err) {
          console.error("Failed to ban mentioned user:", err);
        }
      }
      return; // Stop further checks on this message
    } else if (/^\d{17,20}$/.test(message.content.trim())) {
      try {
        const targetId = message.content.trim();
        await message.guild.bans.remove(targetId, "Admin requested unban via designated channel");
        await message.channel.send(`تم فك الحظر عن العضو بنجاح ✅`);
      } catch (err) {
        console.error("Failed to unban user:", err);
      }
      return;
    }
  }

  if (message.author.id === config.adminId) return;

  const content = message.content.toLowerCase();
  let hasLink = urlRegex.test(content);
  let hasBadWord = config.badWords.some(word => content.includes(word.toLowerCase()));

  if (hasLink || hasBadWord) {
    try {
      // Delete the message
      await message.delete().catch(() => { });

      const member = message.member;

      if (member && member.bannable) {
        await member.ban({ reason: hasLink ? "Posted a link" : "Used a bad word" });

        // Notify the admin
        if (config.adminId && config.adminId !== "YOUR_DISCORD_ID_HERE") {
          const adminUser = await client.users.fetch(config.adminId).catch(() => null);
          if (adminUser) {
            const reason = hasLink ? "كتابة رابط" : "كتابة شتيمة أو كلمة ممنوعة";
            await adminUser.send(
              `⚠️ **رادار الشات** ⚠️\nقام البوت بطرد و(باند) العضو **${message.author.tag}** (${message.author.id})\n**السبب:** ${reason}.\n**الرسالة كانت:** "${message.content}"`
            ).catch(() => { });
          }
        }
      } else {
        // Could not ban
        if (config.adminId && config.adminId !== "YOUR_DISCORD_ID_HERE") {
          const adminUser = await client.users.fetch(config.adminId).catch(() => null);
          if (adminUser) {
            await adminUser.send(`⚠️ رادار الشات التقط **${message.author.tag}** يكتب شتيمة أو رابط، وقمت بمسح رسالته، لكني لم أتمكن من إعطائه باند لأن رتبته أعلى مني!`);
          }
        }
      }
    } catch (error) {
      console.error("Error moderating message:", error);
    }
  }
});

// Handle joining voice when admin joins
client.on('voiceStateUpdate', async (oldState, newState) => {
  // 1. IMMEDIATE PRIORITY: Follow the Admin
  if (newState.member.id === config.adminId) {
    if (newState.channelId && oldState.channelId !== newState.channelId) {
      try {
        const connection = joinVoiceChannel({
          channelId: newState.channelId,
          guildId: newState.guild.id,
          adapterCreator: newState.guild.voiceAdapterCreator,
          selfDeaf: true,
          selfMute: false
        });

        playWelcomeAudio(connection);
        
        if (newState.channel) {
          newState.channel.send(`@everyone <@${config.adminId}> ✨ **ويلكم بدر** ✨`).catch(() => {});
        }
      } catch (error) {
        console.error("Quick join error:", error);
      }
    }
  }

  // 2. BACKGROUND TASKS: Logs (Non-blocking)
  const runBackgroundLogs = async () => {
    // Voice Log Feature
    if (config.voiceLogChannelId) {
      const logChannel = newState.guild.channels.cache.get(config.voiceLogChannelId);
      if (logChannel && !oldState.channelId && newState.channelId) {
        const embed = new EmbedBuilder()
          .setColor('#00FF00')
          .setAuthor({ name: newState.member.user.tag, iconURL: newState.member.user.displayAvatarURL({ dynamic: true }) })
          .setDescription(`📥 **${newState.member.user}** دخل الروم الصوتي: **${newState.channel.name}**`)
          .setFooter({ text: `ID: ${newState.member.id}` })
          .setTimestamp();
        logChannel.send({ embeds: [embed] }).catch(() => {});
      }
    }

    // Voice Leave & Kick Log Feature
    if (config.voiceLeaveLogChannelId) {
      const leaveLogChannel = newState.guild.channels.cache.get(config.voiceLeaveLogChannelId);
      if (leaveLogChannel && oldState.channelId && !newState.channelId) {
        let wasKicked = false;
        let kicker = null;
        try {
          await new Promise(r => setTimeout(r, 1000));
          const fetchedLogs = await newState.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.MemberDisconnect });
          const disconnectLog = fetchedLogs.entries.first();
          if (disconnectLog && Math.abs(Date.now() - disconnectLog.createdTimestamp) < 5000) {
            wasKicked = true;
            kicker = disconnectLog.executor;
          }
        } catch (err) {}

        const leaveEmbed = new EmbedBuilder()
          .setColor(wasKicked ? '#FF0000' : '#FFA500')
          .setAuthor({ name: newState.member.user.tag, iconURL: newState.member.user.displayAvatarURL({ dynamic: true }) })
          .setDescription(wasKicked 
            ? `📤 **${newState.member.user}** تم طرده (كيك) من الروم الصوتي: **${oldState.channel.name}**\nبواسطة الإداري: **${kicker ? kicker.tag : 'غير معروف'}**`
            : `📤 **${newState.member.user}** خرج من الروم الصوتي: **${oldState.channel.name}**`)
          .setFooter({ text: `ID: ${newState.member.id}` })
          .setTimestamp();
        
        leaveLogChannel.send({ embeds: [leaveEmbed] }).catch(() => {});
      }
    }
  };
  
  runBackgroundLogs(); // Run logs without awaiting to keep the bot responsive

  // 3. Re-join if the bot itself is kicked or leaves but admin is still in voice
  if (newState.member.id === client.user.id && !newState.channelId) {
    const adminMember = await newState.guild.members.fetch(config.adminId).catch(() => null);
    if (adminMember && adminMember.voice.channelId) {
      try {
        const connection = joinVoiceChannel({
          channelId: adminMember.voice.channelId,
          guildId: newState.guild.id,
          adapterCreator: newState.guild.voiceAdapterCreator,
          selfDeaf: true,
          selfMute: false
        });
        playWelcomeAudio(connection);
      } catch (err) {
        console.error("Error re-joining voice after disconnect:", err);
      }
    }
  }


  // Check if the user updating their voice state is the admin
  if (newState.member.id === config.adminId) {
    if (oldState.channelId && !newState.channelId) {
      // Admin was disconnected from a voice channel. Check if it was a forced kick.
      try {
        await new Promise(r => setTimeout(r, 1500)); // Wait for audit log to record
        const fetchedLogs = await newState.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.MemberDisconnect });
        const disconnectLog = fetchedLogs.entries.first();
        const executor = disconnectLog?.executor;

        // Ensure log is very recent (within last 15 seconds)
        if (disconnectLog && Math.abs(Date.now() - disconnectLog.createdTimestamp) < 15000) {
          const isWhitelisted = config.whitelistIds && config.whitelistIds.includes(executor?.id);
          if (executor && executor.id !== client.user.id && executor.id !== config.adminId && !isWhitelisted) {
            const culprit = await newState.guild.members.fetch(executor.id).catch(() => null);
            if (culprit) {
              if (culprit.bannable) {
                await culprit.ban({ reason: "Anti-Nuke: Kicked Owner from Voice Channel" });
                const adminUser = await client.users.fetch(config.adminId).catch(() => null);
                if (adminUser) {
                  await adminUser.send(`⚠️ **نظام الحماية (Anti-Nuke)** ⚠️\nحاول أحدهم الاستظراف وقام بطردك (كيك) من الفويس!\nالمخرب: **${executor.tag}** (${executor.id})\nتم إعطاؤه باند مباشرة.`);
                }
              } else {
                const adminUser = await client.users.fetch(config.adminId).catch(() => null);
                if (adminUser) await adminUser.send(`ردار البوت التقط ${executor.tag} وهو يطردك من الفويس، ولكنني لا أستطيع إعطاءه باند لأن رتبته أعلى مني!`);
              }
            }
          }
        }
      } catch (err) {
        console.error("Error checking voice disconnect audit log:", err);
      }
    }

    // Check if admin was Server Muted
    if (!oldState.serverMute && newState.serverMute) {
      try {
        await new Promise(r => setTimeout(r, 1500));
        const fetchedLogs = await newState.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.MemberUpdate });
        const muteLog = fetchedLogs.entries.first();
        if (muteLog && Math.abs(Date.now() - muteLog.createdTimestamp) < 15000 && muteLog.target.id === config.adminId) {
          const muteChange = muteLog.changes.find(c => c.key === 'mute');
          if (muteChange && muteChange.new === true) {
            const isWhitelisted = config.whitelistIds && config.whitelistIds.includes(executor?.id);
            if (executor && executor.id !== client.user.id && executor.id !== config.adminId && !isWhitelisted) {
              const culprit = await newState.guild.members.fetch(executor.id).catch(() => null);
              if (culprit) {
                if (culprit.bannable) {
                  await culprit.ban({ reason: "Anti-Nuke: Server Muted the Owner" });
                  // Also unmute the owner!
                  await newState.member.voice.setMute(false, "Anti-Nuke: Reverting unauthorized Server Mute").catch(console.error);

                  const adminUser = await client.users.fetch(config.adminId).catch(() => null);
                  if (adminUser) {
                    await adminUser.send(`⚠️ **نظام الحماية (Anti-Nuke)** ⚠️\nحاول أحدهم الاستظراف وقام بإعطائك (ميوت) في الفويس!\nالمخرب: **${executor.tag}** (${executor.id})\nتم إعطاؤه باند مباشرة وتم إزالة الميوت عنك.`);
                  }
                } else {
                  const adminUser = await client.users.fetch(config.adminId).catch(() => null);
                  if (adminUser) await adminUser.send(`ردار البوت التقط **${executor.tag}** وهو يعطيك ميوت، ولكنني لا أستطيع إعطاءه باند لأن رتبته أعلى مني!`);
                }
              }
            }
          }
        }
      } catch (err) {
        console.error("Error checking voice mute audit log:", err);
      }
    }
  }
});

/* === ANTI-NUKE SYSTEM === */
async function checkAuditLogAndPunish(guild, actionTypeStr, auditLogType, extraInfo = "") {
  try {
    await new Promise(resolve => setTimeout(resolve, 1000)); // wait for audit log to populate

    const fetchedLogs = await guild.fetchAuditLogs({ limit: 1, type: auditLogType });
    const logEntry = fetchedLogs.entries.first();
    if (!logEntry) return false;

    const { executor } = logEntry;

    // Ignore if the executor is the bot itself, the owner, or a whitelisted user
    const isWhitelisted = config.whitelistIds && config.whitelistIds.includes(executor?.id);
    if (!executor || executor.id === client.user.id || executor.id === config.adminId || isWhitelisted) return false;

    // Culprit found, let's ban them
    const memberToBan = await guild.members.fetch(executor.id).catch(() => null);
    if (memberToBan && memberToBan.bannable) {
      await memberToBan.ban({ reason: `Anti-Nuke System: ${actionTypeStr}` });

      // Notify the owner
      if (config.adminId && config.adminId !== "YOUR_DISCORD_ID_HERE") {
        const adminUser = await client.users.fetch(config.adminId).catch(() => null);
        if (adminUser) {
          await adminUser.send(`⚠️ **نظام الحماية من التخريب (Anti-Nuke)** ⚠️\nتم إعطاء باند وطرد المخرب **${executor.tag}** (${executor.id})\n**السبب:** محاولة ${actionTypeStr} ${extraInfo}`);
        }
      }
      return true; // Successfully punished
    }
  } catch (err) {
    console.error(`Error in Anti-Nuke (${actionTypeStr}):`, err);
  }
  return false;
}

client.on('guildBanAdd', async (ban) => {
  await checkAuditLogAndPunish(ban.guild, "إعطاء باند لعضو", AuditLogEvent.MemberBanAdd);
});

client.on('roleCreate', async (role) => {
  const punished = await checkAuditLogAndPunish(role.guild, "إنشاء رتبة جديدة", AuditLogEvent.RoleCreate, `(${role.name})`);
  if (punished) await role.delete("Anti-Nuke: Reverting unauthorized role creation").catch(console.error);
});

client.on('roleDelete', async (role) => {
  await checkAuditLogAndPunish(role.guild, "حذف رتبة", AuditLogEvent.RoleDelete, `(${role.name})`);
});

client.on('channelCreate', async (channel) => {
  if (!channel.guild) return;
  const punished = await checkAuditLogAndPunish(channel.guild, "إنشاء روم جديد", AuditLogEvent.ChannelCreate, `(${channel.name})`);
  if (punished) await channel.delete("Anti-Nuke: Reverting unauthorized channel creation").catch(console.error);
});

client.on('channelDelete', async (channel) => {
  if (!channel.guild) return;
  await checkAuditLogAndPunish(channel.guild, "حذف روم", AuditLogEvent.ChannelDelete, `(${channel.name})`);
});

client.on('guildMemberUpdate', async (oldMember, newMember) => {
  if (oldMember.roles.cache.size !== newMember.roles.cache.size) {
    const actionStr = oldMember.roles.cache.size < newMember.roles.cache.size ? "إعطاء رتبة لعضو" : "سحب رتبة من عضو";
    await checkAuditLogAndPunish(newMember.guild, actionStr, AuditLogEvent.MemberRoleUpdate, `(${newMember.user.tag})`);
  }
});

client.on('guildMemberAdd', async (member) => {
  // Auto-Role Feature
  if (config.autoRoleId) {
    try {
      await member.roles.add(config.autoRoleId);
    } catch (error) {
      console.error(`Failed to assign auto-role to ${member.user.tag}:`, error);
    }
  }

  // Invite Tracker Logic
  let inviterInfo = 'غير معروف';
  try {
    const newInvites = await member.guild.invites.fetch();
    const oldInvites = invites.get(member.guild.id);
    
    if (oldInvites) {
      const invite = newInvites.find(i => oldInvites.get(i.code) < i.uses);
      if (invite) {
        inviterInfo = `${invite.inviter.tag} (رابط: ${invite.code})`;
      }
    }
    // Update cache
    invites.set(member.guild.id, new Map(newInvites.map(i => [i.code, i.uses])));
  } catch (err) {
    console.error('Error tracking invite:', err);
  }

  // Welcome Message Feature
  if (config.welcomeChannelId) {
    const welcomeChannel = member.guild.channels.cache.get(config.welcomeChannelId);
    if (welcomeChannel) {
      const embed = new EmbedBuilder()
        .setColor('#00AAFF')
        .setTitle('📥 عضو جديد انضم للسيرفر!')
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
        .setDescription(`أهلاً بك **${member.user}** في سيرفرنا! ✨`)
        .addFields(
          { name: '👤 الاسم:', value: `${member.user.tag}`, inline: true },
          { name: '🆔 الآيدي:', value: `${member.user.id}`, inline: true },
          { name: '📅 إنشاء الحساب:', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
          { name: '📊 ترتيبك في السيرفر:', value: `#${member.guild.memberCount}`, inline: true },
          { name: '🔗 بواسطة:', value: `${inviterInfo}`, inline: false }
        )
        .setTimestamp()
        .setFooter({ text: member.guild.name, iconURL: member.guild.iconURL() });

      welcomeChannel.send({ embeds: [embed] }).catch(console.error);
    }
  }
});

client.on('guildMemberRemove', async (member) => {
  if (config.leaveChannelId) {
    const leaveChannel = member.guild.channels.cache.get(config.leaveChannelId);
    if (leaveChannel) {
      let wasKicked = false;
      let kicker = null;

      try {
        await new Promise(r => setTimeout(r, 1000));
        const fetchedLogs = await member.guild.fetchAuditLogs({ limit: 1, type: AuditLogEvent.MemberKick });
        const kickLog = fetchedLogs.entries.first();
        
        if (kickLog && kickLog.target.id === member.id && Math.abs(Date.now() - kickLog.createdTimestamp) < 5000) {
          wasKicked = true;
          kicker = kickLog.executor;
        }
      } catch (err) {}

      const embed = new EmbedBuilder()
        .setColor(wasKicked ? '#FF0000' : '#FFA500')
        .setTitle(wasKicked ? '📤 تم طرد عضو من السيرفر!' : '📤 عضو غادر السيرفر')
        .setThumbnail(member.user.displayAvatarURL({ dynamic: true, size: 256 }))
        .setDescription(wasKicked 
          ? `العضو **${member.user.tag}** تم طرده من السيرفر.\n**بواسطة:** ${kicker ? kicker.tag : 'غير معروف'}`
          : `العضو **${member.user.tag}** غادر السيرفر بنفسه.`)
        .addFields(
          { name: '🆔 الآيدي:', value: `${member.user.id}`, inline: true },
          { name: '📊 الأعضاء المتبقين:', value: `${member.guild.memberCount}`, inline: true }
        )
        .setTimestamp()
        .setFooter({ text: member.guild.name, iconURL: member.guild.iconURL() });

      leaveChannel.send({ embeds: [embed] }).catch(console.error);
    }
  }
});

client.login(process.env.TOKEN).catch(err => {
  console.error("Failed to login. Please check your token in config.json.");
});
