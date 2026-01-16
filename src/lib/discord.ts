const DISCORD = {
  ENABLED: process.env.DISCORD_ENABLED?.toLowerCase() === "true",
  TOKEN: process.env.DISCORD_TOKEN || "",
  CHANNEL_ID: process.env.DISCORD_CHANNEL_ID || "",
};

export async function sendDiscordMessage(message: string): Promise<void> {
  if (!DISCORD.ENABLED) return;
  
  const url = `https://discord.com/api/v10/channels/${DISCORD.CHANNEL_ID}/messages`;
  const headers = {
    "Authorization": `Bot ${DISCORD.TOKEN}`,
    "Content-Type": "application/json"
  };
  
  try {
    const response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({ content: message }),
    });
    
    if (response.ok) {
      console.log("Discord message sent");
    } else {
      console.error(`Discord Error: ${response.status} ${response.statusText}`);
    }
  } catch (error) {
    console.error("Discord Error:", error);
  }
}

export function isDiscordEnabled(): boolean {
  return DISCORD.ENABLED;
}
