#!/usr/bin/env bash
# Serveri başlatmaq üçün
if command -v pm2 &> /dev/null; then
    echo "PM2 ilə başladılır..."
    npm run pm2:start
else
    echo "Node ilə başladılır..."
    npm start
fi
