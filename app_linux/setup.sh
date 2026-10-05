#!/usr/bin/env bash
# ==============================================================================
# DİM MARKER PORTALI - LINUX AVTOMATİK QURAŞDIRMA SKRİPTİ
# ==============================================================================
set -e

echo "=== 1. Node.js və NPM Yoxlanışı ==="
if ! command -v node &> /dev/null; then
    echo "XƏTA: Node.js tapılmadı!"
    echo "Node.js quraşdırmaq üçün: sudo apt update && sudo apt install -y nodejs npm"
    exit 1
fi

echo "Node.js versiyası: $(node -v)"
echo "NPM versiyası: $(npm -v)"

echo ""
echo "=== 2. NPM Asılılıqlarının Quraşdırılması ==="
npm install

echo ""
echo "=== 3. .env Konfiqurasiya Faylının Yoxlanışı ==="
if [ ! -f .env ]; then
    echo ".env faylı yaradılır..."
    cp .env.example .env
    echo "DİQQƏT: Zəhmət olmasa '.env' faylını açıb MySQL istifadəçi adı və şifrənizi yoxlayın!"
    echo "Komanda: nano .env"
fi

echo ""
echo "=== 4. Verilənlər Bazasının İdxalı (İstəyə bağlı) ==="
echo "Əgər bazanı hələ idxal etməmisinizsə, aşağıdakı komandanı icra edin:"
echo "  mysql -u root -p < database.sql"
echo ""
echo "Quraşdırma tamamlandı!"
echo "Serveri işə salmaq üçün: npm start"
echo "Arxa planda daimi işlətmək üçün: npm run pm2:start"
