const {
  EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle,
  ModalBuilder, TextInputBuilder, TextInputStyle,
  PermissionFlagsBits, ChannelType,
} = require('discord.js');
const config = require('../config');
const { nextTicketNumber, saveTicket, getTicket, deleteTicket, getAllTickets } = require('../utils/ticketStore');
const { saveTranscript } = require('../utils/transcript');

const TYPES = {
  ticket_complaint: {
    label: '🔷 شكوى',
    category: () => config.CATEGORY_COMPLAINT,
    questions: [
      { id: 'q1', label: 'ما الشكوى التي تريد رفعها؟', placeholder: 'اشرح الشكوى بالتفصيل...', long: true },
      { id: 'q2', label: 'ضد من الشكوى؟ (اسم/ID)',     placeholder: 'مثال: اسم المستخدم أو ID', long: false },
    ],
  },
  ticket_problem: {
    label: '⚠️ مشكلة',
    category: () => config.CATEGORY_PROBLEM,
    questions: [
      { id: 'q1', label: 'ما المشكلة التي تواجهها؟', placeholder: 'اشرح المشكلة بالتفصيل...', long: true },
      { id: 'q2', label: 'متى بدأت المشكلة؟',        placeholder: 'مثال: منذ أمس...',         long: false },
    ],
  },
};

