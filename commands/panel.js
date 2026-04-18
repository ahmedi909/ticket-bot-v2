const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const config = require('../config');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('panel')
    .setDescription('Send the ticket panel to this channel'),

  async execute(interaction) {
    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(config.COLOR_MAIN)
      .setTitle('🎫 التذاكر')
      .setDescription(
        '**اختر القسم المناسب لك:**\n\n' +
        '> 🔷 **شكوى** — رفع شكوى ضد مستخدم\n' +
        '> ⚠️ **مشكلة** — الإبلاغ عن مشكلة\n'
      )
      .setFooter({ text: 'اضغط على الزر المناسب لفتح تذكرة' })
      .setTimestamp();

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('ticket_complaint').setLabel('🔷 شكوى')  .setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('ticket_problem')  .setLabel('⚠️ مشكلة').setStyle(ButtonStyle.Danger),
    );

    await interaction.channel.send({ embeds: [embed], components: [row] });
    return interaction.editReply('✅ تم إرسال لوحة التذاكر!');
  },
};
