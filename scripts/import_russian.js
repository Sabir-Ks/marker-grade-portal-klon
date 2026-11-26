const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const xlsx = require('xlsx');

async function importRussian() {
    console.log('=== STARTING RUSSIAN LANGUAGE (SUBJ = 3) IMPORT ===');

    const conn = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: 'Windows8Home',
        database: 'marker_trial'
    });

    const rootDir = path.resolve(__dirname, '..');
    const appLinuxDir = path.join(rootDir, 'app_linux');
    const rusDir = path.join(rootDir, 'rus');

    // 1. Delete old Russian data
    console.log('1. Clearing old Russian records from database...');
    await conn.query('DELETE FROM student_works WHERE subj = 3');
    await conn.query('DELETE FROM exam_tasks WHERE subj = 3');
    console.log('Old Russian records cleared.');

    // 2. Prepare directories
    console.log('2. Creating directories...');
    const exams = ['202', '203', '214', '225'];
    const dirsToCreate = [
        path.join(rootDir, 'public', 'image_data', '1', '3'),
        path.join(rootDir, 'public', 'image_data', '2', '3'),
        path.join(appLinuxDir, 'public', 'image_data', '1', '3'),
        path.join(appLinuxDir, 'public', 'image_data', '2', '3')
    ];

    exams.forEach(exam => {
        dirsToCreate.push(path.join(rootDir, 'public', 'image_question', '3', exam));
        dirsToCreate.push(path.join(rootDir, 'public', 'image_meyar', '3', exam));
        dirsToCreate.push(path.join(appLinuxDir, 'public', 'image_question', '3', exam));
        dirsToCreate.push(path.join(appLinuxDir, 'public', 'image_meyar', '3', exam));
    });

    dirsToCreate.forEach(d => {
        if (!fs.existsSync(d)) {
            fs.mkdirSync(d, { recursive: true });
        } else if (d.includes('image_data')) {
            // Clean up existing files in image_data/1/3 and image_data/2/3
            fs.readdirSync(d).forEach(f => {
                const fp = path.join(d, f);
                if (fs.statSync(fp).isFile()) fs.unlinkSync(fp);
            });
        }
    });
    console.log('Directories ready.');

    // 3. Copy Question and Meyar images
    console.log('3. Copying Question and Meyar images...');
    const copyPairs = [
        // Exam 202 (9 mart)
        { srcQ: path.join(rusDir, 'Treninq_rus', '9 mart', 'Sual', '46.JPG'), dstQ: '46.jpg', srcM: path.join(rusDir, 'Treninq_rus', '9 mart', 'Meyar', '46.JPG'), dstM: '46.jpg', exam: '202' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '9 mart', 'Sual', '47.JPG'), dstQ: '47.jpg', srcM: path.join(rusDir, 'Treninq_rus', '9 mart', 'Meyar', '47.JPG'), dstM: '47.jpg', exam: '202' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '9 mart', 'Sual', '48.JPG'), dstQ: '48.jpg', srcM: path.join(rusDir, 'Treninq_rus', '9 mart', 'Meyar', '48.JPG'), dstM: '48.jpg', exam: '202' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '9 mart', 'Sual', '49.JPG'), dstQ: '49.jpg', srcM: path.join(rusDir, 'Treninq_rus', '9 mart', 'Meyar', '49.JPG'), dstM: '49.jpg', exam: '202' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '9 mart', 'Sual', '50.JPG'), dstQ: '50.jpg', srcM: path.join(rusDir, 'Treninq_rus', '9 mart', 'Meyar', '50.JPG'), dstM: '50.jpg', exam: '202' },

        // Exam 203 (15 mart)
        { srcQ: path.join(rusDir, 'Treninq_rus', '15 mart', 'Sual', '56.JPG'), dstQ: '56.jpg', srcM: path.join(rusDir, 'Treninq_rus', '15 mart', 'Meyar', '56.JPG'), dstM: '56.jpg', exam: '203' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '15 mart', 'Sual', '57.JPG'), dstQ: '57.jpg', srcM: path.join(rusDir, 'Treninq_rus', '15 mart', 'Meyar', '57.JPG'), dstM: '57.jpg', exam: '203' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '15 mart', 'Sual', '58.JPG'), dstQ: '58.jpg', srcM: path.join(rusDir, 'Treninq_rus', '15 mart', 'Meyar', '58.JPG'), dstM: '58.jpg', exam: '203' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '15 mart', 'Sual', '59.JPG'), dstQ: '59.jpg', srcM: path.join(rusDir, 'Treninq_rus', '15 mart', 'Meyar', '59.JPG'), dstM: '59.jpg', exam: '203' },
        { srcQ: path.join(rusDir, 'Treninq_rus', '15 mart', 'Sual', '60.JPG'), dstQ: '60.jpg', srcM: path.join(rusDir, 'Treninq_rus', '15 mart', 'Meyar', '60.JPG'), dstM: '60.jpg', exam: '203' },

        // Exam 214 (24 may)
        { srcQ: path.join(rusDir, 'Treninq_rus', '24 may', 'Sual', '90в.JPG'), dstQ: '90.jpg', srcM: path.join(rusDir, 'Treninq_rus', '24 may', 'Meyar', '90к.JPG'), dstM: '90.jpg', exam: '214' },

        // Exam 225 (5 iyul)
        { srcQ: path.join(rusDir, 'Treninq_rus', '5 iyul', 'Sual', '88 в.JPG'), dstQ: '88.jpg', srcM: path.join(rusDir, 'Treninq_rus', '5 iyul', 'Meyar', '88 к.JPG'), dstM: '88.jpg', exam: '225' }
    ];

    for (const pair of copyPairs) {
        const qDst1 = path.join(rootDir, 'public', 'image_question', '3', pair.exam, pair.dstQ);
        const qDst2 = path.join(appLinuxDir, 'public', 'image_question', '3', pair.exam, pair.dstQ);
        const mDst1 = path.join(rootDir, 'public', 'image_meyar', '3', pair.exam, pair.dstM);
        const mDst2 = path.join(appLinuxDir, 'public', 'image_meyar', '3', pair.exam, pair.dstM);

        if (fs.existsSync(pair.srcQ)) {
            fs.copyFileSync(pair.srcQ, qDst1);
            fs.copyFileSync(pair.srcQ, qDst2);
        } else {
            console.warn('Question image missing:', pair.srcQ);
        }

        if (fs.existsSync(pair.srcM)) {
            fs.copyFileSync(pair.srcM, mDst1);
            fs.copyFileSync(pair.srcM, mDst2);
        } else {
            console.warn('Meyar image missing:', pair.srcM);
        }
    }
    console.log('Question and Meyar images copied.');

    // 4. Insert exam_tasks
    console.log('4. Inserting exam_tasks into database...');
    const tasksConfig = [
        // 202
        { exam: '202', task_number: '46', task_order: 1, max_score: 2 },
        { exam: '202', task_number: '47', task_order: 2, max_score: 3 },
        { exam: '202', task_number: '48', task_order: 3, max_score: 2 },
        { exam: '202', task_number: '49', task_order: 4, max_score: 2 },
        { exam: '202', task_number: '50', task_order: 5, max_score: 2 },

        // 203
        { exam: '203', task_number: '56', task_order: 1, max_score: 3 },
        { exam: '203', task_number: '57', task_order: 2, max_score: 2 },
        { exam: '203', task_number: '58', task_order: 3, max_score: 2 },
        { exam: '203', task_number: '59', task_order: 4, max_score: 2 },
        { exam: '203', task_number: '60', task_order: 5, max_score: 3 },

        // 214
        { exam: '214', task_number: '90', task_order: 1, max_score: 3 },

        // 225
        { exam: '225', task_number: '88', task_order: 1, max_score: 3 }
    ];

    const taskMap = {}; // `${exam}_${task_number}` -> { id, max_score }
    for (const t of tasksConfig) {
        const qImg = `/public/image_question/3/${t.exam}/${t.task_number}.jpg`;
        const mImg = `/public/image_meyar/3/${t.exam}/${t.task_number}.jpg`;
        const [res] = await conn.query(
            `INSERT INTO exam_tasks (subj, exam, task_number, task_order, max_score, question_image, meyar_image)
             VALUES (3, ?, ?, ?, ?, ?, ?)`,
            [t.exam, t.task_number, t.task_order, t.max_score, qImg, mImg]
        );
        taskMap[`${t.exam}_${t.task_number}`] = { id: res.insertId, max_score: t.max_score };
    }
    console.log(`Inserted ${tasksConfig.length} exam_tasks.`);

    // 5. Read Təlim.xlsx and process student works
    console.log('5. Reading Təlim.xlsx and copying student works...');
    const excelPath = path.join(rusDir, 'Təlim_rus', 'Təlim.xlsx');
    const wb = xlsx.readFile(excelPath);

    const stage1Works = [];
    const stage2Works = [];
    const allWorks = [];

    for (const sheetName of wb.SheetNames) {
        const exam = sheetName;
        const diskDir = path.join(rusDir, 'Təlim_rus', exam);
        const availableFiles = fs.readdirSync(diskDir);
        const sheetRows = xlsx.utils.sheet_to_json(wb.Sheets[sheetName]);

        for (const row of sheetRows) {
            const rawKod = String(row.kod).trim();
            const pupilCode = rawKod.split('_')[0];
            const taskNumber = String(row.sual).trim();
            const score = parseFloat(row.bal) || 0;
            const izah = row.izah ? String(row.izah).trim() : '';
            const isStage1 = izah.length > 0;
            const stage = isStage1 ? 1 : 2;

            // Find file on disk
            let matchedFile = availableFiles.find(f => {
                const base = f.replace(/\.[^/.]+$/, '');
                return base.toLowerCase() === rawKod.toLowerCase();
            });

            // Handle the 11111126 typo (11111126_50_1 on disk vs 11111126_56_1 in excel)
            if (!matchedFile && rawKod === '11111126_56_1') {
                matchedFile = availableFiles.find(f => f.includes('11111126'));
            }

            if (!matchedFile) {
                console.error(`ERROR: File for ${rawKod} not found in ${diskDir}`);
                continue;
            }

            const cleanFileName = `${rawKod}.jpg`;
            const taskInfo = taskMap[`${exam}_${taskNumber}`] || { id: null, max_score: 2 };

            const work = {
                taskId: taskInfo.id,
                exam: exam,
                taskNumber: taskNumber,
                stage: stage,
                pupilCode: pupilCode,
                fileName: cleanFileName,
                imagePath: `/public/image_data/${stage}/3/${cleanFileName}`,
                realScore: score,
                maxScore: taskInfo.max_score,
                etalonNote: isStage1 ? izah : null,
                srcPath: path.join(diskDir, matchedFile)
            };

            // Copy to public and app_linux/public
            const dst1 = path.join(rootDir, 'public', 'image_data', String(stage), '3', cleanFileName);
            const dst2 = path.join(appLinuxDir, 'public', 'image_data', String(stage), '3', cleanFileName);
            fs.copyFileSync(work.srcPath, dst1);
            fs.copyFileSync(work.srcPath, dst2);

            // Insert into student_works
            await conn.query(
                `INSERT INTO student_works 
                 (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, is_active, etalon_note)
                 VALUES (?, 3, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
                [
                    work.taskId,
                    work.exam,
                    work.taskNumber,
                    work.stage,
                    work.pupilCode,
                    work.fileName,
                    work.imagePath,
                    work.realScore,
                    work.maxScore,
                    work.etalonNote
                ]
            );

            if (isStage1) {
                stage1Works.push(work);
            } else {
                stage2Works.push(work);
            }
            allWorks.push(work);
        }
    }

    // 225-ci imtahanın işlərini 2-ci mərhələyə də əlavə edirik (bütün sualların 2-ci mərhələdə təmsil olunması üçün)
    for (const w of stage1Works.filter(sw => sw.exam === '225')) {
        const dst1 = path.join(rootDir, 'public', 'image_data', '2', '3', w.fileName);
        const dst2 = path.join(appLinuxDir, 'public', 'image_data', '2', '3', w.fileName);
        fs.copyFileSync(w.srcPath, dst1);
        fs.copyFileSync(w.srcPath, dst2);
        await conn.query(
            `INSERT INTO student_works 
             (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, is_active, etalon_note)
             VALUES (?, 3, ?, ?, 2, ?, ?, ?, ?, ?, 1, NULL)`,
            [w.taskId, w.exam, w.taskNumber, w.pupilCode, w.fileName, `/public/image_data/2/3/${w.fileName}`, w.realScore, w.maxScore]
        );
        stage2Works.push({ ...w, stage: 2, etalonNote: null });
    }

    console.log(`Imported ${stage1Works.length} Stage 1 works and ${stage2Works.length} Stage 2 works (Total: ${stage1Works.length + stage2Works.length}).`);

    // 6. Update encoder.xlsx and app_linux/encoder.xlsx
    console.log('6. Updating encoder.xlsx and app_linux/encoder.xlsx with RUS sheet...');
    const encoderPaths = [
        path.join(rootDir, 'encoder.xlsx'),
        path.join(appLinuxDir, 'encoder.xlsx')
    ];

    for (const encPath of encoderPaths) {
        if (!fs.existsSync(encPath)) continue;
        const encWb = xlsx.readFile(encPath);
        
        // Prepare RUS rows
        const rusRows = [
            ['AID', 'Şagird Kodu', 'Fənn', 'Əsas Sual', 'Qiymət', 'Rəy / İzah']
        ];

        for (const w of allWorks) {
            rusRows.push([
                w.pupilCode,
                w.pupilCode,
                3,
                w.taskNumber,
                w.realScore,
                w.etalonNote || ''
            ]);
        }

        const rusSheet = xlsx.utils.aoa_to_sheet(rusRows);
        encWb.Sheets['RUS'] = rusSheet;
        if (!encWb.SheetNames.includes('RUS')) {
            encWb.SheetNames.push('RUS');
        }

        xlsx.writeFile(encWb, encPath);
        console.log(`Updated ${encPath} with RUS sheet.`);
    }

    // 7. Update database.sql and app_linux/database.sql
    console.log('7. Updating database.sql and app_linux/database.sql...');
    const [dbTasks] = await conn.query('SELECT * FROM exam_tasks WHERE subj = 3 ORDER BY id ASC');
    const [dbWorks] = await conn.query('SELECT * FROM student_works WHERE subj = 3 ORDER BY id ASC');

    let sql = '\n\n-- ==========================================\n-- Rus dili Tapşırıq və Meyar (Fənn 3)\n-- ==========================================\n';
    sql += 'DELETE FROM exam_tasks WHERE subj = 3;\n';
    sql += 'INSERT INTO exam_tasks (id, subj, exam, task_number, task_order, max_score, question_image, meyar_image) VALUES\n';
    const taskValues = dbTasks.map(t => {
        return `(${t.id}, 3, '${t.exam}', '${t.task_number}', ${t.task_order}, ${t.max_score}, '${t.question_image}', '${t.meyar_image}')`;
    }).join(',\n');
    sql += taskValues + '\nON DUPLICATE KEY UPDATE task_order=VALUES(task_order), max_score=VALUES(max_score), question_image=VALUES(question_image), meyar_image=VALUES(meyar_image);\n\n';

    sql += '-- ==========================================\n-- Rus dili Yoxlama İşləri (Fənn 3)\n-- ==========================================\n';
    sql += 'DELETE FROM student_works WHERE subj = 3;\n';
    sql += 'INSERT INTO student_works (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, etalon_note) VALUES\n';

    function escapeSql(str) {
        if (str === null || str === undefined) return 'NULL';
        const escaped = String(str)
            .replace(/\\/g, '\\\\')
            .replace(/'/g, "\\'")
            .replace(/\r/g, '')
            .replace(/\n/g, '\\n');
        return `'${escaped}'`;
    }

    const workValues = dbWorks.map(w => {
        return `(${w.task_id}, 3, '${w.exam}', '${w.task_number}', ${w.stage}, ${escapeSql(w.pupil_code)}, ${escapeSql(w.file_name)}, ${escapeSql(w.image_path)}, ${w.real_score !== null ? w.real_score : 'NULL'}, ${w.max_score}, ${escapeSql(w.etalon_note)})`;
    }).join(',\n');
    sql += workValues + ';\n';

    const sqlFiles = [
        path.join(rootDir, 'database.sql'),
        path.join(appLinuxDir, 'database.sql')
    ];

    for (const sf of sqlFiles) {
        let curSql = fs.readFileSync(sf, 'utf8');
        curSql = curSql.replace(/-- =+[\r\n]+-- Rus dili[\s\S]*?(?=-- =+|$)/gi, '');
        curSql = curSql.trim() + sql;
        fs.writeFileSync(sf, curSql, 'utf8');
        console.log(`Updated ${sf} with Russian SQL.`);
    }

    await conn.end();
    console.log('=== RUSSIAN IMPORT COMPLETED SUCCESSFULLY ===');
}

importRussian().catch(err => {
    console.error('Import failed:', err);
    process.exit(1);
});
