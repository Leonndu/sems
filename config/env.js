const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });

const positiveNumber = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : fallback;
};

module.exports = {
  nodeEnv: process.env.NODE_ENV || "development",
  host: process.env.HOST || "0.0.0.0",
  port: positiveNumber(process.env.PORT, 8080),
  db: {
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    name: process.env.DB_NAME,
  },
  whatsapp: {
    enabled: process.env.WA_ENABLED === "true",
    accessToken: process.env.WA_ACCESS_TOKEN || "",
    phoneNumberId: process.env.WA_PHONE_NUMBER_ID || "",
    recipientPhone: process.env.WA_RECIPIENT_PHONE || "",
    graphVersion: process.env.WA_GRAPH_VERSION || "v25.0",
    templateName: process.env.WA_TEMPLATE_NAME || "",
    templateLanguage: process.env.WA_TEMPLATE_LANGUAGE || "en_US",
    templateHasBodyVariable: process.env.WA_TEMPLATE_HAS_BODY_VARIABLE === "true",
  },
};
