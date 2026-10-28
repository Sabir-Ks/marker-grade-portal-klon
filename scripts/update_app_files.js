const fs = require('fs');

function updateFile(file) {
    let content = fs.readFileSync(file, 'utf8');

    // 1. In syncDatabaseSqlSafely
    const target1 = "const [azCountRows] = await db.query('SELECT COUNT(*) AS cnt FROM student_works WHERE subj = 1');";
    if (content.includes(target1) && !content.includes("subj = 13")) {
        const repl1 = target1 + "\n            const [engCountRows] = await db.query('SELECT COUNT(*) AS cnt FROM student_works WHERE subj = 13');";
        content = content.replace(target1, repl1);
    }

    const target2 = "const hasAzWorks = !forceSyncWorks && (azCountRows[0]?.cnt || 0) >= 250;";
    if (content.includes(target2) && !content.includes("hasEngWorks")) {
        const repl2 = target2 + "\n            const hasEngWorks = !forceSyncWorks && (engCountRows[0]?.cnt || 0) >= 114;";
        content = content.replace(target2, repl2);
    }

    const target3 = "stmt.includes(\", 1, 'Azərbaycan dili'\") || stmt.includes(\", 1, 'Ədəbiyyat'\"))) {\n                    continue;\n                }";
    const repl3 = "stmt.includes(\", 1, 'Azərbaycan dili'\") || stmt.includes(\", 1, 'Ədəbiyyat'\"))) {\n                    continue;\n                }\n                if (hasEngWorks && /^INSERT\\s+INTO\\s+student_works/i.test(stmt) && stmt.includes(\", 13,\")) {\n                    continue;\n                }";
    if (content.includes(target3) && !content.includes("stmt.includes(\", 13,\")")) {
        content = content.replace(target3, repl3);
    }

    // 2. In refreshStudentWorksMap
    const target4 = "map[bname] = r;\n            map[lowerBname] = r;";
    const repl4 = "map[bname] = r;\n            map[lowerBname] = r;\n            if (r.pupil_code) {\n                const pcode = String(r.pupil_code).trim();\n                map[pcode] = r;\n                map[pcode.toLowerCase()] = r;\n                if (r.stage && r.subj) {\n                    map[`${r.stage}_${r.subj}__${pcode}`] = r;\n                    map[`${r.stage}_${r.subj}__${pcode.toLowerCase()}`] = r;\n                }\n            }";
    if (content.includes(target4) && !content.includes("r.pupil_code")) {
        content = content.replace(target4, repl4);
    }

    fs.writeFileSync(file, content, 'utf8');
    console.log(file, 'updated successfully.');
}

updateFile('app.js');
updateFile('app_linux/app.js');
