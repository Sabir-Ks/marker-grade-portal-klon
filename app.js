const express = require('express');
const session = require('express-session');
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const xlsx = require('xlsx');

const app = express();

app.use('/public', express.static(path.join(__dirname, 'public')));

const SUBJS = {
    1: 'Azərbaycan dili və ədəbiyyat',
    2: 'Riyaziyyat',
    3: 'Rus dili',
    4: 'Fizika',          // Köhnə kodlar üçün
    5: 'Kimya',           // Köhnə kodlar üçün
    6: 'Biologiya',       // Köhnə kodlar üçün
    7: 'Tarix',
    9: 'Coğrafiya',
    10: 'Biologiya',
    11: 'Fizika',
    12: 'Kimya',
    13: 'İngilis dili',
    14: 'Fransız dili',
    15: 'Alman dili',
    16: 'Gürcü dili',
    17: 'Ərəb dili',
    18: 'Fars dili',
    19: 'İnformatika'
};

const CANONICAL_SUBJECT_IDS = [1, 2, 3, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19];
const ALL_SUBJECTS = CANONICAL_SUBJECT_IDS.map(id => ({ id, name: SUBJS[id] }));

function getSubjectName(subjId) {
    if (subjId === undefined || subjId === null || subjId === '') return 'Coğrafiya';
    const num = Number(subjId);
    if (!isNaN(num) && SUBJS[num]) return SUBJS[num];
    if (SUBJS[subjId]) return SUBJS[subjId];
    if (String(subjId) === 'Azərbaycan dili') return 'Azərbaycan dili və ədəbiyyat';
    return `Fənn ${subjId}`;
}

const ADMIN_ACCOUNTS = {
    'aydin.dim14': {
        password: 'aydin14',
        name: 'Aydın Qasımov',
        role: 'superadmin',
        allowedSubjs: null // Bütün fənlər
    },
    'orxan.dim15': {
        password: 'orxan15',
        name: 'Orxan İsmayılov',
        role: 'admin',
        allowedSubjs: [9] // Coğrafiya
    },
    'sevda.dim17': {
        password: 'sevda17',
        name: 'Sevda Yusifova',
        role: 'admin',
        allowedSubjs: [12, 10] // Kimya (12), Biologiya (10)
    },
    'imameli.dim19': {
        password: 'imameli19',
        name: 'İmaməli Rzayev',
        role: 'admin',
        allowedSubjs: [2, 11, 19] // Riyaziyyat (2), Fizika (11), İnformatika (19)
    },
    'aysel.dim22': {
        password: 'aysel22',
        name: 'Aysel Məmmədova',
        role: 'admin',
        allowedSubjs: [13, 14, 15, 17, 18] // İngilis (13), Fransız (14), Alman (15), Ərəb (17), Fars (18)
    },
    'goycek.dim27': {
        password: 'goycek27',
        name: 'Göyçək Əliyeva',
        role: 'admin',
        allowedSubjs: [1, 7] // Azərbaycan dili (1), Tarix (7)
    },
    'lala.dim29': {
        password: 'lala29',
        name: 'Lalə Musayeva',
        role: 'admin',
        allowedSubjs: [3, 16] // Rus dili (3), Gürcü dili (16)
    },
    'turkan.dim30': {
        password: 'turkan30',
        name: 'Türkan İbadova',
        role: 'admin',
        allowedSubjs: [3, 16] // Rus dili (3), Gürcü dili (16)
    }
};

app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true, limit: '50mb' }));
app.use(express.json({ limit: '50mb' }));

app.use(session({
    secret: 'Dim@1567',
    resave: true,
    saveUninitialized: false,
    rolling: true,
    cookie: {
        maxAge: 1000 * 60 * 60 * 24 * 7, // 7 gün
        httpOnly: true,
        sameSite: 'lax'
    }
}));

const db = mysql.createPool({
    host: 'localhost',
    user: 'root',
    password: 'Windows8Home',
    database: 'marker_trial',
    waitForConnections: true,
    connectionLimit: 50,
    queueLimit: 0,
    enableKeepAlive: true,
    keepAliveInitialDelay: 10000
});

// Verilənlər bazası cədvəllərinin avtomatik yoxlanması və yaradılması
async function initDatabase() {
    try {
        await db.query(`
            CREATE TABLE IF NOT EXISTS exam_sessions (
                id INT AUTO_INCREMENT PRIMARY KEY,
                marker_fin VARCHAR(20) NOT NULL,
                marker_saa VARCHAR(100) NOT NULL,
                stage INT NOT NULL,
                part INT NOT NULL,
                assigned_tasks JSON NOT NULL,
                status VARCHAR(20) NOT NULL DEFAULT 'completed',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_marker (marker_fin, stage, part)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS exam_evaluations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                session_id INT,
                marker_fin VARCHAR(20) NOT NULL,
                marker_saa VARCHAR(100) NOT NULL,
                stage INT NOT NULL,
                part INT NOT NULL,
                task_order INT NOT NULL,
                aid VARCHAR(50),
                file_name VARCHAR(100) NOT NULL,
                exam VARCHAR(20),
                question VARCHAR(20),
                score VARCHAR(10),
                comment TEXT,
                initial_comment TEXT,
                encoder_note TEXT,
                encoder_result VARCHAR(10),
                admin_rating VARCHAR(20) DEFAULT NULL,
                admin_note TEXT DEFAULT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_eval_marker (marker_fin, stage, part)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        try {
            const [cols] = await db.query("SHOW COLUMNS FROM exam_evaluations LIKE 'admin_rating'");
            if (cols.length === 0) {
                await db.query("ALTER TABLE exam_evaluations ADD COLUMN admin_rating VARCHAR(20) DEFAULT NULL AFTER encoder_result");
            }
            const [colsNote] = await db.query("SHOW COLUMNS FROM exam_evaluations LIKE 'admin_note'");
            if (colsNote.length === 0) {
                await db.query("ALTER TABLE exam_evaluations ADD COLUMN admin_note TEXT DEFAULT NULL AFTER admin_rating");
            }
        } catch (colErr) {
            console.warn('admin_rating və admin_note sütunları əlavə edilərkən xəbərdarlıq:', colErr.message);
        }

        try {
            const [cols] = await db.query("SHOW COLUMNS FROM exam_evaluations LIKE 'sub_field'");
            if (cols.length === 0) {
                await db.query("ALTER TABLE exam_evaluations ADD COLUMN sub_field VARCHAR(50) DEFAULT NULL AFTER task_order");
            }
        } catch (colErr) {
            console.warn('exam_evaluations sub_field sütunu əlavə edilərkən xəbərdarlıq:', colErr.message);
        }

        await db.query(`
            CREATE TABLE IF NOT EXISTS exam_drafts (
                id INT AUTO_INCREMENT PRIMARY KEY,
                marker_fin VARCHAR(20) NOT NULL,
                stage INT NOT NULL,
                part INT NOT NULL,
                draft_data JSON NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY uq_marker_stage_part (marker_fin, stage, part)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS exam_resets (
                id INT AUTO_INCREMENT PRIMARY KEY,
                marker_fin VARCHAR(20) NOT NULL,
                reset_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                UNIQUE KEY uq_reset_marker (marker_fin)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS exam_tasks (
                id INT AUTO_INCREMENT PRIMARY KEY,
                subj INT NOT NULL,
                exam VARCHAR(50) NOT NULL,
                task_number VARCHAR(50) NOT NULL,
                task_order INT DEFAULT 1,
                question_image VARCHAR(255),
                meyar_image VARCHAR(255),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uq_subj_exam_task (subj, exam, task_number)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        await db.query(`
            CREATE TABLE IF NOT EXISTS student_works (
                id INT AUTO_INCREMENT PRIMARY KEY,
                task_id INT,
                subj INT NOT NULL,
                exam VARCHAR(50) NOT NULL,
                task_number VARCHAR(50) NOT NULL,
                stage INT NOT NULL,
                pupil_code VARCHAR(50),
                file_name VARCHAR(255) NOT NULL,
                image_path VARCHAR(255),
                real_score DECIMAL(5,2) DEFAULT NULL,
                max_score INT NOT NULL DEFAULT 2,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                etalon_note TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_subj_stage (subj, stage),
                INDEX idx_exam_task (exam, task_number)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        `);

        try {
            const [cols] = await db.query("SHOW COLUMNS FROM student_works LIKE 'sub_field'");
            if (cols.length === 0) {
                await db.query("ALTER TABLE student_works ADD COLUMN sub_field VARCHAR(50) DEFAULT NULL AFTER subj");
            }
        } catch (colErr) {
            console.warn('student_works sub_field sütunu əlavə edilərkən xəbərdarlıq:', colErr.message);
        }

        try {
            const [colsTasks] = await db.query("SHOW COLUMNS FROM exam_tasks LIKE 'max_score'");
            if (colsTasks.length === 0) {
                await db.query("ALTER TABLE exam_tasks ADD COLUMN max_score INT NOT NULL DEFAULT 2 AFTER task_order");
            }
            const [colsWorks] = await db.query("SHOW COLUMNS FROM student_works LIKE 'max_score'");
            if (colsWorks.length === 0) {
                await db.query("ALTER TABLE student_works ADD COLUMN max_score INT NOT NULL DEFAULT 2 AFTER real_score");
            }
        } catch (colErr) {
            console.warn('max_score sütunları yoxlanılarkən xəbərdarlıq:', colErr.message);
        }

        try {
            const [colsActive] = await db.query("SHOW COLUMNS FROM student_works LIKE 'is_active'");
            if (colsActive.length === 0) {
                await db.query("ALTER TABLE student_works ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1 AFTER max_score");
                console.log("student_works cədvəlinə is_active sütunu uğurla əlavə edildi.");
            }
        } catch (colErr) {
            console.warn('student_works is_active sütunu əlavə edilərkən xəbərdarlıq:', colErr.message);
        }

        try {
            const [colsSaved] = await db.query("SHOW COLUMNS FROM markers14 LIKE 'is_admin_saved'");
            if (colsSaved.length === 0) {
                await db.query("ALTER TABLE markers14 ADD COLUMN is_admin_saved TINYINT(1) DEFAULT 0");
                console.log("markers14 cədvəlinə is_admin_saved sütunu uğurla əlavə edildi.");
            }
        } catch (colErr) {
            console.warn('markers14 is_admin_saved sütunu əlavə edilərkən xəbərdarlıq:', colErr.message);
        }

        // Performansı artırmaq və admin donmalarının qarşısını almaq üçün mühüm indekslər
        try {
            const indexesToCheck = [
                { table: 'exam_evaluations', name: 'idx_eval_session', sql: 'ALTER TABLE exam_evaluations ADD INDEX idx_eval_session (session_id)' },
                { table: 'exam_evaluations', name: 'idx_eval_file_stage', sql: 'ALTER TABLE exam_evaluations ADD INDEX idx_eval_file_stage (file_name(100), stage)' },
                { table: 'markers14', name: 'idx_markers_subj', sql: 'ALTER TABLE markers14 ADD INDEX idx_markers_subj (SUBJ)' },
                { table: 'exam_sessions', name: 'idx_session_status', sql: 'ALTER TABLE exam_sessions ADD INDEX idx_session_status (status)' },
                { table: 'exam_sessions', name: 'idx_session_marker', sql: 'ALTER TABLE exam_sessions ADD INDEX idx_session_marker (marker_fin)' },
                { table: 'student_works', name: 'idx_sw_file_stage', sql: 'ALTER TABLE student_works ADD INDEX idx_sw_file_stage (file_name(100), stage)' }
            ];
            for (const item of indexesToCheck) {
                try {
                    const [idxRows] = await db.query(`SHOW INDEX FROM ${item.table} WHERE Key_name = ?`, [item.name]);
                    if (idxRows.length === 0) {
                        await db.query(item.sql);
                    }
                } catch (e) {
                    // İndeks mövcuddursa və ya xəta verərsə davam edirik
                }
            }
        } catch (idxErr) {
            console.warn('İndekslər yoxlanılarkən xəbərdarlıq:', idxErr.message);
        }

        await syncDatabaseSqlSafely(false);

        console.log('MySQL cədvəlləri hazırdır.');
        await refreshExamTasksMap();
        await refreshStudentWorksMap();
        // Server işə düşəndə mövcud qiymətləndirmələrin etalonlarını fayl adına görə SQL ilə sinxronlaşdır
        await recalculateAllEvaluationsByEtalon(null, false);
    } catch (err) {
        console.error('Verilənlər bazası inisializasiya xətası:', err);
    }
}
initDatabase();

// Admin qiymətləndirmə statusunu (yaşıl / sarı / adi) hesablayan köməkçi funksiyalar
// Qayda:
// - Yalnız admin_rating (Tam / Qismən / Səhv) yoxlanılır, admin_note (şərh) nəzərə alınmır.
// - 1.2 və 2.2 mərhələlərinin HƏR İKİSİ mövcud olub bütün tapşırıqları qiymətləndirilibsə -> 'green' (1.1 və 2.1 olmasa belə)
// - Əks halda 4 mərhələdən (1.1, 1.2, 2.1, 2.2) hər hansı birində ən azı 1 tapşırıq qiymətləndirilibsə -> 'yellow'
// - Heç bir tapşırıq qiymətləndirilməyibsə -> 'none'
const VALID_ADMIN_RATINGS = new Set(['Tam', 'Qismən', 'Səhv']);

function isTaskAdminRated(ev) {
    if (!ev || !ev.admin_rating) return false;
    return VALID_ADMIN_RATINGS.has(String(ev.admin_rating).trim());
}

function computeTeacherAdminRatingStatus(s1p1Evals = [], s1p2Evals = [], s2p1Evals = [], s2p2Evals = []) {
    const s1p1Rated = s1p1Evals.filter(isTaskAdminRated).length;
    const s1p2Rated = s1p2Evals.filter(isTaskAdminRated).length;
    const s2p1Rated = s2p1Evals.filter(isTaskAdminRated).length;
    const s2p2Rated = s2p2Evals.filter(isTaskAdminRated).length;

    const s1p2Total = s1p2Evals.length;
    const s2p2Total = s2p2Evals.length;

    const isS1P2Complete = s1p2Total > 0 && s1p2Rated === s1p2Total;
    const isS2P2Complete = s2p2Total > 0 && s2p2Rated === s2p2Total;
    const totalRated = s1p1Rated + s1p2Rated + s2p1Rated + s2p2Rated;

    let status = 'none';
    if (isS1P2Complete && isS2P2Complete) {
        status = 'green';
    } else if (totalRated > 0) {
        status = 'yellow';
    }

    return {
        status,
        s1p1Rated,
        s1p1Total: s1p1Evals.length,
        s1p2Rated,
        s1p2Total,
        s2p1Rated,
        s2p1Total: s2p1Evals.length,
        s2p2Rated,
        s2p2Total,
        totalRated
    };
}

async function getTeacherAdminRatingStatusFromDb(markerFin) {
    const [sessRows] = await db.query(
        'SELECT id, stage, part FROM exam_sessions WHERE marker_fin = ? AND status = "completed" ORDER BY id DESC',
        [markerFin]
    );
    const latestSessionIds = {};
    for (const s of sessRows) {
        const key = `${s.stage}_${s.part}`;
        if (!latestSessionIds[key]) {
            latestSessionIds[key] = s.id;
        }
    }
    const ids = Object.values(latestSessionIds);
    if (ids.length === 0) {
        return computeTeacherAdminRatingStatus([], [], [], []);
    }
    const [evalRows] = await db.query(
        'SELECT session_id, admin_rating FROM exam_evaluations WHERE session_id IN (?)',
        [ids]
    );
    const bySess = {};
    for (const r of evalRows) {
        if (!bySess[r.session_id]) bySess[r.session_id] = [];
        bySess[r.session_id].push(r);
    }
    return computeTeacherAdminRatingStatus(
        latestSessionIds['1_1'] ? (bySess[latestSessionIds['1_1']] || []) : [],
        latestSessionIds['1_2'] ? (bySess[latestSessionIds['1_2']] || []) : [],
        latestSessionIds['2_1'] ? (bySess[latestSessionIds['2_1']] || []) : [],
        latestSessionIds['2_2'] ? (bySess[latestSessionIds['2_2']] || []) : []
    );
}

// Bal dəyərlərini vahid formata salan köməkçi funksiya (məs: "2.00" -> "2", "0.00" -> "0")
function formatScoreValue(val) {
    if (val === null || val === undefined) return '';
    const str = String(val).trim();
    if (str === '') return '';
    const num = Number(str.replace(',', '.'));
    if (!isNaN(num)) return String(num);
    return str;
}

// database.sql faylından heç bir mövcud müəllimi, etalon balını və ya tapşırığı silmədən/üzərinə yazmadan təhlükəsiz sinxronizasiya
async function syncDatabaseSqlSafely(forceSyncWorks = false) {
    const sqlFileCandidates = [
        path.join(__dirname, 'database.sql'),
        path.join(__dirname, 'app_linux', 'database.sql')
    ];
    const sqlFilePath = sqlFileCandidates.find(p => fsSync.existsSync(p));
    if (sqlFilePath) {
        try {
            const rawSql = fsSync.readFileSync(sqlFilePath, 'utf8');
            const statements = rawSql
                .split(/;\s*\r?\n/)
                .map(s => s.replace(/^\s*(--.*?\r?\n)+/gm, '').trim())
                .filter(s => s.length > 0 && !/^(CREATE\s+DATABASE|USE\s+)/i.test(s));

            // Bazada artıq məlumatı olan cədvəlləri yoxlayırıq (Linux-da dəyişdirilmiş ballar qorunsun)
            const [swTotalRows] = await db.query('SELECT COUNT(*) AS cnt FROM student_works');
            const [etTotalRows] = await db.query('SELECT COUNT(*) AS cnt FROM exam_tasks');
            const hasExistingWorks = !forceSyncWorks && (swTotalRows[0]?.cnt || 0) > 0;
            const hasExistingTasks = !forceSyncWorks && (etTotalRows[0]?.cnt || 0) > 0;

            for (const stmt of statements) {
                // Heç bir halda markers14 cədvəlindən müəllimləri silmə (Linux-da işləmiş müəllimlər qorunsun)
                if (/^DELETE\s+FROM\s+`?markers14`?/i.test(stmt)) {
                    continue;
                }
                // Bazada artıq student_works varsa, git pull / restart zamanı köhnə database.sql balları üzərinə yazılmasın
                if (hasExistingWorks && (/^DELETE\s+.*student_works/i.test(stmt) || /^UPDATE\s+`?student_works`?/i.test(stmt) || /^INSERT\s+(?:IGNORE\s+)?INTO\s+`?student_works`?/i.test(stmt))) {
                    continue;
                }
                // Bazada artıq exam_tasks varsa, maksimum bal və şəkil dəyişiklikləri üzərinə yazılmasın
                if (hasExistingTasks && (/^DELETE\s+.*exam_tasks/i.test(stmt) || /^UPDATE\s+`?exam_tasks`?/i.test(stmt) || /^INSERT\s+(?:IGNORE\s+)?INTO\s+`?exam_tasks`?/i.test(stmt))) {
                    continue;
                }
                try {
                    await db.query(stmt);
                } catch (stmtErr) {
                    console.error('SQL ifadə xətası:', stmtErr.message);
                }
            }
        } catch (syncErr) {
            console.error('database.sql avtomatik sinxronizasiya xətası:', syncErr.message);
        }
    }

    // Əgər Linux-da əvvəllər imtahan işləmiş (exam_sessions / exam_evaluations) hər hansı müəllim markers14-də yoxdursa, onu bərpa et
    try {
        const [allM] = await db.query('SELECT FIN FROM markers14');
        const finSet = new Set(allM.map(r => String(r.FIN || '').trim().toUpperCase()));
        const [allSessions] = await db.query(`
            SELECT marker_fin, MAX(marker_saa) AS marker_saa
            FROM exam_sessions
            WHERE marker_fin IS NOT NULL AND marker_fin != ''
            GROUP BY marker_fin
        `);
        const missingMarkers = allSessions.filter(s => s.marker_fin && !finSet.has(String(s.marker_fin).trim().toUpperCase()));

        for (const mm of missingMarkers) {
            let inferredSubj = 9;
            const [evalFiles] = await db.query(
                'SELECT file_name FROM exam_evaluations WHERE marker_fin = ? LIMIT 5',
                [mm.marker_fin]
            );
            for (const ef of evalFiles) {
                if (!ef.file_name) continue;
                const [swMatch] = await db.query(
                    'SELECT subj FROM student_works WHERE file_name = ? LIMIT 1',
                    [ef.file_name]
                );
                if (swMatch.length > 0 && swMatch[0].subj) {
                    inferredSubj = swMatch[0].subj;
                    break;
                }
            }
            await db.query(
                'INSERT IGNORE INTO markers14 (FIN, SAA, SUBJ, STATE) VALUES (?, ?, ?, 1)',
                [mm.marker_fin, mm.marker_saa || mm.marker_fin, inferredSubj]
            );
        }
    } catch (restoreErr) {
        console.warn('İşləmiş markerlərin bərpası zamanı xəbərdarlıq:', restoreErr.message);
    }
}

// Qlobal konfiqurasiya versiyası (Maksimum bal və ya şəkillər dəyişdikdə açıq imtahanların avtomatik refresh edilməsi üçün)
let globalExamConfigVersion = Date.now();

// Qlobal keş: resolveTaskImages disk yoxlamalarını keşləyərək Node.js event loop-un donmasının qarşısını alır
const taskImagesResolveCache = new Map();

// In-memory exam_tasks map
let examTasksMap = {};
async function refreshExamTasksMap() {
    try {
        const [rows] = await db.query('SELECT * FROM exam_tasks');
        const map = {};
        for (const r of rows) {
            map[`${r.subj}_${r.exam}_${r.task_number}`] = r;
        }
        examTasksMap = map;
        taskImagesResolveCache.clear();
        globalExamConfigVersion = Date.now();
    } catch (e) {
        examTasksMap = {};
    }
}

// In-memory student_works map (fayl adına görə 100% dəqiq axtarış üçün)
let studentWorksMap = {};
let studentWorksCount = 0;
async function refreshStudentWorksMap() {
    try {
        const [rows] = await db.query('SELECT * FROM student_works');
        studentWorksCount = rows.length;
        const map = {};
        for (const r of rows) {
            const fname = String(r.file_name || '').trim();
            if (!fname) continue;
            const bname = path.parse(fname).name;
            const lowerFname = fname.toLowerCase();
            const lowerBname = bname.toLowerCase();

            if (r.stage && r.subj) {
                map[`${r.stage}_${r.subj}__${fname}`] = r;
                map[`${r.stage}_${r.subj}__${lowerFname}`] = r;
                map[`${r.stage}_${r.subj}__${bname}`] = r;
                map[`${r.stage}_${r.subj}__${lowerBname}`] = r;
            }
            if (r.subj) {
                map[`${r.subj}__${fname}`] = r;
                map[`${r.subj}__${lowerFname}`] = r;
                map[`${r.subj}__${bname}`] = r;
                map[`${r.subj}__${lowerBname}`] = r;
            }
            map[fname] = r;
            map[lowerFname] = r;
            map[bname] = r;
            map[lowerBname] = r;
        }
        studentWorksMap = map;
        taskImagesResolveCache.clear();
        globalExamConfigVersion = Date.now();
    } catch (e) {
        studentWorksMap = {};
        studentWorksCount = 0;
    }
}

// Fayl adına görə SQL student_works cədvəlindən tapşırığı tapan köməkçi funksiya
function findStudentWorkByFile(fileName, subj, stage) {
    if (!fileName || !studentWorksMap) return null;
    let cleanFile = String(fileName).trim().split('/').pop().split('\\').pop();
    try { cleanFile = decodeURIComponent(cleanFile); } catch (e) {}
    if (!cleanFile) return null;
    const bname = path.parse(cleanFile).name;
    const lowerFile = cleanFile.toLowerCase();
    const lowerBname = bname.toLowerCase();

    if (stage && subj) {
        const byStageSubj = studentWorksMap[`${stage}_${subj}__${cleanFile}`]
            || studentWorksMap[`${stage}_${subj}__${lowerFile}`]
            || studentWorksMap[`${stage}_${subj}__${bname}`]
            || studentWorksMap[`${stage}_${subj}__${lowerBname}`];
        if (byStageSubj) return byStageSubj;
    }
    if (subj) {
        const bySubj = studentWorksMap[`${subj}__${cleanFile}`]
            || studentWorksMap[`${subj}__${lowerFile}`]
            || studentWorksMap[`${subj}__${bname}`]
            || studentWorksMap[`${subj}__${lowerBname}`];
        if (bySubj) return bySubj;
    }
    return studentWorksMap[cleanFile]
        || studentWorksMap[lowerFile]
        || studentWorksMap[bname]
        || studentWorksMap[lowerBname]
        || null;
}

// Yoxlama işlərinin encoder.xlsx və encoderNotesCache ilə sinxronizasiyası
function syncWorkWithEncoderExcel(action, work) {
    try {
        const excelPath = path.join(__dirname, 'encoder.xlsx');
        if (!fsSync.existsSync(excelPath)) return;

        let wb = xlsx.readFile(excelPath);
        const examSheet = String(work.exam || '214');
        const aid = String(work.pupil_code || work.aid || '').trim();
        if (!aid) return;

        if (action === 'delete') {
            if (encoderNotesCache) {
                delete encoderNotesCache[aid];
                if (work.subj) delete encoderNotesCache[`${work.subj}_${aid}`];
                if (work.subj && work.task_number) delete encoderNotesCache[`${work.subj}_${work.task_number}_${aid}`];
            }
            let modified = false;
            for (const s of wb.SheetNames) {
                if (s.toLowerCase() === 'sheet1') continue;
                if (s !== examSheet) continue;
                const sheet = wb.Sheets[s];
                const rows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
                const filtered = rows.filter((r, idx) => {
                    if (idx === 0) return true;
                    const rAid = String(r[0] || '').trim();
                    const rTask = String(r[3] || '').trim();
                    if (rAid === aid && (!work.task_number || rTask === String(work.task_number).trim())) {
                        return false;
                    }
                    return true;
                });
                if (filtered.length !== rows.length) {
                    wb.Sheets[s] = xlsx.utils.aoa_to_sheet(filtered);
                    modified = true;
                }
            }
            if (modified) {
                xlsx.writeFile(wb, excelPath);
            }
        } else if (action === 'upsert') {
            if (!wb.SheetNames.includes(examSheet)) {
                wb.SheetNames.push(examSheet);
                wb.Sheets[examSheet] = xlsx.utils.aoa_to_sheet([['AID', 'Pupilcode', 'SubjN', 'EsasSual', 'Result', 'Qeyd']]);
            }
            const sheet = wb.Sheets[examSheet];
            const rows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
            let found = false;
            for (let i = 1; i < rows.length; i++) {
                const rAid = String(rows[i][0] || '').trim();
                const rTask = String(rows[i][3] || '').trim();
                if (rAid === aid && (!work.task_number || rTask === String(work.task_number).trim())) {
                    rows[i][1] = aid;
                    rows[i][2] = work.subj;
                    rows[i][3] = work.task_number;
                    rows[i][4] = (work.real_score !== undefined && work.real_score !== null) ? Number(work.real_score) : '';
                    rows[i][5] = (work.stage === 1 && work.etalon_note) ? String(work.etalon_note).trim() : '';
                    found = true;
                    break;
                }
            }
            if (!found) {
                rows.push([
                    aid,
                    aid,
                    work.subj,
                    work.task_number,
                    (work.real_score !== undefined && work.real_score !== null) ? Number(work.real_score) : '',
                    (work.stage === 1 && work.etalon_note) ? String(work.etalon_note).trim() : ''
                ]);
            }
            wb.Sheets[examSheet] = xlsx.utils.aoa_to_sheet(rows);
            xlsx.writeFile(wb, excelPath);

            if (!encoderNotesCache) encoderNotesCache = {};
            const entry = {
                sheet: examSheet,
                aid: aid,
                pupilcode: aid,
                subj: work.subj,
                esasSual: work.task_number,
                result: (work.real_score !== undefined && work.real_score !== null) ? formatScoreValue(work.real_score) : '',
                note: (work.stage === 1 && work.etalon_note) ? String(work.etalon_note).trim() : ''
            };
            encoderNotesCache[aid] = entry;
            if (work.subj) {
                encoderNotesCache[`${work.subj}_${aid}`] = entry;
                if (work.task_number) {
                    encoderNotesCache[`${work.subj}_${work.task_number}_${aid}`] = entry;
                }
            }
        }
    } catch (err) {
        console.error('syncWorkWithEncoderExcel xətası:', err);
    }
}

// encoder.xlsx faylından etalon qeydlərinin oxunması
let encoderNotesCache = null;
function getEncoderNotes() {
    if (encoderNotesCache) return encoderNotesCache;
    const notes = {};
    const excelPath = path.join(__dirname, 'encoder.xlsx');
    if (fsSync.existsSync(excelPath)) {
        try {
            const wb = xlsx.readFile(excelPath);
            for (const sheetName of wb.SheetNames) {
                if (sheetName === 'Sheet1') continue;
                const sheet = wb.Sheets[sheetName];
                const rows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
                for (let i = 1; i < rows.length; i++) {
                    const row = rows[i];
                    if (!row || row[0] === undefined || row[0] === null) continue;
                    const aid = String(row[0]).trim();
                    const entry = {
                        sheet: sheetName,
                        aid: aid,
                        pupilcode: row[1],
                        subj: row[2],
                        esasSual: row[3],
                        result: (row[4] !== undefined && row[4] !== null) ? formatScoreValue(row[4]) : '',
                        note: (row[5] !== undefined && row[5] !== null) ? String(row[5]).trim() : ''
                    };
                    notes[aid] = entry;
                    if (row[2] !== undefined && row[2] !== null && row[2] !== '') {
                        notes[`${row[2]}_${aid}`] = entry;
                        if (row[3] !== undefined && row[3] !== null && row[3] !== '') {
                            notes[`${row[2]}_${row[3]}_${aid}`] = entry;
                        }
                    }
                    notes[`${sheetName}_${aid}`] = entry;
                }
            }
            console.log(`encoder.xlsx-dən ${Object.keys(notes).length} etalon qeyd yükləndi.`);
        } catch (e) {
            console.error('encoder.xlsx oxunarkən xəta:', e);
        }
    }
    encoderNotesCache = notes;
    return notes;
}
getEncoderNotes();

// Eyni AID bir neçə tapşırıqda/fənndə olsa belə, hər tapşırığın etalon bal və rəyini unikal fayl adı üzrə SQL student_works cədvəlindən 100% dəqiq təyin edən funksiya
function getTaskEtalon(fileName, subj, aid, exam, question, stage) {
    // 1. Ən dəqiq mənbə: SQL student_works cədvəli (fayl adına görə birbaşa axtarış)
    if (fileName) {
        const sw = findStudentWorkByFile(fileName, subj, stage);
        if (sw && sw.real_score !== null && sw.real_score !== undefined && String(sw.real_score).trim() !== '') {
            return {
                result: formatScoreValue(sw.real_score),
                note: sw.etalon_note ? String(sw.etalon_note).trim() : '',
                subj: sw.subj,
                exam: sw.exam,
                question: sw.task_number,
                sub_field: sw.sub_field || null,
                aid: sw.pupil_code
            };
        }
    }

    // 2. İkinci mənbə: encoder.xlsx (yalnız SQL student_works-də olmayan köhnə tapşırıqlar üçün)
    const encoderNotes = getEncoderNotes();
    const cleanAid = String(aid || (fileName ? path.parse(String(fileName).split('/').pop()).name.split('_')[0] : '')).trim();
    const cleanSubj = subj ? String(subj) : '';
    const cleanExam = exam ? String(exam) : '';
    const cleanQ = question ? String(question) : '';

    let entry = null;
    if (cleanSubj && cleanQ && cleanAid && encoderNotes[`${cleanSubj}_${cleanQ}_${cleanAid}`]) {
        entry = encoderNotes[`${cleanSubj}_${cleanQ}_${cleanAid}`];
    } else if (cleanExam && cleanAid && encoderNotes[`${cleanExam}_${cleanAid}`]) {
        entry = encoderNotes[`${cleanExam}_${cleanAid}`];
    } else if (cleanSubj && cleanAid && encoderNotes[`${cleanSubj}_${cleanAid}`]) {
        entry = encoderNotes[`${cleanSubj}_${cleanAid}`];
    } else if (cleanAid && encoderNotes[cleanAid]) {
        entry = encoderNotes[cleanAid];
    }

    if (entry) {
        return {
            ...entry,
            result: formatScoreValue(entry.result),
            note: entry.note ? String(entry.note).trim() : ''
        };
    }

    return { result: '', note: '' };
}

// Bütün mövcud qiymətləndirmələri (exam_evaluations) və qaralamaları (exam_drafts) SQL student_works cədvəlinə əsasən FAYL ADINA GÖRƏ yenidən hesablayan funksiya
async function recalculateAllEvaluationsByEtalon(allowedSubjs = null, syncSqlFile = true) {
    if (syncSqlFile) {
        await syncDatabaseSqlSafely(true);
    }
    await refreshExamTasksMap();
    await refreshStudentWorksMap();
    encoderNotesCache = null;
    getEncoderNotes();

    const [teachers] = await db.query('SELECT FIN, SAA, SUBJ FROM markers14');
    const teacherMap = {};
    for (const t of teachers) {
        teacherMap[t.FIN] = t;
    }

    const [allEvals] = await db.query('SELECT * FROM exam_evaluations');
    let checkedCount = 0;
    let matchedByFileCount = 0;
    let updatedEvaluationsCount = 0;

    for (const ev of allEvals) {
        const teacherSubj = teacherMap[ev.marker_fin] ? Number(teacherMap[ev.marker_fin].SUBJ) : null;
        if (allowedSubjs && Array.isArray(allowedSubjs) && allowedSubjs.length > 0) {
            const swCheck = findStudentWorkByFile(ev.file_name, teacherSubj, ev.stage);
            const effectiveSubj = swCheck ? Number(swCheck.subj) : teacherSubj;
            if (effectiveSubj && !allowedSubjs.includes(effectiveSubj)) {
                continue;
            }
        }

        checkedCount++;
        const sw = findStudentWorkByFile(ev.file_name, teacherSubj, ev.stage);
        let newResult = '';
        let newNote = '';
        let newExam = ev.exam || '';
        let newQuestion = ev.question || '';
        let newAid = ev.aid || (ev.file_name ? path.parse(String(ev.file_name).split('/').pop()).name.split('_')[0] : '');

        if (sw) {
            matchedByFileCount++;
            newResult = (sw.real_score !== null && sw.real_score !== undefined && String(sw.real_score).trim() !== '')
                ? formatScoreValue(sw.real_score)
                : '';
            newNote = sw.etalon_note ? String(sw.etalon_note).trim() : '';
            if (sw.exam) newExam = String(sw.exam);
            if (sw.task_number) newQuestion = String(sw.task_number);
            if (sw.pupil_code) newAid = String(sw.pupil_code);
        } else {
            const enc = getTaskEtalon(ev.file_name, teacherSubj || 9, newAid, newExam, newQuestion, ev.stage);
            newResult = formatScoreValue(enc.result);
            newNote = enc.note ? String(enc.note).trim() : '';
        }

        const curResult = formatScoreValue(ev.encoder_result);
        const curNote = ev.encoder_note ? String(ev.encoder_note).trim() : '';

        if (
            curResult !== newResult ||
            String(ev.encoder_result || '') !== newResult ||
            curNote !== newNote ||
            String(ev.exam || '') !== newExam ||
            String(ev.question || '') !== newQuestion ||
            String(ev.aid || '') !== newAid
        ) {
            await db.query(
                `UPDATE exam_evaluations
                 SET encoder_result = ?, encoder_note = ?, exam = ?, question = ?, aid = ?
                 WHERE id = ?`,
                [newResult !== '' ? newResult : null, newNote !== '' ? newNote : null, newExam, newQuestion, newAid, ev.id]
            );
            updatedEvaluationsCount++;
        }
    }

    // Aktiv qaralamaları (exam_drafts) da fayl adına görə SQL etalonları ilə yeniləyirik
    let updatedDraftsCount = 0;
    try {
        const [drafts] = await db.query('SELECT id, marker_fin, stage, part, draft_data FROM exam_drafts');
        for (const draft of drafts) {
            const teacherSubj = teacherMap[draft.marker_fin] ? Number(teacherMap[draft.marker_fin].SUBJ) : null;
            if (allowedSubjs && Array.isArray(allowedSubjs) && allowedSubjs.length > 0 && teacherSubj && !allowedSubjs.includes(teacherSubj)) {
                continue;
            }
            let draftData = draft.draft_data;
            if (typeof draftData === 'string') {
                try { draftData = JSON.parse(draftData); } catch (e) {}
            }
            if (draftData && Array.isArray(draftData.tasks)) {
                let modified = false;
                for (const t of draftData.tasks) {
                    const fileName = t.file || (t.path ? t.path.split('/').pop() : '');
                    if (!fileName) continue;
                    const sw = findStudentWorkByFile(fileName, teacherSubj, draft.stage);
                    const enc = getTaskEtalon(
                        fileName,
                        sw ? sw.subj : (teacherSubj || 9),
                        sw ? sw.pupil_code : (t.oldname || t.aid),
                        sw ? sw.exam : t.exam,
                        sw ? sw.task_number : t.question,
                        draft.stage
                    );
                    const newRes = formatScoreValue(enc.result);
                    const newN = enc.note || '';
                    if (t.realScore !== newRes || t.encoderResult !== newRes || t.etalonNote !== newN || t.encoderNote !== newN) {
                        t.realScore = newRes;
                        t.encoderResult = newRes;
                        t.etalonNote = newN;
                        t.encoderNote = newN;
                        modified = true;
                    }
                    if (sw) {
                        if (sw.exam && String(t.exam) !== String(sw.exam)) { t.exam = String(sw.exam); modified = true; }
                        if (sw.task_number && String(t.question) !== String(sw.task_number)) { t.question = String(sw.task_number); modified = true; }
                        if (sw.pupil_code && String(t.oldname) !== String(sw.pupil_code)) { t.oldname = String(sw.pupil_code); modified = true; }
                    }
                }
                if (modified) {
                    await db.query('UPDATE exam_drafts SET draft_data = ? WHERE id = ?', [JSON.stringify(draftData), draft.id]);
                    updatedDraftsCount++;
                }
            }
        }
    } catch (dErr) {
        console.warn('Qaralamaların etalon yenilənməsi xəbərdarlığı:', dErr.message);
    }

    await syncAllActiveDrafts();
    globalExamConfigVersion = Date.now();

    return {
        sqlWorksCount: studentWorksCount,
        totalEvaluationsChecked: checkedCount,
        matchedByFileCount,
        updatedEvaluationsCount,
        updatedDraftsCount
    };
}

// Diskdə mövcud olan bütün faktiki şəkil fayllarını (AID üzrə) xəritələndirən funksiya
function getExistingImageFilesMap() {
    const map = new Map();
    const baseDir = path.join(__dirname, 'public', 'image_data');
    if (!fsSync.existsSync(baseDir)) return map;

    function scanDir(dir, stage) {
        if (!fsSync.existsSync(dir)) return;
        const entries = fsSync.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                scanDir(fullPath, stage);
            } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.jpg')) {
                const basename = path.parse(entry.name).name;
                const parts = basename.split('_');
                const aid = parts[0];
                if (aid) {
                    if (!map.has(aid)) {
                        map.set(aid, []);
                    }
                    map.get(aid).push({
                        aid: aid,
                        fileName: entry.name,
                        fullPath: fullPath,
                        stage: stage
                    });
                }
            }
        }
    }

    scanDir(path.join(baseDir, '1'), 1);
    scanDir(path.join(baseDir, '2'), 2);

    return map;
}

// Massivdən təsadüfi element seçimi
function getRandomSample(array, size) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled.slice(0, Math.min(size, shuffled.length));
}

