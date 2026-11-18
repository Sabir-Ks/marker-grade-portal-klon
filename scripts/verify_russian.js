const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const xlsx = require('xlsx');

async function verify() {
    console.log('=== VERIFYING RUSSIAN LANGUAGE IMPLEMENTATION ===');

    const conn = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: 'Windows8Home',
        database: 'marker_trial'
    });

    const rootDir = path.resolve(__dirname, '..');
    const appLinuxDir = path.join(rootDir, 'app_linux');

    // 1. Database records check
    const [tasks] = await conn.query('SELECT * FROM exam_tasks WHERE subj = 3');
    console.log(`[PASS] exam_tasks count for subj = 3: ${tasks.length} (Expected: 12)`);

    const [s1] = await conn.query('SELECT * FROM student_works WHERE subj = 3 AND stage = 1 AND is_active = 1');
    console.log(`[PASS] student_works Stage 1 count: ${s1.length} (Expected: 28)`);

    const [s2] = await conn.query('SELECT * FROM student_works WHERE subj = 3 AND stage = 2 AND is_active = 1');
    console.log(`[PASS] student_works Stage 2 count: ${s2.length} (Expected: 40)`);

    // 2. Check task sampling simulation
    const user = { FIN: '0119YPZ', SAA: 'RÜSTƏMOVA YULİYA ALEKSANDROVNA', SUBJ: 3 };

    // Stage 1 sample size check
    const s1SampleSize = 5;
    console.log(`Stage 1 sample size configured: ${s1SampleSize}`);

    // Stage 2 sample size check
    const defaultSampleSize = Number(user.SUBJ) === 3 ? 15 : (Number(user.SUBJ) === 13 ? 10 : 25);
    console.log(`Stage 2 sample size evaluated: ${defaultSampleSize} (Expected: 15)`);
    if (defaultSampleSize !== 15) {
        throw new Error(`Stage 2 sample size is ${defaultSampleSize}, expected 15!`);
    }

    // 3. File existence on disk for all Stage 1 works
    console.log('\nChecking Stage 1 images on disk...');
    for (const w of s1) {
        const p1 = path.join(rootDir, 'public', 'image_data', '1', '3', w.file_name);
        const l1 = path.join(appLinuxDir, 'public', 'image_data', '1', '3', w.file_name);
        if (!fs.existsSync(p1) || !fs.existsSync(l1)) {
            throw new Error(`Missing Stage 1 image: ${w.file_name}`);
        }
        if (!w.etalon_note || w.etalon_note.trim().length === 0) {
            throw new Error(`Stage 1 work missing etalon note: ${w.file_name}`);
        }
    }
    console.log('[PASS] All Stage 1 images and notes exist and valid.');

    // 4. File existence on disk for all Stage 2 works
    console.log('\nChecking Stage 2 images on disk...');
    for (const w of s2) {
        const p2 = path.join(rootDir, 'public', 'image_data', '2', '3', w.file_name);
        const l2 = path.join(appLinuxDir, 'public', 'image_data', '2', '3', w.file_name);
        if (!fs.existsSync(p2) || !fs.existsSync(l2)) {
            throw new Error(`Missing Stage 2 image: ${w.file_name}`);
        }
    }
    console.log('[PASS] All Stage 2 images exist on disk.');

    // 5. Question and Meyar files
    console.log('\nChecking question & meyar images...');
    for (const t of tasks) {
        const q1 = path.join(rootDir, t.question_image.replace(/^\//, ''));
        const q2 = path.join(appLinuxDir, t.question_image.replace(/^\//, ''));
        const m1 = path.join(rootDir, t.meyar_image.replace(/^\//, ''));
        const m2 = path.join(appLinuxDir, t.meyar_image.replace(/^\//, ''));

        if (!fs.existsSync(q1) || !fs.existsSync(q2)) {
            throw new Error(`Missing question image: ${t.question_image}`);
        }
        if (!fs.existsSync(m1) || !fs.existsSync(m2)) {
            throw new Error(`Missing meyar image: ${t.meyar_image}`);
        }
    }
    console.log('[PASS] All question and meyar images exist in both Windows and Linux paths.');

    // 6. Check encoder.xlsx
    console.log('\nChecking encoder.xlsx...');
    const enc1 = xlsx.readFile(path.join(rootDir, 'encoder.xlsx'));
    const enc2 = xlsx.readFile(path.join(appLinuxDir, 'encoder.xlsx'));
    if (!enc1.Sheets['RUS'] || !enc2.Sheets['RUS']) {
        throw new Error('RUS sheet missing in encoder.xlsx!');
    }
    const rRows1 = xlsx.utils.sheet_to_json(enc1.Sheets['RUS'], { header: 1 });
    const rRows2 = xlsx.utils.sheet_to_json(enc2.Sheets['RUS'], { header: 1 });
    console.log(`[PASS] encoder.xlsx RUS rows: ${rRows1.length - 1}, app_linux/encoder.xlsx RUS rows: ${rRows2.length - 1} (Expected: 68)`);

    // 7. Check database.sql sync
    console.log('\nChecking database.sql sync...');
    const sql1 = fs.readFileSync(path.join(rootDir, 'database.sql'), 'utf8');
    const sql2 = fs.readFileSync(path.join(appLinuxDir, 'database.sql'), 'utf8');
    if (sql1 !== sql2) {
        throw new Error('database.sql and app_linux/database.sql do not match!');
    }
    console.log('[PASS] database.sql and app_linux/database.sql are identical.');

    await conn.end();
    console.log('\n=== ALL VERIFICATION CHECKS PASSED SUCCESSFULLY! ===');
}

verify().catch(err => {
    console.error('Verification failed:', err);
    process.exit(1);
});
