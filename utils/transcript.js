const { EmbedBuilder, AttachmentBuilder } = require('discord.js');
const config = require('../config');

async function saveTranscript(channel, ticket, guild) {
  const msgs  = await channel.messages.fetch({ limit: 100 });
  const lines = [...msgs.values()].reverse().map(m => {
    const t = m.createdAt.toISOString().replace('T', ' ').slice(0, 19);
    const c = m.content || (m.embeds.length ? '[Embed]' : '[Attachment]');
    return `[${t}] ${m.author.tag}: ${c}`;
  });

  const text = [
    `=== TICKET TRANSCRIPT ===`,
    `Ticket    : #${ticket.number} — ${ticket.typeLabel}`,
    `Opened by : ${ticket.username} (${ticket.userId})`,
    `Opened at : ${ticket.openedAt}`,
    `Claimed by: ${ticket.claimedBy || 'Nobody'}`,
    `=========================\n`,
    ...lines,
  ].join('\n');

  const logCh = guild.channels.cache.get(config.TRANSCRIPT_LOG_CHANNEL);
  if (!logCh) return;

  await logCh.send({
    embeds: [
      new EmbedBuilder()
        .setColor(config.COLOR_INFO)
        .setTitle(`📄 Transcript — Ticket #${ticket.number}`)
        .addFields(
          { name: 'User',       value: `<@${ticket.userId}>`,      inline: true },
          { name: 'Type',       value: ticket.typeLabel,            inline: true },
          { name: 'Claimed by', value: ticket.claimedBy || 'Nobody', inline: true },
        )
        .setTimestamp(),
    ],
    files: [new AttachmentBuilder(Buffer.from(text, 'utf-8'), { name: `transcript-${ticket.number}.txt` })],
  });
}

module.exports = { saveTranscript };