// Sual və meyar fayllarının uyğunlaşdırılması
function getMatchingFile(folder, qIndex, question) {
    if (!fsSync.existsSync(folder)) return null;
    const files = fsSync.readdirSync(folder).filter(f => !fsSync.statSync(path.join(folder, f)).isDirectory());
    // 1. Birbaşa sual nömrəsi ilə (məs. 58.jpg)
    let match = files.find(f => f.includes(String(question)));
    if (match) return match;
    // 2. _[qIndex].jpg və ya [qIndex].jpg
    match = files.find(f => {
        const name = path.parse(f).name;
        return name === String(qIndex) || name.endsWith('_' + qIndex);
    });
    if (match) return match;
    // 3. Sıralama üzrə
    files.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    return files[qIndex - 1] || files[0] || null;
}

// Fayl adından verilən etalon bal hissəsini (məs. 11111162_90_3.jpg -> 11111162_90.jpg) gizlədən funksiya
function maskScoreFromFilename(fileName) {
    if (!fileName) return '';
    const clean = String(fileName).trim();
    const m1 = clean.match(/^([A-Za-z0-9]+_\d+)_([0-5][A-Za-z]?)(\.[a-zA-Z0-9]+)?$/);
    if (m1) {
        return m1[1] + (m1[3] || '');
    }
    const m2 = clean.match(/^(.*\.jpg)_([0-5][A-Za-z]?)(\.[a-zA-Z0-9]+)?$/i);
    if (m2) {
        return m2[1];
    }
    return clean;
}

// Fayl adından tapşırıq strukturunu yaratmaq
function buildTaskFromFilename(file, urlPrefix, user) {
    const basename = path.parse(file).name;
    const parts = basename.split('_');

    const userSubj = user ? (user.SUBJ || '9') : null;
    const sw = findStudentWorkByFile(file, userSubj, null);

    let oldname = parts[0];
    let exam = parts[1] || '214';
    let question = parts[2] || '58';

    if (sw) {
        oldname = sw.pupil_code || parts[0];
        exam = String(sw.exam);
        question = String(sw.task_number);
    } else if (parts.length >= 6) {
        const taskMatch = parts[5].match(/\d+/);
        if (taskMatch) {
            question = taskMatch[0];
        }
    }

    const qIndex = (question === '58') ? 1 : (question === '59') ? 2 : (question === '60') ? 3 : (parseInt(question, 10) || 1);

    // Fənnin təyini: 1. student_works, 2. Fayl adındakı parts[3] (məs. 12 - Kimya, 10 - Biologiya), 3. user.SUBJ
    let resolvedSubj = sw ? sw.subj : null;
    if (!resolvedSubj && parts.length >= 6 && parts[3] && !isNaN(Number(parts[3])) && CANONICAL_SUBJECT_IDS.includes(Number(parts[3]))) {
        resolvedSubj = Number(parts[3]);
    }
    if (!resolvedSubj && userSubj) {
        resolvedSubj = userSubj;
    }
    const subjKey = String(resolvedSubj || '9');

    // Mərhələnin təyini
    const stageVal = (sw && sw.stage) ? sw.stage : (urlPrefix && urlPrefix.includes('/2') ? 2 : 1);

    // Diskdəki real fayl yolunu və şəkilləri təyin edirik
    const imgInfo = resolveTaskImages(file, stageVal, subjKey);

    let finalPath = '';
    if (imgInfo.fileExistsOnDisk && imgInfo.actualImagePath) {
        finalPath = imgInfo.actualImagePath;
    } else if (sw && sw.image_path) {
        finalPath = sw.image_path;
    } else {
        finalPath = `${urlPrefix}/${file}`;
    }

    const cachedTask = examTasksMap[`${subjKey}_${exam}_${question}`];
    let meyarImage = cachedTask && cachedTask.meyar_image ? cachedTask.meyar_image : imgInfo.meyarImage;
    let questionImage = cachedTask && cachedTask.question_image ? cachedTask.question_image : imgInfo.questionImage;

    if (!meyarImage) {
        const meyarFolder = path.join(__dirname, 'public', 'image_meyar', subjKey, String(exam));
        const meyarFile = getMatchingFile(meyarFolder, qIndex, question);
        meyarImage = meyarFile ? `/public/image_meyar/${subjKey}/${exam}/${encodeURIComponent(meyarFile)}` : '/public/image_meyar/1.jpg';
    }
    if (!questionImage) {
        const qFolder = path.join(__dirname, 'public', 'image_question', subjKey, String(exam));
        const qFile = getMatchingFile(qFolder, qIndex, question);
        questionImage = qFile ? `/public/image_question/${subjKey}/${exam}/${encodeURIComponent(qFile)}` : '/public/image_question/sual_Страница_1.jpg';
    }

    const etalon = getTaskEtalon(file, subjKey, oldname, exam, question, stageVal);

    const taskMaxScore = (cachedTask && cachedTask.max_score !== undefined && cachedTask.max_score !== null)
        ? Number(cachedTask.max_score)
        : ((sw && sw.max_score !== undefined && sw.max_score !== null) ? Number(sw.max_score) : 2);

    return {
        path: finalPath,
        file: file,
        displayFile: maskScoreFromFilename(file),
        oldname: oldname,
        exam: exam,
        question: question,
        qIndex: qIndex,
        maxScore: taskMaxScore,
        subField: (sw && sw.sub_field) ? sw.sub_field : (etalon.sub_field || null),
        meyarImage: meyarImage,
        questionImage: questionImage,
        realScore: etalon.result || '',
        etalonNote: etalon.note || ''
    };
}

