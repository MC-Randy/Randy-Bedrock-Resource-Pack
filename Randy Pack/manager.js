const { Client, GatewayIntentBits } = require('discord.js');
const bedrock = require('bedrock-protocol');
const fs = require('fs');

// --- CONFIGURATION ---
const DISCORD_TOKEN = 'YOUR_DISCORD_TOKEN'; // Recommend keeping this in a .env file!
const OWNER_ID = '516745104493379588';      // YOUR Discord User ID
const REALM_CODE = 'ZodURLcaBHI';     // Your Realm Invite Code
const PREFIX = '!r '; // Updated Prefix
const LIST_PATH = './approved_bots.json';

// --- DATA INITIALIZATION ---
let APPROVED_BOTS = [];
if (fs.existsSync(LIST_PATH)) {
    APPROVED_BOTS = JSON.parse(fs.readFileSync(LIST_PATH));
} else {
    APPROVED_BOTS = ['gold']; 
    fs.writeFileSync(LIST_PATH, JSON.stringify(APPROVED_BOTS));
}

const activeBots = {}; 

const discordClient = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

// --- MINECRAFT BOT LOGIC ---
function startBot(botName, channel) {
    if (activeBots[botName]) {
        return channel.send(`⚠️ **${botName}** is already online!`);
    }

    channel.send(`⏳ Summoning **${botName}**x`);

    const mcClient = bedrock.createClient({
        realms: { realmInvite: REALM_CODE },
        profilesFolder: `./auth/${botName}` 
    });

    mcClient.on('spawn', () => {
        channel.send(`✅ **${botName}** has successfully joined Randy!`);
        
        const interval = setInterval(() => {
            mcClient.write('animate', { 
                action_id: 1, 
                runtime_entity_id: mcClient.entityId 
            });
        }, 20000);

        activeBots[botName] = { client: mcClient, interval: interval };
    });

    mcClient.on('error', (err) => {
        channel.send(`❌ **${botName}** error: ${err.message}`);
        if (activeBots[botName]) {
            clearInterval(activeBots[botName].interval);
            delete activeBots[botName];
        }
    });

    mcClient.on('disconnect', (packet) => {
        channel.send(`👋 **${botName}** was disconnected: ${packet.reason}`);
        if (activeBots[botName]) {
            clearInterval(activeBots[botName].interval);
            delete activeBots[botName];
        }
    });
}

// --- DISCORD COMMAND LOGIC ---
discordClient.on('messageCreate', async (message) => {
    // Check if the message starts with the prefix and isn't from a bot
    if (!message.content.startsWith(PREFIX) || message.author.bot) return;

    const args = message.content.slice(PREFIX.length).trim().split(/ +/);
    const command = args.shift().toLowerCase();
    const target = args[0]?.toLowerCase();

    // --- 1. HELP COMMAND ---
    if (command === 'help') {
        const helpText = [
            `**🤖 Realm Manager Commands**`,
            `\`${PREFIX}help\` - Show this list`,
            `\`${PREFIX}list\` - Show all registered bots`,
            `\`${PREFIX}status\` - Show bots currently online`,
            `\`${PREFIX}summon [name]\` - Connect a bot to the Realm`,
            `\`${PREFIX}dismiss [name]\` - Disconnect a bot`,
            '',
            `**🛠️ Admin Commands**`,
            `\`${PREFIX}create [name]\` - Register a new bot name`,
            `\`${PREFIX}delete [name]\` - Remove a bot name`
        ].join('\n');
        
        return message.channel.send(helpText);
    }

    // --- 2. PUBLIC COMMANDS ---
    if (command === 'list') {
        const list = APPROVED_BOTS.join(', ') || 'None';
        message.channel.send(`📜 **Registered Bots:** ${list}\n*(Type \`${PREFIX}summon [name]\` to start one)*`);
    }

    if (command === 'status') {
        const active = Object.keys(activeBots).join(', ') || 'None';
        message.channel.send(`🤖 **Currently in Realm:** ${active}`);
    }

    if (command === 'summon' && target) {
        if (!APPROVED_BOTS.includes(target)) {
            return message.channel.send(`❌ **${target}** is not a registered bot name. Ask roview to \`${PREFIX}create\` it.`);
        }
        startBot(target, message.channel);
    }

    if (command === 'dismiss' && target) {
        if (activeBots[target]) {
            clearInterval(activeBots[target].interval);
            activeBots[target].client.disconnect();
            delete activeBots[target];
            message.channel.send(`👋 **${target}** has been dismissed.`);
        } else {
            message.channel.send(`❓ **${target}** isn't online.`);
        }
    }

    // --- 3. ADMIN COMMANDS ---
    if (command === 'create' && target) {
        if (message.author.id !== OWNER_ID) return message.channel.send("❌ Only roview can create bots.");
        if (APPROVED_BOTS.includes(target)) return message.channel.send("⚠️ Already exists.");

        APPROVED_BOTS.push(target);
        fs.writeFileSync(LIST_PATH, JSON.stringify(APPROVED_BOTS));
        message.channel.send(`✅ Registered **${target}**. Anyone can now \`${PREFIX}summon\` it.`);
    }

    if (command === 'delete' && target) {
        if (message.author.id !== OWNER_ID) return message.channel.send("❌ Only roview can delete bots.");
        if (!APPROVED_BOTS.includes(target)) return message.channel.send("⚠️ Not in the list.");

        if (activeBots[target]) {
            clearInterval(activeBots[target].interval);
            activeBots[target].client.disconnect();
            delete activeBots[target];
        }

        APPROVED_BOTS = APPROVED_BOTS.filter(n => n !== target);
        fs.writeFileSync(LIST_PATH, JSON.stringify(APPROVED_BOTS));
        message.channel.send(`🗑️ **${target}** has been removed from the registry.`);
    }
});

discordClient.once('ready', () => {
    console.log(`Manager is online as ${discordClient.user.tag}`);
});

discordClient.login(DISCORD_TOKEN);