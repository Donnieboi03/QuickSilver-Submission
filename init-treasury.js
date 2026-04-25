import { initiateDeveloperControlledWalletsClient, registerEntitySecretCiphertext } from '@circle-fin/developer-controlled-wallets';
import dotenv from 'dotenv';

// Load variables from .env
dotenv.config();

const apiKey = process.env.CIRCLE_API_KEY;
const entitySecret = process.env.CIRCLE_ENTITY_SECRET;

getWallets();


async function setup() {
  // Safety Check
  if (!apiKey || !entitySecret) {
    console.error("❌ ERROR: Missing CIRCLE_API_KEY or CIRCLE_ENTITY_SECRET in .env file.");
    return;
  }

  try {
    console.log("Starting Treasury Setup...");

    // 1. Register the secret with Circle
    await registerEntitySecretCiphertext({
      apiKey: apiKey,
      entitySecret: entitySecret,
    });
    console.log("✅ Entity Secret Registered.");

    // 2. Initialize the Client
    const client = initiateDeveloperControlledWalletsClient({
      apiKey: apiKey,
      entitySecret: entitySecret,
    });

    // 3. Create a Wallet Set
    const walletSetResponse = await client.createWalletSet({ 
        name: "QuickSilver_Main_Vault" 
    });
    const walletSetId = walletSetResponse.data.walletSet.id;
    console.log(`✅ Wallet Set Created: ${walletSetId}`);

    // 4. Create the Arc Testnet Wallet
    const walletResponse = await client.createWallets({
      blockchains: ['ARC-TESTNET'],
      count: 1,
      walletSetId: walletSetId,
    });

    const treasuryAddress = walletResponse.data.wallets[0].address;
    
    console.log("\n🚀 SETUP COMPLETE!");
    console.log("-----------------------------------------");
    console.log("Treasury Address:", treasuryAddress);
    console.log("-----------------------------------------");
    console.log("Next Step: Copy this address to your .env as VITE_QS_TREASURY_ADDRESS");

  } catch (error) {
    // Detailed error logging
    console.error("❌ Setup Failed:", error.response?.data || error.message);
  }
}

setup();