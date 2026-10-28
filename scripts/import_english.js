const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');

async function importEnglish() {
    console.log('Connecting to database...');
    const conn = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: 'Windows8Home',
        database: 'marker_trial'
    });

    console.log('1. Deleting old English data (subj = 13)...');
    await conn.query('DELETE FROM student_works WHERE subj = 13');
    await conn.query('DELETE FROM exam_tasks WHERE subj = 13');
    console.log('Old English data cleared.');

    // 2. Prepare directories
    const rootDir = path.resolve(__dirname, '..');
    const dirs = [
        path.join(rootDir, 'public', 'image_question', '13', '195'),
        path.join(rootDir, 'public', 'image_meyar', '13', '195'),
        path.join(rootDir, 'public', 'image_data', '1', '13'),
        path.join(rootDir, 'public', 'image_data', '2', '13'),
        path.join(rootDir, 'app_linux', 'public', 'image_question', '13', '195'),
        path.join(rootDir, 'app_linux', 'public', 'image_meyar', '13', '195'),
        path.join(rootDir, 'app_linux', 'public', 'image_data', '1', '13'),
        path.join(rootDir, 'app_linux', 'public', 'image_data', '2', '13')
    ];

    dirs.forEach(d => {
        if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
    });

    // 3. Copy question and meyar images
    const sualSrc = path.join(rootDir, 'ingilis', '195', 'SUAL.jpg');
    const meyarSrc = path.join(rootDir, 'ingilis', '195', 'MEYAR.jpg');

    if (fs.existsSync(sualSrc)) {
        fs.copyFileSync(sualSrc, path.join(rootDir, 'public', 'image_question', '13', '195', 'SUAL.jpg'));
        fs.copyFileSync(sualSrc, path.join(rootDir, 'public', 'image_question', '13', '195', '26.jpg'));
        fs.copyFileSync(sualSrc, path.join(rootDir, 'app_linux', 'public', 'image_question', '13', '195', 'SUAL.jpg'));
        fs.copyFileSync(sualSrc, path.join(rootDir, 'app_linux', 'public', 'image_question', '13', '195', '26.jpg'));
        console.log('Question image copied.');
    } else {
        console.warn('Warning: SUAL.jpg not found at', sualSrc);
    }

    if (fs.existsSync(meyarSrc)) {
        fs.copyFileSync(meyarSrc, path.join(rootDir, 'public', 'image_meyar', '13', '195', 'MEYAR.jpg'));
        fs.copyFileSync(meyarSrc, path.join(rootDir, 'public', 'image_meyar', '13', '195', '26.jpg'));
        fs.copyFileSync(meyarSrc, path.join(rootDir, 'app_linux', 'public', 'image_meyar', '13', '195', 'MEYAR.jpg'));
        fs.copyFileSync(meyarSrc, path.join(rootDir, 'app_linux', 'public', 'image_meyar', '13', '195', '26.jpg'));
        console.log('Meyar image copied.');
    } else {
        console.warn('Warning: MEYAR.jpg not found at', meyarSrc);
    }

    // 4. Insert exam_tasks record
    const [taskResult] = await conn.query(
        `INSERT INTO exam_tasks (subj, exam, task_number, task_order, max_score, question_image, meyar_image) 
         VALUES (13, '195', '26', 1, 5, '/public/image_question/13/195/SUAL.jpg', '/public/image_meyar/13/195/MEYAR.jpg')`
    );
    const taskId = taskResult.insertId;
    console.log('Created exam_task with id:', taskId);

    // 5. Read Excel
    const excelPath = path.join(rootDir, 'ingilis', 'izah.xlsx');
    const wb = xlsx.readFile(excelPath, { cellStyles: true, cellHTML: true });
    const sheet = wb.Sheets['195'];
    const range = xlsx.utils.decode_range(sheet['!ref']);

    const imgDir = path.join(rootDir, 'ingilis', 'şəkillər');
    const availableFiles = fs.readdirSync(imgDir);

    const processedAids = new Set();
    const worksList = [];

    for (let r = 1; r <= range.e.r; r++) {
        const fileCell = sheet[xlsx.utils.encode_cell({ r, c: 0 })];
        const scoreCell = sheet[xlsx.utils.encode_cell({ r, c: 3 })];
        const noteCell = sheet[xlsx.utils.encode_cell({ r, c: 4 })];

        if (!fileCell || !fileCell.v) continue;
        const rawFile = String(fileCell.v).trim();
        const aid = rawFile.split('_')[0].trim();
        if (!aid) continue;

        // If aid already processed, update note if this row has note and previous didn't
        if (processedAids.has(aid)) {
            const existing = worksList.find(w => w.aid === aid);
            if (existing && !existing.note && noteCell && (noteCell.h || noteCell.v)) {
                existing.note = cleanHtmlNote(noteCell);
            }
            continue;
        }

        let rawScore = 0;
        if (scoreCell && scoreCell.v !== undefined && scoreCell.v !== null && scoreCell.v !== '') {
            rawScore = parseFloat(String(scoreCell.v).replace(',', '.'));
        }

        const note = cleanHtmlNote(noteCell);

        // Find file in directory
        const matchedFile = availableFiles.find(f => {
            const fName = f.replace(/\.jpg$/i, '');
            return fName.split('_')[0] === aid;
        });

        if (!matchedFile) {
            console.warn(`File for AID ${aid} not found in ${imgDir}`);
            continue;
        }

        processedAids.add(aid);
        worksList.push({
            aid,
            sourceFile: matchedFile,
            cleanFileName: `${aid}.jpg`,
            score: isNaN(rawScore) ? 0 : rawScore,
            note: note || null
        });
    }

    console.log(`Parsed ${worksList.length} unique student works.`);

    // 6. Copy writing images and insert into database
    let insertedCount = 0;
    for (const w of worksList) {
        const srcPath = path.join(imgDir, w.sourceFile);

        // Copy to stage 1 & 2
        const p1 = path.join(rootDir, 'public', 'image_data', '1', '13', w.cleanFileName);
        const p2 = path.join(rootDir, 'public', 'image_data', '2', '13', w.cleanFileName);
        const l1 = path.join(rootDir, 'app_linux', 'public', 'image_data', '1', '13', w.cleanFileName);
        const l2 = path.join(rootDir, 'app_linux', 'public', 'image_data', '2', '13', w.cleanFileName);

        fs.copyFileSync(srcPath, p1);
        fs.copyFileSync(srcPath, p2);
        fs.copyFileSync(srcPath, l1);
        fs.copyFileSync(srcPath, l2);

        // Insert for stage 1
        await conn.query(
            `INSERT INTO student_works 
             (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, etalon_note)
             VALUES (?, 13, '195', '26', 1, ?, ?, ?, ?, 5, ?)`,
            [taskId, w.aid, w.cleanFileName, `/public/image_data/1/13/${w.cleanFileName}`, w.score, w.note]
        );

        // Insert for stage 2
        await conn.query(
            `INSERT INTO student_works 
             (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, etalon_note)
             VALUES (?, 13, '195', '26', 2, ?, ?, ?, ?, 5, ?)`,
            [taskId, w.aid, w.cleanFileName, `/public/image_data/2/13/${w.cleanFileName}`, w.score, w.note]
        );

        insertedCount++;
    }

    console.log(`Successfully inserted ${insertedCount} student works for both Stage 1 and Stage 2 (total ${insertedCount * 2} rows).`);

    // 7. Update encoder.xlsx
    const mainEncoderPath = path.join(rootDir, 'encoder.xlsx');
    if (fs.existsSync(mainEncoderPath)) {
        try {
            const encWb = xlsx.readFile(mainEncoderPath);
            const encRows = [
                ['AID', 'Şagird Kodu', 'Fənn', 'Əsas Sual', 'Qiymət', 'Rəy / İzah']
            ];
            for (const w of worksList) {
                // In encoder.xlsx, note text
                const plainNote = w.note ? w.note.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim() : '';
                encRows.push([
                    w.aid,
                    w.aid,
                    13,
                    '26',
                    w.score,
                    plainNote
                ]);
            }
            const newSheet = xlsx.utils.aoa_to_sheet(encRows);
            encWb.Sheets['195'] = newSheet;
            if (!encWb.SheetNames.includes('195')) {
                encWb.SheetNames.push('195');
            }
            xlsx.writeFile(encWb, mainEncoderPath);
            // Copy to app_linux if exists
            const linuxEncoderPath = path.join(rootDir, 'app_linux', 'encoder.xlsx');
            if (fs.existsSync(path.dirname(linuxEncoderPath))) {
                fs.copyFileSync(mainEncoderPath, linuxEncoderPath);
            }
            console.log('encoder.xlsx sheet 195 updated.');
        } catch (encErr) {
            console.error('encoder.xlsx update error:', encErr);
        }
    }

    await conn.end();
    console.log('Database connection closed. Import completed successfully!');
}

function cleanHtmlNote(cell) {
    if (!cell) return null;
    if (cell.h) {
        let html = cell.h;
        html = html.replace(/<span[^>]*>/gi, '').replace(/<\/span>/gi, '');
        html = html.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
        html = html.trim();
        return html || null;
    }
    if (cell.v) {
        const str = String(cell.v).trim();
        if (!str) return null;
        return str.replace(/\r\n/g, '<br/>').replace(/\n/g, '<br/>');
    }
    return null;
}

importEnglish().catch(console.error);
