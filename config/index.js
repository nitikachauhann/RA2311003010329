require("dotenv").config();

const config = {
  port: process.env.PORT || 3000,
  baseUrl: "http://20.207.122.201/evaluation-service",
  user: {
    email: process.env.USER_EMAIL,
    name: process.env.USER_NAME,
    mobileNo: process.env.USER_MOBILE,
    githubUsername: process.env.GITHUB_USERNAME,
    rollNo: process.env.ROLL_NO,
    accessCode: process.env.ACCESS_CODE,
  },
  clientID: process.env.CLIENT_ID,
  clientSecret: process.env.CLIENT_SECRET,
  accessToken: process.env.ACCESS_TOKEN,
};

module.exports = config;