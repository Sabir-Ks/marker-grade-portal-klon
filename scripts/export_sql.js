const mysql = require('mysql2/promise');
const fs = require('fs');

async function exportSql() {
    const conn = await mysql.createConnection({
        host: 'localhost',
        user: 'root',
        password: 'Windows8Home',
        database: 'marker_trial'
    });

    const [tasks] = await conn.query('SELECT * FROM exam_tasks WHERE subj = 13');
    const [works] = await conn.query('SELECT * FROM student_works WHERE subj = 13 ORDER BY id ASC');

    let sql = '\n\n-- ==========================================\n-- İngilis dili Tapşırıq və Meyar (Fənn 13)\n-- ==========================================\n';
    sql += 'DELETE FROM exam_tasks WHERE subj = 13;\n';
    sql += 'INSERT INTO exam_tasks (id, subj, exam, task_number, task_order, max_score, question_image, meyar_image) VALUES\n';
    const taskValues = tasks.map(t => {
        return `(${t.id}, 13, '${t.exam}', '${t.task_number}', ${t.task_order}, ${t.max_score}, '${t.question_image}', '${t.meyar_image}')`;
    }).join(',\n');
    sql += taskValues + '\nON DUPLICATE KEY UPDATE task_order=VALUES(task_order), max_score=VALUES(max_score), question_image=VALUES(question_image), meyar_image=VALUES(meyar_image);\n\n';

    sql += '-- ==========================================\n-- İngilis dili Yoxlama İşləri (Fənn 13)\n-- ==========================================\n';
    sql += 'DELETE FROM student_works WHERE subj = 13;\n';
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

    const workValues = works.map(w => {
        return `(${w.task_id}, 13, '${w.exam}', '${w.task_number}', ${w.stage}, ${escapeSql(w.pupil_code)}, ${escapeSql(w.file_name)}, ${escapeSql(w.image_path)}, ${w.real_score !== null ? w.real_score : 'NULL'}, ${w.max_score}, ${escapeSql(w.etalon_note)})`;
    }).join(',\n');

    sql += workValues + ';\n';

    // Append to database.sql and app_linux/database.sql
    let curSql = fs.readFileSync('database.sql', 'utf8');
    curSql = curSql.replace(/-- =+[\r\n]+-- İngilis dili[\s\S]*?(?=-- =+|$)/gi, '');
    curSql = curSql.trim() + sql;
    fs.writeFileSync('database.sql', curSql);
    fs.writeFileSync('app_linux/database.sql', curSql);

    console.log('Appended English SQL to database.sql and app_linux/database.sql successfully!');
    await conn.end();
}

exportSql().catch(console.error);
