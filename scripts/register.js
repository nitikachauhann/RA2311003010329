require("dotenv").config();
const axios = require("axios");
const fs = require("fs");
const path = require("path");
const config = require("../config");

async function register() {
  if (process.env.CLIENT_ID && process.env.CLIENT_SECRET) {
    console.log(
      "Registration already done. CLIENT_ID and CLIENT_SECRET exist in .env"
    );
    return;
  }

  const body = {
    email: config.user.email,
    name: config.user.name,
    mobileNo: config.user.mobileNo,
    githubUsername: config.user.githubUsername,
    rollNo: config.user.rollNo,
    accessCode: config.user.accessCode,
  };

  try {
    console.log("Registering with body:", body);
    const response = await axios.post(
      `${config.baseUrl}/register`,
      body,
      {
        headers: { "Content-Type": "application/json" },
      }
    );

    const { clientID, clientSecret } = response.data;

    if (!clientID || !clientSecret) {
      console.error("Registration response missing clientID or clientSecret");
      console.error("Response:", response.data);
      return;
    }

    // Update .env file with clientID and clientSecret
    const envPath = path.resolve(__dirname, "../.env");
    let envContent = fs.readFileSync(envPath, "utf8");

    envContent = envContent.replace(/^CLIENT_ID=.*$/m, `CLIENT_ID=${clientID}`);
    envContent = envContent.replace(
      /^CLIENT_SECRET=.*$/m,
      `CLIENT_SECRET=${clientSecret}`
    );

    fs.writeFileSync(envPath, envContent);

    console.log("Registration successful!");
    console.log("CLIENT_ID:", clientID);
    console.log("CLIENT_SECRET:", clientSecret);
    console.log(".env file updated with CLIENT_ID and CLIENT_SECRET");
  } catch (error) {
    if (error.response) {
      console.error(
        "Registration failed:",
        error.response.status,
        JSON.stringify(error.response.data)
      );
    } else {
      console.error("Registration network error:", error.message);
    }
  }
}

register();