// Tapşırıq şəkillərini (yazı işi, sual mətni, meyar) diskdəki real fayllara əsasən dəqiq təyin etmək
function resolveTaskImages(fileName, stage, subj = 9) {
    if (!fileName) {
        return { actualImagePath: '', fileExistsOnDisk: false, meyarImage: '', questionImage: '', exam: '214', question: '58', oldname: '' };
    }

    let cleanFile = String(fileName).trim().split('/').pop().split('\\').pop();
    try { cleanFile = decodeURIComponent(cleanFile); } catch (e) {}
    if (!cleanFile) {
        return { actualImagePath: '', fileExistsOnDisk: false, meyarImage: '', questionImage: '', exam: '214', question: '58', oldname: '' };
    }

    const cacheKey = `${cleanFile}_${stage || ''}_${subj || 9}`;
    if (taskImagesResolveCache.has(cacheKey)) {
        return taskImagesResolveCache.get(cacheKey);
    }

    const basename = path.parse(cleanFile).name;
    const parts = basename.split('_');

    const sw = findStudentWorkByFile(cleanFile, subj, stage);

    let oldname = parts[0] || cleanFile;
    let exam = parts[1] || '214';
    let question = parts[2] || '58';

    if (sw) {
        oldname = sw.pupil_code || parts[0];
        exam = String(sw.exam);
        question = String(sw.task_number);
    } else if (parts.length >= 6) {
        const taskMatch = parts[5].match(/\d+/);
        if (taskMatch) {
            question = taskMatch[0];
        }
    }

    const qIndex = (question === '58') ? 1 : (question === '59') ? 2 : (question === '60') ? 3 : (parseInt(question, 10) || 1);

    // Fənn identifikatorunu təyin edirik
    let resolvedSubj = sw ? sw.subj : null;
    if (!resolvedSubj && parts.length >= 6 && parts[3] && !isNaN(Number(parts[3])) && CANONICAL_SUBJECT_IDS.includes(Number(parts[3]))) {
        resolvedSubj = Number(parts[3]);
    }
    if (!resolvedSubj) {
        resolvedSubj = subj || 9;
    }
    const subjStr = String(resolvedSubj);

    const st = stage ? String(stage) : (sw && sw.stage ? String(sw.stage) : '1');
    const otherSt = st === '1' ? '2' : '1';

    // 1. Yazı işi şəklinin diskdə faktiki mövcudluğunu yoxlayırıq (namizəd yollar)
    const candidates = [];

    // Prioritet 1: SQL student_works cədvəlində qeyd olunan image_path (əgər varsa)
    if (sw && sw.image_path) {
        const cleanImgPath = sw.image_path.replace(/^\//, '');
        candidates.push({ disk: path.join(__dirname, cleanImgPath), url: sw.image_path });
        try {
            const decPath = decodeURIComponent(cleanImgPath);
            if (decPath !== cleanImgPath) {
                candidates.push({ disk: path.join(__dirname, decPath), url: sw.image_path });
            }
        } catch (e) {}
    }

    // Prioritet 2: Fənn və mərhələ qovluğu üzrə standart yollar
    candidates.push(
        { disk: path.join(__dirname, 'public', 'image_data', st, subjStr, cleanFile), url: `/public/image_data/${st}/${subjStr}/${encodeURIComponent(cleanFile)}` },
        { disk: path.join(__dirname, 'public', 'image_data', st, cleanFile), url: `/public/image_data/${st}/${encodeURIComponent(cleanFile)}` },
        { disk: path.join(__dirname, 'public', 'image_data', otherSt, subjStr, cleanFile), url: `/public/image_data/${otherSt}/${subjStr}/${encodeURIComponent(cleanFile)}` },
        { disk: path.join(__dirname, 'public', 'image_data', otherSt, cleanFile), url: `/public/image_data/${otherSt}/${encodeURIComponent(cleanFile)}` }
    );

    // Prioritet 3: Digər fənn qovluqlarında yoxlama (əgər fayl başqa fənnə aiddirsə)
    for (const testStage of [st, otherSt]) {
        for (const testSubj of CANONICAL_SUBJECT_IDS) {
            candidates.push({
                disk: path.join(__dirname, 'public', 'image_data', String(testStage), String(testSubj), cleanFile),
                url: `/public/image_data/${testStage}/${testSubj}/${encodeURIComponent(cleanFile)}`
            });
        }
    }

    let actualImagePath = '';
    let fileExistsOnDisk = false;
    for (const cand of candidates) {
        if (fsSync.existsSync(cand.disk)) {
            actualImagePath = cand.url;
            fileExistsOnDisk = true;
            break;
        }
    }

    if (!actualImagePath) {
        actualImagePath = `/public/image_data/${st}/${subjStr}/${encodeURIComponent(cleanFile)}`;
    }

    // 2. Meyar və sual şəkillərini təyin edirik
    const cachedTask = examTasksMap[`${subjStr}_${exam}_${question}`];
    let meyarImage = cachedTask && cachedTask.meyar_image ? cachedTask.meyar_image : null;
    let questionImage = cachedTask && cachedTask.question_image ? cachedTask.question_image : null;

    if (!meyarImage) {
        const meyarFolder = path.join(__dirname, 'public', 'image_meyar', subjStr, String(exam));
        const meyarFile = getMatchingFile(meyarFolder, qIndex, question);
        meyarImage = meyarFile ? `/public/image_meyar/${subjStr}/${exam}/${encodeURIComponent(meyarFile)}` : '/public/image_meyar/1.jpg';
    }
    if (!questionImage) {
        const qFolder = path.join(__dirname, 'public', 'image_question', subjStr, String(exam));
        const qFile = getMatchingFile(qFolder, qIndex, question);
        questionImage = qFile ? `/public/image_question/${subjStr}/${exam}/${encodeURIComponent(qFile)}` : '/public/image_question/sual_Страница_1.jpg';
    }

    const resolvedResult = {
        actualImagePath,
        fileExistsOnDisk,
        meyarImage,
        questionImage,
        exam,
        question,
        oldname
    };
    taskImagesResolveCache.set(cacheKey, resolvedResult);
    return resolvedResult;
}

// Tapşırığı hər zaman bazadakı və keşdəki ən son konfiqurasiya ilə (yeni max_bal, yeni meyar şəkli, sual şəkli və yazı işi şəkli) zənginləşdirən funksiya
function enrichTaskWithLatestMetadata(task, userSubj = null, stage = 1) {
    if (!task) return task;
    const fileName = task.file || (task.path ? task.path.split('/').pop().split('\\').pop() : '');
    let cleanFileName = String(fileName || '').trim();
    try { cleanFileName = decodeURIComponent(cleanFileName); } catch (e) {}

    const sw = findStudentWorkByFile(cleanFileName, userSubj, stage);

    let resolvedSubj = sw ? sw.subj : null;
    if (!resolvedSubj && userSubj) resolvedSubj = userSubj;
    const subjKey = String(resolvedSubj || '9');

    const exam = sw ? String(sw.exam) : String(task.exam || '214');
    const question = sw ? String(sw.task_number) : String(task.question || '58');
    const taskAid = String((sw && sw.pupil_code) ? sw.pupil_code : (task.oldname || task.aid || (cleanFileName ? cleanFileName.split('_')[0] : '')));
    const qIndex = (question === '58') ? 1 : (question === '59') ? 2 : (question === '60') ? 3 : (parseInt(question, 10) || 1);

    const stageVal = (sw && sw.stage) ? sw.stage : (stage || 1);
    const imgInfo = resolveTaskImages(cleanFileName, stageVal, subjKey);

    let finalPath = '';
    if (imgInfo.fileExistsOnDisk && imgInfo.actualImagePath) {
        finalPath = imgInfo.actualImagePath;
    } else if (sw && sw.image_path) {
        finalPath = sw.image_path;
    } else if (task.path) {
        finalPath = task.path;
    }

    const cachedTask = examTasksMap[`${subjKey}_${exam}_${question}`];
    let meyarImage = (cachedTask && cachedTask.meyar_image) ? cachedTask.meyar_image : imgInfo.meyarImage;
    let questionImage = (cachedTask && cachedTask.question_image) ? cachedTask.question_image : imgInfo.questionImage;

    if (!meyarImage) {
        const meyarFolder = path.join(__dirname, 'public', 'image_meyar', subjKey, String(exam));
        const meyarFile = getMatchingFile(meyarFolder, qIndex, question);
        meyarImage = meyarFile ? `/public/image_meyar/${subjKey}/${exam}/${encodeURIComponent(meyarFile)}` : (task.meyarImage || '/public/image_meyar/1.jpg');
    }
    if (!questionImage) {
        const qFolder = path.join(__dirname, 'public', 'image_question', subjKey, String(exam));
        const qFile = getMatchingFile(qFolder, qIndex, question);
        questionImage = qFile ? `/public/image_question/${subjKey}/${exam}/${encodeURIComponent(qFile)}` : (task.questionImage || '/public/image_question/sual_Страница_1.jpg');
    }

    const taskMaxScore = (cachedTask && cachedTask.max_score !== undefined && cachedTask.max_score !== null)
        ? Number(cachedTask.max_score)
        : ((sw && sw.max_score !== undefined && sw.max_score !== null) ? Number(sw.max_score) : (task.maxScore !== undefined && task.maxScore !== null ? Number(task.maxScore) : 2));

    const etalon = getTaskEtalon(cleanFileName, subjKey, taskAid, exam, question, stageVal);

    return {
        ...task,
        file: cleanFileName || task.file,
        oldname: taskAid,
        path: finalPath,
        exam: exam,
        question: question,
        qIndex: qIndex,
        maxScore: taskMaxScore,
        subField: (sw && sw.sub_field) ? sw.sub_field : (etalon.sub_field || task.subField || null),
        meyarImage: meyarImage,
        questionImage: questionImage,
        realScore: (etalon.result !== undefined && etalon.result !== null && etalon.result !== '') ? String(etalon.result) : (task.realScore || ''),
        etalonNote: (etalon.note !== undefined && etalon.note !== null) ? etalon.note : (task.etalonNote || '')
    };
}

// Bütün aktiv qaralamalardakı tapşırıqları yeni max_bal və şəkillərlə dərhal sinxronlaşdıran funksiya
async function syncAllActiveDrafts() {
    try {
        const [teachers] = await db.query('SELECT FIN, SAA, SUBJ FROM markers14');
        const teacherMap = {};
        for (const t of teachers) teacherMap[t.FIN] = t;

        const [drafts] = await db.query('SELECT id, marker_fin, stage, part, draft_data FROM exam_drafts');
        for (const draft of drafts) {
            let draftData = draft.draft_data;
            if (typeof draftData === 'string') {
                try { draftData = JSON.parse(draftData); } catch (e) {}
            }
            if (!draftData || !Array.isArray(draftData.tasks) || draftData.tasks.length === 0) continue;

            const teacherSubj = teacherMap[draft.marker_fin] ? Number(teacherMap[draft.marker_fin].SUBJ) : 9;
            let modified = false;

            for (let i = 0; i < draftData.tasks.length; i++) {
                const oldT = draftData.tasks[i];
                const newT = enrichTaskWithLatestMetadata(oldT, teacherSubj, draft.stage);
                if (
                    oldT.maxScore !== newT.maxScore ||
                    oldT.meyarImage !== newT.meyarImage ||
                    oldT.questionImage !== newT.questionImage ||
                    oldT.path !== newT.path ||
                    oldT.subField !== newT.subField ||
                    oldT.realScore !== newT.realScore ||
                    oldT.etalonNote !== newT.etalonNote
                ) {
                    draftData.tasks[i] = newT;
                    modified = true;
                }
            }

            if (modified) {
                await db.query('UPDATE exam_drafts SET draft_data = ? WHERE id = ?', [
                    JSON.stringify(draftData),
                    draft.id
                ]);
            }
        }
    } catch (err) {
        console.warn('syncAllActiveDrafts xətası:', err.message);
    }
}

app.get('/', (request, response) => {
    response.redirect('/login');
});

app.get('/login', (request, response) => {
    if (request.session.user) {
        return response.redirect('/dashboard');
    }
    response.render('login', { errorMessage: null });
});

app.post('/login', async (request, response) => {
    try {
        const fin = (request.body.marker_fin || '').trim().toUpperCase();
        const [rows] = await db.query('SELECT * FROM markers14 WHERE fin = ?', [fin]);
        if (rows.length === 0) {
            return response.render('login', { 
                errorMessage: 'Daxil edilən FİN kod düzgün deyil və ya istifadəçi tapılmadı!' 
            });
        }
        request.session.user = rows[0];
        request.session.save((err) => {
            if (err) console.error('Sessiya saxlanma xətası:', err);
            response.redirect('/dashboard');
        });
    } catch (err) {
        console.error('Login xətası:', err);
        response.render('login', { errorMessage: 'Giriş zamanı sistem xətası baş verdi.' });
    }
});

app.get('/logout', (request, response) => {
    if (request.session) {
        request.session.destroy((err) => {
            if (err) console.error('Sessiya ləğv xətası:', err);
            response.clearCookie('connect.sid');
            response.redirect('/login');
        });
    } else {
        response.clearCookie('connect.sid');
        response.redirect('/login');
    }
});

// Dashboard səhifəsi
app.get('/dashboard', async (request, response) => {
    const user = request.session.user;
    if (!user) {
        return response.redirect('/login');
    }

    try {
        // Müəllimin tamamladığı mərhələləri əldə edirik
        const [sessions] = await db.query(
            'SELECT stage, part, created_at FROM exam_sessions WHERE marker_fin = ? AND status = "completed" ORDER BY id ASC',
            [user.FIN]
        );

        const s1p1 = sessions.find(s => s.stage === 1 && s.part === 1);
        const s1p2 = sessions.find(s => s.stage === 1 && s.part === 2);
        const s2p1 = sessions.find(s => s.stage === 2 && s.part === 1);
        const s2p2 = sessions.find(s => s.stage === 2 && s.part === 2);

        const progress = {
            s1p1_completed: !!s1p1,
            s1p1_date: s1p1 ? new Date(s1p1.created_at).toLocaleString('az-AZ') : null,
            s1p2_completed: !!s1p2,
            s1p2_date: s1p2 ? new Date(s1p2.created_at).toLocaleString('az-AZ') : null,
            s2p1_completed: !!s2p1,
            s2p1_date: s2p1 ? new Date(s2p1.created_at).toLocaleString('az-AZ') : null,
            s2p2_completed: !!s2p2,
            s2p2_date: s2p2 ? new Date(s2p2.created_at).toLocaleString('az-AZ') : null,
            s1p2_unlocked: !!s1p1,
            s2p1_unlocked: !!s1p2,
            s2p2_unlocked: !!s2p1
        };

        // Ümumi irəliləyiş faizi
        let completedCount = 0;
        if (progress.s1p1_completed) completedCount++;
        if (progress.s1p2_completed) completedCount++;
        if (progress.s2p1_completed) completedCount++;
        if (progress.s2p2_completed) completedCount++;
        const percent = Math.round((completedCount / 4) * 100);

        response.render('dashboard', {
            SAA: user.SAA,
            FIN: user.FIN,
            SUBJ: getSubjectName(user.SUBJ),
            userSubj: user.SUBJ,
            user: user,
            progress: progress,
            percent: percent
        });
    } catch (err) {
        console.error('Dashboard xətası:', err);
        response.status(500).send('Dashboard məlumatları yüklənərkən xəta baş verdi.');
    }
});

// İmtahana başlama
app.post('/api/start-exam', async (request, response) => {
    const user = request.session.user;
    if (!user) {
        return response.redirect('/login');
    }

    const stage = parseInt(request.body.stage, 10) || 1;
    const part = parseInt(request.body.part, 10) || 1;

    // Əvvəlki mərhələlərin tamamlanıb-tamamlanmadığını yoxlayırıq
    try {
        if (stage === 1 && part === 2) {
            const [check] = await db.query(
                'SELECT id FROM exam_sessions WHERE marker_fin = ? AND stage = 1 AND part = 1 LIMIT 1',
                [user.FIN]
            );
            if (check.length === 0) {
                return response.redirect('/dashboard');
            }
        } else if (stage === 2 && part === 1) {
            const [check] = await db.query(
                'SELECT id FROM exam_sessions WHERE marker_fin = ? AND stage = 1 AND part = 2 LIMIT 1',
                [user.FIN]
            );
            if (check.length === 0) {
                return response.redirect('/dashboard');
            }
        } else if (stage === 2 && part === 2) {
            const [check] = await db.query(
                'SELECT id FROM exam_sessions WHERE marker_fin = ? AND stage = 2 AND part = 1 LIMIT 1',
                [user.FIN]
            );
            if (check.length === 0) {
                return response.redirect('/dashboard');
            }
        }

        // Cari imtahan parametrlərini təyin edirik və aktiv tapşırıq keşini sıfırlayırıq
        request.session.currentExam = { stage, part };
        request.session.activeTasks = null;
        request.session.save((err) => {
            if (err) console.error('Sessiya saxlanma xətası:', err);
            response.redirect('/exam');
        });
    } catch (err) {
        console.error('İmtahana başlama xətası:', err);
        response.redirect('/dashboard');
    }
});

// İmtahan səhifəsi
app.get('/exam', async (request, response) => {
    const user = request.session.user;
    if (!user) {
        return response.redirect('/login');
    }

    // Admin tərəfindən sıfırlama vaxtını yoxlayırıq
    let lastResetTime = 0;
    try {
        const [resets] = await db.query(
            'SELECT reset_at FROM exam_resets WHERE marker_fin = ? OR marker_fin = "__ALL__" ORDER BY reset_at DESC LIMIT 1',
            [user.FIN]
        );
        if (resets.length > 0) {
            lastResetTime = new Date(resets[0].reset_at).getTime();
        }
    } catch (rErr) {
        console.warn('Reset yoxlanarkən xəbərdarlıq:', rErr.message);
    }

    // Əgər sessiyada currentExam yoxdursa (çıxıb-girəndə və ya birbaşa /exam açıldıqda)
    let currentExam = request.session.currentExam;
    if (!currentExam) {
        try {
            // 1. Aktiv qaralama varmı?
            const [draftRows] = await db.query(
                'SELECT stage, part FROM exam_drafts WHERE marker_fin = ? ORDER BY stage DESC, part DESC LIMIT 1',
                [user.FIN]
            );
            if (draftRows.length > 0) {
                currentExam = { stage: draftRows[0].stage, part: draftRows[0].part };
            } else {
                // 2. Tamamlanmış sessiyalar
                const [sessions] = await db.query(
                    'SELECT stage, part FROM exam_sessions WHERE marker_fin = ? AND status = "completed" ORDER BY stage DESC, part DESC LIMIT 1',
                    [user.FIN]
                );
                if (sessions.length > 0) {
                    const last = sessions[0];
                    if (last.stage === 1 && last.part === 1) {
                        currentExam = { stage: 1, part: 2 };
                    } else if (last.stage === 1 && last.part === 2) {
                        currentExam = { stage: 2, part: 1 };
                    } else if (last.stage === 2 && last.part === 1) {
                        currentExam = { stage: 2, part: 2 };
                    } else {
                        return response.redirect('/dashboard');
                    }
                } else {
                    currentExam = { stage: 1, part: 1 };
                }
            }
        } catch (e) {
            currentExam = { stage: 1, part: 1 };
        }
        request.session.currentExam = currentExam;
    }

    const stage = currentExam.stage;
    const part = currentExam.part;

    try {
        // Cari mərhələ üçün yadda saxlanılmış qaralamanı yoxlayırıq
        let draftData = null;
        try {
            const [draftRows] = await db.query(
                'SELECT draft_data FROM exam_drafts WHERE marker_fin = ? AND stage = ? AND part = ? LIMIT 1',
                [user.FIN, stage, part]
            );
            if (draftRows.length > 0 && draftRows[0].draft_data) {
                draftData = typeof draftRows[0].draft_data === 'string' ? JSON.parse(draftRows[0].draft_data) : draftRows[0].draft_data;
            }
        } catch (draftErr) {
            console.warn('Qaralama yüklənərkən xəbərdarlıq:', draftErr.message);
        }

        let tasks = [];
        const encoderNotes = getEncoderNotes();

        // Əgər qaralamada artıq bu istifadəçiyə təyin edilmiş tapşırıqlar varsa, onları bərpa edirik (çıxıb-girəndə suallar dəyişməsin!)
        if (draftData && draftData.tasks && Array.isArray(draftData.tasks) && draftData.tasks.length > 0) {
            tasks = draftData.tasks.map(t => {
                const enriched = enrichTaskWithLatestMetadata(t, user.SUBJ, stage);
                let encoderNote = t.encoderNote || '';
                let encoderResult = t.encoderResult || '';

                if (part === 2) {
                    const enc = getTaskEtalon(enriched.file, user.SUBJ || 9, enriched.oldname, enriched.exam, enriched.question, stage);
                    encoderNote = (enc.note !== undefined && enc.note !== null && enc.note !== '') ? enc.note : (t.encoderNote || '');
                    encoderResult = (enc.result !== undefined && enc.result !== null && enc.result !== '') ? formatScoreValue(enc.result) : formatScoreValue(t.encoderResult || '');
                }

                return {
                    ...enriched,
                    encoderNote,
                    encoderResult
                };
            });
            request.session.activeTasks = { stage, part, tasks };
        }

        // 1-ci Mərhələ, 1-ci Hissə: 1 qovluğundan təsadüfi 5 tapşırıq
        if (tasks.length === 0 && stage === 1 && part === 1) {
            if (request.session.activeTasks && request.session.activeTasks.stage === 1 && request.session.activeTasks.part === 1) {
                tasks = request.session.activeTasks.tasks;
            } else {
                let folder1 = path.join(__dirname, 'public', 'image_data', '1', String(user.SUBJ || '9'));
                let urlPrefix = `/public/image_data/1/${user.SUBJ || '9'}`;
                if (!fsSync.existsSync(folder1)) {
                    folder1 = path.join(__dirname, 'public', 'image_data', '1');
                    urlPrefix = '/public/image_data/1';
                }

                let selectedFiles = [];
                if (Number(user.SUBJ) === 1) {
                    // Azərbaycan dili və ədəbiyyat üçün xüsusi bölgü: 4 az dili + 1 ədəbiyyat (cəmi 5 tapşırıq)
                    try {
                        const [azRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 1 AND stage = 1 AND is_active = 1 AND (sub_field = 'Azərbaycan dili' OR sub_field IS NULL)"
                        );
                        const [litRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 1 AND stage = 1 AND is_active = 1 AND sub_field = 'Ədəbiyyat'"
                        );
                        const sampledAz = getRandomSample(azRows.map(r => r.file_name), 4);
                        const sampledLit = getRandomSample(litRows.map(r => r.file_name), 1);
                        selectedFiles = [...sampledAz, ...sampledLit];
                    } catch (e) {
                        console.error('Subj 1 stage 1 task selection error:', e);
                    }
                } else if (Number(user.SUBJ) === 13) {
                    // İngilis dili üçün xüsusi bölgü: ilk 3 tapşırıq yeni ingilis (ingilis_yeni: 204, 205, 208), son 2 tapşırıq köhnə ingilis (195)
                    try {
                        const [oldRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 13 AND stage = 1 AND is_active = 1 AND exam = '195'"
                        );
                        const [newRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 13 AND stage = 1 AND is_active = 1 AND exam != '195'"
                        );
                        const sampledOld = getRandomSample(oldRows.map(r => r.file_name), 2);
                        const sampledNew = getRandomSample(newRows.map(r => r.file_name), 3);
                        // İlk 3 tapşırıq ingilis_yeni-dən ardıcıl gəlsin, son 2 tapşırıq köhnə ingilisdən
                        selectedFiles = [...sampledNew, ...sampledOld];
                    } catch (e) {
                        console.error('Subj 13 stage 1 task selection error:', e);
                    }
                } else if (Number(user.SUBJ) === 3) {
                    // Rus dili üçün: 1-ci mərhələdə 3 dil + 2 ədəbiyyat (cəmi 5 tapşırıq və hamısı fərqli sualdan)
                    try {
                        const [dilRows] = await db.query(
                            "SELECT file_name, exam, task_number FROM student_works WHERE subj = 3 AND stage = 1 AND is_active = 1 AND exam IN ('202', '203')"
                        );
                        const [litRows] = await db.query(
                            "SELECT file_name, exam, task_number FROM student_works WHERE subj = 3 AND stage = 1 AND is_active = 1 AND exam IN ('214', '225')"
                        );

                        // 1. Dil: 3 fərqli sualdan təsadüfi 3 iş
                        const dilGroups = {};
                        for (const row of dilRows) {
                            const key = `${row.exam}_${row.task_number}`;
                            if (!dilGroups[key]) dilGroups[key] = [];
                            dilGroups[key].push(row.file_name);
                        }
                        const sampledDilKeys = getRandomSample(Object.keys(dilGroups), 3);
                        const sampledDil = sampledDilKeys.map(key => getRandomSample(dilGroups[key], 1)[0]);

                        // 2. Ədəbiyyat: 2 fərqli sualdan təsadüfi 2 iş (214 və 225)
                        const litGroups = {};
                        for (const row of litRows) {
                            const key = `${row.exam}_${row.task_number}`;
                            if (!litGroups[key]) litGroups[key] = [];
                            litGroups[key].push(row.file_name);
                        }
                        const sampledLitKeys = getRandomSample(Object.keys(litGroups), 2);
                        const sampledLit = sampledLitKeys.map(key => getRandomSample(litGroups[key], 1)[0]);

                        // 3. Cəmi 5 tapşırıq (3 dil + 2 ədəbiyyat) və sıranı təsadüfi qarışdırırıq
                        selectedFiles = getRandomSample([...sampledDil, ...sampledLit], 5);
                    } catch (e) {
                        console.error('Subj 3 stage 1 task selection error:', e);
                    }
                }

                if (selectedFiles.length === 0) {
                    let workFiles = [];
                    try {
                        const [swRows] = await db.query(
                            'SELECT file_name FROM student_works WHERE subj = ? AND stage = 1 AND is_active = 1',
                            [user.SUBJ || 9]
                        );
                        if (swRows.length > 0) {
                            workFiles = swRows.map(r => r.file_name);
                        }
                    } catch (e) {}

                    if (workFiles.length === 0 && fsSync.existsSync(folder1)) {
                        workFiles = (await fs.readdir(folder1)).filter(f => f.toLowerCase().endsWith('.jpg'));
                    }

                    selectedFiles = getRandomSample(workFiles, 5);
                }

                tasks = selectedFiles.map(file => buildTaskFromFilename(file, urlPrefix, user));
                request.session.activeTasks = { stage: 1, part: 1, tasks };
            }
        }
        // 1-ci Mərhələ, 2-ci Hissə: 1-ci hissədəki həmin 5 tapşırıq (eyni ardıcıllıqla) + encoder qeydləri + müəllimin əvvəlki rəyi
        else if (tasks.length === 0 && stage === 1 && part === 2) {
            const [lastS1P1] = await db.query(
                'SELECT id FROM exam_sessions WHERE marker_fin = ? AND stage = 1 AND part = 1 ORDER BY id DESC LIMIT 1',
                [user.FIN]
            );

            if (lastS1P1.length === 0) {
                return response.redirect('/dashboard');
            }

            const [evals] = await db.query(
                'SELECT * FROM exam_evaluations WHERE session_id = ? ORDER BY task_order ASC',
                [lastS1P1[0].id]
            );

            let urlPrefix = `/public/image_data/1/${user.SUBJ || '9'}`;
            let folder1 = path.join(__dirname, 'public', 'image_data', '1', String(user.SUBJ || '9'));
            if (!fsSync.existsSync(folder1)) {
                urlPrefix = '/public/image_data/1';
            }

            tasks = evals.map(row => {
                const baseTask = buildTaskFromFilename(row.file_name, urlPrefix, user);
                const enc = getTaskEtalon(row.file_name, user.SUBJ || 9, row.aid, row.exam, row.question, 1);
                return {
                    ...baseTask,
                    initialScore: row.score || '',
                    initialComment: row.comment || '',
                    encoderNote: enc.note || '',
                    encoderResult: enc.result || ''
                };
            });

            request.session.activeTasks = { stage: 1, part: 2, tasks };
        }
        // 2-ci Mərhələ, 1-ci Hissə: 2 qovluğundan təsadüfi 25 tapşırıq
        else if (tasks.length === 0 && stage === 2 && part === 1) {
            if (request.session.activeTasks && request.session.activeTasks.stage === 2 && request.session.activeTasks.part === 1) {
                tasks = request.session.activeTasks.tasks;
            } else {
                let folder2 = path.join(__dirname, 'public', 'image_data', '2');
                let urlPrefix = '/public/image_data/2';
                if (fsSync.existsSync(path.join(folder2, String(user.SUBJ || '9')))) {
                    folder2 = path.join(folder2, String(user.SUBJ || '9'));
                    urlPrefix = `/public/image_data/2/${user.SUBJ || '9'}`;
                }

                let selectedFiles = [];
                if (Number(user.SUBJ) === 1) {
                    // Azərbaycan dili və ədəbiyyat üçün xüsusi bölgü: 20 az dili + 5 ədəbiyyat (cəmi 25 tapşırıq)
                    try {
                        const [azRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 1 AND stage = 2 AND is_active = 1 AND (sub_field = 'Azərbaycan dili' OR sub_field IS NULL)"
                        );
                        const [litRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 1 AND stage = 2 AND is_active = 1 AND sub_field = 'Ədəbiyyat'"
                        );
                        const sampledAz = getRandomSample(azRows.map(r => r.file_name), 20);
                        const sampledLit = getRandomSample(litRows.map(r => r.file_name), 5);
                        selectedFiles = [...sampledAz, ...sampledLit];
                    } catch (e) {
                        console.error('Subj 1 stage 2 task selection error:', e);
                    }
                } else if (Number(user.SUBJ) === 13) {
                    // İngilis dili üçün xüsusi bölgü: ilk 5 tapşırıq yeni ingilis (ingilis_yeni: 204, 205, 208), son 5 tapşırıq köhnə ingilis (195)
                    try {
                        const [oldRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 13 AND stage = 2 AND is_active = 1 AND exam = '195'"
                        );
                        const [newRows] = await db.query(
                            "SELECT file_name FROM student_works WHERE subj = 13 AND stage = 2 AND is_active = 1 AND exam != '195'"
                        );
                        const sampledOld = getRandomSample(oldRows.map(r => r.file_name), 5);
                        const sampledNew = getRandomSample(newRows.map(r => r.file_name), 5);
                        // İlk 5 tapşırıq ingilis_yeni-dən ardıcıl gəlsin, son 5 tapşırıq köhnə ingilisdən
                        selectedFiles = [...sampledNew, ...sampledOld];
                    } catch (e) {
                        console.error('Subj 13 stage 2 task selection error:', e);
                    }
                } else if (Number(user.SUBJ) === 3) {
                    // Rus dili üçün: 2-ci mərhələdə 15 tapşırıq. Mövcud olan hər fərqli sualdan ən azı 1 dənə, qalanı isə təsadüfi
                    try {
                        const [rusRows] = await db.query(
                            "SELECT file_name, exam, task_number FROM student_works WHERE subj = 3 AND stage = 2 AND is_active = 1"
                        );
                        const taskGroups = {};
                        for (const row of rusRows) {
                            const key = `${row.exam}_${row.task_number}`;
                            if (!taskGroups[key]) taskGroups[key] = [];
                            taskGroups[key].push(row.file_name);
                        }
                        const distinctKeys = Object.keys(taskGroups);
                        const chosen = [];
                        const usedFiles = new Set();

                        // Hər fərqli sualdan ən azı 1 təsadüfi iş seçirik
                        for (const key of distinctKeys) {
                            const pick = getRandomSample(taskGroups[key], 1)[0];
                            if (pick) {
                                chosen.push(pick);
                                usedFiles.add(pick);
                            }
                        }

                        // 15-ə tamamlamaq üçün qalan işlərdən təsadüfi seçirik
                        const remainingPool = rusRows.map(r => r.file_name).filter(f => !usedFiles.has(f));
                        const needed = 15 - chosen.length;
                        if (needed > 0) {
                            const extra = getRandomSample(remainingPool.length >= needed ? remainingPool : rusRows.map(r => r.file_name), needed);
                            chosen.push(...extra);
                        }

                        // Sıranı qarışdırırıq
                        selectedFiles = getRandomSample(chosen, chosen.length);
                    } catch (e) {
                        console.error('Subj 3 stage 2 task selection error:', e);
                    }
                }

                if (selectedFiles.length === 0) {
                    let workFiles = [];
                    try {
                        const [swRows] = await db.query(
                            'SELECT file_name FROM student_works WHERE subj = ? AND stage = 2 AND is_active = 1',
                            [user.SUBJ || 9]
                        );
                        if (swRows.length > 0) {
                            workFiles = swRows.map(r => r.file_name);
                        }
                    } catch (e) {}

                    if (workFiles.length === 0 && fsSync.existsSync(folder2)) {
                        workFiles = (await fs.readdir(folder2)).filter(f => f.toLowerCase().endsWith('.jpg'));
                    }

                    const defaultSampleSize = Number(user.SUBJ) === 3 ? 15 : (Number(user.SUBJ) === 13 ? 10 : 25);
                    selectedFiles = getRandomSample(workFiles, defaultSampleSize);
                }

                tasks = selectedFiles.map(file => buildTaskFromFilename(file, urlPrefix, user));
                request.session.activeTasks = { stage: 2, part: 1, tasks };
            }
        }
        // 2-ci Mərhələ, 2-ci Hissə: 2-ci Mərhələ 1-ci Hissədəki həmin 25 tapşırıq (eyni sıra ilə), ilkin bal və rəy ilə (nümunə rəy olmadan)
        else if (tasks.length === 0 && stage === 2 && part === 2) {
            const [lastS2P1] = await db.query(
                'SELECT id FROM exam_sessions WHERE marker_fin = ? AND stage = 2 AND part = 1 ORDER BY id DESC LIMIT 1',
                [user.FIN]
            );

            if (lastS2P1.length === 0) {
                return response.redirect('/dashboard');
            }

            const [evals] = await db.query(
                'SELECT * FROM exam_evaluations WHERE session_id = ? ORDER BY task_order ASC',
                [lastS2P1[0].id]
            );

            let folder2 = path.join(__dirname, 'public', 'image_data', '2');
            let urlPrefix = '/public/image_data/2';
            if (fsSync.existsSync(path.join(folder2, String(user.SUBJ || '9')))) {
                folder2 = path.join(folder2, String(user.SUBJ || '9'));
                urlPrefix = `/public/image_data/2/${user.SUBJ || '9'}`;
            }

            tasks = evals.map(row => {
                const baseTask = buildTaskFromFilename(row.file_name, urlPrefix, user);
                const enc = getTaskEtalon(row.file_name, user.SUBJ || 9, row.aid, row.exam, row.question, 2);
                return {
                    ...baseTask,
                    initialScore: (row.score !== null && row.score !== undefined) ? String(row.score) : '',
                    initialComment: row.comment || '',
                    encoderNote: (enc.note !== undefined && enc.note !== null) ? enc.note : '',
                    encoderResult: (enc.result !== undefined && enc.result !== null && enc.result !== '') ? String(enc.result) : ''
                };
            });

            request.session.activeTasks = { stage: 2, part: 2, tasks };
        } else if (tasks.length === 0) {
            return response.redirect('/dashboard');
        }

        if (tasks && tasks.length > 0) {
            tasks = tasks.map(t => enrichTaskWithLatestMetadata(t, user.SUBJ, stage));
            request.session.activeTasks = { stage, part, tasks };
        }

        const allPaths = tasks.map(t => t.path);

        response.render('exam-page', {
            stage: stage,
            part: part,
            images: allPaths,
            tasks: tasks,
            user: user,
            draftData: draftData,
            lastResetTime: lastResetTime,
            examConfigVersion: globalExamConfigVersion,
            meyarImage: tasks[0] ? tasks[0].meyarImage : '/public/image_meyar/1.jpg',
            questionImage: tasks[0] ? tasks[0].questionImage : '/public/image_question/sual_Страница_1.jpg'
        });
    } catch (err) {
        console.error('Exam səhifəsi yüklənərkən xəta:', err);
        response.status(500).send('İmtahan tapşırıqları hazırlanarkən xəta baş verdi.');
    }
});

// Müəllimin hər bir tapşırıq və ya ümumi imtahan üzrə qaralamasını yadda saxlaması (Təsdiqlənməmiş)
app.post('/api/save-draft', async (request, response) => {
    const user = request.session.user;
    if (!user) {
        return response.status(401).json({ success: false, message: 'İstifadəçi sessiyası bitib.' });
    }

    try {
        const { stage, part, draftData } = request.body;
        const examStage = parseInt(stage, 10) || 1;
        const examPart = parseInt(part, 10) || 1;

        if (!draftData) {
            return response.status(400).json({ success: false, message: 'Qaralama məlumatı boşdur.' });
        }

        if (draftData.tasks && Array.isArray(draftData.tasks)) {
            draftData.tasks = draftData.tasks.map(t => enrichTaskWithLatestMetadata(t, user.SUBJ, examStage));
            if (request.session.activeTasks && request.session.activeTasks.stage === examStage && request.session.activeTasks.part === examPart) {
                request.session.activeTasks.tasks = draftData.tasks;
            }
        }

        const jsonStr = JSON.stringify(draftData);

        await db.query(`
            INSERT INTO exam_drafts (marker_fin, stage, part, draft_data)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE draft_data = VALUES(draft_data), updated_at = CURRENT_TIMESTAMP
        `, [user.FIN, examStage, examPart, jsonStr]);

        response.json({
            success: true,
            message: 'Qaralama uğurla yadda saxlanıldı.'
        });
    } catch (err) {
        console.error('Qaralama saxlanılarkən xəta:', err);
        response.status(500).json({ success: false, message: 'Məlumatı yadda saxlamaq mümkün olmadı. Zəhmət olmasa yenidən cəhd edin.' });
    }
});

// Açıq imtahanların canlı yenilənmə statusunu (yeni max_bal, şəkillər, sıfırlanma) yoxlayan endpoint
app.get('/api/exam-live-status', async (request, response) => {
    const user = request.session.user;
    if (!user) {
        return response.json({ authenticated: false });
    }

    const clientVersion = Number(request.query.version) || 0;
    const stage = parseInt(request.query.stage, 10) || 1;
    const part = parseInt(request.query.part, 10) || 1;
    const clientLoadTime = Number(request.query.loadTime) || 0;

    // 1. İmtahan sıfırlanıb-sıfırlanmadığını yoxlayırıq
    try {
        const [resets] = await db.query(
            "SELECT reset_at FROM exam_resets WHERE marker_fin = ? OR marker_fin = '__ALL__' ORDER BY reset_at DESC LIMIT 1",
            [user.FIN]
        );
        if (resets.length > 0) {
            const resetTime = new Date(resets[0].reset_at).getTime();
            if (clientLoadTime && resetTime > clientLoadTime) {
                return response.json({
                    authenticated: true,
                    wasReset: true,
                    message: 'İmtahan administrator tərəfindən sıfırlanmışdır.'
                });
            }
        }
    } catch (e) {}

    // 2. Maksimum bal, tapşırıq və ya şəkillərin yenilənməsini yoxlayırıq
    const needsRefresh = (clientVersion > 0 && globalExamConfigVersion > clientVersion);

    return response.json({
        authenticated: true,
        needsRefresh: needsRefresh,
        serverVersion: globalExamConfigVersion
    });
});

// Qiymətləndirmə nəticələrinin təsdiqlənməsi
app.post('/api/finish-exam', async (request, response) => {
    const user = request.session.user;
    if (!user) {
        return response.status(401).json({ success: false, message: 'Sistemdə qalma müddətiniz bitib. Zəhmət olmasa yenidən daxil olun.' });
    }

    try {
        const { stage, part, evaluations } = request.body;
        const examStage = parseInt(stage, 10) || 1;
        const examPart = parseInt(part, 10) || 1;

        if (!evaluations || !Array.isArray(evaluations) || evaluations.length === 0) {
            return response.status(400).json({ success: false, message: 'Qiymətləndirmə məlumatları boşdur.' });
        }

        const taskFiles = evaluations.map(e => e.fileName);

        // 1. exam_sessions cədvəlinə sessiya yazılır
        const [sessionResult] = await db.query(
            `INSERT INTO exam_sessions (marker_fin, marker_saa, stage, part, assigned_tasks, status) 
             VALUES (?, ?, ?, ?, ?, 'completed')`,
            [user.FIN, user.SAA, examStage, examPart, JSON.stringify(taskFiles)]
        );
        const sessionId = sessionResult.insertId;

        // 2. exam_evaluations cədvəlinə hər tapşırığın cavabı yazılır
        for (let i = 0; i < evaluations.length; i++) {
            const ev = evaluations[i];
            const aid = ev.aid || (ev.fileName ? ev.fileName.split('_')[0] : '');
            const enc = getTaskEtalon(ev.fileName, user.SUBJ || 9, aid, ev.exam, ev.question, examStage);
            const encResult = (enc.result !== undefined && enc.result !== '') ? formatScoreValue(enc.result) : (ev.encoderResult ? formatScoreValue(ev.encoderResult) : null);
            const encNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (ev.encoderNote || null);
            const sw = findStudentWorkByFile(ev.fileName, user.SUBJ || 9, examStage);
            const subField = (sw && sw.sub_field) ? sw.sub_field : (enc.sub_field || ev.subField || null);

            await db.query(
                `INSERT INTO exam_evaluations 
                 (session_id, marker_fin, marker_saa, stage, part, task_order, sub_field, aid, file_name, exam, question, score, comment, initial_comment, encoder_note, encoder_result)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    sessionId,
                    user.FIN,
                    user.SAA,
                    examStage,
                    examPart,
                    ev.pageNumber || (i + 1),
                    subField,
                    aid,
                    ev.fileName || '',
                    ev.exam || '',
                    ev.question || '',
                    formatScoreValue(ev.selectedOption || ''),
                    ev.textareaValue || '',
                    ev.initialComment || null,
                    encNote,
                    encResult
                ]
            );

            // Geriye uyğunluq üçün logs cədvəlinə də qeyd əlavə edilir
            try {
                const [maxLog] = await db.query('SELECT COALESCE(MAX(LOG_ID), 0) AS max_id FROM logs');
                const nextLogId = (maxLog[0].max_id || 0) + 1;
                await db.query(
                    `INSERT INTO logs (LOG_ID, MARK, COMMENT, COMMENT_IF, STATE) 
                     VALUES (?, ?, ?, ?, ?)`,
                    [
                        nextLogId,
                        parseInt(ev.selectedOption, 10) || 0,
                        (ev.textareaValue || '').substring(0, 500),
                        (ev.encoderNote || ev.initialComment || '').substring(0, 500),
                        String(examStage)
                    ]
                );
            } catch (logErr) {
                console.warn('logs cədvəlinə yazılarkən xəbərdarlıq:', logErr.message);
            }
        }

        // Təsdiqlənmiş imtahan üçün mövcud qaralamanı təmizləyirik
        try {
            await db.query('DELETE FROM exam_drafts WHERE marker_fin = ? AND stage = ? AND part = ?', [user.FIN, examStage, examPart]);
        } catch (draftCleanErr) {
            console.warn('Qaralama təmizlənərkən xəbərdarlıq:', draftCleanErr.message);
        }

        // Aktiv sessiyanı təmizləyirik
        request.session.activeTasks = null;
        request.session.currentExam = null;

        console.log(`FİN: ${user.FIN} üçün Mərhələ ${examStage}, Hissə ${examPart} uğurla tamamlandı. (${evaluations.length} tapşırıq)`);

        response.json({
            success: true,
            message: `Mərhələ ${examStage}, Hissə ${examPart} qiymətləndirməsi uğurla tamamlandı və təsdiq edildi!`
        });
    } catch (error) {
        console.error('Qiymətləndirmə saxlanılarkən xəta:', error);
        response.status(500).json({
            success: false,
            message: 'Nəticələri tamamlamaq mümkün olmadı. Zəhmət olmasa internet bağlantınızı yoxlayıb yenidən cəhd edin.'
        });
    }
});

// ==================== ADMIN PANELİ MARŞRUTLARI ====================

// Admin hüquqlarını yoxlayan middleware
function requireAdmin(request, response, next) {
    if (request.session && request.session.isAdmin) {
        return next();
    }
    response.redirect('/admin/login');
}

// Admin hüquqlarını yoxlayan API middleware (Tapşırıqların idarəsi yalnız adminlər üçündür)
function requireAdminOrTeacher(request, response, next) {
    if (request.session && request.session.isAdmin) {
        return next();
    }
    return response.status(401).json({ success: false, message: 'İcazə verilmədi. Yalnız adminlər daxil ola bilər.' });
}

// Admin giriş səhifəsi
app.get('/admin/login', (request, response) => {
    if (request.session && request.session.isAdmin) {
        return response.redirect('/admin');
    }
    response.render('admin-login', { errorMessage: null });
});

// Yalnız superadmin Aydın Qasımov (aydin.dim14) üçün icazə middleware-i
function requireSuperAdminAydin(request, response, next) {
    if (!request.session || !request.session.isAdmin) {
        if (request.session) {
            request.session.adminReturnTo = request.originalUrl || '/stats';
        }
        return response.redirect('/admin/login');
    }
    const currentUser = String(request.session.adminUser || '').trim().toLowerCase();
    if (currentUser !== 'aydin.dim14') {
        return response.status(403).send(`
            <!DOCTYPE html>
            <html lang="az">
            <head><meta charset="UTF-8"><title>İcazə Yoxdur</title></head>
            <body style="font-family: 'Segoe UI', sans-serif; background: #f1f5f9; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0;">
                <div style="background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 32px; max-width: 440px; text-align: center; box-shadow: 0 10px 25px rgba(15,23,42,0.08);">
                    <div style="font-size: 40px; margin-bottom: 10px;">🔒</div>
                    <h2 style="margin: 0 0 8px; color: #0f172a;">Giriş icazəsi yoxdur</h2>
                    <p style="color: #64748b; font-size: 14px; margin: 0 0 20px;">Bu statistika səhifəsi yalnız superadmin (Aydın Qasımov) üçün nəzərdə tutulub.</p>
                    <a href="/admin" style="display: inline-block; padding: 10px 18px; background: #1e3a8a; color: #fff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">← Admin Panelə Qayıt</a>
                </div>
            </body>
            </html>
        `);
    }
    return next();
}

// Admin giriş sorğusu
app.post('/admin/login', (request, response) => {
    const { username, password } = request.body;
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanPass = String(password || '').trim();

    let account = ADMIN_ACCOUNTS[cleanUser];
    if (!account && cleanUser === 'admin') {
        account = ADMIN_ACCOUNTS['aydin.dim14'];
    }

    if (account && (account.password === cleanPass || (cleanUser === 'admin' && cleanPass === 'dim2026'))) {
        request.session.isAdmin = true;
        request.session.adminUser = cleanUser === 'admin' ? 'aydin.dim14' : cleanUser;
        request.session.adminInfo = account;
        const returnTo = request.session.adminReturnTo;
        delete request.session.adminReturnTo;
        if (returnTo && typeof returnTo === 'string' && returnTo.startsWith('/') && !returnTo.startsWith('//')) {
            return response.redirect(returnTo);
        }
        return response.redirect('/admin');
    }
    response.render('admin-login', { errorMessage: 'İstifadəçi adı və ya şifrə yanlışdır!' });
});

// Admin çıxış
app.get('/admin/logout', (request, response) => {
    if (request.session) {
        request.session.isAdmin = false;
        request.session.adminUser = null;
        request.session.adminInfo = null;
        request.session.adminReturnTo = null;
    }
    response.redirect('/admin/login');
});

// ==================== SUPERADMİN STATİSTİKA SƏHİFƏSİ (/stats) ====================
function sanitizeExcelSheetName(rawName, usedNames) {
    let base = String(rawName || 'Admin')
        .replace(/[\\/*?:\[\]]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (!base) base = 'Admin';
    base = base.slice(0, 31);
    let candidate = base;
    let counter = 2;
    while (usedNames.has(candidate.toLowerCase())) {
        const suffix = ` (${counter})`;
        candidate = base.slice(0, 31 - suffix.length) + suffix;
        counter++;
    }
    usedNames.add(candidate.toLowerCase());
    return candidate;
}

function formatStatPercent(part, total) {
    if (!total || total <= 0) return { pctNum: 0, pctStr: '0%' };
    const pctNum = Math.round((part / total) * 1000) / 10;
    const pctStr = (Number.isInteger(pctNum) ? String(pctNum) : pctNum.toFixed(1)) + '%';
    return { pctNum, pctStr };
}

async function buildAdminStatsReport() {
    const [markersRows] = await db.query('SELECT FIN, SUBJ FROM markers14');
    const [sessionsRows] = await db.query('SELECT id, marker_fin, stage, part FROM exam_sessions WHERE status = "completed" ORDER BY id DESC');
    const [evalRows] = await db.query('SELECT session_id, admin_rating FROM exam_evaluations');

    // Hər müəllimin hər (stage, part) üzrə ən son tamamlanmış sessiyası
    const sessionMap = {};
    for (const s of sessionsRows) {
        if (!sessionMap[s.marker_fin]) sessionMap[s.marker_fin] = {};
        const key = `${s.stage}_${s.part}`;
        if (!sessionMap[s.marker_fin][key]) {
            sessionMap[s.marker_fin][key] = s.id;
        }
    }

    const evalsBySession = {};
    for (const e of evalRows) {
        if (!evalsBySession[e.session_id]) evalsBySession[e.session_id] = [];
        evalsBySession[e.session_id].push(e);
    }

    // Hər müəllim üçün iştirak (ən azı 1 tamamlanmış sessiya) və yaşıl/sarı statusu
    const teacherStatusList = markersRows.map(m => {
        const uSess = sessionMap[m.FIN] || {};
        const participated = Boolean(uSess['1_1'] || uSess['1_2'] || uSess['2_1'] || uSess['2_2']);
        if (!participated) {
            return { FIN: m.FIN, SUBJ: Number(m.SUBJ), participated: false, status: 'none' };
        }
        const summary = computeTeacherAdminRatingStatus(
            uSess['1_1'] ? (evalsBySession[uSess['1_1']] || []) : [],
            uSess['1_2'] ? (evalsBySession[uSess['1_2']] || []) : [],
            uSess['2_1'] ? (evalsBySession[uSess['2_1']] || []) : [],
            uSess['2_2'] ? (evalsBySession[uSess['2_2']] || []) : []
        );
        return { FIN: m.FIN, SUBJ: Number(m.SUBJ), participated: true, status: summary.status };
    });

    const usedSheetNames = new Set();
    const adminStats = [];

    for (const [username, info] of Object.entries(ADMIN_ACCOUNTS)) {
        const isSuperAdmin = info.allowedSubjs === null;
        const allowedSet = isSuperAdmin ? null : new Set(info.allowedSubjs.map(Number));

        const scopedParticipated = teacherStatusList.filter(t => {
            if (!t.participated) return false;
            if (isSuperAdmin) return true;
            return allowedSet.has(t.SUBJ);
        });

        const participatedCount = scopedParticipated.length;
        const greenCount = scopedParticipated.filter(t => t.status === 'green').length;
        const yellowCount = scopedParticipated.filter(t => t.status === 'yellow').length;

        const greenPctObj = formatStatPercent(greenCount, participatedCount);
        const yellowPctObj = formatStatPercent(yellowCount, participatedCount);

        const subjectsLabel = isSuperAdmin
            ? 'Bütün fənlər'
            : info.allowedSubjs.map(id => getSubjectName(id)).join(', ');

        const sheetName = sanitizeExcelSheetName(info.name, usedSheetNames);

        adminStats.push({
            username,
            name: info.name,
            role: info.role,
            isSuperAdmin,
            subjectsLabel,
            sheetName,
            participatedCount,
            greenCount,
            yellowCount,
            greenPctNum: greenPctObj.pctNum,
            yellowPctNum: yellowPctObj.pctNum,
            greenPctStr: greenPctObj.pctStr,
            yellowPctStr: yellowPctObj.pctStr,
            greenDisplay: `${greenCount} (${greenPctObj.pctStr})`,
            yellowDisplay: `${yellowCount} (${yellowPctObj.pctStr})`
        });
    }

    return adminStats;
}

app.get('/stats', requireSuperAdminAydin, async (request, response) => {
    try {
        response.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        const adminStats = await buildAdminStatsReport();
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { name: 'Aydın Qasımov' };
        const now = new Date();
        const generatedAt = now.toLocaleString('az-AZ', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });

        return response.render('stats', {
            adminName: adminInfo.name,
            adminStats,
            generatedAt
        });
    } catch (err) {
        console.error('/stats xətası:', err);
        return response.status(500).send('Statistika yüklənərkən xəta baş verdi: ' + err.message);
    }
});

app.get('/stats/export-excel', requireSuperAdminAydin, async (request, response) => {
    try {
        const adminStats = await buildAdminStatsReport();
        const wb = xlsx.utils.book_new();

        for (const st of adminStats) {
            const aoa = [
                ['Ümumi yoxlanılan müəllim sayı (faizi)', st.greenDisplay],
                ['Qismən yoxlanılan müəllim sayı (faizi)', st.yellowDisplay],
                ['Ümumi iştirak edən müəllim sayı', st.participatedCount]
            ];
            const ws = xlsx.utils.aoa_to_sheet(aoa);
            ws['!cols'] = [{ wch: 42 }, { wch: 18 }];
            xlsx.utils.book_append_sheet(wb, ws, st.sheetName);
        }

        const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
        const dateStr = new Date().toISOString().slice(0, 10);
        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.setHeader('Content-Disposition', `attachment; filename="admin_statistika_${dateStr}.xlsx"`);
        return response.send(buf);
    } catch (err) {
        console.error('/stats/export-excel xətası:', err);
        return response.status(500).send('Excel faylı yaradılarkən xəta baş verdi: ' + err.message);
    }
});

// Admin əsas paneli
app.get('/admin', requireAdmin, async (request, response) => {
    try {
        // Brauzer keshinin qarşısını alırıq ki, fənn dəyişəndə səhifə dərhal və düzgün yenilənsin
        response.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
        response.set('Pragma', 'no-cache');
        response.set('Expires', '0');

        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || {
            password: '',
            name: adminUser,
            role: 'admin',
            allowedSubjs: null
        };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        // İcazəli fənlərin siyahısı
        let adminSubjects = [];
        if (isSuperAdmin) {
            adminSubjects = ALL_SUBJECTS;
        } else {
            adminSubjects = adminInfo.allowedSubjs.map(id => ({ id: Number(id), name: getSubjectName(id) }));
        }

        // Seçilmiş fənni müəyyən edirik
        let selectedSubj = 'all';
        const querySubj = request.query.subj;

        if (isSuperAdmin) {
            if (querySubj && querySubj !== 'all' && SUBJS[Number(querySubj)]) {
                selectedSubj = Number(querySubj);
            } else {
                selectedSubj = 'all';
            }
        } else {
            // Fənn admini
            if (adminInfo.allowedSubjs.length === 1) {
                selectedSubj = adminInfo.allowedSubjs[0];
            } else {
                const parsed = Number(querySubj);
                if (querySubj && querySubj !== 'all' && adminInfo.allowedSubjs.includes(parsed)) {
                    selectedSubj = parsed;
                } else {
                    selectedSubj = 'all';
                }
            }
        }

        // Fənn filtri ilə hər yazı işinin tamamlanmış imtahanlarda neçə müəllimə getdiyini hesablayırıq
        let worksDistribution = [];
        try {
            let worksSubjFilterSql = '';
            let worksSubjFilterParams = [];
            if (selectedSubj !== 'all') {
                worksSubjFilterSql = 'WHERE w.subj = ?';
                worksSubjFilterParams.push(selectedSubj);
            } else if (!isSuperAdmin) {
                worksSubjFilterSql = 'WHERE w.subj IN (?)';
                worksSubjFilterParams.push(adminInfo.allowedSubjs);
            }

            const distSql = `
                SELECT 
                    w.id as work_id,
                    w.file_name,
                    w.subj,
                    w.exam,
                    w.task_number,
                    w.stage,
                    w.sub_field,
                    w.pupil_code,
                    w.real_score,
                    w.etalon_note,
                    w.image_path,
                    COUNT(DISTINCT e.marker_fin) as completed_teachers_count,
                    GROUP_CONCAT(DISTINCT CONCAT(e.marker_saa, ' (', e.marker_fin, ')') ORDER BY e.marker_saa SEPARATOR ' • ') as completed_teachers_names
                FROM student_works w
                LEFT JOIN (
                    SELECT e_sub.file_name, e_sub.stage, e_sub.marker_fin, e_sub.marker_saa
                    FROM exam_evaluations e_sub
                    INNER JOIN exam_sessions s_sub 
                        ON (e_sub.session_id = s_sub.id AND s_sub.status = 'completed')
                ) e ON (e.file_name = w.file_name AND e.stage = w.stage)
                ${worksSubjFilterSql}
                GROUP BY w.id, w.file_name, w.subj, w.exam, w.task_number, w.stage, w.sub_field, w.pupil_code, w.real_score, w.etalon_note, w.image_path
                ORDER BY completed_teachers_count DESC, w.stage ASC, w.exam ASC, w.task_number ASC
            `;

            const [distRows] = await db.query(distSql, worksSubjFilterParams);
            worksDistribution = distRows.map(r => ({
                ...r,
                subj_name: getSubjectName(r.subj)
            }));
        } catch (e) {
            console.error('Yazı işləri paylanma statistikasında xəta:', e);
        }

        // Fənn filtri ilə müəllimləri sorğulayırıq
        let teachers = [];
        if (selectedSubj === 'all') {
            if (isSuperAdmin) {
                const [rows] = await db.query('SELECT * FROM markers14 ORDER BY SAA ASC');
                teachers = rows;
            } else {
                const [rows] = await db.query('SELECT * FROM markers14 WHERE SUBJ IN (?) ORDER BY SAA ASC', [adminInfo.allowedSubjs]);
                teachers = rows;
            }
        } else {
            const [rows] = await db.query('SELECT * FROM markers14 WHERE SUBJ = ? ORDER BY SAA ASC', [selectedSubj]);
            teachers = rows;
        }

        const teacherMap = {};
        const allowedFinSet = new Set();
        teachers.forEach(t => {
            teacherMap[t.FIN] = t;
            allowedFinSet.add(t.FIN);
        });

        // Bütün tamamlanmış imtahan sessiyaları (seçilmiş müəllimlərə görə SQL səviyyəsində süzülür)
        let sessions = [];
        let allEvaluations = [];
        let drafts = [];
        const allowedFins = Array.from(allowedFinSet);

        if (allowedFins.length > 0) {
            if (isSuperAdmin && selectedSubj === 'all') {
                const [allSessions] = await db.query('SELECT * FROM exam_sessions WHERE status = "completed" ORDER BY id DESC');
                sessions = allSessions;
                const [allEvaluationsRaw] = await db.query('SELECT * FROM exam_evaluations ORDER BY session_id DESC, task_order ASC');
                allEvaluations = allEvaluationsRaw;
                const [allDraftsRaw] = await db.query('SELECT marker_fin, stage, part, updated_at FROM exam_drafts');
                drafts = allDraftsRaw;
            } else {
                const [allSessions] = await db.query('SELECT * FROM exam_sessions WHERE status = "completed" AND marker_fin IN (?) ORDER BY id DESC', [allowedFins]);
                sessions = allSessions;
                const [allEvaluationsRaw] = await db.query('SELECT * FROM exam_evaluations WHERE marker_fin IN (?) ORDER BY session_id DESC, task_order ASC', [allowedFins]);
                allEvaluations = allEvaluationsRaw;
                const [allDraftsRaw] = await db.query('SELECT marker_fin, stage, part, updated_at FROM exam_drafts WHERE marker_fin IN (?)', [allowedFins]);
                drafts = allDraftsRaw;
            }
        }
        const draftMap = {};
        for (const d of drafts) {
            if (!draftMap[d.marker_fin]) draftMap[d.marker_fin] = {};
            draftMap[d.marker_fin][`${d.stage}_${d.part}`] = d;
        }

        // Etalon qeydləri (encoder.xlsx)
        const encoderNotes = getEncoderNotes();

        // 1-ci Mərhələ 1-ci Hissə və 2-ci Mərhələ 1-ci Hissənin ilkin ballarını və rəylərini xəritələndiririk
        const s1p1ScoreMap = {};
        const s1p1CommentMap = {};
        const s2p1ScoreMap = {};
        const s2p1CommentMap = {};
        for (const ev of allEvaluations) {
            const key = `${ev.marker_fin}_${ev.file_name}`;
            if (ev.stage === 1 && ev.part === 1) {
                if (s1p1ScoreMap[key] === undefined) {
                    s1p1ScoreMap[key] = ev.score;
                    s1p1CommentMap[key] = ev.comment;
                }
            } else if (ev.stage === 2 && ev.part === 1) {
                if (s2p1ScoreMap[key] === undefined) {
                    s2p1ScoreMap[key] = ev.score;
                    s2p1CommentMap[key] = ev.comment;
                }
            }
        }

        // Qiymətləndirmələri sessiyalar üzrə qruplaşdırırıq və etalonla müqayisə edirik
        const evalsBySession = {};
        const changedTeachersMap = {};

        for (const ev of allEvaluations) {
            if (!evalsBySession[ev.session_id]) evalsBySession[ev.session_id] = [];

            const aid = String(ev.aid || (ev.file_name ? ev.file_name.split('_')[0] : ''));
            const teacherSubj = teacherMap[ev.marker_fin] ? teacherMap[ev.marker_fin].SUBJ : 9;
            const enc = getTaskEtalon(ev.file_name, teacherSubj, aid, ev.exam, ev.question, ev.stage);
            const rawRealScore = (enc.result !== undefined && enc.result !== '') ? String(enc.result) : (ev.encoder_result !== null && ev.encoder_result !== undefined ? String(ev.encoder_result) : '');
            const realScore = formatScoreValue(rawRealScore);
            const realNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (ev.encoder_note || '');

            const teacherScore = formatScoreValue(ev.score !== null && ev.score !== undefined ? ev.score : '');
            const isScoreMatch = (teacherScore !== '' && realScore !== '' && teacherScore === realScore);

            const mapKey = `${ev.marker_fin}_${ev.file_name}`;
            let initialScore = null;
            let initialComment = '';
            let isPart2 = false;

            if (ev.stage === 1 && ev.part === 2) {
                isPart2 = true;
                initialScore = s1p1ScoreMap[mapKey] !== undefined ? s1p1ScoreMap[mapKey] : ev.score;
                initialComment = ev.initial_comment || s1p1CommentMap[mapKey] || '';
            } else if (ev.stage === 2 && ev.part === 2) {
                isPart2 = true;
                initialScore = s2p1ScoreMap[mapKey] !== undefined ? s2p1ScoreMap[mapKey] : ev.score;
                initialComment = ev.initial_comment || s2p1CommentMap[mapKey] || '';
            } else {
                initialComment = ev.initial_comment || '';
            }

            const isScoreChanged = (isPart2 && initialScore !== null && formatScoreValue(initialScore) !== formatScoreValue(ev.score));
            const isCommentChanged = (isPart2 && initialComment && (initialComment.trim() !== (ev.comment || '').trim()));

            if (isPart2 && (isCommentChanged || isScoreChanged)) {
                changedTeachersMap[ev.marker_fin] = (changedTeachersMap[ev.marker_fin] || 0) + 1;
            }

            const t = teacherMap[ev.marker_fin] || { SAA: ev.marker_saa || ev.marker_fin, FIN: ev.marker_fin, SUBJ: 9 };
            const imgInfo = resolveTaskImages(ev.file_name, ev.stage, t.SUBJ || 9);
            const swWork = findStudentWorkByFile(ev.file_name, t.SUBJ || 9, ev.stage);
            const subField = ev.sub_field || (swWork && swWork.sub_field) || (enc && enc.sub_field) || '';
            const taskMaxScore = (swWork && swWork.max_score !== undefined && swWork.max_score !== null)
                ? Number(swWork.max_score)
                : (examTasksMap[`${t.SUBJ || 9}_${ev.exam}_${ev.question}`]?.max_score || 2);

            evalsBySession[ev.session_id].push({
                ...ev,
                sub_field: subField,
                maxScore: taskMaxScore,
                aid,
                realScore,
                realNote,
                teacherScore,
                isScoreMatch,
                initialScore,
                initialComment,
                isScoreChanged,
                isCommentChanged,
                imagePath: imgInfo.actualImagePath,
                fileExistsOnDisk: imgInfo.fileExistsOnDisk,
                meyarImage: imgInfo.meyarImage,
                questionImage: imgInfo.questionImage,
                exam: ev.exam || imgInfo.exam,
                question: ev.question || imgInfo.question
            });
        }

        // Sessiyaları müəllim üzrə xəritələndiririk (Tab 1 üçün — hər mərhələ/hissə üzrə ən son tamamlanmış sessiya)
        const sessionMap = {};
        for (const s of sessions) {
            if (!sessionMap[s.marker_fin]) sessionMap[s.marker_fin] = {};
            const spKey = `${s.stage}_${s.part}`;
            if (!sessionMap[s.marker_fin][spKey]) {
                sessionMap[s.marker_fin][spKey] = s;
            }
        }

        let s1p1Count = 0;
        let s1p2Count = 0;
        let s2p1Count = 0;
        let s2p2Count = 0;
        let totalDraftsCount = 0;

        const teacherList = teachers.map(t => {
            const userSessions = sessionMap[t.FIN] || {};
            const s1p1Sess = userSessions['1_1'];
            const s1p2Sess = userSessions['1_2'];
            const s2p1Sess = userSessions['2_1'];
            const s2p2Sess = userSessions['2_2'];

            const s1p1 = !!s1p1Sess;
            const s1p2 = !!s1p2Sess;
            const s2p1 = !!s2p1Sess;
            const s2p2 = !!s2p2Sess;

            if (s1p1) s1p1Count++;
            if (s1p2) s1p2Count++;
            if (s2p1) s2p1Count++;
            if (s2p2) s2p2Count++;

            const changedCount = changedTeachersMap[t.FIN] || 0;

            const userDrafts = draftMap[t.FIN] || {};
            const draft_s1p1 = !!userDrafts['1_1'];
            const draft_s1p2 = !!userDrafts['1_2'];
            const draft_s2p1 = !!userDrafts['2_1'];
            const draft_s2p2 = !!userDrafts['2_2'];
            const hasDraft = draft_s1p1 || draft_s1p2 || draft_s2p1 || draft_s2p2;
            if (hasDraft) totalDraftsCount++;

            const ratingSummary = computeTeacherAdminRatingStatus(
                s1p1Sess ? (evalsBySession[s1p1Sess.id] || []) : [],
                s1p2Sess ? (evalsBySession[s1p2Sess.id] || []) : [],
                s2p1Sess ? (evalsBySession[s2p1Sess.id] || []) : [],
                s2p2Sess ? (evalsBySession[s2p2Sess.id] || []) : []
            );

            return {
                FIN: t.FIN,
                SAA: t.SAA,
                SUBJ: t.SUBJ,
                SUBJ_NAME: getSubjectName(t.SUBJ),
                s1p1,
                s1p2,
                s2p1,
                s2p2,
                hasChangesInPart2: changedCount > 0,
                changedCount,
                hasDraft,
                draft_s1p1,
                draft_s1p2,
                draft_s2p1,
                draft_s2p2,
                adminRatingStatus: ratingSummary.status,
                adminRatingSummary: ratingSummary,
                is_admin_saved: ratingSummary.status === 'green',
                hasAdminRating: ratingSummary.status !== 'none'
            };
        });

        // Tab 2: Cavablar və Etalon Nəticələri Cədvəli üçün məlumatlar
        const answersSessions = [];
        for (const s of sessions) {
            const t = teacherMap[s.marker_fin] || { SAA: s.marker_saa || s.marker_fin, FIN: s.marker_fin, SUBJ: 9 };
            const sEvals = evalsBySession[s.id] || [];
            const totalTasks = sEvals.length;
            const correctCount = sEvals.filter(e => e.isScoreMatch).length;
            const changedReviewsCount = sEvals.filter(e => e.isCommentChanged).length;
            const changedScoresCount = sEvals.filter(e => e.isScoreChanged).length;
            const accuracyPct = totalTasks > 0 ? Math.round((correctCount / totalTasks) * 100) : 0;

            const tamCount = sEvals.filter(e => e.admin_rating === 'Tam').length;
            const qismenCount = sEvals.filter(e => e.admin_rating === 'Qismən').length;
            const sehvCount = sEvals.filter(e => e.admin_rating === 'Səhv').length;

            let stageLabel = '';
            if (s.stage === 1 && s.part === 1) stageLabel = 'Mərhələ 1, Hissə 1 (İlkin)';
            else if (s.stage === 1 && s.part === 2) stageLabel = 'Mərhələ 1, Hissə 2 (Müqayisə)';
            else if (s.stage === 2 && s.part === 1) stageLabel = `Mərhələ 2, Hissə 1 (Kütləvi - ${sEvals.length} sual)`;
            else if (s.stage === 2 && s.part === 2) stageLabel = `Mərhələ 2, Hissə 2 (Təkrar Yoxlama - ${sEvals.length} sual)`;
            else stageLabel = `Mərhələ ${s.stage}, Hissə ${s.part}`;

            answersSessions.push({
                sessionId: s.id,
                fin: s.marker_fin,
                saa: t.SAA,
                subj: t.SUBJ,
                subjName: getSubjectName(t.SUBJ),
                stage: s.stage,
                part: s.part,
                stageLabel,
                createdAt: s.created_at,
                totalTasks,
                correctCount,
                ratioStr: `${correctCount} / ${totalTasks}`,
                accuracyPct,
                changedReviewsCount,
                changedScoresCount,
                hasChanges: (changedReviewsCount > 0 || changedScoresCount > 0),
                tamCount,
                qismenCount,
                sehvCount,
                evaluations: sEvals
            });
        }

        response.render('admin-dashboard', {
            adminUser,
            adminName: adminInfo.name,
            isSuperAdmin,
            adminSubjects,
            allSubjectsList: ALL_SUBJECTS,
            selectedSubj,
            totalTeachers: teachers.length,
            s1p1Count,
            s1p2Count,
            s2p1Count,
            s2p2Count,
            totalDraftsCount,
            changedReviewsCount: Object.keys(changedTeachersMap).length,
            teachers: teacherList,
            answersSessions: answersSessions,
            worksDistribution: worksDistribution
        });
    } catch (err) {
        console.error('Admin paneli yüklənərkən xəta:', err);
        response.status(500).send('Admin paneli xətası: ' + err.message);
    }
});

// Admin Excel İxracı (Ballar və Cavablar Cədvəlinin Excel Faylına Yadda Saxlanması)
app.get('/admin/export-excel', requireAdmin, async (request, response) => {
    try {
        const { stage: filterStage, onlyChanged, subj: querySubj } = request.query;

        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        let selectedSubj = 'all';
        if (isSuperAdmin) {
            if (querySubj && querySubj !== 'all' && SUBJS[Number(querySubj)]) {
                selectedSubj = Number(querySubj);
            } else {
                selectedSubj = 'all';
            }
        } else {
            if (adminInfo.allowedSubjs.length === 1) {
                selectedSubj = adminInfo.allowedSubjs[0];
            } else {
                const parsed = Number(querySubj);
                if (querySubj && querySubj !== 'all' && adminInfo.allowedSubjs.includes(parsed)) {
                    selectedSubj = parsed;
                } else {
                    selectedSubj = 'all';
                }
            }
        }

        let teachers = [];
        if (selectedSubj === 'all') {
            if (isSuperAdmin) {
                const [rows] = await db.query('SELECT * FROM markers14 ORDER BY SAA ASC');
                teachers = rows;
            } else {
                const [rows] = await db.query('SELECT * FROM markers14 WHERE SUBJ IN (?) ORDER BY SAA ASC', [adminInfo.allowedSubjs]);
                teachers = rows;
            }
        } else {
            const [rows] = await db.query('SELECT * FROM markers14 WHERE SUBJ = ? ORDER BY SAA ASC', [selectedSubj]);
            teachers = rows;
        }

        const teacherMap = {};
        const allowedFinSet = new Set();
        teachers.forEach(t => {
            teacherMap[t.FIN] = t;
            allowedFinSet.add(t.FIN);
        });

        // Tamamlanmış sessiyalar (seçilmiş müəllimlərə görə süzülür)
        const [allSessions] = await db.query('SELECT * FROM exam_sessions WHERE status = "completed" ORDER BY id DESC');
        const sessions = allSessions.filter(s => allowedFinSet.has(s.marker_fin));

        // Qiymətləndirmələr (seçilmiş müəllimlərə görə süzülür)
        const [allEvalsRaw] = await db.query('SELECT * FROM exam_evaluations ORDER BY session_id DESC, task_order ASC');
        const allEvaluations = allEvalsRaw.filter(e => allowedFinSet.has(e.marker_fin));

        // Qaralamalar (seçilmiş müəllimlərə görə süzülür)
        const [allDraftsRaw] = await db.query('SELECT marker_fin, stage, part, updated_at FROM exam_drafts');
        const drafts = allDraftsRaw.filter(d => allowedFinSet.has(d.marker_fin));
        const draftMap = {};
        for (const d of drafts) {
            if (!draftMap[d.marker_fin]) draftMap[d.marker_fin] = {};
            draftMap[d.marker_fin][`${d.stage}_${d.part}`] = d;
        }

        const encoderNotes = getEncoderNotes();

        // 1-ci Mərhələ 1-ci Hissə və 2-ci Mərhələ 1-ci Hissənin ilkin ballarını və rəylərini xəritələndiririk
        const s1p1ScoreMap = {};
        const s1p1CommentMap = {};
        const s2p1ScoreMap = {};
        const s2p1CommentMap = {};
        for (const ev of allEvaluations) {
            const key = `${ev.marker_fin}_${ev.file_name}`;
            if (ev.stage === 1 && ev.part === 1) {
                if (s1p1ScoreMap[key] === undefined) {
                    s1p1ScoreMap[key] = ev.score;
                    s1p1CommentMap[key] = ev.comment;
                }
            } else if (ev.stage === 2 && ev.part === 1) {
                if (s2p1ScoreMap[key] === undefined) {
                    s2p1ScoreMap[key] = ev.score;
                    s2p1CommentMap[key] = ev.comment;
                }
            }
        }

        const evalsBySession = {};
        const changedTeachersMap = {};

        for (const ev of allEvaluations) {
            if (!evalsBySession[ev.session_id]) evalsBySession[ev.session_id] = [];

            const aid = String(ev.aid || (ev.file_name ? ev.file_name.split('_')[0] : ''));
            const teacherSubj = teacherMap[ev.marker_fin] ? teacherMap[ev.marker_fin].SUBJ : 9;
            const enc = getTaskEtalon(ev.file_name, teacherSubj, aid, ev.exam, ev.question, ev.stage);
            const rawRealScore = (enc.result !== undefined && enc.result !== '') ? String(enc.result) : (ev.encoder_result !== null && ev.encoder_result !== undefined ? String(ev.encoder_result) : '');
            const realScore = formatScoreValue(rawRealScore);
            const realNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (ev.encoder_note || '');

            const teacherScore = formatScoreValue(ev.score !== null && ev.score !== undefined ? ev.score : '');
            const isScoreMatch = (teacherScore !== '' && realScore !== '' && teacherScore === realScore);

            const mapKey = `${ev.marker_fin}_${ev.file_name}`;
            let initialScore = null;
            let initialComment = '';
            let isPart2 = false;

            if (ev.stage === 1 && ev.part === 2) {
                isPart2 = true;
                initialScore = s1p1ScoreMap[mapKey] !== undefined ? s1p1ScoreMap[mapKey] : ev.score;
                initialComment = ev.initial_comment || s1p1CommentMap[mapKey] || '';
            } else if (ev.stage === 2 && ev.part === 2) {
                isPart2 = true;
                initialScore = s2p1ScoreMap[mapKey] !== undefined ? s2p1ScoreMap[mapKey] : ev.score;
                initialComment = ev.initial_comment || s2p1CommentMap[mapKey] || '';
            } else {
                initialComment = ev.initial_comment || '';
            }

            const isScoreChanged = (isPart2 && initialScore !== null && formatScoreValue(initialScore) !== formatScoreValue(ev.score));
            const isCommentChanged = (isPart2 && initialComment && (initialComment.trim() !== (ev.comment || '').trim()));

            if (isPart2 && (isCommentChanged || isScoreChanged)) {
                changedTeachersMap[ev.marker_fin] = (changedTeachersMap[ev.marker_fin] || 0) + 1;
            }

            evalsBySession[ev.session_id].push({
                ...ev,
                sub_field: ev.sub_field || (findStudentWorkByFile(ev.file_name, teacherSubj, ev.stage)?.sub_field) || '',
                aid,
                realScore,
                realNote,
                teacherScore,
                isScoreMatch,
                initialScore,
                initialComment,
                isScoreChanged,
                isCommentChanged
            });
        }

        // 1. Sheet: Sessiyalar və Qiymətləndirmə İcmalı
        const summaryRows = [];
        // 2. Sheet: Detallı Bütün Suallar və Rəylər
        const detailRows = [];

        for (const s of sessions) {
            const t = teacherMap[s.marker_fin] || { SAA: s.marker_saa || s.marker_fin, FIN: s.marker_fin, SUBJ: 9 };
            const sEvals = evalsBySession[s.id] || [];
            const totalTasks = sEvals.length;
            const correctCount = sEvals.filter(e => e.isScoreMatch).length;
            const wrongCount = totalTasks - correctCount;
            const changedReviewsCount = sEvals.filter(e => e.isCommentChanged).length;
            const changedScoresCount = sEvals.filter(e => e.isScoreChanged).length;
            const accuracyPct = totalTasks > 0 ? Math.round((correctCount / totalTasks) * 100) : 0;

            const tamCount = sEvals.filter(e => e.admin_rating === 'Tam').length;
            const qismenCount = sEvals.filter(e => e.admin_rating === 'Qismən').length;
            const sehvCount = sEvals.filter(e => e.admin_rating === 'Səhv').length;

            const stageKey = `${s.stage}_${s.part}`;
            if (filterStage && filterStage !== 'all' && stageKey !== filterStage) continue;
            if (onlyChanged === '1' && changedReviewsCount === 0 && changedScoresCount === 0) continue;

            let stageLabel = '';
            if (s.stage === 1 && s.part === 1) stageLabel = 'Mərhələ 1, Hissə 1 (İlkin)';
            else if (s.stage === 1 && s.part === 2) stageLabel = 'Mərhələ 1, Hissə 2 (Müqayisə)';
            else if (s.stage === 2 && s.part === 1) stageLabel = `Mərhələ 2, Hissə 1 (Kütləvi - ${(evalsBySession[s.id] || []).length} sual)`;
            else if (s.stage === 2 && s.part === 2) stageLabel = `Mərhələ 2, Hissə 2 (Təkrar Yoxlama - ${(evalsBySession[s.id] || []).length} sual)`;
            else stageLabel = `Mərhələ ${s.stage}, Hissə ${s.part}`;

            const createdStr = s.created_at ? new Date(s.created_at).toISOString().replace('T', ' ').substring(0, 19) : '';

            summaryRows.push({
                'Sessiya №': s.id,
                'Müəllimin FİN-i': s.marker_fin,
                'Müəllimin S.A.A.': t.SAA,
                'Fənn': getSubjectName(t.SUBJ),
                'Mərhələ': s.stage,
                'Hissə': s.part,
                'Mərhələ Təsviri': stageLabel,
                'Qiymətləndirmə (Doğru/Cəmi)': `${correctCount} / ${totalTasks}`,
                'Dəqiqlik Faizi (%)': `${accuracyPct}%`,
                'Cəmi Sual': totalTasks,
                'Doğru Cavab': correctCount,
                'Fərqli Cavab': wrongCount,
                'Admin Qiymətləndirməsi (Tam)': tamCount,
                'Admin Qiymətləndirməsi (Qismən)': qismenCount,
                'Admin Qiymətləndirməsi (Səhv)': sehvCount,
                '2-ci Hissədə Rəy Dəyişib': changedReviewsCount > 0 ? `${changedReviewsCount} rəy` : (s.part === 2 ? 'Dəyişməyib' : '-'),
                '2-ci Hissədə Bal Dəyişib': changedScoresCount > 0 ? `${changedScoresCount} bal` : (s.part === 2 ? 'Dəyişməyib' : '-'),
                'Tamamlanma Tarixi': createdStr
            });

            for (const e of sEvals) {
                detailRows.push({
                    'Sessiya №': s.id,
                    'Müəllimin FİN-i': s.marker_fin,
                    'Müəllimin S.A.A.': t.SAA,
                    'Mərhələ / Hissə': stageLabel,
                    'Sual №': e.task_order,
                    'Bölmə / Sahə': e.sub_field || (findStudentWorkByFile(e.file_name, t.SUBJ || 9, s.stage)?.sub_field) || '',
                    'Yazı İşi (Fayl)': e.file_name,
                    'AID': e.aid,
                    'İmtahan №': e.exam || '',
                    'Sual İndeksi': e.question || '',
                    'Daxil Edilən Bal (Marker)': e.teacherScore,
                    'Excel Əsl Balı (encoder.xlsx)': e.realScore,
                    'Bal Uyğunluğu': e.isScoreMatch ? 'Doğru (Eynidir)' : 'Fərqlidir',
                    'Admin Qiymətləndirməsi (Tam/Qismən/Səhv)': e.admin_rating || 'Qiymətləndirilməyib',
                    'Admin İzahatı / Səbəbi': e.admin_note || '',
                    'Müəllim Rəyi': e.comment || '',
                    '1-ci Hissədəki İlkin Rəy': s.part === 2 ? (e.initialComment || '') : '',
                    '2-ci Hissədə Rəy Dəyişib?': s.part === 2 ? (e.isCommentChanged ? 'Bəli' : 'Xeyr') : '-',
                    '1-ci Hissədəki İlkin Bal': s.part === 2 ? (e.initialScore !== null ? e.initialScore : '') : '',
                    '2-ci Hissədə Bal Dəyişib?': s.part === 2 ? (e.isScoreChanged ? 'Bəli' : 'Xeyr') : '-',
                    'Excel Etalon Rəy (encoder.xlsx)': e.realNote || '',
                    'Tarix': createdStr
                });
            }
        }

        // 3. Sheet: Müəllimlərin Ümumi İmtahan Statusu (hər mərhələ/hissə üzrə ən son tamamlanmış sessiya)
        const sessionMap = {};
        for (const s of sessions) {
            if (!sessionMap[s.marker_fin]) sessionMap[s.marker_fin] = {};
            const spKey = `${s.stage}_${s.part}`;
            if (!sessionMap[s.marker_fin][spKey]) {
                sessionMap[s.marker_fin][spKey] = s;
            }
        }

        // 4. və 5. Sheet üçün Admin Statistikası və Marker Statistikası hesablaması (seçilmiş fənn / admin üzrə)
        let statParticipatedCount = 0;
        let statGreenTeachersCount = 0;
        let statYellowTeachersCount = 0;
        let statTotalTam = 0;
        let statTotalQismen = 0;
        let statTotalSehv = 0;
        let statTotalEmpty = 0;
        let statTotalTasks = 0;
        const markerStatsParticipated = [];
        const markerStatsNotParticipated = [];

        for (const t of teachers) {
            const uSess = sessionMap[t.FIN] || {};
            const s1p1Sess = uSess['1_1'];
            const s1p2Sess = uSess['1_2'];
            const s2p1Sess = uSess['2_1'];
            const s2p2Sess = uSess['2_2'];

            const participated = Boolean(s1p1Sess || s1p2Sess || s2p1Sess || s2p2Sess);
            if (!participated) {
                markerStatsNotParticipated.push({
                    'Müəllimin FİN-i': t.FIN,
                    'Müəllimin S.A.A.': t.SAA,
                    'Fənn': getSubjectName(t.SUBJ),
                    'Cəmi Tapşırıq': 0,
                    'Tam': 0,
                    'Tam (%)': '0%',
                    'Qismən': 0,
                    'Qismən (%)': '0%',
                    'Səhv': 0,
                    'Səhv (%)': '0%',
                    'Boş (Qiymətləndirilməyib)': 0,
                    'Qiymətləndirmə Statusu': 'İştirak etməyib'
                });
                continue;
            }
            statParticipatedCount++;

            const e11 = s1p1Sess ? (evalsBySession[s1p1Sess.id] || []) : [];
            const e12 = s1p2Sess ? (evalsBySession[s1p2Sess.id] || []) : [];
            const e21 = s2p1Sess ? (evalsBySession[s2p1Sess.id] || []) : [];
            const e22 = s2p2Sess ? (evalsBySession[s2p2Sess.id] || []) : [];

            const ratingSummary = computeTeacherAdminRatingStatus(e11, e12, e21, e22);
            if (ratingSummary.status === 'green') statGreenTeachersCount++;
            else if (ratingSummary.status === 'yellow') statYellowTeachersCount++;

            // Hər mərhələdə 1-ci və 2-ci hissə eyni tapşırıqlar olduğu üçün 2-ci hissə varsa onu, yoxdursa 1-ci hissəni götürürük (təkrar sayılmasın: məs. İngilis dili 5+10=15)
            const stage1Evals = e12.length > 0 ? e12 : e11;
            const stage2Evals = e22.length > 0 ? e22 : e21;
            const latestEvals = [...stage1Evals, ...stage2Evals];
            let mTam = 0;
            let mQismen = 0;
            let mSehv = 0;
            for (const ev of latestEvals) {
                const r = ev.admin_rating ? String(ev.admin_rating).trim() : '';
                if (r === 'Tam') mTam++;
                else if (r === 'Qismən') mQismen++;
                else if (r === 'Səhv') mSehv++;
            }
            const mTotal = latestEvals.length;
            const mRatedTotal = mTam + mQismen + mSehv;
            const mEmpty = mTotal - mRatedTotal;

            statTotalTasks += mTotal;
            statTotalTam += mTam;
            statTotalQismen += mQismen;
            statTotalSehv += mSehv;
            statTotalEmpty += mEmpty;

            let statusText = 'Qiymətləndirilməyib';
            if (ratingSummary.status === 'green') statusText = 'Tam qiymətləndirilib (Yaşıl)';
            else if (ratingSummary.status === 'yellow') statusText = 'Qismən qiymətləndirilib (Sarı)';

            markerStatsParticipated.push({
                'Müəllimin FİN-i': t.FIN,
                'Müəllimin S.A.A.': t.SAA,
                'Fənn': getSubjectName(t.SUBJ),
                'Cəmi Tapşırıq': mTotal,
                'Tam': mTam,
                'Tam (%)': formatStatPercent(mTam, mRatedTotal).pctStr,
                'Qismən': mQismen,
                'Qismən (%)': formatStatPercent(mQismen, mRatedTotal).pctStr,
                'Səhv': mSehv,
                'Səhv (%)': formatStatPercent(mSehv, mRatedTotal).pctStr,
                'Boş (Qiymətləndirilməyib)': mEmpty,
                'Qiymətləndirmə Statusu': statusText
            });
        }

        const statTotalRated = statTotalTam + statTotalQismen + statTotalSehv;
        const statTamPct = formatStatPercent(statTotalTam, statTotalRated).pctStr;
        const statQismenPct = formatStatPercent(statTotalQismen, statTotalRated).pctStr;
        const statSehvPct = formatStatPercent(statTotalSehv, statTotalRated).pctStr;

        const markerStatsRows = [...markerStatsParticipated, ...markerStatsNotParticipated];
        markerStatsRows.push({
            'Müəllimin FİN-i': 'CƏMİ',
            'Müəllimin S.A.A.': `İştirak edən: ${statParticipatedCount} / Cəmi: ${teachers.length}`,
            'Fənn': selectedSubj !== 'all' ? getSubjectName(selectedSubj) : 'Hamısı',
            'Cəmi Tapşırıq': statTotalTasks,
            'Tam': statTotalTam,
            'Tam (%)': statTamPct,
            'Qismən': statTotalQismen,
            'Qismən (%)': statQismenPct,
            'Səhv': statTotalSehv,
            'Səhv (%)': statSehvPct,
            'Boş (Qiymətləndirilməyib)': statTotalEmpty,
            'Qiymətləndirmə Statusu': `Yaşıl: ${statGreenTeachersCount} | Sarı: ${statYellowTeachersCount}`
        });

        const statGreenPct = formatStatPercent(statGreenTeachersCount, statParticipatedCount).pctStr;
        const statYellowPct = formatStatPercent(statYellowTeachersCount, statParticipatedCount).pctStr;
        const selectedSubjLabel = selectedSubj !== 'all'
            ? getSubjectName(selectedSubj)
            : (isSuperAdmin
                ? 'Bütün Fənlər'
                : `Bütün Fənlərim (${(adminInfo.allowedSubjs || []).map(id => getSubjectName(id)).join(', ')})`);

        const teacherStatusRows = teachers.map(t => {
            const userSessions = sessionMap[t.FIN] || {};
            const s1p1 = !!userSessions['1_1'];
            const s1p2 = !!userSessions['1_2'];
            const s2p1 = !!userSessions['2_1'];
            const s2p2 = !!userSessions['2_2'];

            const userDrafts = draftMap[t.FIN] || {};
            const draft_s1p1 = !!userDrafts['1_1'];
            const draft_s1p2 = !!userDrafts['1_2'];
            const draft_s2p1 = !!userDrafts['2_1'];
            const draft_s2p2 = !!userDrafts['2_2'];

            const changedCount = changedTeachersMap[t.FIN] || 0;

            const formatStatus = (done, draft) => done ? 'Tamamlandı' : (draft ? 'Qaralama var' : 'Gözləyir');

            return {
                'Müəllimin FİN-i': t.FIN,
                'Müəllimin S.A.A.': t.SAA,
                'Fənn': getSubjectName(t.SUBJ),
                'Mərhələ 1 (Hissə 1)': formatStatus(s1p1, draft_s1p1),
                'Mərhələ 1 (Hissə 2)': formatStatus(s1p2, draft_s1p2),
                'Mərhələ 2 (Hissə 1)': formatStatus(s2p1, draft_s2p1),
                'Mərhələ 2 (Hissə 2)': formatStatus(s2p2, draft_s2p2),
                '2-ci Hissələrdə Dəyişən Sual Sayı': changedCount
            };
        });

        const wb = xlsx.utils.book_new();

        const wsSummary = xlsx.utils.json_to_sheet(summaryRows.length > 0 ? summaryRows : [{ 'Məlumat': 'Tamamlanmış sessiya tapılmadı' }]);
        wsSummary['!cols'] = [
            { wch: 10 }, { wch: 16 }, { wch: 30 }, { wch: 14 }, { wch: 8 }, { wch: 8 },
            { wch: 28 }, { wch: 26 }, { wch: 16 }, { wch: 10 }, { wch: 12 }, { wch: 12 },
            { wch: 24 }, { wch: 26 }, { wch: 24 },
            { wch: 22 }, { wch: 22 }, { wch: 20 }
        ];
        xlsx.utils.book_append_sheet(wb, wsSummary, 'İcmal və Ballar');

        const wsDetails = xlsx.utils.json_to_sheet(detailRows.length > 0 ? detailRows : [{ 'Məlumat': 'Tapşırıq tapılmadı' }]);
        wsDetails['!cols'] = [
            { wch: 10 }, { wch: 16 }, { wch: 30 }, { wch: 26 }, { wch: 8 }, { wch: 24 },
            { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 22 }, { wch: 24 }, { wch: 16 },
            { wch: 32 },
            { wch: 45 }, { wch: 45 }, { wch: 22 }, { wch: 22 }, { wch: 22 }, { wch: 50 },
            { wch: 20 }
        ];
        xlsx.utils.book_append_sheet(wb, wsDetails, 'Detallı Tapşırıqlar');

        const wsTeachers = xlsx.utils.json_to_sheet(teacherStatusRows);
        wsTeachers['!cols'] = [
            { wch: 16 }, { wch: 30 }, { wch: 14 }, { wch: 22 }, { wch: 32 }, { wch: 22 }, { wch: 28 }
        ];
        xlsx.utils.book_append_sheet(wb, wsTeachers, 'Müəllimlərin Statusu');

        // 4. Sheet: Admin Qiymətləndirmə Statistikası (adminin özünə və seçilmiş fənnə uyğun)
        const adminStatDateStr = new Date().toISOString().substring(0, 10);
        const adminStatsAoa = [
            ['Göstərici', 'Dəyər'],
            ['Admin', adminInfo.name || adminUser],
            ['Seçilmiş Fənn', selectedSubjLabel],
            ['Tarix', adminStatDateStr],
            ['', ''],
            ['Tam qiymət sayı (faizi)', `${statTotalTam} (${statTamPct})`],
            ['Qismən qiymət sayı (faizi)', `${statTotalQismen} (${statQismenPct})`],
            ['Səhv (Natamam) qiymət sayı (faizi)', `${statTotalSehv} (${statSehvPct})`],
            ['Ümumi qiymətləndirilmiş müəllim sayı (faizi)', `${statGreenTeachersCount} (${statGreenPct})`],
            ['Qismən qiymətləndirilmiş müəllim sayı (faizi)', `${statYellowTeachersCount} (${statYellowPct})`],
            ['Ümumi iştirak etmiş müəllim sayı', statParticipatedCount]
        ];
        const wsAdminStats = xlsx.utils.aoa_to_sheet(adminStatsAoa);
        wsAdminStats['!cols'] = [{ wch: 46 }, { wch: 34 }];
        xlsx.utils.book_append_sheet(wb, wsAdminStats, 'Admin Statistikası');

        // 5. Sheet: Marker Statistikası (hər marker üzrə Tam / Qismən / Səhv / Boş sayı və faizləri)
        const wsMarkerStats = xlsx.utils.json_to_sheet(markerStatsRows);
        wsMarkerStats['!cols'] = [
            { wch: 16 }, { wch: 34 }, { wch: 24 }, { wch: 15 },
            { wch: 10 }, { wch: 11 }, { wch: 12 }, { wch: 13 }, { wch: 10 }, { wch: 11 },
            { wch: 26 }, { wch: 30 }
        ];
        xlsx.utils.book_append_sheet(wb, wsMarkerStats, 'Marker Statistikası');

        const buf = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

        const dateStr = new Date().toISOString().substring(0, 10);
        const rawSubjName = selectedSubj !== 'all' ? getSubjectName(selectedSubj) : '';
        const asciiSubjTag = rawSubjName
            ? '_' + rawSubjName
                .replace(/[Əə]/g, 'e').replace(/[Öö]/g, 'o').replace(/[Üü]/g, 'u')
                .replace(/[Ğğ]/g, 'g').replace(/[Şş]/g, 's').replace(/[Çç]/g, 'c')
                .replace(/[İIı]/g, 'i')
                .replace(/[^a-zA-Z0-9_-]+/g, '_')
                .replace(/^_+|_+$/g, '')
            : '';
        const utf8SubjTag = rawSubjName ? `_${rawSubjName.replace(/[\\/:*?"<>|]+/g, '_')}` : '';
        const asciiFilename = `dim_marker_ballar${asciiSubjTag}_${dateStr}.xlsx`;
        const utf8Filename = `dim_marker_ballar${utf8SubjTag}_${dateStr}.xlsx`;
        response.setHeader('Content-Disposition', `attachment; filename="${asciiFilename}"; filename*=UTF-8''${encodeURIComponent(utf8Filename)}`);
        response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        response.send(buf);

    } catch (err) {
        console.error('Excel ixrac xətası:', err);
        response.status(500).send('Excel faylı yaradılarkən xəta baş verdi: ' + err.message);
    }
});

// Müəllimin detallı nəticələri (JSON API)
app.get('/admin/teacher/:fin', requireAdmin, async (request, response) => {
    try {
        const fin = request.params.fin;
        const [teachers] = await db.query('SELECT * FROM markers14 WHERE fin = ?', [fin]);
        if (teachers.length === 0) {
            return response.status(404).json({ success: false, message: 'Müəllim tapılmadı.' });
        }
        const teacher = teachers[0];
        teacher.SUBJ_NAME = getSubjectName(teacher.SUBJ);

        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        if (adminInfo.allowedSubjs !== null && !adminInfo.allowedSubjs.includes(teacher.SUBJ)) {
            return response.status(403).json({ success: false, message: 'Bu fənnin markerinə baxmaq hüququnuz yoxdur.' });
        }

        // Hər mərhələ və hissə üçün ən son tamamlanmış sessiyanın tapşırıqlarını gətiririk (təkrarlanmanın qarşısını alır)
        async function getLatestEvaluations(stage, part) {
            const [lastSession] = await db.query(
                'SELECT id FROM exam_sessions WHERE marker_fin = ? AND stage = ? AND part = ? AND status = "completed" ORDER BY id DESC LIMIT 1',
                [fin, stage, part]
            );
            if (lastSession.length === 0) return [];
            const [rows] = await db.query(
                'SELECT * FROM exam_evaluations WHERE session_id = ? ORDER BY task_order ASC',
                [lastSession[0].id]
            );
            return rows;
        }

        const s1p1Raw = await getLatestEvaluations(1, 1);
        const s1p2Raw = await getLatestEvaluations(1, 2);
        const s2p1Raw = await getLatestEvaluations(2, 1);
        const s2p2Raw = await getLatestEvaluations(2, 2);

        const encoderNotes = getEncoderNotes();

        const s1p1Map = {};
        const s1p1 = s1p1Raw.map(e => {
            s1p1Map[e.file_name] = e.score;
            const aid = String(e.aid || (e.file_name ? e.file_name.split('_')[0] : ''));
            const enc = getTaskEtalon(e.file_name, teacher.SUBJ || 9, aid, e.exam, e.question, 1);
            const realScore = formatScoreValue((enc.result !== undefined && enc.result !== '') ? enc.result : (e.encoder_result || ''));
            const realNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (e.encoder_note || '');
            const teacherScore = formatScoreValue(e.score || '');
            const isScoreMatch = (teacherScore !== '' && realScore !== '' && teacherScore === realScore);
            const imgInfo = resolveTaskImages(e.file_name, 1, teacher.SUBJ || 9);
            const swWork = findStudentWorkByFile(e.file_name, teacher.SUBJ || 9, 1);
            const taskMaxScore = (swWork && swWork.max_score !== undefined && swWork.max_score !== null)
                ? Number(swWork.max_score)
                : (examTasksMap[`${teacher.SUBJ || 9}_${e.exam}_${e.question}`]?.max_score || 2);
            return {
                ...e,
                sub_field: e.sub_field || (swWork && swWork.sub_field) || (enc && enc.sub_field) || '',
                maxScore: taskMaxScore,
                aid,
                realScore,
                realNote,
                teacherScore,
                isScoreMatch,
                imagePath: imgInfo.actualImagePath,
                fileExistsOnDisk: imgInfo.fileExistsOnDisk,
                meyarImage: imgInfo.meyarImage,
                questionImage: imgInfo.questionImage,
                exam: e.exam || imgInfo.exam,
                question: e.question || imgInfo.question
            };
        });

        let hasChanges = false;
        const s1p2 = s1p2Raw.map(e => {
            const aid = String(e.aid || (e.file_name ? e.file_name.split('_')[0] : ''));
            const enc = getTaskEtalon(e.file_name, teacher.SUBJ || 9, aid, e.exam, e.question, 1);
            const realScore = formatScoreValue((enc.result !== undefined && enc.result !== '') ? enc.result : (e.encoder_result || ''));
            const realNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (e.encoder_note || '');
            const teacherScore = formatScoreValue(e.score || '');
            const isScoreMatch = (teacherScore !== '' && realScore !== '' && teacherScore === realScore);

            const initialScore = s1p1Map[e.file_name] !== undefined ? s1p1Map[e.file_name] : e.score;
            const commentChanged = e.initial_comment && (e.initial_comment.trim() !== (e.comment || '').trim());
            const scoreChanged = formatScoreValue(initialScore) !== formatScoreValue(e.score);
            if (commentChanged || scoreChanged) hasChanges = true;
            const imgInfo = resolveTaskImages(e.file_name, 1, teacher.SUBJ || 9);
            const swWork = findStudentWorkByFile(e.file_name, teacher.SUBJ || 9, 1);
            const taskMaxScore = (swWork && swWork.max_score !== undefined && swWork.max_score !== null)
                ? Number(swWork.max_score)
                : (examTasksMap[`${teacher.SUBJ || 9}_${e.exam}_${e.question}`]?.max_score || 2);
            return {
                ...e,
                sub_field: e.sub_field || (swWork && swWork.sub_field) || (enc && enc.sub_field) || '',
                maxScore: taskMaxScore,
                aid,
                realScore,
                realNote,
                teacherScore,
                isScoreMatch,
                initial_score: initialScore,
                is_comment_changed: commentChanged,
                is_score_changed: scoreChanged,
                imagePath: imgInfo.actualImagePath,
                fileExistsOnDisk: imgInfo.fileExistsOnDisk,
                meyarImage: imgInfo.meyarImage,
                questionImage: imgInfo.questionImage,
                exam: e.exam || imgInfo.exam,
                question: e.question || imgInfo.question
            };
        });

        const s2p1Map = {};
        const s2p1 = s2p1Raw.map(e => {
            s2p1Map[e.file_name] = e.score;
            const aid = String(e.aid || (e.file_name ? e.file_name.split('_')[0] : ''));
            const enc = getTaskEtalon(e.file_name, teacher.SUBJ || 9, aid, e.exam, e.question, 2);
            const realScore = formatScoreValue((enc.result !== undefined && enc.result !== '') ? enc.result : (e.encoder_result || ''));
            const realNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (e.encoder_note || '');
            const teacherScore = formatScoreValue(e.score || '');
            const isScoreMatch = (teacherScore !== '' && realScore !== '' && teacherScore === realScore);
            const imgInfo = resolveTaskImages(e.file_name, 2, teacher.SUBJ || 9);
            const swWork = findStudentWorkByFile(e.file_name, teacher.SUBJ || 9, 2);
            const taskMaxScore = (swWork && swWork.max_score !== undefined && swWork.max_score !== null)
                ? Number(swWork.max_score)
                : (examTasksMap[`${teacher.SUBJ || 9}_${e.exam}_${e.question}`]?.max_score || 2);
            return {
                ...e,
                sub_field: e.sub_field || (swWork && swWork.sub_field) || (enc && enc.sub_field) || '',
                maxScore: taskMaxScore,
                aid,
                realScore,
                realNote,
                teacherScore,
                isScoreMatch,
                imagePath: imgInfo.actualImagePath,
                fileExistsOnDisk: imgInfo.fileExistsOnDisk,
                meyarImage: imgInfo.meyarImage,
                questionImage: imgInfo.questionImage,
                exam: e.exam || imgInfo.exam,
                question: e.question || imgInfo.question
            };
        });

        const s2p2 = s2p2Raw.map(e => {
            const aid = String(e.aid || (e.file_name ? e.file_name.split('_')[0] : ''));
            const enc = getTaskEtalon(e.file_name, teacher.SUBJ || 9, aid, e.exam, e.question, 2);
            const realScore = formatScoreValue((enc.result !== undefined && enc.result !== '') ? enc.result : (e.encoder_result || ''));
            const realNote = (enc.note !== undefined && enc.note !== '') ? enc.note : (e.encoder_note || '');
            const teacherScore = formatScoreValue(e.score || '');
            const isScoreMatch = (teacherScore !== '' && realScore !== '' && teacherScore === realScore);

            const initialScore = s2p1Map[e.file_name] !== undefined ? s2p1Map[e.file_name] : e.score;
            const commentChanged = e.initial_comment && (e.initial_comment.trim() !== (e.comment || '').trim());
            const scoreChanged = formatScoreValue(initialScore) !== formatScoreValue(e.score);
            if (commentChanged || scoreChanged) hasChanges = true;
            const imgInfo = resolveTaskImages(e.file_name, 2, teacher.SUBJ || 9);
            const swWork = findStudentWorkByFile(e.file_name, teacher.SUBJ || 9, 2);
            const taskMaxScore = (swWork && swWork.max_score !== undefined && swWork.max_score !== null)
                ? Number(swWork.max_score)
                : (examTasksMap[`${teacher.SUBJ || 9}_${e.exam}_${e.question}`]?.max_score || 2);
            return {
                ...e,
                sub_field: e.sub_field || (swWork && swWork.sub_field) || (enc && enc.sub_field) || '',
                maxScore: taskMaxScore,
                aid,
                realScore,
                realNote,
                teacherScore,
                isScoreMatch,
                initial_score: initialScore,
                is_comment_changed: commentChanged,
                is_score_changed: scoreChanged,
                imagePath: imgInfo.actualImagePath,
                fileExistsOnDisk: imgInfo.fileExistsOnDisk,
                meyarImage: imgInfo.meyarImage,
                questionImage: imgInfo.questionImage,
                exam: e.exam || imgInfo.exam,
                question: e.question || imgInfo.question
            };
        });

        response.json({
            success: true,
            teacher,
            s1p1,
            s1p2,
            s2p1,
            s2p2,
            hasChanges
        });
    } catch (err) {
        console.error('Müəllim detalları xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası.' });
    }
});

// İmtahanın və ya fərdi müəllimin sıfırlanması
app.post('/admin/api/reset', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);
        const { target, fin } = request.body;

        if (target === 'all') {
            if (!isSuperAdmin) {
                // Yalnız öz fənlərinin müəllimlərini sıfırlayırıq
                const [mRows] = await db.query('SELECT FIN FROM markers14 WHERE SUBJ IN (?)', [adminInfo.allowedSubjs]);
                const fins = mRows.map(r => r.FIN);
                if (fins.length > 0) {
                    await db.query('DELETE FROM exam_evaluations WHERE marker_fin IN (?)', [fins]);
                    await db.query('DELETE FROM exam_sessions WHERE marker_fin IN (?)', [fins]);
                    await db.query('DELETE FROM exam_drafts WHERE marker_fin IN (?)', [fins]);
                    for (const f of fins) {
                        await db.query(`
                            INSERT INTO exam_resets (marker_fin, reset_at)
                            VALUES (?, CURRENT_TIMESTAMP)
                            ON DUPLICATE KEY UPDATE reset_at = CURRENT_TIMESTAMP
                        `, [f]);
                    }
                }
                console.log(`Admin (${adminUser}) öz fənləri üzrə imtahan nəticələrini sıfırladı.`);
                return response.json({
                    success: true,
                    message: 'Sizin cavabdeh olduğunuz fənn(lər) üzrə bütün müəllimlərin imtahan nəticələri və qaralamaları uğurla sıfırlandı!'
                });
            } else {
                await db.query('DELETE FROM exam_evaluations');
                await db.query('UPDATE markers14 SET is_admin_saved = 0');
                await db.query('DELETE FROM exam_sessions');
                await db.query('DELETE FROM exam_drafts');
                await db.query('DELETE FROM logs');
                await db.query(`
                    INSERT INTO exam_resets (marker_fin, reset_at)
                    VALUES ('__ALL__', CURRENT_TIMESTAMP)
                    ON DUPLICATE KEY UPDATE reset_at = CURRENT_TIMESTAMP
                `);
                console.log('Super Admin bütün imtahan nəticələrini və yadda saxlanılan tapşırıqları sıfırladı.');
                return response.json({
                    success: true,
                    message: 'Bütün müəllimlərin imtahan nəticələri və yadda saxlanılan bütün tapşırıqları (qaralamalar) uğurla silindi və sıfırlandı!'
                });
            }
        } else if (target === 'teacher' && fin) {
            if (!isSuperAdmin) {
                const [tCheck] = await db.query('SELECT SUBJ FROM markers14 WHERE FIN = ?', [fin]);
                if (tCheck.length > 0 && !adminInfo.allowedSubjs.includes(tCheck[0].SUBJ)) {
                    return response.status(403).json({ success: false, message: 'Bu fənnin müəllimini sıfırlamaq hüququnuz yoxdur.' });
                }
            }
            await db.query('DELETE FROM exam_evaluations WHERE marker_fin = ?', [fin]);
            await db.query('UPDATE markers14 SET is_admin_saved = 0 WHERE FIN = ?', [fin]);
            await db.query('DELETE FROM exam_sessions WHERE marker_fin = ?', [fin]);
            await db.query('DELETE FROM exam_drafts WHERE marker_fin = ?', [fin]);
            await db.query(`
                INSERT INTO exam_resets (marker_fin, reset_at)
                VALUES (?, CURRENT_TIMESTAMP)
                ON DUPLICATE KEY UPDATE reset_at = CURRENT_TIMESTAMP
            `, [fin]);
            console.log(`Admin (${adminUser}) FİN: ${fin} olan müəllimin imtahanını və yadda saxlanılan tapşırıqlarını sıfırladı.`);
            return response.json({
                success: true,
                message: `FİN: ${fin} olan müəllimin imtahan nəticələri və yadda saxlanılan bütün tapşırıqları (qaralamalar) uğurla silindi və sıfırlandı!`
            });
        } else {
            return response.status(400).json({ success: false, message: 'Yanlış sıfırlama parametri.' });
        }
    } catch (err) {
        console.error('Sıfırlama xətası:', err);
        response.status(500).json({ success: false, message: 'Sıfırlama zamanı xəta baş verdi: ' + err.message });
    }
});

// Etalona görə yenidən hesablama (SQL və fayl adına əsasən, mövcud müəllim məlumatlarını silmədən)
app.post('/admin/api/recalculate-etalon', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);
        const { subj } = request.body || {};

        let allowedSubjs = isSuperAdmin ? null : adminInfo.allowedSubjs;
        if (subj && subj !== 'all' && SUBJS[Number(subj)]) {
            const numSubj = Number(subj);
            if (isSuperAdmin || (allowedSubjs && allowedSubjs.includes(numSubj))) {
                allowedSubjs = [numSubj];
            }
        }

        const stats = await recalculateAllEvaluationsByEtalon(allowedSubjs, false);
        console.log(`Admin (${adminUser}) etalona görə yenidən hesablama apardı (fayl adına görə):`, stats);

        return response.json({
            success: true,
            message: `Etalonlar SQL bazasına əsasən yeniləndi və bütün qiymətləndirmələr fayl adına görə yenidən hesablandı!\n\n` +
                     `• Yoxlanılan cavab sayı: ${stats.totalEvaluationsChecked}\n` +
                     `• Fayl adına görə uyğunlaşan: ${stats.matchedByFileCount}\n` +
                     `• Bazada yenilənən cavab qeydi: ${stats.updatedEvaluationsCount}\n` +
                     `• Yenilənən aktiv qaralama: ${stats.updatedDraftsCount}`,
            stats
        });
    } catch (err) {
        console.error('Etalona görə yenidən hesablama xətası:', err);
        response.status(500).json({
            success: false,
            message: 'Yenidən hesablama zamanı xəta baş verdi: ' + err.message
        });
    }
});

