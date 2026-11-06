const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function findMissingMarker() {
    console.log('=== 1491-lik Orijinal Siyahı ilə Bazanın Müqayisəsi ===\n');

    // 1. database.sql faylından 1491 markeri oxuyuruq
    const sqlPath = path.join(__dirname, 'database.sql');
    if (!fs.existsSync(sqlPath)) {
        console.error('database.sql faylı tapılmadı!');
        process.exit(1);
    }
    const sqlContent = fs.readFileSync(sqlPath, 'utf8');

    // ('5RTH1B1', 'HÜSEYNLİ NƏRMİN RÜSTƏM', 2, 1)
    const regex = /\('([A-Z0-9]+)',\s*'([^']+)',\s*(\d+)/g;
    const originalMarkers = new Map();
    let m;
    while ((m = regex.exec(sqlContent)) !== null) {
        const fin = m[1].trim().toUpperCase();
        originalMarkers.set(fin, {
            FIN: fin,
            SAA: m[2].trim(),
            SUBJ: parseInt(m[3], 10)
        });
    }

    console.log(`Orijinal database.sql-dəki marker sayı: ${originalMarkers.size}`);

    // 2. MySQL bazasına qoşulub mövcud markerləri yoxlayırıq
    const db = await mysql.createConnection({
        host: process.env.DB_HOST || 'localhost',
        user: process.env.DB_USER || 'root',
        password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : 'Windows8Home',
        database: process.env.DB_NAME || 'marker_trial'
    });

    const [dbRows] = await db.query('SELECT FIN, SAA, SUBJ FROM markers14');
    console.log(`Hazırda MySQL markers14 cədvəlindəki marker sayı: ${dbRows.length}`);

    const dbFinSet = new Set(dbRows.map(r => String(r.FIN).trim().toUpperCase()));

    const missing = [];
    for (const [fin, info] of originalMarkers.entries()) {
        if (!dbFinSet.has(fin)) {
            missing.push(info);
        }
    }

    if (missing.length === 0) {
        console.log('\n✅ Bütün markerlər bazada mövcuddur! Heç bir çatışmayan marker tapılmadı.');
    } else {
        console.log(`\n⚠️ DİQQƏT: Bazada ÇATIŞMAYAN (${missing.length}) sayda marker aşkar edildi:\n`);
        missing.forEach((item, idx) => {
            console.log(`${idx + 1}. FİN: "${item.FIN}" | SAA: "${item.SAA}" | Fənn Kodu: ${item.SUBJ}`);
        });

        console.log('\n--- Bərpa Etmək Üçün SQL Əmri ---');
        missing.forEach(item => {
            console.log(`INSERT IGNORE INTO markers14 (FIN, SAA, SUBJ, STATE) VALUES ('${item.FIN}', '${item.SAA.replace(/'/g, "''")}', ${item.SUBJ}, 1);`);
        });

        // Avtomatik bərpa etmək
        console.log('\nBu müəllimlər birbaşa bazaya bərpa edilir...');
        for (const item of missing) {
            await db.query(
                'INSERT IGNORE INTO markers14 (FIN, SAA, SUBJ, STATE) VALUES (?, ?, ?, 1)',
                [item.FIN, item.SAA, item.SUBJ]
            );
            console.log(`✅ Bərpa olundu: ${item.SAA} (${item.FIN})`);
        }
    }

    await db.end();
}

findMissingMarker().catch(console.error);
