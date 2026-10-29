const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const xlsx = require('xlsx');
const { formatIzah } = require('./format_izah');

async function main() {
  console.log("=== STARTING NEW ENGLISH IMPORT ===");

  const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'Windows8Home',
    database: 'marker_trial',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });

  const rootDir = path.join(__dirname, '..');
  const appLinuxDir = path.join(rootDir, 'app_linux');
  const baseYeni = path.join(rootDir, 'ingilis_yeni');
  const renderedMeyar = path.join(__dirname, 'rendered_meyar.jpg');

  if (!fs.existsSync(renderedMeyar)) {
    throw new Error("Rendered meyar image not found at " + renderedMeyar);
  }

  const exams = ['204', '205', '208'];

  // 1. QUESTION & MEYAR IMAGES
  console.log("--- 1. Setting up Question & Meyar Images ---");
  for (const exam of exams) {
    const qDirs = [
      path.join(rootDir, 'public', 'image_question', '13', exam),
      path.join(appLinuxDir, 'public', 'image_question', '13', exam)
    ];
    const mDirs = [
      path.join(rootDir, 'public', 'image_meyar', '13', exam),
      path.join(appLinuxDir, 'public', 'image_meyar', '13', exam)
    ];

    qDirs.forEach(d => fs.mkdirSync(d, { recursive: true }));
    mDirs.forEach(d => fs.mkdirSync(d, { recursive: true }));

    const srcSual = path.join(baseYeni, 'meyar_sual', exam, 'SUAL.jpg');
    if (fs.existsSync(srcSual)) {
      qDirs.forEach(d => {
        fs.copyFileSync(srcSual, path.join(d, 'SUAL.jpg'));
        fs.copyFileSync(srcSual, path.join(d, '26.jpg'));
      });
      console.log(`Copied SUAL for exam ${exam}`);
    } else {
      console.warn(`Warning: SUAL.jpg not found for exam ${exam}`);
    }

    mDirs.forEach(d => {
      fs.copyFileSync(renderedMeyar, path.join(d, 'MEYAR.jpg'));
      fs.copyFileSync(renderedMeyar, path.join(d, '26.jpg'));
    });
    console.log(`Copied MEYAR for exam ${exam}`);
  }

  // 2. EXAM_TASKS IN MYSQL
  console.log("\n--- 2. Setting up exam_tasks in Database ---");
  const taskIds = {};
  for (const exam of exams) {
    const [existing] = await db.query(
      'SELECT id FROM exam_tasks WHERE subj = 13 AND exam = ? AND task_number = ?',
      [exam, '26']
    );
    if (existing.length > 0) {
      taskIds[exam] = existing[0].id;
      console.log(`exam_tasks for exam ${exam} already exists with ID: ${taskIds[exam]}`);
      await db.query(
        'UPDATE exam_tasks SET max_score = 5, question_image = ?, meyar_image = ? WHERE id = ?',
        [`/public/image_question/13/${exam}/SUAL.jpg`, `/public/image_meyar/13/${exam}/MEYAR.jpg`, taskIds[exam]]
      );
    } else {
      const [res] = await db.query(
        'INSERT INTO exam_tasks (subj, exam, task_number, task_order, max_score, question_image, meyar_image) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [13, exam, '26', 1, 5, `/public/image_question/13/${exam}/SUAL.jpg`, `/public/image_meyar/13/${exam}/MEYAR.jpg`]
      );
      taskIds[exam] = res.insertId;
      console.log(`Inserted exam_tasks for exam ${exam} with ID: ${taskIds[exam]}`);
    }
  }

  // Ensure stage directories exist
  [1, 2].forEach(stg => {
    fs.mkdirSync(path.join(rootDir, 'public', 'image_data', String(stg), '13'), { recursive: true });
    fs.mkdirSync(path.join(appLinuxDir, 'public', 'image_data', String(stg), '13'), { recursive: true });
  });

  // 3. READ EXCEL AND PREPARE WORKS
  console.log("\n--- 3. Reading Excel and processing works ---");
  const excelPath = path.join(baseYeni, 'ing-9. training.xlsx');
  const wb = xlsx.readFile(excelPath);
  const diskImages = fs.readdirSync(path.join(baseYeni, 'şəkillər'));

  const importedWorks = [];
  const encoderRowsByExam = { '204': [], '205': [], '208': [] };

  for (const exam of exams) {
    const sheet = wb.Sheets[exam];
    if (!sheet) {
      console.error(`Sheet ${exam} not found in Excel!`);
      continue;
    }
    const rows = xlsx.utils.sheet_to_json(sheet);
    console.log(`Processing sheet ${exam} (${rows.length} rows)...`);

    for (const r of rows) {
      const rawKod = String(r['kod'] || r['KOD'] || '').replace(',', '.').trim();
      const matchFile = diskImages.find(f => f === rawKod || f === rawKod + '.jpg' || f === rawKod + '.jpeg' || f.startsWith(rawKod + '.'));
      if (!matchFile) {
        console.error(`File for code ${rawKod} not found in şəkillər!`);
        continue;
      }

      // Extract pure AID code and extension
      const m = matchFile.match(/^([^_]+)_(.+)\.(jpg|jpeg)$/i);
      let aid = '';
      let ext = 'jpg';
      if (m) {
        aid = m[1];
        ext = m[3].toLowerCase();
      } else {
        aid = matchFile.replace(/\.(jpg|jpeg)$/i, '');
        ext = path.extname(matchFile).replace('.', '').toLowerCase() || 'jpg';
      }

      const targetFileName = `${aid}.${ext}`;
      const bal = r['bal'] !== undefined ? Number(String(r['bal']).replace(',', '.')) : 0;
      const rawIzah = (r['İZAH'] || r['izah'] || r['IZAH'] || '').toString().trim();
      const hasIzah = rawIzah.length > 0;
      const stage = hasIzah ? 1 : 2;
      const formattedNote = hasIzah ? formatIzah(rawIzah) : null;

      // Copy image to public/image_data/<stage>/13/<aid>.<ext>
      const srcImgPath = path.join(baseYeni, 'şəkillər', matchFile);
      const destPaths = [
        path.join(rootDir, 'public', 'image_data', String(stage), '13', targetFileName),
        path.join(appLinuxDir, 'public', 'image_data', String(stage), '13', targetFileName)
      ];

      destPaths.forEach(p => fs.copyFileSync(srcImgPath, p));

      const webPath = `/public/image_data/${stage}/13/${targetFileName}`;

      // Check if this work already exists in student_works
      const [existingSw] = await db.query(
        'SELECT id FROM student_works WHERE subj = 13 AND exam = ? AND task_number = ? AND pupil_code = ? AND stage = ?',
        [exam, '26', aid, stage]
      );

      if (existingSw.length > 0) {
        await db.query(
          'UPDATE student_works SET task_id = ?, file_name = ?, image_path = ?, real_score = ?, max_score = 5, etalon_note = ? WHERE id = ?',
          [taskIds[exam], targetFileName, webPath, bal, formattedNote, existingSw[0].id]
        );
      } else {
        await db.query(
          'INSERT INTO student_works (task_id, subj, sub_field, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, etalon_note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          [taskIds[exam], 13, null, exam, '26', stage, aid, targetFileName, webPath, bal, 5, formattedNote]
        );
      }

      importedWorks.push({ exam, aid, stage, bal, targetFileName, hasIzah });

      encoderRowsByExam[exam].push({
        AID: aid,
        'Şagird Kodu': aid,
        'Fənn': 13,
        'Əsas Sual': 26,
        'Qiymət': bal,
        'Rəy / İzah': formattedNote || ''
      });
    }
  }

  console.log(`\nImported ${importedWorks.length} works into student_works.`);
  console.log(`Stage 1 (with izah): ${importedWorks.filter(w => w.stage === 1).length}`);
  console.log(`Stage 2 (without izah): ${importedWorks.filter(w => w.stage === 2).length}`);

  // 4. UPDATE ENCODER.XLSX IN BOTH ROOT AND APP_LINUX
  console.log("\n--- 4. Updating encoder.xlsx ---");
  for (const p of [path.join(rootDir, 'encoder.xlsx'), path.join(appLinuxDir, 'encoder.xlsx')]) {
    if (!fs.existsSync(p)) continue;
    const curWb = xlsx.readFile(p);
    for (const exam of exams) {
      const data = encoderRowsByExam[exam];
      const newWs = xlsx.utils.json_to_sheet(data);
      curWb.Sheets[exam] = newWs;
      if (!curWb.SheetNames.includes(exam)) {
        curWb.SheetNames.push(exam);
      }
    }
    xlsx.writeFile(curWb, p);
    console.log(`Updated encoder.xlsx at ${p}`);
  }

  // 5. UPDATE DATABASE.SQL IN BOTH ROOT AND APP_LINUX
  console.log("\n--- 5. Verifying MySQL state ---");
  const [totalEngSw] = await db.query('SELECT stage, count(*) as count FROM student_works WHERE subj = 13 GROUP BY stage');
  console.log("Current student_works for subj 13:", totalEngSw);
  const [engTasks] = await db.query('SELECT * FROM exam_tasks WHERE subj = 13');
  console.log("Current exam_tasks for subj 13:", engTasks);

  await db.end();
  console.log("\n=== FINISHED NEW ENGLISH IMPORT SUCCESSFULLY ===");
}

main().catch(err => {
  console.error("Error in import_new_english:", err);
  process.exit(1);
});
