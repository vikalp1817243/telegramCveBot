module.exports = {
  apps: [
    {
      name: "cvebot",
      script: "src/bot.js",
      restart_delay: 5000,
      max_restarts: 10,
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};
