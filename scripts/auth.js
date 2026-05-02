require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const config = require("../config");

async function authenticate() {
  if (!config.clientID || !config.clientSecret) {
    console.error(
      "CLIENT_ID or CLIENT_SECRET missing. Run registration first: npm run register"
    );
    return;
  }

  const body = {
    email: config.user.email,
    name: config.user.name,
    rollNo: config.user.rollNo,
    accessCode: config.user.accessCode,
    clientID: config.clientID,
    clientSecret: config.clientSecret,
  };

  try {
    console.log("Authenticating...");
    const response = await axios.post(
      `${config.baseUrl}/auth`,
      body,
      {
        headers: { "Content-Type": "application/json" },
      }
    );

    const { access_token } = response.data;

    if (!access_token) {
      console.error("Auth response missing access_token");
      console.error("Response:", response.data);
      return;
    }

    // Update .env file with access_token
    const envPath = path.resolve(__dirname, "../.env");
    let envContent = fs.readFileSync(envPath, "utf8");

    envContent = envContent.replace(
      /^ACCESS_TOKEN=.*$/m,
      `ACCESS_TOKEN=${access_token}`
    );

    fs.writeFileSync(envPath, envContent);

    // Also update process.env for current session
    process.env.ACCESS_TOKEN = access_token;

    console.log("Authentication successful!");
    console.log("ACCESS_TOKEN:", access_token);
    console.log(".env file updated with ACCESS_TOKEN");
  } catch (error) {
    if (error.response) {
      console.error(
        "Auth failed:",
        error.response.status,
        JSON.stringify(error.response.data)
      );
    } else {
      console.error("Auth network error:", error.message);
    }
  }
}

authenticate();