// Admin tərəfindən müəllimin qiymətləndirmələrini təsdiqləyib yadda saxlamaq
app.post('/admin/api/teacher/save-evaluations', requireAdmin, async (request, response) => {
    try {
        const { fin } = request.body || {};
        if (!fin) {
            return response.status(400).json({ success: false, message: 'Müəllimin FİN kodu daxil edilməyib.' });
        }

        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        const [mRows] = await db.query('SELECT * FROM markers14 WHERE FIN = ?', [fin]);
        if (mRows.length === 0) {
            return response.status(404).json({ success: false, message: 'Müəllim tapılmadı.' });
        }

        if (!isSuperAdmin && !adminInfo.allowedSubjs.includes(Number(mRows[0].SUBJ))) {
            return response.status(403).json({ success: false, message: 'Bu fənnin müəllimini yadda saxlamaq hüququnuz yoxdur.' });
        }

        // markers14 cədvəlində is_admin_saved = 1 kimi qeyd edirik
        await db.query('UPDATE markers14 SET is_admin_saved = 1 WHERE FIN = ?', [fin]);

        const teacherRatingSummary = await getTeacherAdminRatingStatusFromDb(fin);

        return response.json({
            success: true,
            message: 'Müəllimin qiymətləndirməsi uğurla yadda saxlanıldı.',
            fin,
            teacherRatingSummary
        });
    } catch (err) {
        console.error('save-evaluations xətası:', err);
        return response.status(500).json({ success: false, message: 'Server xətası baş verdi.' });
    }
});

