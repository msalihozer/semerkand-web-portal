module.exports = {
  apps: [
    {
      name: 'semerkand-portal',
      script: 'server/index.js',
      instances: 1, // Single instance keeps shared in-memory HLS RAM cache & single-flight coalescing
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '1G',
      env: {
        NODE_ENV: 'production',
        PORT: 3001,
        ALLOWED_ORIGINS:
          'https://www.semerkandtv.com.tr,https://semerkandtv.com.tr,https://www.semerkandway.com,https://semerkandway.com',
        // İsteğe bağlı: boş bırakılırsa server/security.js data/.secrets.json içinde 64-byte CSPRNG anahtar üretir.
        // JWT_SECRET: 'BURAYA_EN_AZ_32_KARAKTERLIK_GIZLI_ANAHTAR',
      },
    },
  ],
};
