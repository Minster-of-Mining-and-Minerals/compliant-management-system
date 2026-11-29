// Sends one test email to check the mail settings after deployment.
// Usage: npm run mail:test [recipient]   (default recipient: EMAIL_USER)
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const { sendEmail } = require("../utils/sendEmail");
const recipient = process.argv[2] || process.env.EMAIL_USER;

(async () => {
  try {
    console.log("Testing email configuration...");

    await sendEmail(
      recipient,
      "Test email",
      "This email is from MoM Complaints and Compliments Management System."
    );

    console.log("Email sent successfully!");
  } catch (error) {
    console.error("Email test failed:", error.message);
  }
})();