// Admin tərəfindən müəllimin hər bir tapşırığının (Tam, Qismən, Səhv) və izahatının qiymətləndirilməsi
app.post('/admin/api/evaluation/rate', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        const { evalId, rating, adminNote, admin_note } = request.body || {};
        const idNum = parseInt(evalId, 10);
        if (!idNum) {
            return response.status(400).json({ success: false, message: 'Tapşırıq ID-si yanlışdır.' });
        }

        const validRatings = ['Tam', 'Qismən', 'Səhv', ''];
        const cleanRating = rating ? String(rating).trim() : '';
        if (!validRatings.includes(cleanRating)) {
            return response.status(400).json({ success: false, message: 'Yanlış qiymətləndirmə dəyəri. Yalnız Tam, Qismən və ya Səhv seçilə bilər.' });
        }

        const [evRows] = await db.query('SELECT * FROM exam_evaluations WHERE id = ?', [idNum]);
        if (evRows.length === 0) {
            return response.status(404).json({ success: false, message: 'Qiymətləndirmə qeydi tapılmadı.' });
        }
        const ev = evRows[0];

        if (!isSuperAdmin) {
            const [mRows] = await db.query('SELECT SUBJ FROM markers14 WHERE FIN = ?', [ev.marker_fin]);
            if (mRows.length > 0 && !adminInfo.allowedSubjs.includes(Number(mRows[0].SUBJ))) {
                return response.status(403).json({ success: false, message: 'Bu fənnin müəllimini qiymətləndirmək səlahiyyətiniz yoxdur.' });
            }
        }

        const dbRating = cleanRating === '' ? null : cleanRating;
        const noteVal = (adminNote !== undefined) ? adminNote : (admin_note !== undefined ? admin_note : undefined);

        if (noteVal !== undefined) {
            const cleanNote = noteVal ? String(noteVal).trim() : null;
            await db.query('UPDATE exam_evaluations SET admin_rating = ?, admin_note = ? WHERE id = ?', [dbRating, cleanNote, idNum]);
        } else {
            await db.query('UPDATE exam_evaluations SET admin_rating = ? WHERE id = ?', [dbRating, idNum]);
        }

        const [updatedRows] = await db.query('SELECT admin_rating, admin_note FROM exam_evaluations WHERE id = ?', [idNum]);
        const updatedRating = updatedRows[0]?.admin_rating || null;
        const updatedNote = updatedRows[0]?.admin_note || null;

        // Sessiya üzrə yenilənmiş sayları hesablayırıq
        const [sessionEvals] = await db.query('SELECT admin_rating FROM exam_evaluations WHERE session_id = ?', [ev.session_id]);
        const tamCount = sessionEvals.filter(r => r.admin_rating === 'Tam').length;
        const qismenCount = sessionEvals.filter(r => r.admin_rating === 'Qismən').length;
        const sehvCount = sessionEvals.filter(r => r.admin_rating === 'Səhv').length;

        const teacherRatingSummary = await getTeacherAdminRatingStatusFromDb(ev.marker_fin);

        return response.json({
            success: true,
            evalId: idNum,
            sessionId: ev.session_id,
            markerFin: ev.marker_fin,
            admin_rating: updatedRating,
            rating: updatedRating,
            admin_note: updatedNote,
            note: updatedNote,
            sessionCounts: { tamCount, qismenCount, sehvCount },
            teacherRatingSummary
        });
    } catch (err) {
        console.error('Admin qiymətləndirmə xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// Admin tərəfindən izahat qeydinin ayrıca redaktə edilməsi
app.post('/admin/api/evaluation/update-note', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        const { evalId, adminNote, admin_note } = request.body || {};
        const idNum = parseInt(evalId, 10);
        if (!idNum) {
            return response.status(400).json({ success: false, message: 'Tapşırıq ID-si yanlışdır.' });
        }

        const [evRows] = await db.query('SELECT * FROM exam_evaluations WHERE id = ?', [idNum]);
        if (evRows.length === 0) {
            return response.status(404).json({ success: false, message: 'Qiymətləndirmə qeydi tapılmadı.' });
        }
        const ev = evRows[0];

        if (!isSuperAdmin) {
            const [mRows] = await db.query('SELECT SUBJ FROM markers14 WHERE FIN = ?', [ev.marker_fin]);
            if (mRows.length > 0 && !adminInfo.allowedSubjs.includes(Number(mRows[0].SUBJ))) {
                return response.status(403).json({ success: false, message: 'Bu fənnin müəllimini qiymətləndirmək səlahiyyətiniz yoxdur.' });
            }
        }

        const noteVal = (adminNote !== undefined) ? adminNote : (admin_note !== undefined ? admin_note : '');
        const cleanNote = noteVal ? String(noteVal).trim() : null;
        await db.query('UPDATE exam_evaluations SET admin_note = ? WHERE id = ?', [cleanNote, idNum]);

        return response.json({
            success: true,
            evalId: idNum,
            admin_note: cleanNote,
            note: cleanNote
        });
    } catch (err) {
        console.error('Admin izahat yeniləmə xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// Admin tərəfindən müəllimin yazdığı balın redaktə (edit) edilməsi
app.post('/admin/api/evaluation/update-score', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        const { evalId, newScore, score } = request.body || {};
        const idNum = parseInt(evalId, 10);
        if (!idNum) {
            return response.status(400).json({ success: false, message: 'Tapşırıq ID-si yanlışdır.' });
        }

        const candidateScore = (newScore !== undefined && newScore !== null && String(newScore).trim() !== '')
            ? newScore
            : ((score !== undefined && score !== null && String(score).trim() !== '') ? score : null);

        if (candidateScore === null || candidateScore === undefined) {
            return response.status(400).json({ success: false, message: 'Yeni bal daxil edilməlidir.' });
        }

        const cleanScore = formatScoreValue(candidateScore);

        const [evRows] = await db.query('SELECT * FROM exam_evaluations WHERE id = ?', [idNum]);
        if (evRows.length === 0) {
            return response.status(404).json({ success: false, message: 'Qiymətləndirmə qeydi tapılmadı.' });
        }
        const ev = evRows[0];

        let teacherSubj = 9;
        const [mRows] = await db.query('SELECT SUBJ FROM markers14 WHERE FIN = ?', [ev.marker_fin]);
        if (mRows.length > 0) {
            teacherSubj = Number(mRows[0].SUBJ) || 9;
        }

        if (!isSuperAdmin && !adminInfo.allowedSubjs.includes(teacherSubj)) {
            return response.status(403).json({ success: false, message: 'Bu fənnin müəlliminin balını redaktə etmək səlahiyyətiniz yoxdur.' });
        }

        await db.query('UPDATE exam_evaluations SET score = ? WHERE id = ?', [cleanScore, idNum]);

        // Cari tapşırığın etalon balı ilə müqayisəsi
        const aid = String(ev.aid || (ev.file_name ? ev.file_name.split('_')[0] : ''));
        const enc = getTaskEtalon(ev.file_name, teacherSubj, aid, ev.exam, ev.question, ev.stage);
        const rawRealScore = (enc.result !== undefined && enc.result !== '') ? String(enc.result) : (ev.encoder_result !== null && ev.encoder_result !== undefined ? String(ev.encoder_result) : '');
        const realScore = formatScoreValue(rawRealScore);
        const isScoreMatch = (cleanScore !== '' && realScore !== '' && cleanScore === realScore);

        // Sessiya üzrə ümumi dəqiqliyi yenidən hesablayırıq
        const [sessionEvals] = await db.query('SELECT * FROM exam_evaluations WHERE session_id = ? ORDER BY task_order ASC', [ev.session_id]);
        let correctCount = 0;
        const totalTasks = sessionEvals.length;
        for (const sEv of sessionEvals) {
            const sAid = String(sEv.aid || (sEv.file_name ? sEv.file_name.split('_')[0] : ''));
            const sEnc = getTaskEtalon(sEv.file_name, teacherSubj, sAid, sEv.exam, sEv.question, sEv.stage);
            const sRawReal = (sEnc.result !== undefined && sEnc.result !== '') ? String(sEnc.result) : (sEv.encoder_result !== null && sEv.encoder_result !== undefined ? String(sEv.encoder_result) : '');
            const sReal = formatScoreValue(sRawReal);
            const sTeacher = formatScoreValue(sEv.score !== null && sEv.score !== undefined ? sEv.score : '');
            if (sTeacher !== '' && sReal !== '' && sTeacher === sReal) {
                correctCount++;
            }
        }
        const accuracyPct = totalTasks > 0 ? Math.round((correctCount / totalTasks) * 100) : 0;

        console.log(`Admin (${adminUser}) FİN: ${ev.marker_fin} müəlliminin tapşırığının (ID: ${idNum}, Fayl: ${ev.file_name}) balını ${ev.score} -> ${cleanScore} olaraq dəyişdi.`);

        return response.json({
            success: true,
            evalId: idNum,
            sessionId: ev.session_id,
            score: cleanScore,
            newScore: cleanScore,
            realScore,
            isScoreMatch,
            sessionStats: {
                sessionId: ev.session_id,
                correctCount,
                totalTasks,
                wrongCount: totalTasks - correctCount,
                accuracyPct,
                ratioStr: `${correctCount} / ${totalTasks}`
            }
        });
    } catch (err) {
        console.error('Bal redaktəsi xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// Yeni Marker əlavə edilməsi
app.post('/admin/api/marker/add', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        let { fin, saa, subj } = request.body;
        const cleanFin = String(fin || '').trim().toUpperCase();
        const cleanSaa = String(saa || '').trim();

        if (!cleanFin || cleanFin.length !== 7) {
            return response.status(400).json({ success: false, message: 'FİN mütləq dəqiq 7 simvoldan ibarət olmalıdır.' });
        }
        if (!cleanSaa) {
            return response.status(400).json({ success: false, message: 'Soyad, Ad və Ata adı mütləq daxil edilməlidir.' });
        }

        // Fənnin təyin edilməsi və yoxlanması
        let targetSubj;
        if (isSuperAdmin) {
            const parsedSubj = Number(subj);
            if (!parsedSubj || !SUBJS[parsedSubj]) {
                return response.status(400).json({ success: false, message: 'Düzgün fənn seçilməlidir.' });
            }
            targetSubj = parsedSubj;
        } else {
            const allowed = adminInfo.allowedSubjs || [9];
            if (allowed.length === 1) {
                targetSubj = allowed[0];
            } else {
                const parsedSubj = Number(subj);
                if (parsedSubj && allowed.includes(parsedSubj)) {
                    targetSubj = parsedSubj;
                } else {
                    targetSubj = allowed[0];
                }
            }
        }

        // Eyni FİN-in olub olmadığını yoxlayırıq
        const [existing] = await db.query('SELECT FIN, SAA, SUBJ FROM markers14 WHERE FIN = ?', [cleanFin]);
        if (existing.length > 0) {
            return response.status(400).json({
                success: false,
                message: `Bu FİN (${cleanFin}) artıq sistemdə mövcuddur: ${existing[0].SAA} (${getSubjectName(existing[0].SUBJ)})`
            });
        }

        await db.query(
            'INSERT INTO markers14 (FIN, SAA, SUBJ, STATE) VALUES (?, ?, ?, 1)',
            [cleanFin, cleanSaa, targetSubj]
        );

        console.log(`Admin (${adminUser}) yeni marker əlavə etdi: ${cleanFin} - ${cleanSaa} (Fənn: ${getSubjectName(targetSubj)})`);

        return response.json({
            success: true,
            message: `Marker ${cleanSaa} (${cleanFin}) uğurla əlavə edildi!`,
            marker: {
                FIN: cleanFin,
                SAA: cleanSaa,
                SUBJ: targetSubj,
                SUBJ_NAME: getSubjectName(targetSubj)
            }
        });
    } catch (err) {
        console.error('Marker əlavə edilərkən xəta:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// Markerin silinməsi
app.post('/admin/api/marker/delete', requireAdmin, async (request, response) => {
    try {
        const adminUser = request.session.adminUser || 'aydin.dim14';
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const isSuperAdmin = (adminInfo.allowedSubjs === null);

        const { fin } = request.body;
        const cleanFin = String(fin || '').trim().toUpperCase();

        if (!cleanFin) {
            return response.status(400).json({ success: false, message: 'FİN daxil edilməyib.' });
        }

        const [existing] = await db.query('SELECT * FROM markers14 WHERE FIN = ?', [cleanFin]);
        if (existing.length === 0) {
            return response.status(404).json({ success: false, message: 'Marker tapılmadı.' });
        }

        const marker = existing[0];

        // Səlahiyyət yoxlanışı
        if (!isSuperAdmin) {
            if (!adminInfo.allowedSubjs || !adminInfo.allowedSubjs.includes(marker.SUBJ)) {
                return response.status(403).json({ success: false, message: 'Bu fənnin markerini silmək hüququnuz yoxdur.' });
            }
        }

        // Marker və əlaqəli bütün imtahan məlumatlarını silirik
        await db.query('DELETE FROM markers14 WHERE FIN = ?', [cleanFin]);
        await db.query('DELETE FROM exam_evaluations WHERE marker_fin = ?', [cleanFin]);
        await db.query('DELETE FROM exam_sessions WHERE marker_fin = ?', [cleanFin]);
        await db.query('DELETE FROM exam_drafts WHERE marker_fin = ?', [cleanFin]);
        await db.query('DELETE FROM exam_resets WHERE marker_fin = ?', [cleanFin]);

        console.log(`Admin (${adminUser}) markeri sildi: ${cleanFin} - ${marker.SAA} (Fənn: ${getSubjectName(marker.SUBJ)})`);

        return response.json({
            success: true,
            message: `Marker ${marker.SAA} (${cleanFin}) və onun bütün imtahan məlumatları uğurla silindi.`
        });
    } catch (err) {
        console.error('Marker silinərkən xəta:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});
// Mövcud etalon Excel faylını (encoder.xlsx) yükləmək üçün marşrut
app.get('/admin/download-encoder', requireAdmin, (request, response) => {
    const excelPath = path.join(__dirname, 'encoder.xlsx');
    if (fsSync.existsSync(excelPath)) {
        return response.download(excelPath, 'encoder_etalon.xlsx');
    }
    response.status(404).send('Etalon faylı (encoder.xlsx) tapılmadı.');
});

// Etalon balları və rəylərini Excel faylından daxil etmək və yeniləmək
app.post('/admin/api/upload-encoder', requireAdmin, async (request, response) => {
    try {
        const { base64Data, fileName } = request.body;
        if (!base64Data) {
            return response.status(400).json({ success: false, message: 'Excel faylının məlumatı göndərilməyib.' });
        }

        const buffer = Buffer.from(base64Data, 'base64');
        const wb = xlsx.read(buffer, { type: 'buffer' });
        if (!wb || !wb.SheetNames || wb.SheetNames.length === 0) {
            return response.status(400).json({ success: false, message: 'Excel faylının formatı düzgün deyil və ya heç bir vərəq tapılmadı.' });
        }

        // 1. Sistemdə mövcud olan şəkillərin xəritəsi (ANCAQ MÖVCUD ŞƏKİLLƏRƏ BAXILIR)
        const existingMap = getExistingImageFilesMap();

        const validUpdates = {}; // key: aid, value: { sheet, aid, pupilcode, subj, esasSual, result, note, imageFiles }
        const skippedNoImage = [];
        let totalScannedRows = 0;

        for (const sheetName of wb.SheetNames) {
            // Marker siyahısı olan vərəqləri (Sheet1) nəzərə almırıq
            if (sheetName.toLowerCase() === 'sheet1' || sheetName.toLowerCase().includes('marker')) {
                continue;
            }
            const sheet = wb.Sheets[sheetName];
            if (!sheet) continue;
            const rows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
            if (!rows || rows.length < 2) continue;

            // Sütunların başlıq indekslərini müəyyən edirik
            let aidCol = 0, pupilCol = 1, subjCol = 2, qCol = 3, resCol = 4, noteCol = 5;
            const headerRow = rows[0] || [];
            headerRow.forEach((col, idx) => {
                const c = String(col || '').toLowerCase().trim();
                if (c.includes('aid')) aidCol = idx;
                else if (c.includes('pupil') || c.includes('şagird')) pupilCol = idx;
                else if (c.includes('subj') || c.includes('fənn')) subjCol = idx;
                else if (c.includes('sual') || c.includes('question')) qCol = idx;
                else if (c.includes('result') || c.includes('bal')) resCol = idx;
                else if (c.includes('qeyd') || c.includes('rəy') || c.includes('note') || c.includes('comment')) noteCol = idx;
            });

            for (let i = 1; i < rows.length; i++) {
                const row = rows[i];
                if (!row || row[aidCol] === undefined || row[aidCol] === null || String(row[aidCol]).trim() === '') continue;
                totalScannedRows++;
                const aid = String(row[aidCol]).trim();

                // Əsas şərt: YALNIZ DİSKDƏ ŞƏKLİ MÖVCUD OLAN TAPŞIRIQLAR NƏZƏRƏ ALINIR
                if (!existingMap.has(aid)) {
                    skippedNoImage.push({
                        sheet: sheetName,
                        row: i + 1,
                        aid: aid,
                        reason: 'Diskdə bu tapşırığa (AID) uyğun şəkil faylı mövcud deyil'
                    });
                    continue;
                }

                const resVal = (row[resCol] !== undefined && row[resCol] !== null) ? String(row[resCol]).trim() : '';
                const noteVal = (row[noteCol] !== undefined && row[noteCol] !== null) ? String(row[noteCol]).trim() : '';

                validUpdates[aid] = {
                    sheet: sheetName,
                    aid: aid,
                    pupilcode: row[pupilCol] !== undefined ? row[pupilCol] : '',
                    subj: row[subjCol] !== undefined ? row[subjCol] : 9,
                    esasSual: row[qCol] !== undefined ? row[qCol] : '',
                    result: resVal,
                    note: noteVal,
                    imageFiles: existingMap.get(aid).map(f => f.fileName)
                };
            }
        }

        const validCount = Object.keys(validUpdates).length;
        if (validCount === 0) {
            return response.json({
                success: false,
                message: 'Yüklənən faylda mövcud şəkillərə uyğun heç bir etalon tapşırıq tapılmadı. AID sütunundakı nömrələrin şəkillərin adı ilə uyğunluğundan əmin olun.',
                stats: {
                    totalScannedRows,
                    matchedWithDiskImages: 0,
                    skippedNoImage: skippedNoImage.length
                },
                skippedSample: skippedNoImage.slice(0, 10)
            });
        }

        // 2. encoder.xlsx faylını diskdə yeniləyirik
        const excelPath = path.join(__dirname, 'encoder.xlsx');
        const backupPath = path.join(__dirname, 'encoder_backup.xlsx');

        if (fsSync.existsSync(excelPath)) {
            try {
                fsSync.copyFileSync(excelPath, backupPath);
            } catch (bErr) {
                console.warn('Backup nüsxəsi yaradılarkən xəbərdarlıq:', bErr.message);
            }
        }

        let targetWb;
        if (fsSync.existsSync(excelPath)) {
            targetWb = xlsx.readFile(excelPath);
        } else {
            targetWb = xlsx.utils.book_new();
        }

        const updatedInExcel = new Set();
        for (const sheetName of targetWb.SheetNames) {
            if (sheetName.toLowerCase() === 'sheet1') continue;
            const sheet = targetWb.Sheets[sheetName];
            if (!sheet) continue;
            const sheetRows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
            let sheetModified = false;

            for (let i = 1; i < sheetRows.length; i++) {
                const r = sheetRows[i];
                if (!r || r[0] === undefined) continue;
                const rAid = String(r[0]).trim();
                if (validUpdates[rAid]) {
                    const upd = validUpdates[rAid];
                    r[4] = upd.result !== '' && !isNaN(Number(upd.result)) ? Number(upd.result) : upd.result;
                    r[5] = upd.note;
                    sheetModified = true;
                    updatedInExcel.add(rAid);
                }
            }

            if (sheetModified) {
                targetWb.Sheets[sheetName] = xlsx.utils.aoa_to_sheet(sheetRows);
            }
        }

        // Mövcud vərəqlərdə olmayan yeni valid AID-lər varsa, onları uyğun vərəqə əlavə edirik
        for (const aid of Object.keys(validUpdates)) {
            if (!updatedInExcel.has(aid)) {
                const upd = validUpdates[aid];
                let targetSheetName = upd.sheet || '214';
                if (!targetWb.Sheets[targetSheetName]) {
                    const newHeader = [['AID', 'Pupilcode', 'SubjN', 'EsasSual', 'Result', 'Qeyd']];
                    targetWb.Sheets[targetSheetName] = xlsx.utils.aoa_to_sheet(newHeader);
                    xlsx.utils.book_append_sheet(targetWb, targetWb.Sheets[targetSheetName], targetSheetName);
                }
                const sRows = xlsx.utils.sheet_to_json(targetWb.Sheets[targetSheetName], { header: 1 });
                sRows.push([
                    !isNaN(Number(upd.aid)) ? Number(upd.aid) : upd.aid,
                    !isNaN(Number(upd.pupilcode)) ? Number(upd.pupilcode) : upd.pupilcode,
                    !isNaN(Number(upd.subj)) ? Number(upd.subj) : upd.subj,
                    !isNaN(Number(upd.esasSual)) ? Number(upd.esasSual) : upd.esasSual,
                    upd.result !== '' && !isNaN(Number(upd.result)) ? Number(upd.result) : upd.result,
                    upd.note
                ]);
                targetWb.Sheets[targetSheetName] = xlsx.utils.aoa_to_sheet(sRows);
                updatedInExcel.add(aid);
            }
        }

        xlsx.writeFile(targetWb, excelPath);

        // Keşi dərhal yeniləyirik
        encoderNotesCache = null;
        getEncoderNotes();

        // 3. MySQL student_works və exam_evaluations cədvəllərində etalon balları və rəyləri yeniləyirik
        let dbRowsUpdated = 0;
        let swRowsUpdated = 0;
        for (const aid of Object.keys(validUpdates)) {
            const item = validUpdates[aid];
            const parsedNumScore = (item.result !== '' && item.result !== null && item.result !== undefined && !isNaN(Number(String(item.result).replace(',', '.'))))
                ? Number(String(item.result).replace(',', '.'))
                : null;

            if (item.imageFiles && item.imageFiles.length > 0) {
                const [swRes] = await db.query(
                    `UPDATE student_works
                     SET real_score = COALESCE(?, real_score),
                         etalon_note = CASE WHEN ? != '' THEN ? ELSE etalon_note END
                     WHERE file_name IN (?)`,
                    [parsedNumScore, item.note || '', item.note || '', item.imageFiles]
                );
                swRowsUpdated += (swRes.affectedRows || 0);

                const [res] = await db.query(
                    `UPDATE exam_evaluations 
                     SET encoder_result = ?, encoder_note = ? 
                     WHERE file_name IN (?)`,
                    [item.result, item.note, item.imageFiles]
                );
                dbRowsUpdated += (res.affectedRows || 0);
            } else {
                const [swRes] = await db.query(
                    `UPDATE student_works
                     SET real_score = COALESCE(?, real_score),
                         etalon_note = CASE WHEN ? != '' THEN ? ELSE etalon_note END
                     WHERE pupil_code = ? OR file_name LIKE ?`,
                    [parsedNumScore, item.note || '', item.note || '', aid, `${aid}_%`]
                );
                swRowsUpdated += (swRes.affectedRows || 0);

                const [res] = await db.query(
                    `UPDATE exam_evaluations 
                     SET encoder_result = ?, encoder_note = ? 
                     WHERE aid = ? OR file_name LIKE ?`,
                    [item.result, item.note, aid, `${aid}_%`]
                );
                dbRowsUpdated += (res.affectedRows || 0);
            }
        }

        // Yaddaşdakı student_works xəritəsini dərhal yeniləyirik ki, yeni etalon balı dərhal və restartdan sonra qalsın
        await refreshStudentWorksMap();

        // 4. Aktiv qaralamalarda (exam_drafts) varsa onları da yeniləyirik
        try {
            const [drafts] = await db.query('SELECT id, draft_data FROM exam_drafts');
            for (const draft of drafts) {
                let draftData = draft.draft_data;
                if (typeof draftData === 'string') {
                    try { draftData = JSON.parse(draftData); } catch (e) {}
                }
                if (draftData && Array.isArray(draftData.tasks)) {
                    let modified = false;
                    for (const t of draftData.tasks) {
                        const taskAid = String(t.oldname || t.aid || (t.file ? t.file.split('_')[0] : ''));
                        if (validUpdates[taskAid]) {
                            t.encoderResult = validUpdates[taskAid].result;
                            t.encoderNote = validUpdates[taskAid].note;
                            modified = true;
                        }
                    }
                    if (modified) {
                        await db.query('UPDATE exam_drafts SET draft_data = ? WHERE id = ?', [JSON.stringify(draftData), draft.id]);
                    }
                }
            }
        } catch (dErr) {
            console.warn('Qaralamalar yenilənərkən xəbərdarlıq:', dErr.message);
        }

        await syncAllActiveDrafts();
        globalExamConfigVersion = Date.now();

        console.log(`Admin etalon məlumatlarını yenilədi: ${validCount} tapşırıq qəbul edildi, ${skippedNoImage.length} şəkil tapılmadığı üçün ötürüldü, ${dbRowsUpdated} bazada qiymətləndirmə qeydi yeniləndi.`);

        return response.json({
            success: true,
            message: `Etalon balları və rəyləri uğurla yeniləndi! Mövcud şəkillərə uyğun ${validCount} tapşırığın balı və rəyi qeydə alındı.`,
            stats: {
                totalScannedRows,
                matchedWithDiskImages: validCount,
                skippedNoImage: skippedNoImage.length,
                dbRowsUpdated
            },
            updatedSample: Object.values(validUpdates).slice(0, 5),
            skippedSample: skippedNoImage.slice(0, 10)
        });

    } catch (err) {
        console.error('Etalon faylı yüklənərkən xəta:', err);
        response.status(500).json({ success: false, message: 'Fayl emal edilərkən xəta baş verdi: ' + err.message });
    }
});

// ==================== TAPŞIRIQLAR VƏ YOXLAMA İŞLƏRİ İDARƏETMƏSİ ====================

// Sessiyaya əsasən adminin icazəli fənlərini müəyyən edən köməkçi funksiya
function getTasksManagerPermissions(request) {
    const adminUser = request.session ? request.session.adminUser : null;
    const isAdmin = request.session ? request.session.isAdmin : false;

    if (isAdmin && adminUser) {
        const adminInfo = ADMIN_ACCOUNTS[adminUser] || { allowedSubjs: null };
        const allowedSubjs = adminInfo.allowedSubjs ? adminInfo.allowedSubjs.map(Number) : null;
        const isSuperAdmin = (allowedSubjs === null);
        let currentSubj = 'all';
        const querySubj = request.query ? request.query.subj : null;

        if (isSuperAdmin) {
            if (querySubj && querySubj !== 'all' && SUBJS[Number(querySubj)]) {
                currentSubj = Number(querySubj);
            } else {
                currentSubj = 'all';
            }
        } else {
            if (allowedSubjs.length === 1) {
                currentSubj = allowedSubjs[0];
            } else if (querySubj && querySubj !== 'all' && allowedSubjs.includes(Number(querySubj))) {
                currentSubj = Number(querySubj);
            } else {
                currentSubj = 'all';
            }
        }
        return { isSuperAdmin, allowedSubjs, currentSubj };
    }

    return { isSuperAdmin: false, allowedSubjs: [], currentSubj: 9 };
}

// 1. Tapşırıqlar və yoxlama işləri məlumatlarını əldə etmək (yalnız icazəli fənlər üzrə)
app.get('/api/tasks-manager/data', requireAdminOrTeacher, async (request, response) => {
    try {
        const { isSuperAdmin, allowedSubjs, currentSubj } = getTasksManagerPermissions(request);

        let tasks = [];
        let student_works = [];
        let subjects = [];

        if (isSuperAdmin) {
            subjects = ALL_SUBJECTS;
            const [tRows] = await db.query(`
                SELECT t.*, COALESCE(w.cnt, 0) as works_count
                FROM exam_tasks t
                LEFT JOIN (
                    SELECT subj, exam, task_number, COUNT(*) as cnt
                    FROM student_works
                    GROUP BY subj, exam, task_number
                ) w ON (t.subj = w.subj AND t.exam = w.exam AND t.task_number = w.task_number)
                ORDER BY t.subj ASC, t.exam ASC, t.task_number ASC
            `);
            tasks = tRows;

            const [wRows] = await db.query('SELECT * FROM student_works ORDER BY id DESC');
            student_works = wRows;
        } else if (allowedSubjs && allowedSubjs.length > 0) {
            subjects = ALL_SUBJECTS.filter(s => allowedSubjs.includes(Number(s.id)));
            const [tRows] = await db.query(`
                SELECT t.*, COALESCE(w.cnt, 0) as works_count
                FROM exam_tasks t
                LEFT JOIN (
                    SELECT subj, exam, task_number, COUNT(*) as cnt
                    FROM student_works
                    WHERE subj IN (?)
                    GROUP BY subj, exam, task_number
                ) w ON (t.subj = w.subj AND t.exam = w.exam AND t.task_number = w.task_number)
                WHERE t.subj IN (?)
                ORDER BY t.subj ASC, t.exam ASC, t.task_number ASC
            `, [allowedSubjs, allowedSubjs]);
            tasks = tRows;

            const [wRows] = await db.query(
                'SELECT * FROM student_works WHERE subj IN (?) ORDER BY id DESC',
                [allowedSubjs]
            );
            student_works = wRows;
        }

        tasks.forEach(t => {
            t.subj_name = getSubjectName(t.subj);
        });

        student_works.forEach(w => {
            w.subj_name = getSubjectName(w.subj);
            w.stage_label = (w.stage === 1) ? '1-ci Hissə' : '2-ci Hissə';
        });

        return response.json({
            success: true,
            tasks,
            student_works,
            subjects,
            allowedSubjs,
            isSuperAdmin,
            currentSubj
        });
    } catch (err) {
        console.error('/api/tasks-manager/data xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// 2. Tapşırığı əlavə etmək və ya redaktə etmək
app.post('/api/tasks-manager/task/save', requireAdminOrTeacher, async (request, response) => {
    try {
        const { isSuperAdmin, allowedSubjs } = getTasksManagerPermissions(request);
        const { id, subj, exam, task_number, max_score, question_image_base64, question_image_name, meyar_image_base64, meyar_image_name } = request.body;

        const cleanExam = String(exam || '').trim();
        const cleanNumber = String(task_number || '').trim();
        const numSubj = Number(subj) || (allowedSubjs && allowedSubjs[0] ? allowedSubjs[0] : 9);
        const numMaxScore = (max_score !== undefined && max_score !== null && max_score !== '') ? Math.max(1, Math.min(10, parseInt(max_score, 10))) : 2;

        if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(numSubj))) {
            return response.status(403).json({ success: false, message: 'Bu fənn üzrə tapşırıq əlavə etmək və ya dəyişmək səlahiyyətiniz yoxdur.' });
        }

        if (!cleanExam || !cleanNumber) {
            return response.status(400).json({ success: false, message: 'İmtahan nömrəsi və tapşırıq nömrəsi daxil edilməlidir.' });
        }

        const qDir = path.join(__dirname, 'public', 'image_question', String(numSubj), cleanExam);
        const mDir = path.join(__dirname, 'public', 'image_meyar', String(numSubj), cleanExam);
        if (!fsSync.existsSync(qDir)) fsSync.mkdirSync(qDir, { recursive: true });
        if (!fsSync.existsSync(mDir)) fsSync.mkdirSync(mDir, { recursive: true });

        let question_image = null;
        if (question_image_base64) {
            const ext = (question_image_name && path.extname(question_image_name)) ? path.extname(question_image_name) : '.jpg';
            const qFileName = `sual_${cleanNumber}_${Date.now()}${ext}`;
            const qFilePath = path.join(qDir, qFileName);
            await fs.writeFile(qFilePath, Buffer.from(question_image_base64, 'base64'));
            question_image = `/public/image_question/${numSubj}/${cleanExam}/${qFileName}`;
        }

        let meyar_image = null;
        if (meyar_image_base64) {
            const ext = (meyar_image_name && path.extname(meyar_image_name)) ? path.extname(meyar_image_name) : '.jpg';
            const mFileName = `meyar_${cleanNumber}_${Date.now()}${ext}`;
            const mFilePath = path.join(mDir, mFileName);
            await fs.writeFile(mFilePath, Buffer.from(meyar_image_base64, 'base64'));
            meyar_image = `/public/image_meyar/${numSubj}/${cleanExam}/${mFileName}`;
        }

        if (id) {
            const [existing] = await db.query('SELECT * FROM exam_tasks WHERE id = ?', [id]);
            if (existing.length === 0) return response.status(404).json({ success: false, message: 'Tapşırıq tapılmadı.' });

            if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(Number(existing[0].subj)))) {
                return response.status(403).json({ success: false, message: 'Bu fənnin tapşırığını redaktə etmək səlahiyyətiniz yoxdur.' });
            }

            await db.query(`
                UPDATE exam_tasks SET
                    subj = ?, exam = ?, task_number = ?, max_score = ?,
                    question_image = COALESCE(?, question_image),
                    meyar_image = COALESCE(?, meyar_image)
                WHERE id = ?
            `, [numSubj, cleanExam, cleanNumber, numMaxScore, question_image, meyar_image, id]);

            // Tələb: "bir tapsiriq edit edilende butun yazi islerinin max_bal ona uygun duzelsin"
            await db.query(`
                UPDATE student_works SET subj = ?, exam = ?, task_number = ?, max_score = ?
                WHERE task_id = ? OR (subj = ? AND exam = ? AND task_number = ?)
            `, [numSubj, cleanExam, cleanNumber, numMaxScore, id, numSubj, cleanExam, cleanNumber]);

            await refreshExamTasksMap();
            await refreshStudentWorksMap();
            await syncAllActiveDrafts();
            globalExamConfigVersion = Date.now();
            return response.json({ success: true, message: `Tapşırıq uğurla yeniləndi! Maksimum bal (${numMaxScore}) bu tapşırığın bütün yazı işlərinə və aktiv imtahanlara tətbiq edildi.` });
        } else {
            if (!question_image || !meyar_image) {
                return response.status(400).json({ success: false, message: 'Yeni tapşırıq üçün həm sual şərti, həm də meyar şəkli yüklənməlidir.' });
            }

            await db.query(`
                INSERT INTO exam_tasks (subj, exam, task_number, max_score, question_image, meyar_image)
                VALUES (?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    max_score = VALUES(max_score),
                    question_image = VALUES(question_image),
                    meyar_image = VALUES(meyar_image)
            `, [numSubj, cleanExam, cleanNumber, numMaxScore, question_image, meyar_image]);

            await db.query(`
                UPDATE student_works SET max_score = ?
                WHERE subj = ? AND exam = ? AND task_number = ?
            `, [numMaxScore, numSubj, cleanExam, cleanNumber]);

            await refreshExamTasksMap();
            await refreshStudentWorksMap();
            await syncAllActiveDrafts();
            globalExamConfigVersion = Date.now();
            return response.json({ success: true, message: `Yeni tapşırıq uğurla əlavə edildi (Maksimum bal: ${numMaxScore})!` });
        }
    } catch (err) {
        console.error('/api/tasks-manager/task/save xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// 3. Tapşırığı silmək
app.post('/api/tasks-manager/task/delete', requireAdminOrTeacher, async (request, response) => {
    try {
        const { isSuperAdmin, allowedSubjs } = getTasksManagerPermissions(request);
        const { id } = request.body;
        if (!id) return response.status(400).json({ success: false, message: 'ID daxil edilməyib.' });

        const [existing] = await db.query('SELECT * FROM exam_tasks WHERE id = ?', [id]);
        if (existing.length === 0) return response.status(404).json({ success: false, message: 'Tapşırıq tapılmadı.' });

        if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(Number(existing[0].subj)))) {
            return response.status(403).json({ success: false, message: 'Bu fənnin tapşırığını silmək səlahiyyətiniz yoxdur.' });
        }

        await db.query('DELETE FROM exam_tasks WHERE id = ?', [id]);
        await refreshExamTasksMap();
        await syncAllActiveDrafts();
        globalExamConfigVersion = Date.now();
        return response.json({ success: true, message: 'Tapşırıq uğurla silindi.' });
    } catch (err) {
        console.error('/api/tasks-manager/task/delete xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// 4. Yoxlama işini əlavə etmək və ya redaktə etmək
app.post('/api/tasks-manager/work/save', requireAdminOrTeacher, async (request, response) => {
    try {
        const { isSuperAdmin, allowedSubjs } = getTasksManagerPermissions(request);
        const { id, task_id, subj, exam, task_number, stage, pupil_code, real_score, etalon_note, image_base64, image_name } = request.body;

        const numSubj = Number(subj) || (allowedSubjs && allowedSubjs[0] ? allowedSubjs[0] : 9);
        const cleanExam = String(exam || '').trim();
        const cleanNumber = String(task_number || '').trim();
        const numStage = (Number(stage) === 2) ? 2 : 1;
        const cleanAid = String(pupil_code || '').trim();

        if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(numSubj))) {
            return response.status(403).json({ success: false, message: 'Bu fənn üzrə yoxlama işi əlavə etmək və ya dəyişmək səlahiyyətiniz yoxdur.' });
        }

        if (!cleanAid) {
            return response.status(400).json({ success: false, message: 'Yazı işi kodu (AID) daxil edilməlidir.' });
        }

        // Tələb: "etalon rəy təkcə birinci hissədəki yoxlama işinə aiddi hər bir yoxlama işi ya 1ci ya da 2ci hissəyə aid olacaq"
        const cleanNote = (numStage === 1) ? String(etalon_note || '').trim() : '';
        const parsedScore = (real_score !== undefined && real_score !== null && real_score !== '') ? Number(real_score) : null;

        const targetDir = path.join(__dirname, 'public', 'image_data', String(numStage), String(numSubj));
        if (!fsSync.existsSync(targetDir)) fsSync.mkdirSync(targetDir, { recursive: true });

        let file_name = `${cleanAid}_${cleanExam}_${cleanNumber}.jpg`;
        let image_path = `/public/image_data/${numStage}/${numSubj}/${file_name}`;

        if (image_base64) {
            const ext = (image_name && path.extname(image_name)) ? path.extname(image_name) : '.jpg';
            file_name = `${cleanAid}_${cleanExam}_${cleanNumber}${ext}`;
            image_path = `/public/image_data/${numStage}/${numSubj}/${file_name}`;
            const filePath = path.join(targetDir, file_name);
            await fs.writeFile(filePath, Buffer.from(image_base64, 'base64'));
        }

        let workMaxScore = 2;
        try {
            if (task_id) {
                const [tRows] = await db.query('SELECT max_score FROM exam_tasks WHERE id = ?', [task_id]);
                if (tRows.length > 0 && tRows[0].max_score) workMaxScore = Number(tRows[0].max_score);
            } else {
                const [tRows] = await db.query('SELECT max_score FROM exam_tasks WHERE subj = ? AND exam = ? AND task_number = ?', [numSubj, cleanExam, cleanNumber]);
                if (tRows.length > 0 && tRows[0].max_score) workMaxScore = Number(tRows[0].max_score);
            }
        } catch (e) {}

        if (id) {
            const [existing] = await db.query('SELECT * FROM student_works WHERE id = ?', [id]);
            if (existing.length === 0) return response.status(404).json({ success: false, message: 'Yoxlama işi tapılmadı.' });

            if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(Number(existing[0].subj)))) {
                return response.status(403).json({ success: false, message: 'Bu fənnin yoxlama işini redaktə etmək səlahiyyətiniz yoxdur.' });
            }

            if (!image_base64 && existing[0].file_name) {
                file_name = existing[0].file_name;
                image_path = existing[0].image_path || `/public/image_data/${numStage}/${numSubj}/${file_name}`;
            }

            await db.query(`
                UPDATE student_works SET
                    task_id = ?, subj = ?, exam = ?, task_number = ?, stage = ?,
                    pupil_code = ?, file_name = ?, image_path = ?,
                    real_score = ?, max_score = ?, etalon_note = ?
                WHERE id = ?
            `, [
                task_id || null, numSubj, cleanExam, cleanNumber, numStage,
                cleanAid, file_name, image_path, parsedScore, workMaxScore, cleanNote, id
            ]);

            // Eyni fayl adı və mərhələdə təkrar (dublikat) sətir varsa, onları da sinxron yeniləyirik ki, köhnə bal göstərməsin
            await db.query(`
                UPDATE student_works
                SET real_score = ?, max_score = ?, etalon_note = ?
                WHERE file_name = ? AND stage = ? AND subj = ? AND id != ?
            `, [parsedScore, workMaxScore, cleanNote, file_name, numStage, numSubj, id]);

            // Eyni fayl adına malik mövcud qiymətləndirmələri də etalona uyğun yeniləyirik
            const formattedScore = parsedScore !== null ? formatScoreValue(parsedScore) : null;
            await db.query(`
                UPDATE exam_evaluations
                SET encoder_result = COALESCE(?, encoder_result),
                    encoder_note = ?
                WHERE file_name = ? AND stage = ?
            `, [formattedScore, cleanNote, file_name, numStage]);

            syncWorkWithEncoderExcel('upsert', {
                exam: cleanExam, pupil_code: cleanAid, subj: numSubj,
                task_number: cleanNumber, stage: numStage, real_score: parsedScore, etalon_note: cleanNote
            });

            await refreshStudentWorksMap();
            await syncAllActiveDrafts();
            globalExamConfigVersion = Date.now();
            return response.json({ success: true, message: 'Yoxlama işi uğurla yeniləndi!' });
        } else {
            if (!image_base64) {
                return response.status(400).json({ success: false, message: 'Yoxlama işinin şəkli daxil edilməlidir.' });
            }

            await db.query(`
                INSERT INTO student_works (task_id, subj, exam, task_number, stage, pupil_code, file_name, image_path, real_score, max_score, etalon_note)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                task_id || null, numSubj, cleanExam, cleanNumber, numStage,
                cleanAid, file_name, image_path, parsedScore, workMaxScore, cleanNote
            ]);

            syncWorkWithEncoderExcel('upsert', {
                exam: cleanExam, pupil_code: cleanAid, subj: numSubj,
                task_number: cleanNumber, stage: numStage, real_score: parsedScore, etalon_note: cleanNote
            });

            await refreshStudentWorksMap();
            await syncAllActiveDrafts();
            globalExamConfigVersion = Date.now();
            return response.json({ success: true, message: 'Yeni yoxlama işi uğurla əlavə edildi!' });
        }
    } catch (err) {
        console.error('/api/tasks-manager/work/save xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// 4.5. Yoxlama işinin aktiv/deaktiv statusunu dəyişmək
app.post('/api/tasks-manager/work/toggle-status', requireAdminOrTeacher, async (request, response) => {
    try {
        const { isSuperAdmin, allowedSubjs } = getTasksManagerPermissions(request);
        const { id, is_active } = request.body;
        if (!id) return response.status(400).json({ success: false, message: 'ID daxil edilməyib.' });

        const [existing] = await db.query('SELECT * FROM student_works WHERE id = ?', [id]);
        if (existing.length === 0) return response.status(404).json({ success: false, message: 'Yoxlama işi tapılmadı.' });

        const work = existing[0];
        if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(Number(work.subj)))) {
            return response.status(403).json({ success: false, message: 'Bu fənnin yoxlama işini dəyişmək səlahiyyətiniz yoxdur.' });
        }

        const newStatus = is_active ? 1 : 0;
        try {
            await db.query('UPDATE student_works SET is_active = ? WHERE id = ?', [newStatus, id]);
        } catch (updateErr) {
            if (updateErr.code === 'ER_BAD_FIELD_ERROR' || (updateErr.message && updateErr.message.includes('is_active'))) {
                try {
                    await db.query('ALTER TABLE student_works ADD COLUMN is_active TINYINT(1) NOT NULL DEFAULT 1');
                    await db.query('UPDATE student_works SET is_active = ? WHERE id = ?', [newStatus, id]);
                } catch (retryErr) {
                    throw retryErr;
                }
            } else {
                throw updateErr;
            }
        }

        globalExamConfigVersion = Date.now();
        return response.json({ 
            success: true, 
            message: newStatus ? 'Yazı işi imtahan üçün AKTİV edildi.' : 'Yazı işi imtahan üçün DEAKTİV edildi (yeni imtahanlara düşməyəcək).',
            is_active: newStatus
        });
    } catch (err) {
        console.error('/api/tasks-manager/work/toggle-status xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

// 5. Yoxlama işini silmək
app.post('/api/tasks-manager/work/delete', requireAdminOrTeacher, async (request, response) => {
    try {
        const { isSuperAdmin, allowedSubjs } = getTasksManagerPermissions(request);
        const { id } = request.body;
        if (!id) return response.status(400).json({ success: false, message: 'ID daxil edilməyib.' });

        const [existing] = await db.query('SELECT * FROM student_works WHERE id = ?', [id]);
        if (existing.length === 0) return response.status(404).json({ success: false, message: 'Yoxlama işi tapılmadı.' });

        const work = existing[0];
        if (!isSuperAdmin && (!allowedSubjs || !allowedSubjs.includes(Number(work.subj)))) {
            return response.status(403).json({ success: false, message: 'Bu fənnin yoxlama işini silmək səlahiyyətiniz yoxdur.' });
        }

        await db.query('DELETE FROM student_works WHERE id = ?', [id]);

        const filePath = path.join(__dirname, 'public', 'image_data', String(work.stage), String(work.subj), work.file_name);
        if (fsSync.existsSync(filePath)) {
            try { fsSync.unlinkSync(filePath); } catch (e) {}
        }

        syncWorkWithEncoderExcel('delete', work);
        await refreshStudentWorksMap();
        await syncAllActiveDrafts();
        globalExamConfigVersion = Date.now();
        return response.json({ success: true, message: 'Yoxlama işi uğurla silindi.' });
    } catch (err) {
        console.error('/api/tasks-manager/work/delete xətası:', err);
        response.status(500).json({ success: false, message: 'Server xətası: ' + err.message });
    }
});

const PORT = process.env.PORT || 8080;
app.listen(PORT, () => {
    console.log(`Server ${PORT} portunda işə salındı: http://localhost:${PORT}`);
});
