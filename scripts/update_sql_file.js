const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

function escapeSql(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  return "'" + String(val).replace(/[\0\x08\x09\x1a\n\r"'\\\%]/g, function (char) {
    switch (char) {
      case "\0": return "\\0";
      case "\x08": return "\\b";
      case "\x09": return "\\t";
      case "\x1a": return "\\z";
      case "\n": return "\\n";
      case "\r": return "\\r";
      case "\"":
      case "'":
      case "\\":
      case "%":
        return "\\" + char;
      default:
        return char;
    }
  }) + "'";
}

async function main() {
  const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'Windows8Home',
    database: 'marker_trial'
  });

  const [tasks] = await db.query('SELECT * FROM exam_tasks WHERE subj = 13 ORDER BY id ASC');
  const [works] = await db.query('SELECT * FROM student_works WHERE subj = 13 ORDER BY id ASC');

  let tasksSql = `-- ==========================================\n-- İngilis dili Tapşırıq və Meyar (Fənn 13)\n-- ==========================================\nDELETE FROM exam_tasks WHERE subj = 13;\nINSERT INTO exam_tasks (id, subj, exam, task_number, task_order, max_score, question_image, meyar_image) VALUES\n`;
  const taskRows = tasks.map(t => `(${t.id}, 13, ${escapeSql(t.exam)}, ${escapeSql(t.task_number)}, ${t.task_order || 1}, ${t.max_score || 5}, ${escapeSql(t.question_image)}, ${escapeSql(t.meyar_image)})`);
  tasksSql += taskRows.join(',\n') + '\nON DUPLICATE KEY UPDATE task_order=VALUES(task_order), max_score=VALUES(max_score), question_image=VALUES(question_image), meyar_image=VALUES(meyar_image);\n\n';

  let worksSql = `-- ==========================================\n-- İngilis dili Yoxlama İşləri (Fənn 13)\n-- ==========================================\nDELETE FROM student_works WHERE subj = 13;\nINSERT INTO student_works (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, etalon_note) VALUES\n`;
  const workRows = works.map(w => `(${w.task_id}, 13, ${escapeSql(w.exam)}, ${escapeSql(w.task_number)}, ${w.stage}, ${escapeSql(w.pupil_code)}, ${escapeSql(w.file_name)}, ${escapeSql(w.image_path)}, ${w.real_score !== null ? w.real_score : 'NULL'}, ${w.max_score || 5}, ${escapeSql(w.etalon_note)})`);
  worksSql += workRows.join(',\n') + ';\n';

  const fullEnglishSql = tasksSql + worksSql;

  for (const fpath of ['database.sql', 'app_linux/database.sql']) {
    const fullPath = path.join(__dirname, '..', fpath);
    if (!fs.existsSync(fullPath)) continue;
    let content = fs.readFileSync(fullPath, 'utf8');
    const marker = '-- İngilis dili Tapşırıq və Meyar (Fənn 13)';
    const idx = content.indexOf(marker);
    if (idx !== -1) {
      content = content.substring(0, idx) + fullEnglishSql;
    } else {
      content = content + '\n\n' + fullEnglishSql;
    }
    fs.writeFileSync(fullPath, content, 'utf8');
    console.log(`Updated ${fpath} successfully with ${tasks.length} tasks and ${works.length} works!`);
  }

  await db.end();
}

main().catch(err => {
  console.error("SQL update error:", err);
  process.exit(1);
});