module.exports = {
  name: 'interactionCreate',
  async execute(interaction, client) {

    // ── 1. BUTTON: open modal ──────────────────────────────
    if (interaction.isButton() && TYPES[interaction.customId]) {
      const type  = TYPES[interaction.customId];
      const modal = new ModalBuilder()
        .setCustomId(`modal_${interaction.customId}`)
        .setTitle(type.label);
      modal.addComponents(
        ...type.questions.map(q =>
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId(q.id).setLabel(q.label).setPlaceholder(q.placeholder)
              .setStyle(q.long ? TextInputStyle.Paragraph : TextInputStyle.Short)
              .setRequired(true)
          )
        )
      );
      return interaction.showModal(modal);
    }

    // ── 2. MODAL SUBMIT: create ticket channel ─────────────
    if (interaction.isModalSubmit() && interaction.customId.startsWith('modal_ticket_')) {
      await interaction.deferReply({ ephemeral: true });
      const typeKey = interaction.customId.replace('modal_', '');
      const type    = TYPES[typeKey];
      if (!type) return;

      const guild = interaction.guild;
      const user  = interaction.user;

      // One ticket per user
      const existing = Object.values(getAllTickets()).find(t => t.userId === user.id);
      if (existing) {
        const existingChannel = guild.channels.cache.find(c =>
          c.name.includes(`ticket-${String(existing.number).padStart(4, '0')}`)
        );
        return interaction.editReply({
          content: `❌ لديك تذكرة مفتوحة بالفعل! ${existingChannel ? existingChannel : 'أغلقها أولاً قبل فتح تذكرة جديدة.'}`,
        });
      }

      const num      = nextTicketNumber();
      const chName   = `ticket-${String(num).padStart(4, '0')}-${typeKey.replace('ticket_', '')}`;
      const answers  = type.questions.map(q => ({ label: q.label, value: interaction.fields.getTextInputValue(q.id) }));
      const openedAt = new Date().toLocaleString('ar-EG');

      const channel = await guild.channels.create({
        name: chName,
        type: ChannelType.GuildText,
        parent: type.category(),
        permissionOverwrites: [
          { id: guild.id,           deny:  [PermissionFlagsBits.ViewChannel] },
          { id: user.id,            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
          { id: config.MOD_ROLE,   allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages] },
          { id: config.ADMIN_ROLE, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory, PermissionFlagsBits.ManageMessages] },
        ],
      });

      saveTicket(channel.id, { number: num, typeKey, typeLabel: type.label, userId: user.id, username: user.tag, openedAt, claimedBy: null });

      const embed = new EmbedBuilder()
        .setColor(config.COLOR_MAIN)
        .setTitle(`${type.label} — تذكرة #${num}`)
        .setDescription(`مرحباً <@${user.id}>!\nسيتواصل معك أحد أعضاء الفريق قريباً.\n\n**إجاباتك:**`)
        .addFields(...answers.map(a => ({ name: a.label, value: a.value, inline: false })))
        .setFooter({ text: `تذكرة #${String(num).padStart(4,'0')} • ${openedAt}` })
        .setTimestamp();

      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId('ticket_claim').setLabel('🙋 استلام').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId('ticket_close').setLabel('🔒 إغلاق') .setStyle(ButtonStyle.Danger),
      );

      await channel.send({ content: `<@${user.id}> | <@&${config.MOD_ROLE}>`, embeds: [embed], components: [row] });
      return interaction.editReply({ content: `✅ تم فتح تذكرتك: ${channel}` });
    }

    // ── 3. BUTTON: claim (mods only) ──────────────────────
    if (interaction.isButton() && interaction.customId === 'ticket_claim') {
      const ticket = getTicket(interaction.channel.id);
      if (!ticket) return interaction.reply({ content: '❌ هذا ليس قناة تذكرة.', ephemeral: true });

      if (interaction.user.id === ticket.userId)
        return interaction.reply({ content: '❌ لا يمكنك استلام تذكرتك الخاصة.', ephemeral: true });

      const member = await interaction.guild.members.fetch(interaction.user.id);
      const isMod  = member.roles.cache.has(config.MOD_ROLE) || member.roles.cache.has(config.ADMIN_ROLE);
      if (!isMod)
        return interaction.reply({ content: '❌ فقط المشرفون يمكنهم استلام التذاكر.', ephemeral: true });

      ticket.claimedBy = interaction.user.tag;
      saveTicket(interaction.channel.id, ticket);

      await interaction.message.edit({
        components: [new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('ticket_claim').setLabel(`✅ ${interaction.user.username}`).setStyle(ButtonStyle.Success).setDisabled(true),
          new ButtonBuilder().setCustomId('ticket_close').setLabel('🔒 إغلاق').setStyle(ButtonStyle.Danger),
        )],
      });

      return interaction.reply({
        embeds: [new EmbedBuilder().setColor(config.COLOR_SUCCESS)
          .setDescription(`✅ تم استلام التذكرة من قبل <@${interaction.user.id}>\nسيتواصل معك مباشرة.`)],
      });
    }

    // ── 4. BUTTON: close ──────────────────────────────────
    if (interaction.isButton() && interaction.customId === 'ticket_close') {
      await interaction.deferReply();
      const ticket = getTicket(interaction.channel.id);
      if (!ticket) return interaction.editReply('❌ هذا ليس قناة تذكرة.');

      try {
        const member = await interaction.guild.members.fetch(ticket.userId);
        const fbRow  = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`fb_1_${ticket.number}`).setLabel('⭐ 1').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`fb_2_${ticket.number}`).setLabel('⭐ 2').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`fb_3_${ticket.number}`).setLabel('⭐ 3').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId(`fb_4_${ticket.number}`).setLabel('⭐ 4').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId(`fb_5_${ticket.number}`).setLabel('⭐ 5').setStyle(ButtonStyle.Success),
        );
        await member.send({
          embeds: [new EmbedBuilder().setColor(config.COLOR_INFO)
            .setTitle('⭐ كيف كانت تجربتك؟')
            .setDescription(`قيّم الدعم الذي تلقيته في تذكرة #${ticket.number}`)],
          components: [fbRow],
        });
      } catch (_) {}

      await saveTranscript(interaction.channel, ticket, interaction.guild);
      deleteTicket(interaction.channel.id);
      await interaction.editReply('🔒 جاري إغلاق التذكرة وحفظ السجل...');
      setTimeout(() => interaction.channel.delete().catch(() => {}), 3000);
      return;
    }

    // ── 5. BUTTON: feedback (from DM) ─────────────────────
    if (interaction.isButton() && interaction.customId.startsWith('fb_')) {
      const [, stars, ticketNum] = interaction.customId.split('_');
      try {
        const guild = await client.guilds.fetch(config.GUILD_ID);
        const fbCh  = await guild.channels.fetch(config.FEEDBACK_LOG_CHANNEL).catch(() => null);
        if (fbCh) {
          await fbCh.send({
            embeds: [new EmbedBuilder().setColor(config.COLOR_SUCCESS)
              .setTitle('⭐ تقييم جديد')
              .addFields(
                { name: 'المستخدم', value: `<@${interaction.user.id}>`, inline: true },
                { name: 'التذكرة',  value: `#${ticketNum}`,             inline: true },
                { name: 'التقييم',  value: '⭐'.repeat(Number(stars)),  inline: true },
              )
              .setTimestamp()],
          });
        }
      } catch (err) { console.error('Feedback error:', err); }

      return interaction.update({ content: `✅ شكراً على تقييمك! (${stars}/5 ⭐)`, embeds: [], components: [] });
    }
  },
};
