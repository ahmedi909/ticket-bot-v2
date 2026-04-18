const { REST, Routes } = require('discord.js');
const fs     = require('fs');
const config = require('./config');

const commands = fs.readdirSync('./commands')
  .filter(f => f.endsWith('.js'))
  .map(f => require(`./commands/${f}`).data.toJSON());

const rest = new REST({ version: '10' }).setToken(config.TOKEN);

(async () => {
  try {
    console.log('Registering slash commands...');
    await rest.put(Routes.applicationGuildCommands(config.CLIENT_ID, config.GUILD_ID), { body: commands });
    console.log('✅ Commands registered!');
  } catch (err) { console.error(err); }
})();
