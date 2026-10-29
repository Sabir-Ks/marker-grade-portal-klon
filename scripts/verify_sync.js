const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function verify() {
  const rootDir = path.join(__dirname, '..');
  const appLinuxDir = path.join(rootDir, 'app_linux');

  const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'Windows8Home',
    database: 'marker_trial'
  });

  const [works] = await db.query('SELECT * FROM student_works WHERE subj = 13');
  console.log(`Total English works in DB: ${works.length}`);

  let missingRoot = 0;
  let missingLinux = 0;

  works.forEach(w => {
    const rootP = path.join(rootDir, w.image_path.replace(/^\//, ''));
    const linuxP = path.join(appLinuxDir, w.image_path.replace(/^\//, ''));
    if (!fs.existsSync(rootP)) {
      missingRoot++;
      console.error(`Missing in root: ${rootP}`);
    }
    if (!fs.existsSync(linuxP)) {
      missingLinux++;
      console.error(`Missing in linux: ${linuxP}`);
    }
  });

  console.log(`Missing in root: ${missingRoot}`);
  console.log(`Missing in app_linux: ${missingLinux}`);

  const [tasks] = await db.query('SELECT * FROM exam_tasks WHERE subj = 13');
  console.log(`Total English tasks in DB: ${tasks.length}`);
  tasks.forEach(t => {
    const qRoot = path.join(rootDir, t.question_image.replace(/^\//, ''));
    const mRoot = path.join(rootDir, t.meyar_image.replace(/^\//, ''));
    const qLinux = path.join(appLinuxDir, t.question_image.replace(/^\//, ''));
    const mLinux = path.join(appLinuxDir, t.meyar_image.replace(/^\//, ''));

    console.log(`Task ${t.exam}/${t.task_number}: Q_root=${fs.existsSync(qRoot)}, M_root=${fs.existsSync(mRoot)}, Q_linux=${fs.existsSync(qLinux)}, M_linux=${fs.existsSync(mLinux)}`);
  });

  await db.end();
}

verify().catch(console.error);
